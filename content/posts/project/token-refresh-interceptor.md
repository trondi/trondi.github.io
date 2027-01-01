---
title: "토큰 재발급을 호출부 183곳에서 인터셉터 한 곳으로"
date: "2026-05-30"
summary: "인터셉터 점검 글에서 '별도 PR감'이라고 미뤄뒀던 자동 토큰 재발급을 실제로 구현한 기록. 만료가 401이 아니라 200 응답 body로 온다는 것, 동시 만료 요청이 리프레시를 N번 때리는 문제(로컬 재현 기준 10회를 1회로), 그리고 73개 파일에서 수동 재시도 코드를 걷어낸 과정."
category: "Project"
tags:
  - Axios
  - Interceptor
  - Auth
  - Token
  - Refactoring
featured: false
---

# 토큰 재발급을 호출부 183곳에서 인터셉터 한 곳으로

[운영 프로젝트의 axios 인터셉터 설정을 점검해봤다](/posts/axios-interceptor-audit)의 마지막 항목은 이렇게 끝났다.

> 4. **(선택) 401 자동 refresh 흐름**: 응답 인터셉터에서 401을 잡아 `RefreshToken` 호출 후 원래 요청을 한 번 재시도하는 흐름이다. 이건 별도 설계가 필요하니 위 3개와 분리한다.

이 글은 그 4번을 실제로 한 기록이다. 하면서 두 가지를 배웠다. 하나는 우리 서버의 토큰 만료가 **401로 오지 않는다**는 것, 다른 하나는 자동 재발급의 진짜 난이도가 "재시도"가 아니라 **"동시에 만료된 요청들"** 에 있다는 것이다.

---

## 이전 방식: 호출부마다 손으로 재시도

리팩터링 전에는 `getFetchedAT`라는 헬퍼가 있었다. "재시도할 함수와 그 인자"를 받아서, 토큰을 재발급한 뒤 그 함수를 다시 실행해주는 구조다.

```jsx
export const getFetchedAT = async (restartApi, ...restartApiData) => {
  return await UserService.RefreshToken()
    .then(async (res) => {
      if (res?.resultCode === 'SUCC') {
        // RT 유효, AT 재발급 성공 시 API 재전송
        if (restartApi) return await restartApi(...restartApiData);
      } else {
        // 실패 시 로그아웃 처리
        persistor.purge();
      }
    })
    .catch((err) => console.log('FETCHED AUTH ERR :: ', err));
};
```

그리고 API를 부르는 모든 자리에서 만료 코드를 직접 확인했다.

```jsx
ConnectorService.AssignUserList({ cumConnId: row?.connSeq })
  .then((res) => {
    if (res?.errorCode === '2001' || res?.errorCode === '2002') {
      getFetchedAT(searchAssignUserList, row);   // 나를 다시 호출해줘
    } else if (res.resultCode === 'SUCC') {
      // ... 정상 처리
    }
  });
```

동작은 한다. 문제는 이 세 줄이 **73개 파일에 183번** 반복됐다는 것이다.

이 방식의 비용은 반복 그 자체보다 반복이 만드는 틈에 있었다.

- **빠뜨리면 그 화면만 조용히 깨진다.** 새 API를 붙일 때 저 분기를 안 쓰면, 토큰이 만료된 순간 그 화면만 아무 반응이 없다. 실제로 [테이블 자동완성 글](/posts/monaco-table-autocomplete)에서 정리했듯, 그 기능의 수정 이력 절반이 "AT 만료 후 리스트를 안 가져온다" 류였다.
- **재시도 인자를 손으로 넘겨야 한다.** `getFetchedAT(searchAssignUserList, row)`에서 `row`를 빠뜨리면 재시도는 성공하지만 **다른 조건으로** 실행된다. 타입 체커가 잡아주지 않는 종류의 버그다.
- **실패 처리가 호출부마다 다르다.** 어떤 곳은 purge로 로그아웃, 어떤 곳은 그냥 넘어간다.

---

## 함정 1: 만료는 401로 오지 않았다

설계를 시작하면서 가장 먼저 깨진 가정이다. 점검 글에서 나는 "401을 잡아서"라고 썼는데, 실제 서버는 **HTTP 200에 body의 `errorCode`로** 만료를 알려준다.

```json
{ "errorCode": "2001", "resultMsg": "..." }
```

이게 왜 중요하냐면, 자동 재발급 로직이 들어갈 자리가 바뀌기 때문이다. 교과서적인 구현은 전부 응답 인터셉터의 **에러 핸들러**에 들어간다. 401이면 axios가 reject하니까. 그런데 우리 응답은 성공이라서 **성공 핸들러**에서 처리해야 한다.

```jsx
// 토큰 만료는 HTTP 401이 아니라 200 응답 body의 errorCode로 내려온다.
const TOKEN_EXPIRED_CODES = ['2001', '2002'];
```

덕분에 에러 핸들러는 이번 작업에서 건드리지 않았다. 점검 글에서 지적한 "에러가 성공으로 둔갑하는" 문제는 그대로 남아 있고, 이건 별도로 고쳐야 한다.

남의 블로그 구현을 그대로 가져왔다면 **아무 일도 일어나지 않는 코드**를 짰을 것이다. 상태 코드든 body든, 내 서버가 만료를 어떻게 알려주는지부터 확인하는 게 먼저다.

---

## 함정 2: 동시에 만료된 요청들

진짜 어려운 부분은 여기다. 화면 하나가 뜰 때 API를 네 개 동시에 쏘는 건 흔한 일이다. 토큰이 만료된 상태라면 **네 응답이 모두 2001로 돌아온다.** 순진하게 구현하면 각자 리프레시를 부른다.

```text
요청 A (2001) → RefreshToken 호출 ①
요청 B (2001) → RefreshToken 호출 ②
요청 C (2001) → RefreshToken 호출 ③
요청 D (2001) → RefreshToken 호출 ④
```

리프레시 토큰을 한 번 쓰면 폐기하고 새로 발급하는 서버라면 ②③④는 "이미 쓴 토큰"으로 실패하고, 멀쩡한 세션이 로그아웃된다. 그렇지 않더라도 불필요한 호출 네 번에, 어느 토큰이 최종인지 경합이 생긴다.

해법은 **진행 중인 리프레시를 하나만 두고 나머지를 거기에 태우는 것**이다. 모듈 스코프에 promise 하나를 두면 된다.

```jsx
// 동시 만료 요청이 RefreshToken을 1번만 호출하도록 단일 in-flight promise로 큐잉한다.
let refreshPromise = null;

const refreshAccessToken = () => {
  if (!refreshPromise) {
    const auth = store.getState().auth;
    refreshPromise = axiosInstance
      .request({
        url: REFRESH_URL,
        method: 'post',
        data: { userId: auth.userId },
        headers: { 'X-AUTH-TOKEN': auth.refreshToken },  // 여기만 RT를 박는다
      })
      .then((res) => {
        if (res?.data?.resultCode !== 'SUCC') throw new Error('REFRESH_FAILED');
        store.dispatch(setAuth({ accessToken: res.data.accessToken }));
        return res.data;
      })
      .finally(() => {
        refreshPromise = null;   // 성공이든 실패든 반드시 비운다
      });
  }
  return refreshPromise;
};
```

핵심은 두 줄이다. `if (!refreshPromise)`로 **이미 진행 중이면 그 promise를 그대로 돌려주고**, `finally`에서 **반드시 비운다**. finally를 빼먹으면 한 번 리프레시한 뒤 영원히 같은 promise를 재사용해서, 다음 만료 때 아무 일도 일어나지 않는다.

`X-AUTH-TOKEN` 자리에 리프레시 토큰을 박는 것도 의도된 예외다. 점검 글에서 "다른 토큰을 임시로 박는 케이스만 request 옵션의 headers를 쓴다"고 정리했던 그 케이스가 바로 이것이다.

---

## 인터셉터 본체

나머지는 단순하다. 만료 코드를 만나면 리프레시를 기다렸다가, 새 토큰으로 원래 요청을 한 번 더 보낸다.

```jsx
axiosInstance.interceptors.response.use(
  async (response) => {
    const config = response.config;
    const code = String(response?.data?.errorCode ?? '');
    const isExpired = TOKEN_EXPIRED_CODES.includes(code);
    const isRefreshCall = config?.url?.includes(REFRESH_URL);

    // 토큰 만료 응답이면 리프레시 후 원래 요청을 새 토큰으로 1회 재실행한다.
    if (isExpired && !isRefreshCall && !config._retry) {
      config._retry = true;
      try {
        await refreshAccessToken();
        config.headers = config.headers ?? {};
        config.headers['X-AUTH-TOKEN'] = store.getState().auth.accessToken;
        return await axiosInstance.request(config);
      } catch (e) {
        await persistor.purge();   // 리프레시 실패 = 세션 종료
        return response;
      }
    }
    return response;
  },
  // 에러 핸들러는 이번 변경에서 수정하지 않음
);
```

가드 세 개가 전부 필요하다.

| 가드 | 없으면 생기는 일 |
|---|---|
| `!config._retry` | 재시도한 요청이 또 만료로 돌아오면 무한 재시도 |
| `!isRefreshCall` | 리프레시 호출 자체가 만료 응답을 받으면 자기 자신을 재귀 호출 |
| `catch` → `purge` | 리프레시 실패 시 만료된 세션으로 화면이 계속 돌아감 |

`config._retry`처럼 axios config에 임시 플래그를 얹는 건 이 패턴의 관용구다. config 객체는 재시도 요청에 그대로 전달되므로, "이 요청은 이미 한 번 재시도했다"는 사실이 함께 따라간다.

---

## 호출부 183곳을 걷어내다

인터셉터가 책임지기 시작하면 호출부의 만료 분기는 전부 죽은 코드가 된다.

```diff
 ConnectorService.AssignUserList({ cumConnId: row?.connSeq })
   .then((res) => {
-    if (res?.errorCode === '2001' || res?.errorCode === '2002') {
-      getFetchedAT(searchAssignUserList, row);
-    } else if (res.resultCode === 'SUCC') {
+    if (res.resultCode === 'SUCC') {
       // ... 정상 처리
     }
   });
```

73개 파일, 호출 183곳, `import` 줄까지 모두 제거하고 `util/getFetchedAT.jsx`를 삭제했다. 커밋 하나에 **226줄 추가, 635줄 삭제**. 인터셉터에 들어간 코드는 54줄이다.

이런 전면 치환은 겁이 나지만, 오히려 **한 번에 하는 쪽이 안전하다.** 절반만 바꿔두면 "인터셉터도 재시도하고 호출부도 재시도하는" 이중 재시도 구간이 생긴다. 같은 요청이 두 번 나가는 버그는 재현도 추적도 어렵다.

---

## 측정: 재발급 호출이 10회에서 1회로

정말 한 번만 나가는지 확인했다. 만료된 토큰으로 실제 화면을 띄우고, 목 백엔드에 도착한 재발급 요청을 셌다. 재발급 응답 지연은 100ms로 두고 조건마다 3회 측정했으며, 결과는 매번 같았다(로컬 개발 서버 기준).

| 띄운 화면 | 만료된 요청 | 재발급 호출, 전 | 재발급 호출, 후 |
|---|---|---|---|
| 사용자 목록 | 3 | 3 | 1 |
| 커넥터 관리 | 4 | 4 | 1 |
| 사용자 목록 + 커넥터 관리 + 그룹 관리 | 10 | 10 | 1 |

만료된 요청 10건은 모두 새 토큰으로 재실행됐다.

---

## 인터셉터가 닿지 않는 곳

이 패턴은 axios 인스턴스를 통과하는 요청에만 적용된다. 통과하지 않는 것이 하나 있다. **웹소켓**이다.

[쿼리 실행 파이프라인 글](/posts/editor-websocket-query-execution)에서 적었듯, 에디터는 연결 시점에 액세스 토큰을 쿼리스트링에 실어 보낸다. 연결이 맺어진 뒤에는 인터셉터가 그 토큰을 바꿔줄 수 없다. 그래서 웹소켓에는 전용 갱신 경로가 있다. 만료 코드를 받으면 소켓을 닫고, 토큰을 재발급받아 새 소켓을 연다.

다만 이 경로는 `UserService.RefreshToken()`을 직접 호출하므로 위의 `refreshPromise`를 공유하지 않는다. 웹소켓과 HTTP 요청이 동시에 만료되면 재발급이 따로 나갈 수 있다. 두 경로를 하나로 합치는 일은 아직 남아 있다.

---

## 정리

- **내 서버가 만료를 어떻게 알려주는지부터 확인하라.** 401이 아니라 200 body의 코드로 올 수 있고, 그러면 로직이 들어갈 자리(성공 핸들러 / 에러 핸들러)가 달라진다.
- 자동 재발급의 핵심 난이도는 재시도가 아니라 **동시 만료**다. 모듈 스코프의 단일 in-flight promise로 큐잉하고, `finally`에서 반드시 비운다.
- 가드 세 개(`_retry`, 리프레시 호출 제외, 실패 시 purge)가 각각 무한 루프·자기 재귀·좀비 세션을 막는다.
- 호출부의 수동 재시도는 절반만 걷어내면 이중 재시도가 된다. 전면 치환이 오히려 안전하다.
- 인터셉터는 그 인스턴스를 지나가는 요청만 지킨다. 웹소켓처럼 다른 경로로 나가는 인증에는 전용 갱신 경로가 필요하다.
