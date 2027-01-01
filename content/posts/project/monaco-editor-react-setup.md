---
title: "React에 Monaco Editor를 올리면서 정리한 것들"
date: "2026-07-08"
summary: "사내 SQL 에디터 툴에 Monaco Editor를 올린 기록. useMonaco 초기화 타이밍, 탭마다 언어 ID를 따로 등록한 설계, 에디터 내용을 state가 아닌 ref로 관리한 이유까지. Monaco 시리즈의 기반이 되는 글."
category: "Project"
tags:
  - Monaco Editor
  - React
  - Next.js
  - SQL
featured: false
series: "Monaco Editor 실전"
seriesOrder: 1
---

# React에 Monaco Editor를 올리면서 정리한 것들

운영 중인 사내 SQL 에디터 툴(smartsql)의 핵심 화면은 쿼리 에디터다. SQL 하이라이팅, 키워드 자동완성, 실행 단축키가 전부 필요했고, textarea로는 답이 없어서 VSCode의 에디터 엔진인 Monaco Editor를 올렸다. 이 글은 그 시리즈의 첫 편으로, React(Next.js Pages Router) 환경에 Monaco를 올리면서 결정한 것들을 정리한다.

키워드 등록, 테이블 자동완성, 단축키 같은 주제는 각각 별도 글로 뺐다. 이 글은 그 글들이 공통으로 딛고 서는 세팅 이야기다.

---

## 스택 선택

Monaco를 React에서 쓰는 방법은 크게 두 가지다. `monaco-editor`를 직접 import해서 DOM에 마운트하거나, 래퍼인 `@monaco-editor/react`를 쓰거나. 우리는 래퍼를 골랐다.

```json
"@monaco-editor/react": "^4.5.2",
"monaco-editor": "^0.45.0"
```

이유는 단순하다. Monaco는 웹 워커를 쓰는 구조라 webpack 설정(`monaco-editor-webpack-plugin`)이 따라붙는데, `@monaco-editor/react`는 에디터 본체를 런타임에 로더로 받아오기 때문에 번들 설정을 건드릴 필요가 없다. Next.js에서 SSR 문제도 알아서 피해간다. 대신 "런타임에 어디서 받아오는가"라는 새로운 문제가 생기는데, 이건 [시리즈 마지막 글](/posts/monaco-self-hosting-cdn)에서 따로 다룬다.

---

## 기본 마운트와 초기화 타이밍

컴포넌트 골격은 이렇다.

```jsx
import Editor, { useMonaco } from '@monaco-editor/react';
import { getDefaultOption, initMonaco } from '@util/EditorFn';

export default function NewEditor({ sqlInfo }) {
  const monaco = useMonaco();

  useEffect(() => {
    if (monaco) {
      initMonaco(monaco, sqlInfo.id);
    }
  }, [monaco]);

  return (
    <Editor
      height='100%'
      defaultLanguage={sqlInfo.id}
      theme='custom'
      options={getDefaultOption(false)}
      onMount={handleEditorDidMount}
      onChange={handleOnChange}
    />
  );
}
```

여기서 처음 밟는 함정이 `useMonaco()`의 타이밍이다. 이 훅은 Monaco 본체 로드가 끝나기 전까지 `null`을 돌려준다. 그래서 언어 등록이나 테마 정의 같은 전역 초기화는 반드시 `useEffect`에서 `monaco`가 채워진 뒤에 해야 한다. 렌더 바디에서 바로 `monaco.languages.register(...)`를 부르면 첫 렌더에서 죽는다.

전역 초기화(`initMonaco`)와 인스턴스 접근(`onMount`)의 역할도 다르다. `initMonaco`는 언어·테마처럼 에디터 인스턴스와 무관한 전역 설정을 하고, `onMount`로 받는 `editor` 객체는 그 인스턴스에만 붙는 액션·이벤트(단축키, 커서 추적)를 등록한다. 이 구분을 흐리면 나중에 provider가 중복 등록될 수 있다.

---

## 탭마다 언어 ID를 따로 등록했다

이 프로젝트에서 제일 특이한 결정이다. 보통은 `sql`이라는 언어 하나를 등록하고 모든 에디터가 공유하는데, 우리는 에디터 탭의 고유 id(`sqlInfo.id`)를 그대로 Monaco 언어 ID로 등록했다.

```jsx
export function initMonaco(monaco, monacoId) {
  if (!monaco) return;

  // 이미 등록된 언어면 스킵: 언어 등록은 전역이라 중복 방지 필수
  const registered = monaco.languages.getLanguages()
    .filter((item) => item.id === monacoId);
  if (registered.length > 0) return;

  monaco.languages.register({ id: monacoId });
  monaco.languages.setMonarchTokensProvider(monacoId, language);
  // ... 자동완성, 테마 등록
}
```

왜 이렇게 했나. Monaco의 completion provider는 **언어 단위**로 붙는다. 탭 A는 MariaDB 커넥터, 탭 B는 Trino 커넥터에 붙어 있는데 둘 다 언어가 `sql`이면, 탭 A에서 등록한 테이블 자동완성이 탭 B에서도 뜬다. 탭마다 언어 ID를 분리하면 provider의 스코프가 자연스럽게 탭 단위로 잘린다. 자세한 건 [테이블 자동완성 글](/posts/monaco-table-autocomplete)에서 다룬다.

대가도 있다. 언어 등록에는 해제 API가 없어서 탭을 만들 때마다 언어가 전역에 쌓인다. 탭이 수십 개 수준인 툴이라 실측 문제는 없었지만, 탭이 무한히 생기는 서비스라면 이 설계는 다시 생각해야 한다. `getLanguages()`로 중복 등록만 막은 것도 그 타협의 흔적이다.

---

## 에디터 내용은 state가 아니라 ref

에디터 내용을 React state로 들고 있으면 타이핑 한 글자마다 리렌더가 돈다. Monaco는 자체적으로 모델(문서 버퍼)을 관리하니까, React가 값을 다시 내려줄 필요가 없다. 그래서 내용은 ref에만 담았다.

```jsx
const contents = useRef({ current: { sqlInfo: null } });

function handleOnChange(e) {
  contents.current.nowContents = e;
}
```

value를 매 렌더 내려주는 controlled 방식 대신, 초기값만 주고 이후에는 Monaco 모델이 진실의 원천(source of truth)이 되는 구조다. 실행 버튼이나 저장 로직은 `contents.current.nowContents`를 읽으면 된다. 이 결정은 나중에 [IndexedDB 자동 저장](/posts/editor-indexeddb-autosave)에서도 이득을 본다. interval 클로저가 stale한 state를 잡는 문제가 아예 없다.

---

## 옵션 30개를 걷어내며 배운 것

`getDefaultOption(isDisabled)`라는 함수로 모든 에디터 인스턴스의 옵션을 한 곳에서 관리했다. Monaco 옵션은 수백 개라 처음엔 문서를 뒤지며 하나씩 꺼봤는데, 기억할 만한 것만 추리면 이렇다.

| 옵션 | 값 | 왜 |
|---|---|---|
| `minimap.enabled` | false | SQL 쿼리에 미니맵은 과하다 |
| `fixedOverflowWidgets` | true | 모달 안 에디터에서 자동완성 위젯이 `overflow: hidden`에 잘리는 것 방지 |
| `readOnly` + `domReadOnly` | isDisabled | 읽기 전용 뷰어 재사용. domReadOnly까지 줘야 IME·접근성 동작이 맞다 |
| `scrollBeyondLastLine` | false | 마지막 줄 아래 빈 스크롤 제거 |
| `renderLineHighlight` | 'none' | 현재 줄 배경 강조 끔 (디자인 요구) |
| `matchBrackets` | 'never' | 괄호 쌍 하이라이트 끔 |
| `tabFocusMode` | true | Tab 키가 들여쓰기 대신 포커스 이동, 폼 속 에디터의 접근성 |

특히 `fixedOverflowWidgets`는 모달 안에 에디터를 넣는 순간 반드시 만나는 문제다. 자동완성 목록이 에디터 컨테이너 기준으로 그려져서 모달 경계에 잘리는데, 이 옵션이 위젯을 `document.body` 기준 fixed로 띄워준다.

`getDefaultOption(true)`로 부르면 읽기 전용이 되어서, 같은 세팅이 쿼리 이력 상세 모달, DDL 뷰어, 스케줄러 상세 같은 곳에 뷰어로 재사용된다. 에디터 관련 화면이 6곳이 넘는데 옵션 정의는 한 파일이다.

---

## 커스텀 테마

토큰 색상은 `defineTheme`으로 정의하고 이름을 `custom`으로 붙였다.

```jsx
monaco.editor.defineTheme('custom', {
  base: 'vs',
  inherit: true,
  rules: [
    { token: 'keyword.sql', foreground: '#0000ff', fontStyle: 'bold' },
    { token: 'operator.sql', foreground: '#0000ff', fontStyle: 'bold' },
    { token: 'comments.sql', foreground: '#eeeeee', fontStyle: 'bold' },
  ],
  colors: {
    'editor.foreground': '#000000',
    'editor.background': '#F7F7FB',
  },
});
monaco.editor.setTheme('custom');
```

토큰 이름 뒤에 붙는 `.sql`은 Monarch 언어 정의의 `tokenPostfix` 값이다. 이걸 몰라서 `keyword`로만 적고 "색이 왜 안 바뀌지"를 한참 겪었다. 테마는 언어와 달리 전역 하나라서, 마지막에 `setTheme`을 부른 쪽이 이긴다는 점도 기억해둘 만하다.

---

## 정리

- `@monaco-editor/react`는 번들 설정 없이 Monaco를 올려주지만, `useMonaco()`가 처음에 `null`이라는 타이밍 문제를 준다. 전역 초기화는 `useEffect`로.
- 전역 설정(언어·테마)과 인스턴스 설정(액션·이벤트)을 분리하는 게 이후 모든 기능 구현의 기반이 된다.
- 언어 ID를 탭 단위로 등록하는 설계는 provider 스코프 분리라는 이득과 언어가 쌓인다는 비용을 맞바꾼다.
- 에디터 내용은 state가 아니라 ref에 둔다. Monaco 모델을 진실의 원천으로 두면 리렌더도, stale closure도 없다.

다음 글은 이 위에 SQL 키워드를 등록하는 이야기다: [Monaco에 SQL 언어를 직접 정의했다](/posts/monaco-sql-keywords).
