---
title: "Monaco 셀프 호스팅은 되어 있었다: loader.config가 렌더 본문에 7번 복붙되어 있었을 뿐"
date: "2026-07-08"
summary: "폐쇄망 대응으로 public/monaco-editor에서 에디터를 서빙하는 구조는 잘 동작하고 있었다. 문제는 그 설정(loader.config)이 컴포넌트 7곳의 렌더 본문에 복붙되어 리렌더마다 재실행되고, 최초 로드 순서에 의존하고 있었다는 것. @monaco-editor/react의 로딩 구조를 해부하고 _app 모듈 스코프로 중앙화한 기록."
category: "Project"
tags:
  - Monaco Editor
  - CDN
  - Self-hosting
  - Next.js
  - Air-gapped
featured: false
series: "Monaco Editor 실전"
seriesOrder: 7
---

# Monaco 셀프 호스팅은 되어 있었다: loader.config가 렌더 본문에 7번 복붙되어 있었을 뿐

Monaco 시리즈를 마무리하며 프로젝트의 로딩 구조를 정리하다가 두 번 놀랐다.

첫 번째. `public/monaco-editor/` 아래에 Monaco 배포본이 **통째로** 커밋되어 있다. `min/`, `esm/`, `dev/` 빌드 전부, 수백 개 파일이다. 그리고 `.jsx` 파일만 grep했다가 `loader.config`가 어디에도 없다고 결론 내릴 뻔했다. "셀프 호스팅 하려다 만 흔적이고 실제론 CDN에서 받는 중"이라는 그럴듯한 글감까지 잡았었다. `_app.tsx`가 검색 범위에서 빠져 있었다. 확장자 하나로 글의 결론이 뒤집힐 뻔했으니, 검증은 grep이 아니라 Network 탭으로 해야 한다는 교훈을 글 쓰는 단계에서 다시 배웠다.

두 번째가 진짜 주제다. 셀프 호스팅은 **잘 동작하고 있었다**. 그런데 그 설정이 이상한 곳에 있었다. 컴포넌트 렌더 본문, 그것도 일곱 군데였다.

---

## @monaco-editor/react는 번들에 Monaco를 넣지 않는다

[시리즈 첫 글](/posts/monaco-editor-react-setup)에서 `@monaco-editor/react`를 고르면 webpack 설정이 필요 없다고 했다. 그 마법의 정체가 `@monaco-editor/loader`다.

동작 순서는 이렇다.

1. `<Editor />`가 마운트되면 loader가 동작한다.
2. loader는 설정된 경로에서 AMD 로더(`vs/loader.js`)를 script 태그로 주입한다.
3. AMD 로더가 에디터 본체(`vs/editor/editor.main.js`)와 워커, 언어 파일을 이어서 받아온다.
4. 전역에 `monaco` 객체가 생기고, 그제야 `useMonaco()`가 null 아닌 값을 돌려준다.

핵심은 2번의 "설정된 경로"다. 아무 설정도 하지 않으면 기본값은 jsdelivr CDN이다.

```js
// @monaco-editor/loader의 기본 설정 (개념)
{
  paths: {
    vs: 'https://cdn.jsdelivr.net/npm/monaco-editor@x.y.z/min/vs'
  }
}
```

우리 툴은 사내 DB 접근 도구라 외부 인터넷이 막힌 폐쇄망에 배포될 수 있다. CDN 기본값을 그대로 두면 그 환경에서 에디터 화면만 빈 껍데기가 되는, 원인 찾기 고약한 장애가 난다. 그래서 배포본을 `public/`에 넣고 loader가 그쪽을 보게 했다.

```js
loader.config({
  paths: { vs: '/monaco-editor/min/vs' },
});
```

이러면 AMD 로더부터 워커까지 전부 same-origin으로 온다. 워커가 cross-origin일 때 생기는 보안 제약도 함께 사라진다. 여기까지는 교과서적인 폐쇄망 대응이다.

---

## 문제: 그 설정이 렌더 본문에 있었다

`loader.config` 호출이 어디에 있었냐면, 에디터를 쓰는 컴포넌트들의 **함수 본문 한가운데**였다. 일곱 군데에 똑같이.

```jsx
export default function DDL({ ... }) {
  loader.config({
    paths: {
      vs: '/monaco-editor/min/vs',
    },
  });

  const [ddl, setDDL] = useState();
  // ...
}
```

복붙의 전파력을 보여주는 증거도 있다. 이 블록은 `QueryErrModal`에도 있었는데, **그 모달은 Editor를 아예 쓰지 않는다.** 에디터 있는 모달을 복사해서 새 모달을 만들 때 설정 블록까지 딸려 온 것이다. [JSON diff 글](/posts/json-diff-without-diffeditor)에서 JSON 에디터에 `sql` 언어 지정이 딸려 왔던 것과 같은 일이다.

동작은 했다. 하지만 세 가지가 어긋나 있다.

- **리렌더마다 재실행된다.** 렌더 본문의 코드는 그 컴포넌트가 그려질 때마다 돈다. loader.config는 전역 설정 한 번이면 되는 일인데, state가 바뀔 때마다 같은 설정을 다시 쓴다.
- **순서 의존이 숨어 있다.** loader의 경로 설정은 **Monaco가 처음 로드되기 전에** 적용되어야 의미가 있다. 지금은 "에디터를 쓰는 7개 화면 중 무엇이든 하나가 먼저 렌더되면" 설정이 적용되는 구조라 우연히 성립한다. 만약 loader.config 없는 여덟 번째 에디터 화면이 첫 진입점이 되면, 그 순간 CDN으로 나간다. 폐쇄망에서는 장애다.
- **일곱 벌은 일곱 번 틀릴 수 있다.** 경로를 바꿀 일이 생기면 일곱 군데를 다 찾아 고쳐야 하고, 하나 빠뜨리면 위 순서 의존과 결합해 "가끔만 죽는" 버그가 된다.

---

## 해법: _app 모듈 스코프에서 1회

수정 자체는 허무할 만큼 짧다. 일곱 곳의 호출을 전부 지우고, `_app.tsx`의 **모듈 스코프**에 한 번 두는 것.

```tsx
// pages/_app.tsx
import { loader } from '@monaco-editor/react';

// Monaco 로더 경로 전역 설정 (폐쇄망 대응: CDN 대신 public 사본 사용).
// 모듈 스코프에서 1회 실행되어 어떤 컴포넌트의 첫 monaco 로드보다 먼저 적용된다.
loader.config({ paths: { vs: '/monaco-editor/min/vs' } });
```

위치가 곧 보장이다. Next.js에서 `_app` 모듈은 어떤 페이지·컴포넌트보다 먼저 평가되므로, "첫 Monaco 로드보다 먼저 설정된다"가 코드 배치만으로 성립한다. 어느 화면이 첫 진입점이 되든 상관없다. 컴포넌트 안에 두려면 최소한 렌더 본문이 아니라 모듈 최상단이어야 하는데, 여러 파일에 흩어질 바에야 앱의 진입점 한 곳이 맞다.

이 정리는 실제로 Monaco 정리 브랜치에서 커밋 하나로 끝났다. 7개 파일에서 호출을 지우고, `_app.tsx`에 한 번 추가하고, 쓰지 않는 `loader` import를 정리했다.

---

## 대안: 번들에 포함하는 방법

파일 서빙 대신 아예 번들에 넣는 선택지도 있다. 설치된 npm 패키지를 직접 import해서 loader에 주입한다.

```js
import * as monaco from 'monaco-editor';
import { loader } from '@monaco-editor/react';

loader.config({ monaco });
```

이러면 CDN이니 public이니 하는 "출처" 개념 자체가 사라지고 버전은 lockfile이 보장한다. 대신 번들 크기가 수 MB 뛰고, 워커 파일 처리를 위한 빌드 설정(`monaco-editor-webpack-plugin` 등)이 필요하다. 첫 글에서 래퍼를 고르며 피했던 그 설정이 되돌아온다.

우리처럼 public 서빙으로 가는 경우 남는 숙제는 **버전 정합성**이다. `public/`의 배포본을 갱신하는 건 npm이 아니라 사람이라, package.json의 `monaco-editor` 버전과 어긋나기 쉽다. `node_modules/monaco-editor/min` → `public/` 복사를 빌드 스크립트에 넣어 사람 손을 빼는 게 안전하다.

---

## 교훈

- **전역 설정의 자리는 전역이다.** loader.config처럼 "앱에서 한 번"인 설정이 컴포넌트에 들어가는 순간, 복붙으로 증식하고 실행 순서에 기대게 된다. 이 글의 7벌 복붙은 설정의 자리를 처음에 못 정해준 비용이다.
- **"동작한다"는 구조 검증이 아니다.** 렌더 본문의 loader.config도, Editor 없는 모달의 설정 블록도 전부 동작에는 지장이 없었다. 그래서 아무도 안 건드렸다.
- **로더가 있는 라이브러리는 "어디서 로드하는가"를 먼저 물어라.** 에디터·PDF 뷰어·지도·WASM 계열은 설치·마운트가 성공해도 자원의 출처가 별도 설정이다. 확인법은 grep이 아니라 Network 탭이다. grep은 `.tsx` 하나 빠뜨리면 나처럼 반대 결론을 쓴다.

---

## 정리

- `@monaco-editor/react`는 에디터 본체를 런타임 loader로 받아오며, 기본 출처는 jsdelivr CDN이다. 폐쇄망 배포가 있다면 반드시 `loader.config`로 출처를 바꿔야 한다.
- 우리는 `public/monaco-editor/` 서빙으로 폐쇄망에 대응하고 있었다. 다만 그 설정이 컴포넌트 렌더 본문 7곳에 복붙되어 리렌더마다 재실행되고 최초 로드 순서에 의존하고 있었다.
- 수정은 `_app.tsx` 모듈 스코프 1회로 중앙화. "첫 로드보다 먼저"라는 요구가 코드 배치만으로 보장된다.
- public 서빙은 배포본-패키지 버전 정합성을 빌드 스크립트로 묶어라. 사람이 갱신하는 사본은 반드시 어긋난다.
