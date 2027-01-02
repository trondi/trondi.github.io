---
title: "SQL 에디터의 쿼리 실행을 웹소켓으로 만든 이유"
date: "2026-07-08"
summary: "실행 중단(STOP), 스크롤 페이지네이션, 하트비트까지. HTTP 요청/응답으로는 안 풀리던 쿼리 실행 파이프라인을 웹소켓 프로토콜(INIT/QUERY/STOP/HEARTBEAT)로 설계한 기록. 다건 쿼리의 순차 전송 흐름과 제한 정책, 토큰 만료 후 재연결까지 다룬다."
category: "Project"
tags:
  - WebSocket
  - SQL
  - React
  - Realtime
featured: false
---

# SQL 에디터의 쿼리 실행을 웹소켓으로 만든 이유

[커서 기반 쿼리 추출](/posts/monaco-cursor-query-extraction)까지 끝나면, 이제 그 쿼리를 서버로 보낼 차례다. 처음 떠오르는 그림은 당연히 `POST /query`다. 그런데 이 에디터의 쿼리 실행은 HTTP가 아니라 **웹소켓**이다. 이 글은 그 선택의 이유와 프로토콜 설계, 그리고 다건 쿼리를 순차 전송하는 흐름을 정리한다.

폴링·SSE·웹소켓의 일반 비교는 [폴링 vs 실시간](/posts/polling-vs-realtime) 글에서 다뤘고, 여기서는 "쿼리 실행"이라는 구체적 워크로드에 웹소켓이 필요했던 이유에 집중한다.

---

## HTTP로는 안 풀리던 세 가지

1. **실행 중단.** 무거운 쿼리를 잘못 날렸을 때 사용자는 Stop을 눌러야 한다. HTTP 요청/응답 모델에서 "진행 중인 서버 작업을 클라이언트가 중단"하려면 별도 취소 API에 실행 식별자 관리까지 얹어야 한다. 웹소켓이면 같은 연결로 `STOP` 프레임 하나 보내면 된다.
2. **결과 스크롤 페이지네이션.** 결과가 수만 행이면 한 번에 다 못 내려준다. 그리드를 스크롤할 때마다 다음 구간을 받아와야 한다(`SCROLL`). 서버가 결과를 계속 밀어주는 스트리밍은 아니다. 클라이언트가 같은 쿼리에 시작 위치(`start`)와 개수(`size`)를 붙여 요청하고 그만큼 응답받는다. 이미 `INIT`으로 커넥터와 풀을 지정해둔 연결이 있으니, 구간 요청도 그 연결을 그대로 쓰면 된다.
3. **세션 풀과 생존 확인.** 서버는 에디터 탭마다 DB 커넥션 풀 세션을 잡는다. 클라이언트가 사라지면 세션을 정리해야 하니 생존 신호, 즉 하트비트가 필요하다.

셋 다 개별 HTTP API로 흉내낼 수는 있지만, 상태(실행 컨텍스트)를 공유하는 명령들의 묶음이라는 본질을 보면 연결 하나에 프로토콜을 싣는 쪽이 구조가 단순해진다.

---

## 프로토콜: reqType 네 개

메시지는 JSON이고, `reqType` 필드로 구분한다.

| reqType | 방향 | 역할 |
|---|---|---|
| `INIT` | C → S | 에디터 탭의 실행 컨텍스트 생성 (커넥터·풀 지정). 응답에 `maxQueryCnt` 포함 |
| `QUERY` | C → S | 쿼리 1건 실행. `eventType: 'SCROLL'`이면 다음 구간 조회, `start`/`size`로 구간 지정 |
| `STOP` | C → S | 진행 중 실행 중단 |
| `HEARTBEAT` | C → S | 5초 주기 생존 신호 |

연결과 하트비트는 이렇게 붙는다. 인증 토큰은 연결 시점에 쿼리스트링으로 넘긴다. 웹소켓 핸드셰이크에는 커스텀 헤더를 못 싣는다는 브라우저 제약 때문이다.

```jsx
const ws = useRef(null);

const connectWebSocket = () => {
  if (ws.current?.socket) return; // 이미 연결됨

  const paramStr = `?accessToken=${token}&sessionId=${sessionId}`;
  ws.current = {
    socket: new WebSocket(`${WS_PROTOCOL}://${HOST}:${WS_PORT}/editor${paramStr}`),
    wsStop: false,
  };

  ws.current.socket.onopen = () => {
    ws.interval = setInterval(() => {
      ws.current.socket.send(JSON.stringify({ reqType: 'HEARTBEAT' }));
    }, 5000);
    executeQuery(getRequestParams(reqType), reqType);
  };

  ws.current.socket.onclose = () => {
    setIsPlugged(false);
    ws.current.socket = null;
    clearInterval(ws.interval);
  };
};
```

소켓 객체를 state가 아니라 ref에 두는 건 [에디터 내용을 ref로 두는 것](/posts/monaco-editor-react-setup)과 같은 이유다. 소켓은 렌더링 대상이 아니고, 콜백들이 항상 최신 참조를 읽어야 한다. UI에 보여줄 연결 상태만 `isPlugged` state로 뽑고, Monaco 액션 콜백 같은 곳에서 읽을 때는 `isPluggedRef` 미러를 쓴다.

---

## 다건 쿼리의 순차 전송: onmessage가 다음 전송을 민다

전체 실행(Ctrl+Shift+Enter)은 쿼리 N건을 보낸다. 한꺼번에 다 쏘지 않고 **한 건의 응답이 오면 다음 건을 보내는** 방식을 골랐다. 서버 풀을 한 탭이 독점하지 않게 하고, 중간에 실패하면 나머지를 버리기 위해서다.

흐름은 인덱스 하나로 굴러간다.

```jsx
// 전송: idx번째 요청을 보낸다
function sendWebSocket(requestParams, idx, isPlusIdx) {
  if (isPlusIdx) idx++;
  if (idx >= requestParams.length) return null; // 다 보냈다

  const param = requestParams[idx];
  if (param.reqQueryArr?.[0].length > 65535) {
    callAlert(null, 'queryERR'); // 쿼리 길이 제한
    return null;
  }
  ws.current.socket.send(JSON.stringify(param));
  return idx;
}

// 수신: 응답이 오면 다음 건 전송
ws.current.socket.onmessage = (event) => {
  const result = JSON.parse(event.data);

  if (result.reqType === 'INIT') {
    setAfterInitMaxCnt(result.maxQueryCnt);
    idx = sendWebSocket(queries, idx, true); // 첫 QUERY 전송
  } else if (result.reqType === 'QUERY') {
    appendResultTab(result); // 결과 탭 추가
    if (result.data?.[0]?.errorCode) return; // 실패 시 나머지 중단
    if (!ws.current.wsStop) {
      idx = sendWebSocket(queries, idx, true); // 다음 QUERY
    }
  }
};
```

재귀도 큐 라이브러리도 아니고, `onmessage`가 다음 `send`를 미는 단순한 체인이다. Stop 버튼은 `ws.current.wsStop = true` 플래그를 세워서 체인이 다음 고리로 넘어가지 않게 한다. 쿼리 하나가 실패하면 결과 탭에 Fail을 찍고 체인을 끊는다. 마이그레이션 스크립트처럼 순서 의존적인 쿼리 묶음에서 3번이 실패했는데 4번이 실행되면 안 되니까.

처음에는 전송할 때마다 100ms씩 기다리는 코드가 있었다. 이 대기를 걷어낸 과정은 [다중 쿼리의 100ms 대기 없애기](/posts/multi-query-fixed-delay)에 정리했다.

세 가지 흐름을 펼쳐보면 이렇다.

```diagram
ws-query-chain
```

---

## 제한은 서버가 정하고 클라이언트가 따른다

한 번에 실행 가능한 쿼리 수는 클라이언트 하드코딩이 아니라 `INIT` 응답의 `maxQueryCnt`로 받는다. 서버 설정이 바뀌어도 배포 없이 반영된다. 클라이언트에 박아둔 제한은 쿼리 1건의 길이(65535자)뿐인데, 이건 서버 컬럼 제약이라 어차피 실패할 요청을 미리 끊는 성격이다.

결과 수신 쪽에도 재미있는 디테일이 있다. 셀 값에 객체(JSON 컬럼)가 오면 그리드가 `[object Object]`를 그리는 문제가 있어서, 수신 시 `typeof value === 'object'`면 `JSON.stringify`로 문자열화해서 담는다. 사소하지만 Trino의 ROW/MAP 타입 결과에서 바로 걸리는 부분이다.

---

## 진짜 비용은 프로토콜이 아니라 수명 관리였다

커밋 이력을 돌아보면 재미있는 패턴이 보인다. INIT/QUERY/STOP 같은 프로토콜 설계 커밋보다, **연결의 수명을 관리하는 커밋이 훨씬 많다.** "로그아웃 시 웹소켓 닫기", "WebSocket mount/unmount 시 시작·종료하도록 수정", "socket is null 처리"까지, 전부 "연결이 있어야 할 때 없고, 없어야 할 때 있는" 문제들이다. HTTP는 요청이 끝나면 관계도 끝나지만, 웹소켓은 컴포넌트 생명주기·로그인 세션·네트워크 상태라는 세 가지 수명과 동기화를 유지해야 한다. 웹소켓 도입을 고민한다면 프로토콜 설계 시간보다 이 동기화 처리 시간을 크게 잡는 게 현실적이다.

인프라 쪽 흔적도 하나 있다. "websocket proxy서버 express 서버로 생성"이라는 커밋이다. Next.js의 rewrites 프록시에 웹소켓 업그레이드를 맡기기 어려워서, express 서버에서 WS 요청을 백엔드로 전달하게 했다. 이 문제는 [Next.js Proxy와 SSE/WebSocket](/posts/nextjs-proxy-sse-websocket) 글에서 따로 다뤘다.

---

## 토큰이 만료되면 소켓을 새로 연다

연결할 때 쿼리스트링에 실은 액세스 토큰은 연결 도중 바꿀 수 없다. HTTP처럼 axios 인터셉터가 처리해줄 수도 없어서, 웹소켓에는 별도의 갱신 경로를 뒀다. 서버가 만료 코드(`2001`, `2002`)를 보내면 소켓을 닫고, 토큰을 재발급받은 뒤, 새 토큰으로 다시 연결해 실행을 이어간다.

```jsx
// 만료 응답을 받으면 webSocketClose()로 소켓을 닫은 뒤 호출된다
function printResultTabError(type, eventData) {
  const { errorCode } = JSON.parse(eventData);

  if (errorCode === '2001' || errorCode === '2002') {
    UserService.RefreshToken().then((res) => {
      if (res.resultCode === 'SUCC') {
        webSocketLogin(type, res.accessToken); // 새 토큰으로 재연결 후 실행
      } else {
        purge(); // 재발급 실패 시 로그아웃
      }
    });
  }
  // ...
}
```

HTTP 쪽의 재발급은 나중에 [인터셉터 한 곳으로 모았지만](/posts/token-refresh-interceptor), 웹소켓은 여전히 이 경로를 따로 쓴다.

---

## 아쉬운 점: 네트워크가 끊기면 자동으로 다시 붙지 않는다

토큰 만료와 달리 **네트워크가 끊겼을 때의 자동 재연결은 없다.** 하트비트가 5초마다 나가지만 끊김을 복구하지는 않는다. 사용자가 다시 실행을 누르면 그때 재연결하는 방식이라, 실행 중에 연결이 끊기면 받던 결과는 이어받지 못한다.

---

## 정리

- 실행 중단, 스크롤 페이지네이션, 세션 생존 확인은 실행 컨텍스트라는 상태를 공유하는 명령들이라 웹소켓 하나에 실었다.
- 프로토콜은 `reqType` 네 개(INIT/QUERY/STOP/HEARTBEAT)의 JSON 메시지. 인증은 핸드셰이크 헤더 제약 때문에 쿼리스트링.
- 다건 쿼리는 onmessage가 다음 send를 미는 체인으로 순차 전송. 실패하면 체인을 끊는다.
- 실행 제한(maxQueryCnt)은 서버가 INIT 응답으로 내려준다. 정책은 서버에 두고 클라이언트는 따르기만 한다.
- 토큰이 만료되면 소켓을 닫고, 재발급받은 토큰으로 다시 연결해 실행한다.
- 남은 숙제는 네트워크 단절 시 자동 재연결이다.
