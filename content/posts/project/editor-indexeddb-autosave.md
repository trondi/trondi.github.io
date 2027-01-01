---
title: "작성 중인 쿼리를 IndexedDB에 자동 저장하기"
date: "2026-07-08"
summary: "탭을 닫으면 쿼리가 날아가던 SQL 에디터에 자동 저장을 붙였다. localStorage 대신 IndexedDB를 고른 이유, 사용자별 DB와 스토어 분리 설계, 10분 interval + unmount 저장이라는 두 갈래 저장 시점, 그리고 ref 기반 내용 관리가 여기서 공짜 이득이 된 이야기."
category: "Project"
tags:
  - IndexedDB
  - React
  - Browser Storage
  - UX
featured: false
---

# 작성 중인 쿼리를 IndexedDB에 자동 저장하기

SQL 에디터 툴을 운영하면 반드시 듣게 되는 민원이 있다. "쿼리 한참 짜다가 실수로 탭 닫았는데 복구 안 되나요?" 서버 저장 기능(파일 다운로드)은 있었지만 명시적으로 눌러야 하고, 사람은 누르지 않는다. 그래서 브라우저에 자동 저장을 붙였다. 이 글은 저장소 선택부터 저장 시점 설계까지의 기록이다.

---

## 왜 localStorage가 아니라 IndexedDB인가

브라우저 저장소 선택지는 [browser storage 정리 글](/posts/browser-storage)에서 다뤘으니 결론만 적으면, 이 케이스는 IndexedDB 쪽 근거가 셌다.

- **구조가 평평하지 않다.** 에디터 탭 목록과 탭별 내용은 종류가 다른 레코드 묶음이라 object store 여러 개로 나누는 모델이 자연스럽다. localStorage였으면 JSON 직렬화 키 설계를 직접 해야 한다.
- **용량.** SQL 쿼리는 길다. 탭 수십 개의 내용이 쌓이면 localStorage의 5MB 언저리 제한이 남 얘기가 아니다.
- **동기 API의 비용.** localStorage는 동기라 큰 값을 쓸 때 메인 스레드를 잡는다. 10분마다 백그라운드로 저장하는 용도에는 비동기인 IndexedDB가 맞다.

---

## 구조: 사용자별 DB, 종류별 스토어

설계에서 제일 마음에 드는 결정은 **DB 이름을 사용자 ID로** 쓴 것이다.

```text
IndexedDB
└── db: {userId}
    ├── store: TAB_STORAGE        (열린 탭 목록·순서)
    └── store: CONTENTS_STORAGE   (탭별 에디터 내용)
```

쿼리 **결과**는 저장하지 않는다. 결과 탭용 함수까지 만들어두긴 했지만 스토어 생성 코드는 주석 처리된 상태다. 그래서 다시 접속하면 탭과 쿼리는 돌아오고, 결과는 다시 실행해야 한다.

같은 PC를 여러 계정이 쓰는 환경(공용 좌석)에서 A가 짜던 쿼리가 B 화면에 복원되면 그건 편의가 아니라 사고다. 키에 userId를 섞는 방식도 있지만, DB 자체를 나누면 조회 코드에 사용자 필터가 아예 등장하지 않아서 실수할 여지가 없다.

IndexedDB의 원시 API(요청 객체에 onsuccess/onerror 콜백)는 그대로 쓰기 고통스러워서, Promise로 감싼 유틸 계층을 하나 뒀다. 바깥에서 보이는 건 이런 함수들이다.

```js
// util/IndexedDB.jsx: CRUD를 store별 함수로 노출
export function editContents(dbName, value, callBackMethod) {
  return editData(dbName, CONTENTS_STORAGE, value, callBackMethod);
}
export function getAllContents(dbName, callBackMethod, isCopyToRedux) { /* ... */ }
export function deleteContents(dbName, keyName, callBackMethod) { /* ... */ }
```

`idb` 같은 라이브러리를 쓰면 이 계층이 공짜로 생기지만, 당시엔 의존성을 안 늘리는 쪽을 택했다. 다시 한다면 `idb`를 쓸 것 같다. 우리가 만든 makePromise 래퍼가 결국 그 라이브러리의 열화판이다.

도입 과정도 한 방이 아니었다. 커밋 이력을 보면 전용 브랜치(`test/IndexedDB`)에서 유틸 함수를 분리하고, 탭의 추가와 닫기, 이름 변경을 반영하고, 에디터 내용을 적용하는 식으로 단계적으로 붙였다. 마지막에는 파일 이름을 정리하면서 총 사용량 계산을 추가해, 탭과 쿼리가 얼마나 쌓였는지 화면에 보여준다.

실전 버그도 하나 박제해둔다. "AT 만료 > treeview 우클릭 > New Editor 시 AT 재발급 후 editor tab이 indexedDB에 2개 생기는 현상 수정"이라는 커밋이 있다. 토큰이 만료된 상태에서 새 에디터를 열면 재발급 후 재시도하는 경로에서 탭 저장 로직이 두 번 타서, IndexedDB에 같은 탭이 두 개 생겼던 것이다. 저장 진입점(정상 경로 + 재시도 경로)이 늘어나면 중복 저장 경로도 같이 늘어난다는 것, 그리고 토큰 재시도 로직이 기능 코드에 섞여 있으면 이런 식으로 엉뚱한 데서 터진다는 것. 둘 다 이 커밋이 가르쳐준 교훈이다.

---

## 저장 시점: interval과 unmount, 두 갈래

저장은 두 시점에 일어난다.

```jsx
// 1) 10분마다 자동 저장
useInterval(() => {
  editContents(auth.userId, {
    id: sqlInfo.id,
    contents: contents.current.nowContents,
  });
}, 600000);

// 2) 탭 unmount·로그아웃 시 마지막 저장
useEffect(() => {
  return () => {
    editContents(auth.userId, {
      id: sqlInfo.id,
      contents: contents.current.nowContents,
    });
  };
}, []);
```

interval만 있으면 마지막 10분 사이 작업이 유실되고, unmount만 있으면 새로고침이나 창 닫기, 크래시처럼 React cleanup이 실행되지 않는 경로에서 전부 유실된다. 둘을 겹쳐서 최악의 유실 폭을 약 10분으로 줄이는 구조다. 뒤집어 말하면 **입력한 내용이 항상 보존되는 것은 아니다.** 마지막 저장 이후에 새로고침하면 그 사이 입력은 사라진다. 10분이라는 주기는 "쿼리 작성 속도 대비 유실 허용량"의 감각적 타협인데, IndexedDB 쓰기 비용을 생각하면 1~2분으로 줄여도 무방했다. 지금 보면 onDidChangeContent에 디바운스를 걸어 "타이핑이 멎고 3초 뒤 저장"이 더 나은 답이다.

여기서 [첫 글](/posts/monaco-editor-react-setup)의 결정이 이자를 쳐서 돌아온다. 에디터 내용이 state였다면 `useInterval` 콜백과 unmount 클로저가 **옛날 값**을 캡처하는 stale closure 문제를 따로 풀어야 했다. 내용이 `contents.current`(ref)에 있으니 어느 시점에 읽어도 항상 최신이다. 자동 저장 코드에 타이밍 버그가 존재할 수 없는 구조를, 자동 저장을 만들기 전에 이미 갖고 있었던 셈이다.

---

## 복원: mount 시 id 매칭

에디터 탭이 마운트되면 저장된 내용을 찾아 넣는다.

```jsx
useEffect(() => {
  getAllContents(auth.userId, undefined, true).then((tabContentsArr) => {
    for (const item of tabContentsArr) {
      if (item.id === sqlInfo.id) {
        contents.current.nowContents = item.contents;
      }
    }
  });
}, []);
```

복원 키는 에디터 탭의 고유 id다. 탭 id는 세션이 바뀌어도 유지되는 값이라(탭 목록 자체도 TAB_STORAGE에 저장된다), 로그아웃 후 재로그인해도 탭 구성과 내용이 함께 돌아온다. 브라우저를 껐다 켜도 마지막으로 저장된 탭과 쿼리에서 작업을 이어갈 수 있다.

---

## 배운 것: 자동 저장은 기능이 아니라 보험이다

이 기능은 화면에 아무것도 그리지 않는다. 잘 동작할수록 사용자는 존재를 모른다. 이런 류의 작업은 눈에 보이는 게 없어서 우선순위 싸움에서 늘 밀리지만, 작성하던 쿼리를 한 번이라도 잃어본 사용자에게는 가장 필요한 기능이다.

기술적으로 남은 아쉬움은 두 가지. 첫째, `beforeunload` 저장이 없어서 새로고침하거나 브라우저 창을 통째로 닫는 경로는 interval에만 기댄다. 둘째, 저장 실패(용량 초과, 프라이빗 모드 제약)를 사용자에게 알리지 않는다. 보험이 실효됐는데 통지가 안 가는 셈이라, 다시 만진다면 이 둘부터다.

---

## 정리

- 종류가 다른 레코드 묶음, 용량, 비동기라는 세 근거로 localStorage 대신 IndexedDB를 골랐다.
- DB 이름을 userId로 쓰면 공용 PC의 사용자 간 데이터 섞임이 구조적으로 차단된다.
- 저장은 interval(10분)과 unmount 두 갈래로 나눠 각각의 유실 시나리오를 보완한다. 그래도 마지막 저장 이후의 입력은 잃을 수 있다. 다시 한다면 타이핑 디바운스 저장.
- 에디터 내용을 ref로 관리한 선행 결정 덕에 stale closure 없는 자동 저장이 공짜로 나왔다.
