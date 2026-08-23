---
title: "운영 중인 프로젝트의 Redux 구조를 점검해봤다"
date: "2026-05-16"
summary: "store 설정 파일이 두 개로 갈라져 있고, selector 위치가 사람마다 다르고, slice 확장자가 섞여 있었다. 실제 프로젝트의 Redux 구조를 진단하고 리팩터링 방향을 정리한 기록."
category: "Project"
tags:
  - Redux
  - Redux Toolkit
  - Refactoring
  - Code Review
  - Architecture
featured: true
---

# 운영 중인 프로젝트의 Redux 구조를 점검해봤다

지난 글([Redux Toolkit — 내가 정리한 표준 폴더 구조](/posts/react-nextjs/redux-toolkit-structure))에서 정리한 베이스라인이 있다. 이번에는 실제로 운영 중인 Next.js 프로젝트의 Redux 구조를 그 기준으로 점검한 기록이다.

결론부터 말하면, 표준에서 어긋난 항목이 네 개 있었다. 나중에 하나가 더 나와서 결국 다섯 개가 됐다. 그 중 하나는 잠깐 보고도 식은땀이 났던 항목이다 — **store 설정 파일이 두 개로 나뉘어 있어서, store 인스턴스가 두 개 만들어질 수 있는 구조였다.** 더 정확히는, ReduxProvider가 쓰는 store와 컴포넌트들이 타입을 끌어다 쓰는 store가 서로 다른 파일에서 정의되고 있었다.

“만들어질 수 있는”이라고 쓴 건, 실제로 두 개가 만들어지고 있는지를 나중에 따로 확인했기 때문이다. 그 결과는 글 끝의 메모에 정리했다. 먼저 각 문제를 하나씩 본다.

---

## 현재 구조 스냅샷

```
app/shared/store/
├─ index.tsx               ← configureStore #1 (ReduxProvider가 사용)
├─ RootReducer.tsx         ← configureStore #2 (RootState/AppDispatch 타입 export)
├─ modalSlice.tsx          ← .tsx
├─ sidebarSlice.tsx        ← .tsx
├─ configSlice.tsx         ← .tsx
├─ clusterInfoSlice.tsx    ← .tsx
├─ errorSlice.ts           ← .ts
├─ tableSlice.ts           ← .ts
├─ modalSelectors.ts       ← store 루트
└─ selector/
    └─ configSelector.ts   ← selector/ 서브폴더 (단수)
```

같은 폴더 안에서 슬라이스가 `.ts`와 `.tsx`로 갈리고, selector가 루트와 서브폴더에 흩어져 있다. 더 심각한 건 `index.tsx`와 `RootReducer.tsx`가 둘 다 `configureStore`를 호출하고 있다는 점이다.

---

## 문제 1 — store 설정 파일이 두 개

가장 큰 문제다. `index.tsx`와 `RootReducer.tsx` 두 파일이 **둘 다 store를 만들고 있다**.

### 어떻게 분리되어 있나

`ReduxProvider.tsx`는 `@store/index`에서 store를 가져온다.

```tsx
// app/shared/providers/ReduxProvider.tsx
import { persistor, store } from '@store/index';
```

반면 컴포넌트들과 typed hooks는 `@store/RootReducer`에서 타입을 가져온다.

```tsx
// app/shared/hooks/reduxHooks.tsx
import type { RootState, AppDispatch } from '@store/RootReducer';

// app/shared/components/admin-panel/admin-panel-layout.tsx
import { RootState } from '@store/RootReducer';

// app/docker/host/constants/columns.tsx
import { AppDispatch } from '@store/RootReducer';
```

두 파일이 거의 같은 코드를 가지고 있지만 **세부 설정이 다르다**.

| 항목 | `index.tsx` | `RootReducer.tsx` |
|---|---|---|
| persist `blacklist` | 없음 (모든 reducer가 persist) | `['modal', 'error', 'table']` |
| `serializableCheck` | redux-persist 액션만 제외 | `false` (전체 비활성화) |
| logger | dev 환경에서만 | **항상** 적용 |
| devTools | production 제외 | 기본값 (production에서도 켜짐) |
| HYDRATE 처리 | 없음 | next-redux-wrapper HYDRATE 처리 있음 |
| persistor export | 있음 | 있음 |

### 왜 위험한가

`ReduxProvider`가 실제로 마운트하는 store는 `index.tsx`의 것이다. 그래서 다음과 같은 어긋남이 발생한다.

**1) persist blacklist가 적용되지 않는다.**
실제 동작하는 store(`index.tsx`)에는 blacklist가 없다. 따라서 modal/error/table 상태가 전부 localStorage에 저장된다. 새로고침하면 이전 모달 상태나 에러 메시지가 그대로 떠 있을 수 있다는 뜻이다. 의도와 정확히 반대.

**2) HYDRATE 액션이 처리되지 않는다.**
SSR에서 서버 상태를 클라이언트로 넘기는 HYDRATE 로직은 `RootReducer.tsx`에만 있다. 하지만 실제 store는 그 reducer를 안 쓰니까, next-redux-wrapper가 동작하지 않는다.

**3) logger가 production에서도 켜져 있다 — 그런데 안 켜져 있다.**
`RootReducer.tsx`는 logger를 항상 적용하지만, 실제 store는 dev에서만 logger를 켠다. 두 파일을 읽은 사람은 production에서도 로그가 찍힐 거라 오해할 수 있다.

**4) 타입과 실제가 어긋난다.**
`RootState`는 `RootReducer.tsx`의 combineReducers에서 추론되고, 실제 store는 `index.tsx`의 reducer에서 동작한다. 두 파일의 reducer 키 구성이 우연히 같으니까 지금은 문제가 없을 뿐, 한쪽만 reducer를 추가하면 그 순간 컴파일은 통과되는데 런타임에선 `undefined`가 된다.

### 어떻게 합치는가

`RootReducer.tsx`를 삭제하고 `index.ts`로 통합한다. 통합 시 결정해야 할 사항은:

1. **HYDRATE 처리는 살리지 않는다.** 처음엔 “App Router면 아마 필요 없을 것”이라고 추측만 하고 넘어갔는데, 확인해보니 결정할 것도 없는 문제였다. 바로 아래에 따로 정리한다.
2. **persist blacklist는 `RootReducer.tsx` 쪽이 맞다.** modal/error/table은 persist 대상이 아니다.
3. **serializableCheck는 `index.tsx` 쪽이 맞다.** redux-persist 액션만 제외하고 나머지는 검사한다. 전체 `false`는 너무 느슨하다.
4. **logger/devTools는 dev only.** production에 logger가 들어가면 모든 액션마다 console.log가 호출돼 성능에 영향이 있다.

통합 후 typed hooks와 컴포넌트들의 import 경로를 `@store/RootReducer` → `@store/index`로 일괄 변경한다. tsconfig path alias가 잡혀 있으니 codemod 없이 grep + sed로 충분히 끝난다.

### HYDRATE는 살릴 필요가 없다

“살릴 것인가”를 고민하기 전에 확인부터 했어야 했다. 세 줄이면 끝나는 확인이었다.

```bash
grep -rn "next-redux-wrapper" src/
ls src/pages
grep -rln "getServerSideProps\|getStaticProps" src/
```

결과는 이랬다.

- `next-redux-wrapper`를 import하는 파일은 **store 설정 두 개뿐**이다. `createWrapper`로 만든 `wrapper`를 실제로 소비하는 코드는 한 곳도 없다.
- `src/pages`가 없다. App Router만 쓴다.
- `getServerSideProps`/`getStaticProps`도 없다.

**HYDRATE 액션이 발화할 경로 자체가 없다.** next-redux-wrapper는 설치만 되어 있고 아무 일도 하지 않는 의존성이다. 그러니 살릴지 말지를 결정할 게 아니라 `package.json`에서 지우면 된다.

같은 방식으로 `index.tsx`의 다른 export도 훑어봤는데, `getDispatch`와 `AppThunk`도 프로젝트 어디에서도 쓰이지 않는다. `AppThunk`가 안 쓰인다는 건 thunk를 하나도 쓰지 않는다는 뜻이기도 하다.

---

## 문제 2 — selector 위치가 일관되지 않음

selector가 두 가지 다른 위치에 있다.

```
app/shared/store/
├─ modalSelectors.ts          ← 루트에, 파일명은 복수
└─ selector/
    └─ configSelector.ts      ← 서브폴더(단수)에, 파일명은 단수
```

같은 종류인데 폴더가 다르고, 파일명도 한쪽은 `Selectors`(복수), 한쪽은 `Selector`(단수)다. 사람이 늘면 다음 selector가 어디로 갈지 매번 의사결정이 필요해진다.

내부 코드는 둘 다 같은 패턴을 따른다 — selector를 객체로 묶고, `(state: RootState) => state.xxx.yyy` 형태로 정의한다. 구현이 같으니까 합치는 데 큰 작업은 없다.

### 정리 방향

폴더 하나로 통합한다. 이름은 `selectors/`(복수). 파일명도 `xxxSelectors.ts`(복수)로 통일.

```
app/shared/store/selectors/
├─ modalSelectors.ts
└─ configSelectors.ts
```

`configSelector.ts` → `configSelectors.ts`로 파일명을 바꾸고, 내부 export 이름은 이미 `configSelectors`(복수)니까 그대로 두면 된다.

이 작업의 본질은 “하나의 컨벤션”을 정하는 것이다. 어디다 두든 같은 곳에 두면 된다. selector를 새로 추가할 때 사람마다 다른 위치에 놓는 게 가장 안 좋다.

---

## 문제 3 — 파일 확장자(.ts / .tsx) 혼재

```
modalSlice.tsx          ← JSX 없음
sidebarSlice.tsx        ← JSX 없음
configSlice.tsx         ← JSX 없음
clusterInfoSlice.tsx    ← JSX 없음
errorSlice.ts           ← OK
tableSlice.ts           ← OK
```

`.tsx` 4개, `.ts` 2개. slice 안에는 JSX가 없다. 그런데도 `.tsx`로 만들어졌다.

### 왜 문제인가

1. **빌드 영향은 거의 없다.** TypeScript 컴파일러나 SWC는 `.tsx` 안에 JSX가 없어도 잘 처리한다.
2. **하지만 컨벤션 시그널이 깨진다.** 누군가는 “이 폴더는 `.tsx`로 쓰는 거구나” 하고 새 파일도 `.tsx`로 만든다. 누군가는 `.ts`로 만든다. 결국 사람마다 다른 확장자를 쓰게 된다.
3. **IDE 자동 import가 헷갈린다.** 같은 이름의 `.ts`/`.tsx` 파일이 공존하면 어느 한쪽이 우선되어 import되는데, 그 우선순위가 도구마다 다르다.

### 정리

slice는 전부 `.ts`로. JSX를 쓸 일이 생기면 그건 slice가 아니라 컴포넌트로 분리되어야 한다.

```
modalSlice.tsx → modalSlice.ts
sidebarSlice.tsx → sidebarSlice.ts
configSlice.tsx → configSlice.ts
clusterInfoSlice.tsx → clusterInfoSlice.ts
```

`git mv`로 파일명을 바꾸고, import 구문은 확장자 없이 쓰고 있으니 컴포넌트 코드는 손댈 게 없다.

---

## 문제 4 — createStateHook 사용 기준이 없다

이건 “고쳐야 할 문제”라기보다 “쓰는 방식을 명확히 정해야 할 패턴”이다.

이 프로젝트는 selector 객체를 받아 그 안의 selector를 한꺼번에 구독하는 hook을 만들어 쓴다.

```tsx
const { isOpen, modalType, btnText } = useModalState();
```

구현과 장단점은 [표준 구조 글](/posts/react-nextjs/redux-toolkit-structure)의 createStateHook 절에 정리해뒀으니 여기서 반복하지 않는다. 이 점검에 필요한 요점 하나만 옮기면, **selectors 객체에 정의된 필드를 전부 구독한다**는 특성이 있다는 것이다.

그래서 점검에서 걸린 건 패턴 자체가 아니라 **어디까지 써도 되는지에 대한 합의가 없다**는 점이었다. 같은 hook을 모달 컨트롤러에서도 쓰고 테이블 row에서도 쓰면, 후자에서는 쓰지도 않는 필드가 바뀔 때마다 리렌더가 쌓인다.

### 어떻게 쓰기로 정했나

`createStateHook`은 **편의 hook**으로 두고, 사용 기준을 이렇게 나누기로 했다.

- **일반 사용**: `useModalState`, `useConfigState` 같은 편의 hook. selectors 전체를 구독해도 리렌더 비용이 크지 않은 컨테이너성 컴포넌트(모달 컨트롤러, 사이드바 등).
- **성능 민감 컴포넌트**: 테이블, 차트, 리스트 row 같은 곳은 `useAppSelector(xxxSelectors.특정필드)`를 직접 호출.

이 기준을 `standards/frontend/redux.md` 같은 문서에 명시하고, 코드 리뷰에서 점검 항목으로 둔다.

---

## 문제 5 — PURGE 핸들러는 있는데 purge()를 부르는 곳이 없다

이건 점검 당시엔 못 보고, 나중에 slice들을 다시 훑다가 발견했다. 시작은 사소한 비대칭이었다.

| slice | PURGE 핸들러 |
|---|---|
| modal | 있음 |
| sidebar | 있음 |
| clusterInfo | 있음 |
| error | 없음 |
| table | 없음 |
| config | 없음 |

절반만 있다. 그런데 진짜 문제는 그 다음이었다.

```bash
grep -rn "purge()" src/
```

결과가 비어 있다. **`persistor.purge()`를 호출하는 코드가 프로젝트에 한 곳도 없다.**

즉 PURGE 액션은 한 번도 발화한 적이 없다. modal·sidebar·clusterInfo의 `extraReducers`에 있는 PURGE 핸들러는 지금까지 단 한 번도 실행되지 않았다.

### 체크리스트가 절반짜리였다

[표준 구조 글](/posts/react-nextjs/redux-toolkit-structure)에서 내가 넣은 항목은 이거였다.

> PURGE를 받아야 하는 slice(모든 일시상태 slice)가 `extraReducers`에 PURGE 핸들러를 가지는가

받는 쪽만 물었다. **보내는 쪽이 있는지는 묻지 않았다.** 핸들러가 아무리 잘 붙어 있어도 발화시키는 코드가 없으면 그것도 실행되지 않는 코드다. 문제 1에서 본 것과 같은 종류의 문제가 다른 얼굴로 하나 더 있었던 셈이다.

체크리스트에 한 줄이 더 필요했다 — “`persistor.purge()`를 호출하는 곳이 실제로 존재하는가”.

PURGE를 보내는 쪽과 받는 쪽을 어떻게 짝지어야 하는지는 [redux-persist 글](/posts/react-nextjs/redux-persist-scope-and-migration)에 따로 정리했다.

### 어느 쪽으로 정리할 것인가

먼저 답해야 할 질문은 “이 앱에 로그아웃이 있는가”다.

- **로그아웃 플로우가 있다면** — 거기서 `persistor.purge()`를 호출하고, error·table·config에도 핸들러를 채운다. 계정이 바뀌었는데 이전 사용자의 config나 clusterInfo가 남는 상황을 막을 수 있다.
- **로그아웃이 없거나 다른 방식으로 상태를 비운다면** — 핸들러 세 개를 지운다. 실행되지 않는 코드를 남겨두면 다음 사람이 “PURGE가 처리되고 있구나”라고 잘못 읽는다.

어느 쪽이든 **절반만 있는 지금 상태가 가장 나쁘다.** 다만 나는 아직 이 앱의 로그아웃 흐름을 확인하지 못했다. 그래서 이 항목만은 결론 없이 조사 과제로 남겨둔다.

---

## 정리 — 리팩터링 순서

리팩터링 PR을 쪼개는 순서다. 한 번에 다 바꾸면 리뷰가 안 된다.

처음엔 “안전한 것부터”를 기준으로 확장자 통일을 1번에 뒀다. 점검을 마치고 보니 그 기준이 틀렸다. **이 목록에서 사용자에게 실제로 닿는 버그는 하나뿐인데, 그게 3번 안에 묻혀 있었다.** 순서를 다시 잡았다.

0. **persist blacklist 추가 — 유일한 실사용 버그**
   `index.tsx`의 persistConfig에 `blacklist: ['modal', 'error', 'table']` 한 줄. 지금 modal·error·table이 localStorage에 저장되고 있는 걸 멈춘다. 나머지가 구조 정리인 것과 달리 이건 버그 수정이라, 단독 PR로 먼저 보낸다.
   - 검증: 새로고침 후 `Object.keys(JSON.parse(localStorage.getItem('persist:root')))`에 modal·error·table이 없어야 한다
   - 기존 사용자 localStorage에 남아 있던 값은 rehydrate 때 무시되고 다음 저장 시점에 빠진다

1. **`RootReducer.tsx` 삭제 + next-redux-wrapper 제거**
   원래 이걸 “가장 큰 변경”으로 3번에 뒀는데 등급을 낮췄다. HYDRATE를 보존할 필요가 없고(문제 1), 이 파일은 애초에 번들에 들어가지도 않는다(아래 메모). 삭제가 런타임상 무동작이다.
   - `@store/RootReducer` import 14곳을 `@store/index`로 바꾸면서 **전부 `import type`으로** 고친다. 지금 14곳 중 `import type`은 한 곳뿐이고, 그게 아래 메모에서 말하는 취약점의 원인이다
   - `index.tsx`에서 `createWrapper`/`wrapper` 제거, `package.json`에서 `next-redux-wrapper` 제거
   - 쓰이지 않는 export(`getDispatch`, `AppThunk`)도 같이 정리

2. **확장자 통일** (`.tsx` → `.ts`)
   `git mv`만 하면 끝. import 경로에 확장자 없으니 코드 변경 없음.

3. **selector 폴더 통합**
   `modalSelectors.ts`를 `selectors/` 안으로 이동, `configSelector.ts`를 `configSelectors.ts`로 rename. import 경로 일괄 변경.

4. **PURGE 정합성 정리** (문제 5)
   로그아웃 흐름을 먼저 확인하고, 채우거나 지운다. 조사가 선행되어야 하므로 순서를 뒤로 뒀다.

5. **createStateHook 사용 기준 문서화**
   `standards/frontend/redux.md`에 “편의 hook vs 단일 selector” 기준 명시. 코드 리뷰에서 사용.

회귀 검증은 수동 체크리스트만으로는 부족하다. 최소한 타입체크 에러 수를 게이트로 잡고(변경 전후가 같아야 한다), 0번은 위의 localStorage 확인으로 못 박는다.

---

## 메모 — “죽은 코드”가 정말 죽어 있나

글을 정리하고 나서 한 가지가 계속 걸렸다. `RootReducer.tsx`는 store만 만드는 게 아니라 모듈 스코프에서 `persistStore()`까지 호출한다.

```typescript
export const store = makeStore();
export const persistor = persistStore(store);
```

그런데 두 파일의 persistConfig는 **똑같이 `key: 'root'`** 를 쓴다. 그렇다면 이 모듈이 로드되는 순간 두 번째 persistor가 만들어지고, 같은 localStorage 항목에 두 개가 달라붙는 것 아닌가? 그렇다면 이건 “죽은 코드”가 아니라 살아 있는 사고다.

확인해봤다. 결론은 죽어 있는 게 맞았다. 그런데 그 이유가 처음 생각한 것보다 훨씬 불안한 종류였다.

### 왜 평가되지 않는가

`@store/RootReducer`를 import하는 곳은 14군데인데, 전부 `RootState`나 `AppDispatch`만 가져가고 그것도 타입 위치로만 쓴다. 값으로 쓰는 곳은 하나도 없다. 그래서 SWC가 타입을 걷어낸 뒤 “남는 바인딩이 없다”고 판단하고 import 구문 자체를 지운다. 모듈이 평가되지 않으니 두 번째 store도, 두 번째 persistor도 생기지 않는다.

추측으로 끝내지 않고 빌드 산출물로 확인했다. 번들 분석기가 남긴 webpack 모듈 그래프를 보면 이렇다.

| 모듈 | 그래프 등장 |
|---|---|
| `store/index.tsx` | 8회 |
| 슬라이스 6개 | 각 4회 |
| `modalSelectors.ts` | 1회 |
| **`RootReducer`** | **0회** |

문자열 지문도 같은 얘기를 한다. `RootReducer.tsx`에만 있는 `blacklist: ['modal', 'error', 'table']`은 번들에 없고, `index.tsx`의 `ignoredActions`는 있다. 번들에서 잡히는 `blacklist`는 전부 redux-persist 라이브러리 자체 코드(`a.blacklist || null`)였다.

가장 깔끔한 증거는 `modalSelectors.ts`다. 이 파일은 `import type`이 아니라 평범한 `import { RootState } from '@store/RootReducer'`를 쓴다. 그런데 **자기 자신은 번들에 들어갔고, RootReducer는 안 들어갔다.** import elision이 이 프로젝트에서 실제로 동작한다는 직접 증거다.

한 가지 단서를 붙여둔다. 내가 열어본 번들은 이 점검보다 **앞선 시점의 빌드**다. 그 뒤로 기능 작업이 이어지면서 `@store/RootReducer`를 import하는 파일도 더 늘었다. 그러니 저 모듈 그래프는 “그때 코드에서 elision이 실제로 동작했다”는 증거지, 오늘자 번들을 그대로 보여주는 건 아니다.

오늘 기준 결론은 번들이 아니라 **현재 소스의 import 14곳을 전수로 확인해서** 세운 것이다(값 위치로 쓰는 곳 0건). elision이 되느냐는 오직 그 한 가지에 달려 있고, 번들은 이 툴체인에서 그 메커니즘이 실제로 작동한다는 보강 증거로 읽는 게 맞다.

### 그런데 아무도 그렇게 설계하지 않았다

문제는 여기다. 14군데 중 `import type`을 명시한 건 `reduxHooks.tsx` 한 곳뿐이고, 나머지 13곳은 전부 평범한 `import`다.

지금 안 터지는 건 “SWC가 사용처를 분석해보니 타입 위치뿐이더라”라는 컴파일러 동작 덕분이지, 누가 그렇게 하기로 정해서가 아니다. 그래서 이 안전은 **설정 한 줄 거리**다.

- 누가 TypeScript 현대화한다고 `verbatimModuleSyntax: true`를 켜면 13곳이 전부 진짜 런타임 import가 된다.
- 13개 파일 중 하나에서 `RootState`를 값 위치로 쓰기만 해도, 그 파일 하나가 RootReducer를 통째로 끌고 들어온다.

둘 중 무엇이든 일어나면 두 번째 `configureStore`와 두 번째 `persistStore`가 같은 `'root'` 키에 붙는다. 그리고 그 PR의 diff에는 tsconfig 한 줄, 혹은 import 한 줄만 찍혀 있을 것이다. 리뷰에서 잡을 수 있는 모양이 아니다.

죽은 코드가 위험한 이유를 나는 “읽는 사람이 어긋난 가정을 만들어서”라고만 생각했다. 하나 더 있었다. **부활 조건이 아무도 관리하지 않는 우연에 걸려 있다.** 지우는 게 답인 이유가 하나 더 늘었다.

### 그리고 컨벤션은 하나만 정해도 충분하다

selector 폴더가 두 군데로 갈린 건 “어디다 둘지” 합의가 없어서다. 어디든 좋다. 한 곳에만 두면 된다.

다음에 새 프로젝트를 시작할 때, 위 [표준 구조 글](/posts/react-nextjs/redux-toolkit-structure)의 체크리스트를 그대로 들고 가서 첫 PR에 적용할 생각이다.

---

## 덧붙임 — 이후 상황

글을 쓴 뒤 store 폴더가 `app/store/` 에서 `app/shared/store/` 로 옮겨졌다. 위 경로는 옮긴 기준으로 갱신했다. 다만 **이동은 폴더 위치만 바뀐 것이고, 위에 적은 다섯 가지는 아직 그대로다** — `RootReducer.tsx`도, `.tsx` 슬라이스도, `selector/`(단수) 폴더도 남아 있다.

그래서 문제 1의 실제 영향도 여전히 살아 있다. 동작하는 store인 `index.tsx`에는 persist `blacklist`가 없고, modal·error·table은 지금도 localStorage에 저장되고 있다. 이 점검에서 나온 것 중 사용자에게 직접 닿는 유일한 버그이고, 리팩터링 순서 1·2번(확장자·폴더)보다 이쪽이 먼저일 이유이기도 하다.
