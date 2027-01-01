---
title: "커서가 놓인 SQL 한 건만 실행하기: 세미콜론 split의 함정"
date: "2026-07-08"
summary: "Ctrl+Enter 단건 실행의 뒷단. 문자열 리터럴 안의 세미콜론 때문에 split(';')이 무너지는 지점에서 시작해, 커서 기준 prefix/suffix 분리와 정규식 기반 쿼리 추출까지. Monaco 시리즈에서 가장 SQL스러운 글."
category: "Project"
tags:
  - Monaco Editor
  - SQL
  - Regex
  - Parsing
featured: false
series: "Monaco Editor 실전"
seriesOrder: 5
---

# 커서가 놓인 SQL 한 건만 실행하기: 세미콜론 split의 함정

[단축키 글](/posts/monaco-editor-shortcuts)에서 Ctrl+Enter에 "단건 실행"을 걸었다고 했다. 그런데 "단건"이 뭔가? 에디터에는 쿼리가 여러 개 적혀 있고, 사용자는 그중 하나에 커서를 두고 Ctrl+Enter를 누른다. 에디터는 **커서가 놓인 그 쿼리 하나**를 알아내서 보내야 한다.

DataGrip 같은 툴이 아무렇지 않게 해주는 이 동작을 직접 구현해보면, 생각보다 층이 많다.

---

## 1차 시도: split(';')은 바로 무너진다

가장 순진한 접근은 전체 텍스트를 세미콜론으로 자르고, 커서 위치가 몇 번째 조각에 속하는지 세는 것이다. 이건 다음 쿼리 앞에서 무너진다.

```sql
SELECT * FROM logs WHERE msg = 'done; retry later';
UPDATE users SET bio = "a;b;c" WHERE id = 1;
```

문자열 리터럴 안의 세미콜론이 문장 구분자로 오인된다. 첫 쿼리가 `'done` 에서 잘리는 순간 뒤는 전부 엉킨다.

그래서 자르는 도구부터 바꿨다. split 대신 **"세미콜론이 아니거나, 따옴표로 감싸진 덩어리"를 통째로 매칭**하는 정규식이다.

```js
const semicolonRegex = /(?:[^;"']|"[^"]*"|'[^']*')+/g;
text.match(semicolonRegex); // 쿼리 조각 배열
```

해부하면 세 갈래 대안의 반복이다.

- `[^;"']`: 세미콜론도 따옴표도 아닌 보통 문자
- `"[^"]*"`: 큰따옴표 문자열을 통째로 (안의 `;`는 그냥 내용물)
- `'[^']*'`: 작은따옴표 문자열을 통째로

이 셋 중 하나에 해당하는 문자를 최대한 이어 붙인 덩어리가 쿼리 하나가 된다. 세미콜론은 어느 갈래에도 못 걸리므로 자연스럽게 경계가 된다. "구분자로 자르지 말고, 구분자가 아닌 것을 매칭하라." 이 뒤집기가 이 글의 첫 번째 교훈이다.

---

## 2차 문제: 주석 처리

주석 안에도 세미콜론과 따옴표가 있을 수 있다. 추출 전에 주석을 밀어버리는 전처리를 둔다. 라인 주석으로 시작하는 줄은 공백으로 치환하고(줄 번호 좌표를 보존해야 하므로 삭제가 아니라 치환이다), 서버 전송 직전에는 블록 주석까지 정규식으로 걷어낸다.

```js
export function getEditorAllContentArr(allContent) {
  return allContent?.split('\n').map((line) =>
    line.trim().startsWith('--') ? ' ' : line
  );
}

// 전송 직전: 블록/라인 주석 제거 후 쿼리 분리
const commentRegex = /\/\*[\s\S]*?\*\/|--.*?(?:\r|$)/g;
const finalSql = queryText
  .replace(commentRegex, '')
  .replaceAll('\r', '')
  .replaceAll('\t', ' ')
  .replace(/ +/g, ' ')
  .trim()
  .match(semicolonRegex);
```

주석을 지우지 않으면 "주석 처리해둔 옛 쿼리"가 실행 대상으로 잡히는 사고가 난다. 실제로 개발 중에 겪었고, 그래서 전처리가 먼저다.

---

## 본론: 커서 기준 prefix/suffix 분리

이제 커서가 놓인 쿼리를 찾는다. 아이디어는 이렇다. **커서를 기준으로 문서를 앞(prefix)과 뒤(suffix)로 자른 다음, prefix의 마지막 조각과 suffix의 첫 조각을 이어 붙이면 그게 커서가 올라탄 쿼리다.**

말보다 그림이 빠르다. 커서 위치별로 어떤 조각이 선택되는지 네 가지 경우를 보자.

```diagram
monaco-cursor-extraction
```

```js
const setSingleQuery = () => {
  const selection = ed.getSelection();
  const cursorLine = selection.positionLineNumber;
  const cursorCol = selection.positionColumn;

  const lines = getEditorAllContentArr(ed.getModel().getValue());

  let prefix = '';
  let suffix = '';
  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    const str = line + '\n';
    if (lineNo < cursorLine) prefix += str;
    else if (lineNo > cursorLine) suffix += str;
    else {
      // 커서가 있는 줄은 컬럼 기준으로 쪼갠다
      prefix += str.substring(0, cursorCol - 1);
      suffix += str.substring(cursorCol - 1);
    }
  });

  // prefix가 ;로 끝나면 커서는 새 쿼리의 시작점이므로 앞쪽은 버린다
  const usePrefix = prefix.length > 0 && !prefix.trim().endsWith(';');
  // suffix가 ;로 시작하면 커서는 쿼리의 끝이므로 뒤쪽은 버린다
  const useSuffix = suffix.length > 0 && !suffix.trim().startsWith(';');

  const prefixQuery = usePrefix
    ? lastOf(prefix.match(semicolonRegex)) : '';
  const suffixQuery = useSuffix
    ? suffix.match(semicolonRegex)[0] : '';

  let result = prefixQuery + suffixQuery;
  if (result.trim().length === 0) {
    // 커서가 쿼리 밖(맨 끝 빈 줄 등)이면 마지막 쿼리로 폴백
    const queries = ed.getModel().getValue().match(semicolonRegex);
    result = queries?.[queries.length - 1] ?? '';
  }
  contents.current.singleQuery = result;
};
```

경계 조건 두 개가 이 로직의 디테일이다. prefix가 세미콜론으로 **끝나면** 커서 앞은 이미 완결된 쿼리라 이어 붙이면 안 되고, suffix가 세미콜론으로 **시작하면** 커서가 쿼리의 끝에 있다는 뜻이라 뒤를 붙이면 안 된다. 이 두 검사를 빼먹으면 `쿼리1;커서쿼리2;` 배치에서 쿼리 1이나 2가 통째로 딸려 들어온다.

그리고 아무 쿼리에도 안 걸린 경우(문서 맨 끝 빈 줄에 커서가 있을 때가 대표적) 마지막 쿼리로 폴백한다. "방금 쓴 쿼리 끝에서 바로 Ctrl+Enter"라는 가장 흔한 동선이 이 폴백 덕에 자연스러워진다.

이런 경계값은 늘 뒤늦게 발견된다. 커밋 이력에 "editor 처음 빈 쿼리 실행 시 에러모달 노출"이라는 수정이 남아 있는데, 내용을 열어보면 `queryText.trim()` 추가 한 줄이다. 공백과 개행만 있는 내용을 실행하면 길이 검사(`length <= 0`)를 통과해버려서 빈 쿼리가 서버까지 갔던 것이다. 커서 위치, 선택 영역, 주석까지 다 처리해놓고 "아무것도 안 쓴 에디터에서 실행을 누르면?"이라는 제일 단순한 케이스가 마지막에 잡혔다.

---

## 갱신 시점: 계산은 미리 해둔다

이 계산을 Ctrl+Enter 누르는 순간에 하지 않는다. 커서가 움직일 만한 이벤트마다 미리 계산해서 ref에 담아두고, 실행 시점엔 꺼내 쓰기만 한다.

```js
ed.getModel().onDidChangeContent(() => setSingleQuery());
ed.onMouseUp(() => { dragSelection(); setSingleQuery(); });
ed.onKeyUp(() => { dragSelection(); setSingleQuery(); });
```

`dragSelection`은 또 하나의 규칙을 위해 있다. **드래그로 선택한 영역이 있으면 커서 추론보다 선택 영역이 우선**이다. 사용자가 명시적으로 범위를 지정했는데 에디터가 "커서 기준으로는 이 쿼리인데요"라고 우기면 안 된다. 선택 텍스트 끝의 세미콜론만 떼고 그대로 실행 대상으로 삼는다.

```js
function dragSelection() {
  const selection = ed.getSelection();
  let selectedText = ed.getModel().getValueInRange(selection).trim();
  if (selectedText.endsWith(';')) {
    selectedText = selectedText.slice(0, -1);
  }
  contents.current.selected = selectedText;
}

// 실행 시: 선택 영역 > 커서 추론
function getQueries(type) {
  if (type === 'single') {
    return contents.current.selected || contents.current.singleQuery;
  }
  // ...
}
```

---

## 남은 구멍들

정직하게 적어두면, 이 구현은 완벽한 SQL 파서가 아니라 실용적 근사다.

- 이스케이프된 따옴표(`'it''s'`, `\'`)는 정규식이 못 다룬다. 문자열이 중간에 닫힌 것으로 오인될 수 있다.
- 라인 주석 전처리가 `--`로 **시작하는 줄**만 지운다. `SELECT 1; -- memo`처럼 코드 뒤에 붙는 주석은 전송 직전 정규식 단계에서만 걸러진다.
- 백틱 식별자, 달러 쿼팅($$) 같은 방언은 스코프 밖이다.

제대로 하려면 토크나이저 기반 문장 분리(sql-parser 계열)로 가야 하지만, 사내 툴에서 실제로 문제가 된 케이스는 위 근사로 전부 커버됐다. "파서를 도입할 만큼 아픈가"를 기준으로 멈출 지점을 정했다.

---

## 정리

- 세미콜론 split은 문자열 리터럴에서 무너진다. `/(?:[^;"']|"[^"]*"|'[^']*')+/g`처럼 구분자로 자르지 말고 구분자가 아닌 덩어리를 매칭하라.
- 커서 기준 prefix/suffix로 자르고, prefix 마지막 조각 + suffix 첫 조각이 커서가 올라탄 쿼리다. 세미콜론 경계 조건 두 개가 핵심 디테일.
- 계산은 커서 이벤트마다 미리, 실행 시점엔 꺼내 쓰기만. 드래그 선택은 항상 커서 추론을 이긴다.
- 완벽한 파서가 아니라 근사다. 어디까지 커버하고 어디서 멈출지를 명시적으로 정했다.

다음 글은 이렇게 추출한 쿼리가 실제로 실행되는 통로다: [웹소켓으로 쿼리 실행 파이프라인 만들기](/posts/editor-websocket-query-execution).
