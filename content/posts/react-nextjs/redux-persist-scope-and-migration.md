---
title: "redux-persist: 저장 범위, 스키마 마이그레이션, 그리고 purge"
date: "2026-08-23"
summary: "붙이는 데는 5분이면 되지만 문제는 나중에 온다. 무엇을 저장할지(blacklist vs whitelist), 스키마가 바뀌면 version과 migrate를 어떻게 쓸지, 로그아웃 때 purge와 PURGE 핸들러를 어떻게 짝지을지 v6 소스를 뜯어가며 정리했다."
category: "React / Next.js"
tags:
  - Redux
  - redux-persist
  - Redux Toolkit
  - State Management
  - Migration
featured: false
---

# redux-persist: 저장 범위, 스키마 마이그레이션, 그리고 purge

redux-persist는 붙이는 데 5분이면 된다. `persistReducer`로 감싸고 `PersistGate`를 두르면 끝이다. 그래서 대충 붙여두고 넘어가기 쉽다.

문제는 나중에 온다. 저장되면 안 되는 게 저장되고 있을 수도 있고, slice 구조를 바꿨는데 **기존 사용자에게만** 깨질 수도 있다. 둘 다 개발자 로컬에서는 잘 재현되지 않는다는 공통점이 있다.

이 글은 그 두 가지를 다룬다. 무엇을 저장할지 정하는 법, 그리고 저장된 모양이 바뀌었을 때 처리하는 법이다. 폴더 구조나 store 설정 전반은 [Redux Toolkit 표준 폴더 구조](/posts/redux-toolkit-structure)에 따로 정리해뒀다.

참고: [redux-persist](https://github.com/rt2zz/redux-persist) (아래 동작 설명은 v6.0.0 기준으로 소스를 확인했다)

---

## 출발점: persistConfig

이 글에서 계속 참조할 기준 설정이다.

```typescript
const persistConfig = {
  key: 'root',
  version: 1,
  storage,
  blacklist: ['modal', 'error', 'table'], // UI 일시상태는 persist 제외
};

const persistedReducer = persistReducer(persistConfig, rootReducer);
```

`key: 'root'`는 localStorage에 `persist:root`라는 항목으로 저장된다는 뜻이다. 브라우저 콘솔에서 실제로 뭐가 들어가 있는지 확인할 수 있다.

```typescript
Object.keys(JSON.parse(localStorage.getItem('persist:root')));
```

이 한 줄은 습관처럼 확인하는 게 좋다. 아래에서 다룰 문제는 대부분 이걸 한 번도 열어 보지 않아서 생긴다.

---

## 배선 세 곳: persistReducer, PersistGate, serializableCheck

붙일 때 손대는 곳은 세 군데다. 하나라도 빠지면 조용히 이상해진다.

**1) reducer를 감싼다.**

```typescript
const persistedReducer = persistReducer(persistConfig, rootReducer);

export const store = configureStore({ reducer: persistedReducer /* ... */ });
export const persistor = persistStore(store);
```

**2) 복원이 끝날 때까지 렌더를 막는다.**

복원 전에 컴포넌트가 렌더되면 한 프레임 동안 `initialState`가 보인다. 사이드바가 열린 채로 저장돼 있는데, 닫힌 상태로 깜빡였다가 열리는 식이다. `PersistGate`가 그 사이를 막는다.

```tsx
<Provider store={store}>
  <PersistGate persistor={persistor} loading={null}>
    {children}
  </PersistGate>
</Provider>
```

내부 동작은 `bootstrapped ? children : loading` 한 줄로 요약된다. 복원이 끝나면 `bootstrapped`가 true가 되고 children이 렌더된다. `loading`에 스피너를 넣어도 되고, `null`이면 그동안 아무것도 그리지 않는다.

children을 함수로 넘기면 그 상태를 직접 받을 수도 있다.

```tsx
<PersistGate persistor={persistor}>
  {(bootstrapped) => (bootstrapped ? children : <Spinner />)}
</PersistGate>
```

다만 함수 children과 `loading`을 **같이 주면 안 된다.** redux-persist가 콘솔에 경고를 찍고 `loading`을 무시한다.

**Next.js에서는 주의할 게 하나 더 있다.** 서버에는 localStorage가 없으니 서버 렌더 결과는 언제나 복원 전 상태다. 클라이언트에서 복원된 값으로 다시 그리면 둘이 어긋나 hydration mismatch가 날 수 있다. `PersistGate`는 `'use client'` 컴포넌트 안에 두고, persist된 값에 의존하는 UI는 서버에서 렌더하지 않는 편이 안전하다.

**3) serializableCheck에서 redux-persist 액션을 뺀다.**

RTK 기본 미들웨어는 직렬화할 수 없는 값이 액션에 들어오면 경고한다. 그런데 redux-persist가 dispatch하는 액션들은 콜백 함수를 실어 나른다. 예를 들어 `purge()`는 `{ type: PURGE, result: (r) => ... }` 형태로 나간다. 그래서 그대로 두면 매번 경고가 뜬다.

```typescript
middleware: (getDefaultMiddleware) =>
  getDefaultMiddleware({
    serializableCheck: {
      ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
    },
  }),
```

`serializableCheck: false`로 통째로 꺼버리는 코드를 자주 본다. 그러면 진짜로 직렬화하지 못하는 값(함수, `ReactNode`, `Date`)이 state에 들어가도 잡지 못한다. 위 여섯 액션만 골라서 빼는 게 맞다.

---

## 어디에 저장되나: storage 엔진과 한계

`storage`는 어디에 쓸지 정하는 어댑터다. 기본으로 두 개가 딸려 온다.

```typescript
import storage from 'redux-persist/lib/storage';                  // localStorage
import sessionStorage from 'redux-persist/lib/storage/session';   // sessionStorage
```

둘 다 내부적으로는 같은 `createWebStorage`에 `'local'`과 `'session'`만 다르게 넘긴 것이다. 차이는 수명뿐이다. localStorage는 탭을 닫아도 남고, sessionStorage는 탭 단위로 사라진다.

따라오는 제약이 몇 가지 있다.

- **문자열만 저장된다.** state는 `JSON.stringify`를 거친다. `Date`, `Map`, `Set`, 클래스 인스턴스는 그대로 돌아오지 않는다. `Date`를 넣으면 문자열이 되어 돌아온다.
- **용량이 도메인당 5MB 안팎이다.** 테이블 데이터나 목록 응답을 통째로 넣으면 금방 찬다. 넘치면 `QuotaExceededError`가 난다.
- **동기 API다.** 저장할 때마다 메인 스레드가 잠깐 멈춘다. state가 크고 액션이 잦으면 체감된다. `throttle` 옵션으로 쓰기 빈도를 늦출 수 있다.

용량이나 구조가 문제라면 IndexedDB 어댑터(`localforage`)로 갈아끼울 수 있다. `getItem`/`setItem`/`removeItem`이 Promise를 반환하기만 하면 `storage` 자리에 들어갈 수 있다.

**그리고 저장하면 안 되는 것이 있다.** 액세스 토큰, 리프레시 토큰, 개인정보는 localStorage에 두지 않는다. XSS가 한 번이라도 터지면 전부 읽힌다. 인증 토큰은 `httpOnly` 쿠키에 두는 게 맞다. 굳이 Redux에 들고 있어야 한다면 그 slice만큼은 persist 대상에서 빼야 한다.

---

## persist 범위를 정하는 법

`blacklist`는 “이 키는 저장하지 마라”는 목록이다. 정확히는 양방향에 걸린다. 저장할 때 그 키를 빼고 쓰고, 복원할 때도 건너뛴다. 그래서 blacklist에 든 slice는 새로고침 후 **항상 `initialState`로 시작한다.**

정반대 옵션도 있다.

```typescript
// 이것만 빼고 다 저장 (기본값 = 저장됨)
const persistConfig = { key: 'root', storage, blacklist: ['modal', 'error', 'table'] };

// 이것만 저장 (기본값 = 저장 안 됨)
const persistConfig = { key: 'root', storage, whitelist: ['sidebar', 'config', 'clusterInfo'] };
```

위 설정에서는 두 방식의 결과가 같다. 하지만 **slice가 하나 늘어나는 순간 달라진다.**

- blacklist에서는 새 slice가 **자동으로 저장 대상**이 된다. 뺄지 말지 판단하는 걸 깜빡하면 그냥 저장된다.
- whitelist에서는 새 slice가 **자동으로 제외**된다. 저장이 필요하면 명시해야 한다.

즉 깜빡했을 때 어느 쪽으로 기우는지가 다르다. localStorage에 뭐가 들어 있는지 아무도 모르는 상태로 흘러가는 건 언제나 blacklist 쪽이다. 나는 slice가 예닐곱 개인 지금은 blacklist를 쓴다. 하지만 열 개를 넘어가면 whitelist로 뒤집는 게 맞다고 본다.

---

## blacklist는 최상위 키만 거른다

실무에서 가장 자주 걸리는 제약이다.

```typescript
blacklist: ['modal'],          // ✅ modal slice 전체 제외
blacklist: ['modal.payload'],  // ❌ 이렇게는 동작하지 않는다
```

persistConfig의 blacklist는 자기가 감싼 reducer의 **최상위 키**만 본다. slice 안의 특정 필드만 빼려면 그 slice에 persistReducer를 한 겹 더 두른다.

```typescript
const modalPersistConfig = {
  key: 'modal',
  storage,
  blacklist: ['payload'], // modal 안에서 payload만 제외
};

const rootReducer = combineReducers({
  modal: persistReducer(modalPersistConfig, modalSlice.reducer),
  sidebar,
  // ...
});
```

저장하기 전에 값을 가공해야 한다면(만료 시각을 붙이거나, 민감한 필드를 지우고 저장하는 등) `transforms`를 쓴다. 다만 중첩 persist든 transform이든 설정이 두 군데로 늘어난다. 웬만하면 **slice를 쪼개서 최상위에서 해결하는 쪽**을 먼저 검토하는 게 낫다.

---

## 이미 저장된 값은 어떻게 되나

운영 중에 blacklist를 추가하는 일은 실제로 자주 있다. 그때 기존 사용자의 localStorage에는 이미 그 키가 들어 있다.

이건 걱정할 게 없다. 복원할 때 blacklist에 든 키는 건너뛰니까 **남아 있는 값은 무시된다.** 그리고 다음에 저장할 때 새로 쓰이는 blob에서 빠진다. 별도 마이그레이션이 필요 없다.

다만 slice의 **구조 자체가 바뀐 경우**는 얘기가 다르다. 저장된 모양과 지금 `initialState`의 모양이 어긋나면 복원 후 깨진다. 그때는 `version`을 올리고 `migrate`로 처리해야 한다. 위 예시에 `version: 1`만 있고 `migrate`가 없는 건 필요 없어서가 아니다. 아직 스키마를 바꾼 적이 없어서다.

---

## 스키마가 바뀌면: version과 migrate

`version`은 저장된 blob 안의 `_persist.version`과 비교된다. 두 값이 다르면 `migrate`가 호출된다.

함정은 `migrate`를 넘기지 않았을 때 생긴다. redux-persist의 기본값은 이렇게 생겼다.

```typescript
const migrate = config.migrate || ((s, v) => Promise.resolve(s));
```

**들어온 상태를 그대로 돌려준다.** 즉 `version`만 2로 올리고 `migrate`를 주지 않으면 아무 일도 일어나지 않는다. 옛날 모양의 상태가 그대로 복원된다. 에러도, 경고도 없다.

여기에 한 가지가 더 겹친다. 기본 stateReconciler인 `autoMergeLevel1`은 저장된 최상위 키를 **통째로 교체한다.** 소스 주석의 표현을 그대로 옮기면 “hard set the new value”다.

```typescript
newState[key] = inboundState[key];
```

슬라이스 단위로 갈아끼운다는 뜻이다. 그래서 slice의 `initialState`에 필드를 하나 추가해도, **이미 저장된 사용자에게는 그 필드가 없는 채로 복원된다.** 새 코드는 값이 있다고 가정하고 읽으니 `undefined`가 흘러다닌다. 신규 사용자에게는 멀쩡하고 기존 사용자에게만 깨지니, 개발자 로컬에서는 재현조차 안 된다. localStorage를 비우고 테스트하기 때문이다.

---

## createMigrate 쓰기

```typescript
import { createMigrate } from 'redux-persist';

const migrations = {
  1: (state) => ({
    ...state,
    sidebar: { ...state.sidebar, isPinned: false }, // 새 필드에 기본값 주입
  }),
  2: (state) => {
    const { clusterInfo, ...rest } = state;
    return { ...rest, cluster: clusterInfo }; // 키 이름 변경
  },
};

const persistConfig = {
  key: 'root',
  version: 2,
  storage,
  blacklist: ['modal', 'error', 'table'],
  migrate: createMigrate(migrations, { debug: process.env.NODE_ENV !== 'production' }),
};
```

동작 규칙은 이렇다.

- 키는 **도착 버전**이다. `2: ...`는 “1에서 2로 올릴 때 실행”이라는 뜻이다.
- 저장본 버전보다 크고 현재 버전 이하인 마이그레이션이 **오름차순으로 전부** 실행된다. 0에서 2로 건너뛰어도 1과 2가 차례로 돈다.
- 저장본에 `_persist.version`이 없으면 **-1**로 취급한다. 그래서 첫 마이그레이션부터 모두 돈다.
- 저장본이 현재 버전보다 **높으면** 마이그레이션하지 않는다. “downgrading version is not supported”를 콘솔에 찍고 그대로 통과시킨다. 배포를 롤백했을 때 이 상황이 생긴다.
- 저장된 게 아예 없으면 건너뛴다. 신규 사용자인 경우다.

persist 대상 slice에서 필드 이름이 바뀌거나, 필드가 사라지거나, 타입이 바뀌었다면 **version을 올려야 한다.** 새 필드를 코드가 “항상 있다”고 가정할 때도 마찬가지다. 반대로 blacklist에 든 slice는 애초에 저장되지 않으니, 아무리 바꿔도 version과 무관하다.

---

## 지우기: purge, flush, pause

`persistStore()`가 돌려주는 persistor에는 메서드가 넷 있다.

| 메서드 | 하는 일 |
|---|---|
| `purge()` | 저장된 값을 지운다. `PURGE` 액션이 모든 reducer에 전달된다 |
| `flush()` | 대기 중인 쓰기를 즉시 반영한다 |
| `pause()` | 저장을 멈춘다 |
| `persist()` | 멈춘 저장을 다시 시작한다 |

가장 많이 쓰는 건 로그아웃할 때 부르는 `purge()`다.

```typescript
const handleLogout = async () => {
  await persistor.purge();
  router.replace('/login');
};
```

여기에 slice 쪽이 짝을 맞춰야 한다. `purge()`는 저장소를 비우지만, **메모리에 있는 store 상태까지 알아서 되돌려주지는 않는다.** PURGE 액션을 받아 `initialState`로 복귀시키는 건 각 slice의 몫이다.

```typescript
extraReducers: (builder) => {
  builder.addCase(PURGE, () => initialState);
},
```

**여기서 자주 어긋난다.** slice에 PURGE 핸들러는 성실히 달아놓았는데, 정작 `persistor.purge()`를 부르는 코드는 어디에도 없는 프로젝트를 봤다. 받는 쪽만 있고 보내는 쪽이 없으면 그 핸들러는 한 번도 실행되지 않는다. 잘 갖춰진 것처럼 보이는 죽은 코드다. 반대로 `purge()`만 부르고 핸들러가 없으면, 저장소는 비었는데 화면에는 이전 사용자의 값이 그대로 남는다.

둘은 항상 같이 확인해야 한다.

```bash
grep -rn "purge()" src/          # 보내는 쪽
grep -rn "addCase(PURGE" src/    # 받는 쪽
```

---

## 체크리스트

- [ ] `persist:root`를 실제로 열어봤고, 들어 있는 키가 의도한 것과 일치하는가
- [ ] persist 대상이 `blacklist` 또는 `whitelist`로 **명시**되어 있는가 (둘 다 없으면 전부 저장된다)
- [ ] slice가 늘어날 때 자동으로 저장되는 쪽(blacklist)인지, 제외되는 쪽(whitelist)인지 알고 선택했는가
- [ ] 중첩 필드를 제외하려다 `'slice.field'` 문법을 쓴 곳이 없는가 (동작하지 않는다)
- [ ] persist 대상 slice의 구조를 바꿨다면 `version`을 올리고 `migrate`를 함께 넣었는가
- [ ] `version`만 올리고 `migrate`가 없는 상태로 배포한 적이 없는가 (조용히 통과한다)
- [ ] `PersistGate`가 클라이언트 컴포넌트 안에 있고, persist 값에 의존하는 UI를 서버에서 렌더하지 않는가
- [ ] `serializableCheck`를 통째로 끄지 않고 redux-persist 액션 여섯 개만 제외했는가
- [ ] 토큰이나 개인정보가 persist 대상에 섞여 있지 않은가
- [ ] `persistor.purge()`를 호출하는 곳과 `addCase(PURGE)` 핸들러가 **둘 다** 있는가

---

## 관련 글

- [Redux Toolkit: 내가 정리한 표준 폴더 구조](/posts/redux-toolkit-structure): store/slice/selector 배치와 메모이제이션
- [운영 중인 프로젝트의 Redux 구조를 점검해봤다](/posts/redux-structure-audit): 위 표준으로 실제 프로젝트를 점검한 기록이다. persist blacklist가 빠져 있어서 일시 상태가 전부 저장되고 있던 사례가 나온다
