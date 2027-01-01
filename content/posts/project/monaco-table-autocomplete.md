---
title: "Monaco 자동완성에 실제 테이블 이름 띄우기: 동적 provider와 dispose"
date: "2026-07-08"
summary: "접속한 커넥터의 스키마에서 테이블 목록을 API로 받아 completion provider로 등록했다. DB 종류별 파라미터 분기, 그리고 provider를 dispose하도록 고쳤더니 에디터를 다시 열 때 추천이 사라졌던 회귀까지 정리한 기록."
category: "Project"
tags:
  - Monaco Editor
  - Autocomplete
  - React
  - Trino
  - MariaDB
featured: false
series: "Monaco Editor 실전"
seriesOrder: 3
---

# Monaco 자동완성에 실제 테이블 이름 띄우기: 동적 provider와 dispose

[키워드 자동완성](/posts/monaco-sql-keywords)은 정적이다. 언어를 등록할 때 배열을 한 번 넣으면 끝. 그런데 SQL 에디터에서 진짜 필요한 자동완성은 키워드가 아니라 **지금 접속한 스키마의 테이블 이름**이다. 이건 로그인한 사용자, 선택한 커넥터, 스키마에 따라 달라지는 동적 데이터라서 접근이 완전히 달라진다.

이 글은 그 동적 provider를 붙인 기록이다. 핵심 교훈은 두 가지다. **completion provider는 등록했으면 dispose해야 하고, dispose를 넣었다면 다시 등록되는 경로도 확인해야 한다.**

---

## 테이블 목록 가져오기: DB 종류별 분기

에디터 탭이 열리면 그 탭이 물고 있는 커넥터 정보(`sqlInfo`)로 메타 조회 API를 부른다. 재미있는 건 DB 종류마다 "스키마"의 계층이 다르다는 점이다.

| connType | 계층 구조 | 요청 파라미터 |
|---|---|---|
| MariaDB | `db.table` | `selectDbName` |
| Trino | `catalog.db.table` | `selectCatalogName` + `selectDbName` |

Trino는 카탈로그(연결된 데이터 소스) 위에 스키마가 있는 3계층이라, 같은 "테이블 목록 조회"라도 파라미터가 하나 더 필요하다. 탭에 저장된 스키마 문자열(`catalog.db`)을 쪼개서 분기했다.

```jsx
async function getTableList() {
  const userConnContent = sqlInfo.schema.split('.');

  let param = {
    connType: sqlInfo.connType,
    type: 'TBL',
    userSeq: auth.userSeq,
    cumSeq: sqlInfo.cumSeq,
    // ...
  };

  switch (sqlInfo.connType) {
    case MARIA_CONN_TYPE:
      param = { ...param, selectDbName: userConnContent[0] };
      break;
    case TRINO_CONN_TYPE:
      param = {
        ...param,
        selectCatalogName: userConnContent[0],
        selectDbName: userConnContent[1],
      };
      break;
  }

  const metaRes = await ConnectorService.GetMeta(param);
  if (!metaRes?.errorCode && metaRes.data.length > 0) {
    const tblArr = metaRes.data.map((item) => ({
      documentation: item['NAME'],
      insertText: item['NAME'],
      label: item['NAME'],
    }));
    setTblAutoComplete(tblArr);
  }
}
```

응답을 바로 provider에 넣지 않고 `tblAutoComplete` state에 담는 게 포인트다. API 응답(비동기)과 provider 등록(Monaco 준비 이후)의 타이밍을 React의 state → effect 흐름으로 잇는다.

---

## provider 등록과 숨은 누수

state가 채워지면 effect가 provider를 등록한다. 처음 코드는 이랬다.

```jsx
useEffect(() => {
  if (tblAutoComplete.length === 0) return;

  monaco.languages.registerCompletionItemProvider(sqlInfo.id, {
    provideCompletionItems: function (model, position) {
      const newSuggestion = tblAutoComplete.map((item) => ({
        ...item,
        kind: -1,
      }));
      return { suggestions: newSuggestion };
    },
  });
}, [tblAutoComplete]);
```

코드만 보면 위험하다. Monaco의 provider 등록은 React 바깥의 전역 상태이고, `registerCompletionItemProvider`는 부를 때마다 provider를 **추가**한다. 교체가 아니다. 테이블 목록이 갱신되어 effect가 다시 돌면 이전 provider는 그대로 남은 채 새 provider가 얹힌다. Monaco는 등록된 모든 provider의 결과를 합쳐서 보여주므로, 갱신 횟수만큼 같은 테이블이 반복해서 뜰 수 있다.

그런데 수정 전 코드로 되돌려 확인해보니 **중복은 재현되지 않았다.** 첫 표시, 탭을 닫았다가 다시 열기, 토큰 만료 상황 모두 테이블 추천은 1개였다.

이유는 조회 시점에 있었다. 당시 테이블 목록 조회는 `initMonaco` 안에서, 그 탭의 언어를 **처음 등록할 때만** 실행됐다. 목록이 한 번만 채워지니 provider도 한 번만 등록됐다. 누수가 생길 수 있는 구조였지만, 다른 제약이 그것을 가리고 있었던 셈이다.

---

## 해법: 등록 함수는 disposable을 돌려준다

증상이 없더라도 정리 코드는 필요하다. 나중에 목록을 다시 조회하는 기능이 붙는 순간 중복이 드러나기 때문이다. Monaco의 register 계열 함수는 전부 `IDisposable`을 반환하므로, 이걸 effect cleanup에서 부르면 된다.

```jsx
useEffect(() => {
  if (tblAutoComplete.length === 0) return;

  // 테이블 목록 자동완성 등록 (cleanup에서 dispose해 중복 등록 방지)
  const provider = monaco.languages.registerCompletionItemProvider(sqlInfo.id, {
    provideCompletionItems: function (model, position) {
      const newSuggestion = tblAutoComplete.map((item) => ({
        ...item,
        kind: -1,
      }));
      return { suggestions: newSuggestion };
    },
  });

  // effect 재실행/언마운트 시 이전 provider 정리
  return () => provider.dispose();
}, [tblAutoComplete]);
```

React의 effect cleanup과 Monaco의 disposable이 정확히 맞물리는 모양새다. 목록이 갱신되면 이전 provider가 dispose되고 새 provider가 등록된다. addEventListener에 removeEventListener를 짝 맞추듯, Monaco에서는 register에 dispose를 짝 맞춘다고 기억하면 된다.

목록이 여러 번 갱신된다고 가정하고 두 방식을 비교하면 차이가 명확하다.

```diagram
monaco-provider-dispose
```

[첫 글](/posts/monaco-editor-react-setup)에서 탭마다 언어 ID를 따로 등록한 설계가 여기서 효과를 본다. provider가 `sqlInfo.id` 언어에 붙기 때문에, 탭 A(MariaDB)의 테이블 제안이 탭 B(Trino)에 새어 들어가지 않는다. 언어가 전 탭 공용 `sql`이었다면 dispose를 해도 "다른 탭의 테이블이 보이는" 문제는 남았을 것이다.

---

## dispose를 넣었더니 추천이 사라졌다

이 수정은 회귀를 하나 만들었다. 에디터를 닫았다가 다시 표시하면 테이블 추천이 1개에서 0개가 됐다.

원인은 앞에서 본 조회 시점이다. 수정 전에는 컴포넌트가 unmount돼도 provider가 Monaco 전역에 남아 있었고, 다시 열린 에디터는 그 남은 provider 덕에 추천을 보여주고 있었다. dispose를 넣자 provider는 제대로 사라졌다. 하지만 언어는 이미 등록된 상태라 테이블 목록을 다시 조회하지 않았고, 새 provider도 등록되지 않았다. **누수가 재조회 누락을 가려주고 있었던 것이다.**

그래서 조회를 언어 등록에서 떼어내, 에디터가 마운트될 때마다 실행하도록 바꿨다.

```jsx
useEffect(() => {
  if (!monaco) return;

  initMonaco(monaco, sqlInfo.id);
  // 언어 등록 여부와 무관하게 마운트마다 조회한다.
  // 미연결 상태로 마운트되면 커넥터가 연결될 때 조회한다.
  if (tblAutoComplete.length === 0) getTableList();
}, [monaco, isConnected]);
```

의존성에 `isConnected`를 넣은 것은 재로그인 직후 때문이다. 이때는 커넥터가 아직 연결되지 않은 채 에디터가 먼저 뜰 수 있어서, 연결되는 시점에 한 번 더 조회해야 한다. 수정 후에는 다시 표시, 토큰 만료, 재로그인 후 커넥터 연결 상황에서 모두 추천이 1개로 유지됐다(목 백엔드 기준).

---

## 사소하지만 남은 것: kind: -1

제안 객체의 `kind`에 `-1`을 넣었다. `CompletionItemKind` enum에 없는 값이라 Monaco는 매칭되는 아이콘 없이 기본 표시로 그린다. 키워드 제안(`Property` kind 아이콘)과 테이블 제안을 목록에서 눈으로 구분하려는 임시방편이었는데, 정석은 테이블에 어울리는 `CompletionItemKind.Struct`나 `Class` 같은 값을 쓰는 것이다. enum 밖의 값은 Monaco 버전이 올라가면 동작이 바뀔 수 있는 영역이라, 초안을 쓰며 다시 보니 고쳐둘 대상이다.

토큰 만료 시 재시도 로직은 이 코드에서 걷어냈다. 원래는 API 호출마다 만료 코드를 확인하고 수동 재시도하는 헬퍼가 끼어 있었는데, 그 관심사는 axios 응답 인터셉터로 중앙화했다. 그 과정은 [토큰 재발급 인터셉터 글](/posts/token-refresh-interceptor)에 정리했다. 에디터 코드에는 "테이블 목록을 받아 provider로 등록한다"만 남는 게 옳다.

이게 탁상공론이 아니라는 건 커밋 이력이 증명한다. 이 기능의 히스토리를 뽑아보면 "AT 만료 후 table 자동완성 리스트 안 가져오는 문제 수정", "재로그인 시 editor 열려있을 때 table 자동완성 동작 안 하도록 수정", "AT가 만료되었을 경우 AT 재발급 후 linkConn 실행하도록 수정" 같은 커밋이 나온다. **수정 이력의 절반이 자동완성 자체가 아니라 토큰 만료와의 싸움이다.** 기능 코드에 토큰 관심사가 섞여 있으면, 토큰 정책이 바뀔 때마다 기능이 같이 흔들린다는 실측 데이터인 셈이다.

기능 자체의 진화도 이력에 남아 있다. 첫 도입("New Editor 테이블 자동완성") 뒤에 "treeview 우클릭 > new editor 시에만 connector 연결되도록 수정"이라는 커밋이 따라온다. 처음엔 에디터가 뜰 때마다 메타 조회를 하다가, 커넥터가 실제로 연결되는 진입점에서만 조회하도록 좁힌 것이다. 서버 입장에서 메타 조회는 공짜가 아니니까.

---

## 정리

- 동적 자동완성은 API 응답 → state → effect에서 provider 등록, 세 단계로 잇는다.
- `registerCompletionItemProvider`는 추가지 교체가 아니다. 반환된 disposable을 effect cleanup에서 dispose하지 않으면 제안이 등록 횟수만큼 중복될 수 있다.
- 정리 코드를 넣을 때는 **다시 마운트되는 경로**까지 확인한다. 남아 있던 provider가 재조회 누락을 가리고 있을 수 있다.
- DB 종류마다 스키마 계층이 다르다. MariaDB는 2계층, Trino는 카탈로그 포함 3계층이라 메타 조회 파라미터를 나눠야 한다.
- 탭별 언어 ID 설계 덕에 provider 스코프가 탭 단위로 격리된다.

다음 글: [실행 단축키 붙이기: addAction과 KeyMod 비트 조합](/posts/monaco-editor-shortcuts).
