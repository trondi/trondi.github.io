---
title: "Monaco에 SQL 언어를 직접 정의했다: Monarch 742줄과 키워드 자동완성"
date: "2026-07-08"
summary: "Trino 문서를 뒤져 키워드를 모으고, Monarch 토크나이저로 하이라이팅을 만들고, 같은 배열로 자동완성까지 등록한 기록. 그리고 Ctrl+/ 주석 토글이 토크나이저가 아니라 languageConfiguration에서 나온다는 걸 배운 이야기."
category: "Project"
tags:
  - Monaco Editor
  - Monarch
  - SQL
  - Autocomplete
featured: false
series: "Monaco Editor 실전"
seriesOrder: 2
---

# Monaco에 SQL 언어를 직접 정의했다: Monarch 742줄과 키워드 자동완성

[지난 글](/posts/monaco-editor-react-setup)에서 에디터를 올렸으니, 이제 SQL답게 보이게 만들 차례다. Monaco에 `sql` 기본 언어가 있긴 하지만 우리 대상은 Trino와 MariaDB였고, Trino 전용 키워드와 내장 함수까지 하이라이팅하려면 언어를 직접 정의하는 게 나았다. 결과물은 `sql.jsx` 한 파일, 742줄이다.

언어 하나를 "만든다"고 하면 거창해 보이는데, Monaco에서 실제로 할 일은 세 가지다. 키워드 목록을 모으고, 토크나이저를 쓰고, 자동완성 provider를 등록하는 것.

---

## 1. 키워드는 공식 문서에서 긁어왔다

Monarch 언어 정의의 뼈대는 결국 단어 목록이다. Trino 422 공식 문서의 SQL statement, 데이터 타입, 예약어 페이지를 기준으로 `keywords`, `operators`, `builtinFunctions` 세 배열을 채웠다.

```js
export const language = {
  defaultToken: 'invalid',
  tokenPostfix: '.sql',
  ignoreCase: true,

  keywords: [
    'SET', 'ALTER TABLE', 'COMMENT ON', 'ANALYZE',
    'CREATE SCHEMA', 'CREATE TABLE', 'CREATE VIEW',
    // ... Trino statement/타입/예약어 기준으로 수백 개
  ],
  operators: [ /* AND, OR, BETWEEN, ... */ ],
  builtinFunctions: [ /* COUNT, SUM, DATE_TRUNC, ... */ ],
  // ...
};
```

여기서 배운 것 하나. 목록을 "어디서 가져왔는지"를 주석으로 남겨두는 게 생각보다 중요하다. 나중에 Trino 버전이 올라가서 키워드가 추가되면, 어느 문서를 다시 봐야 하는지가 코드에 적혀 있어야 한다. 우리는 각 구간마다 참조한 문서 URL을 주석으로 박아뒀다.

이 목록이 한 번에 완성된 것도 아니다. 커밋 이력을 보면 "자동완성 키워드 추가 테스트" 같은 커밋으로 키워드를 몇 개씩 넣어보며 동작을 확인한 흔적이 있고(테스트용으로 넣은 오타 키워드가 커밋 메시지에 그대로 남아 있다), 몇 달 뒤 "자동완성 예약어 목록 수정"이라는 커밋 하나가 `sql.jsx`를 약 2,000줄 규모로 갈아엎는다. 처음 대충 채운 목록을 운영하다가 공식 문서 기준으로 전면 재정비한 시점이 이때다. 위에서 말한 "출처 주석"도 이 재정비의 산물이다.

`tokenPostfix: '.sql'`은 [첫 글](/posts/monaco-editor-react-setup)의 테마 절에서 말한 그것이다. 토크나이저가 뱉는 토큰 이름 뒤에 이 접미사가 붙어서 `keyword.sql`이 되고, 테마 rules는 그 이름으로 매칭한다.

---

## 2. 토크나이저: 다중 단어 키워드라는 복병

Monarch 토크나이저는 정규식 규칙 배열이다. 위에서부터 순서대로 매칭을 시도하고, 먼저 걸린 규칙이 이긴다.

```js
tokenizer: {
  root: [
    { include: '@comments' },
    { include: '@whitespace' },
    { include: '@numbers' },
    { include: '@strings' },
    { include: '@complexIdentifiers' },
    [/[;,.]/, 'delimiter'],
    [/[()]/, '@brackets'],
    // 다중 단어 키워드를 먼저 처리
    [/\b(?:ALTER\s+TABLE|ALTER\s+MATERIALIZED\s+VIEW|SHOW\s+CREATE\s+TABLE)\b/i, 'keyword'],
    // 단일 키워드
    [/\b(?:SELECT|FROM|WHERE|DROP|CREATE)\b/i, 'keyword'],
    // 나머지는 식별자
    [/[a-zA-Z_]\w*/, 'identifier'],
    [/\b\d+(\.\d+)?\b/, 'number'],
  ],
  // ...
}
```

Monarch의 정석은 `cases` 매칭이다. 단어를 하나 잡은 뒤 `'@keywords': 'keyword', '@default': 'identifier'`처럼 배열 멤버십으로 분기하는 방식인데, 이 방식엔 구조적인 한계가 있다. **단어 단위로 잡기 때문에 `ALTER TABLE` 같은 다중 단어 키워드를 하나의 토큰으로 묶지 못한다.** Trino 문법에는 `SHOW CREATE TABLE`처럼 두세 단어짜리 statement가 많아서, 결국 다중 단어 키워드를 정규식으로 먼저 매칭하고 그 아래에 단일 키워드 규칙을 두는 순서 트릭으로 풀었다. 코드에는 `cases` 방식으로 시도했다가 주석 처리한 흔적이 그대로 남아 있다.

`defaultToken: 'invalid'`도 개발 중에는 유용했다. 어떤 규칙에도 안 걸린 텍스트가 invalid 토큰이 되어 눈에 띄니, 토크나이저 구멍을 찾기 쉽다.

---

## 3. 같은 배열로 자동완성까지

하이라이팅에 쓴 배열을 그대로 자동완성 재료로 재활용했다. 등록은 `registerCompletionItemProvider`.

```js
const sugsArr = [
  ...language.keywords,
  ...language.operators,
  ...language.builtinFunctions,
];

monaco.languages.registerCompletionItemProvider(monacoId, {
  provideCompletionItems: function (model, position) {
    const sugs = sugsArr.map((sug) => ({
      label: sug,
      kind: monaco.languages.CompletionItemKind.Property,
      insertText: sug.toUpperCase(),
    }));
    return { suggestions: sugs };
  },
});
```

포인트는 `insertText`의 대문자 변환 하나다. 소문자로 `sel`을 치다 자동완성을 받아도 `SELECT`로 들어간다. SQL 컨벤션(키워드 대문자)을 에디터가 강제해주는 셈이라, 팀 쿼리 스타일이 공짜로 통일됐다.

한계도 분명하다. 이 provider는 커서 위치와 무관하게 항상 전체 목록을 돌려준다. `FROM` 뒤에서는 테이블 이름이, `WHERE` 뒤에서는 컬럼이 떠야 이상적이지만, 그건 SQL 파싱이 필요한 다른 급의 문제다. 우리는 "키워드는 전역 제안, 테이블 이름은 접속 스키마 기준 동적 제안"까지만 갔고, 후자는 [다음 글](/posts/monaco-table-autocomplete)에서 다룬다.

---

## 4. Ctrl+/가 안 되는 이유는 토크나이저가 아니었다

이 글에서 제일 공유하고 싶은 함정이다. 토크나이저에 주석 규칙(`--`, `/* */`)을 다 정의했는데도 Ctrl+/ 주석 토글이 동작하지 않았다.

이유: **토크나이저의 주석 정의는 하이라이팅용일 뿐이다.** 주석 토글이 "이 언어의 라인 주석은 무엇인가"를 물어보는 곳은 따로 있다. `setLanguageConfiguration`이다.

```js
monaco.languages.setLanguageConfiguration(monacoId, {
  comments: {
    lineComment: '--',
    blockComment: ['/*', '*/'],
  },
});
```

이 네 줄을 넣는 순간 Ctrl+/(라인 주석)와 Shift+Alt+A(블록 주석)가 살아난다. Monaco에서 언어는 토크나이저(색칠)와 languageConfiguration(편집 동작)이라는 두 축으로 정의된다는 걸, 이 버그로 배웠다. 괄호 자동 닫기나 자동 들여쓰기 규칙도 다 후자 소속이다. 우리 코드에는 이 사연이 주석으로 박제되어 있다.

---

## 정리

- Monaco 언어 정의의 실체는 배열 세 개(keywords/operators/builtinFunctions)와 토크나이저다. 키워드 출처 문서를 주석으로 남겨라.
- Monarch의 `cases` 매칭은 다중 단어 키워드를 못 잡는다. 정규식 직접 매칭 + 규칙 순서로 풀었다.
- 하이라이팅용 배열은 자동완성 재료로 재활용된다. `insertText` 대문자 변환으로 SQL 컨벤션을 강제할 수 있다.
- 주석 토글·괄호 매칭 같은 편집 동작은 토크나이저가 아니라 `setLanguageConfiguration` 소관이다. 색은 나오는데 동작이 안 되면 이쪽을 봐라.

다음 글: [접속한 스키마의 테이블 이름을 자동완성에 띄우기](/posts/monaco-table-autocomplete).
