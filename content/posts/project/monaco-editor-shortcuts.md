---
title: "Monaco 단축키 구현: addAction과 KeyMod 비트 조합"
date: "2026-07-08"
summary: "Ctrl+Enter 단건 실행, Ctrl+Shift+Enter 전체 실행을 editor.addAction으로 등록한 기록. KeyMod를 비트 OR로 조합하는 방식, CtrlCmd와 WinCtrl의 차이, 그리고 run 콜백이 물게 되는 stale closure까지."
category: "Project"
tags:
  - Monaco Editor
  - Keyboard Shortcut
  - React
  - UX
featured: false
series: "Monaco Editor 실전"
seriesOrder: 4
---

# Monaco 단축키 구현: addAction과 KeyMod 비트 조합

SQL 에디터에서 실행 버튼을 마우스로 누르는 사람은 없다. DBeaver든 DataGrip이든 손은 Ctrl+Enter를 기억한다. 이번 글은 smartsql 에디터에 실행 단축키를 붙인 기록이다. 등록 자체는 몇 줄인데, 그 몇 줄 주변에 알아둘 것들이 꽤 있었다.

---

## addAction으로 등록한다

Monaco에서 단축키를 붙이는 API는 두 가지다. `addCommand`는 키 바인딩에 콜백만 거는 저수준 API고, `addAction`은 id·label을 가진 "액션"을 등록한다. 액션으로 등록하면 F1 커맨드 팔레트와 우클릭 컨텍스트 메뉴에도 노출될 수 있어서, 특별한 이유가 없으면 addAction이 낫다.

에디터 인스턴스에 붙이는 것이라 등록 위치는 `onMount` 콜백이다. [첫 글](/posts/monaco-editor-react-setup)에서 나눈 구분 그대로, 언어와 테마는 전역 초기화이고 단축키는 인스턴스 설정이다.

```jsx
function handleEditorDidMount(editor, monaco) {
  // 전체 실행
  editor.addAction({
    id: 'runActionMulti',
    label: 'RunMulti',
    keybindings: [
      monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter,
      monaco.KeyMod.WinCtrl | monaco.KeyMod.Shift | monaco.KeyCode.Enter,
    ],
    run: function (ed) {
      webSocketLogin('multi');
    },
  });

  // 단건 실행 (커서 위치 기준)
  editor.addAction({
    id: 'runActionSingle',
    label: 'RunSingle',
    keybindings: [
      monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter,
      monaco.KeyMod.WinCtrl | monaco.KeyCode.Enter,
    ],
    run: function (ed) {
      webSocketLogin('single');
    },
  });
}
```

Ctrl+Enter는 커서가 놓인 쿼리 한 건, Ctrl+Shift+Enter는 에디터 전체 쿼리 실행이다. "커서가 놓인 쿼리 한 건"을 어떻게 알아내는지는 그 자체로 글 하나 분량이라 [별도 글](/posts/monaco-cursor-query-extraction)로 뺐다.

---

## keybinding은 숫자 하나다: 비트 OR의 의미

`monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter`라는 표기가 처음엔 낯설다. 정체는 단순하다. **keybinding은 32비트 정수 하나**이고, 하위 비트에 키 코드, 상위 비트에 수정자(modifier) 플래그가 산다.

| 상수 | 값 (개념적으로) |
|---|---|
| `KeyMod.CtrlCmd` | 2048 (1 << 11) |
| `KeyMod.Shift` | 1024 (1 << 10) |
| `KeyMod.Alt` | 512 (1 << 9) |
| `KeyMod.WinCtrl` | 256 (1 << 8) |
| `KeyCode.Enter` | 3 |

그래서 `CtrlCmd | Shift | Enter`는 "플래그 세 개가 켜진 정수"다. 배열로 여러 바인딩을 주면 같은 액션에 복수 단축키가 걸린다.

여기서 `CtrlCmd`와 `WinCtrl`의 구분이 중요하다. 둘 다 OS에 따라 다르게 해석된다. **CtrlCmd**는 Windows/Linux에서는 Ctrl, macOS에서는 Cmd다. **WinCtrl**은 macOS에서는 Ctrl, Windows에서는 Windows 키다. 이름처럼 "Windows의 Ctrl"이 아니라는 점에 주의해야 한다. 우리는 두 바인딩을 다 걸어서, macOS 사용자가 Cmd+Enter를 누르든 Ctrl+Enter를 누르든 실행되게 했다. DB 툴을 여러 개 쓰는 사람들의 손버릇이 제각각이라 이게 편하다.

---

## Enter 계열 단축키의 함정: 자동완성 위젯

Ctrl+Enter를 걸고 나서 알게 된 것. 에디터 안 단축키는 **컨텍스트에 따라 먹는 대상이 달라진다.** 자동완성 목록이 열려 있을 때 Enter는 제안 확정에 쓰이고, find 위젯이 열려 있으면 또 다르다. addAction에는 `precondition`이라는 필드가 있어서 "suggest 위젯이 닫혀 있을 때만" 같은 조건(`!suggestWidgetVisible`)을 걸 수 있다.

우리는 수정자(Ctrl)가 붙은 조합이라 실사용에서 충돌이 거의 없어 precondition 없이 뒀지만, Enter 단독이나 Tab 같은 키에 액션을 걸 생각이라면 이 필드부터 봐야 한다.

---

## run 콜백과 stale closure

React에서 addAction을 쓸 때 진짜 조심할 부분은 키 코드가 아니라 **클로저**다. `onMount`는 마운트 시 한 번 실행되고, 그때의 `run` 콜백이 그대로 등록된다. 콜백이 컴포넌트의 state를 직접 참조하면 마운트 시점 값에 얼어붙는다.

우리 코드가 이 문제를 피해간 건 두 가지 구조 덕이다.

1. 에디터 내용을 state가 아니라 ref(`contents.current`)로 관리한다. run 콜백이 실행되는 시점에 항상 최신 값을 읽는다.
2. run이 부르는 `webSocketLogin`도 내부에서 ref(`ws.current`, `isPluggedRef`)를 읽는다. 연결 상태 같은 최신성이 중요한 값은 전부 ref를 경유한다.

state를 써야 하는 상황이라면 `useRef`로 미러를 만들어 effect에서 동기화하는 패턴(`isPluggedRef.current = isPlugged`)이 필요하다. 실제로 우리 코드에 그 미러가 있다. "Monaco 콜백 안에서는 state를 직접 믿지 말 것"이 한 줄 요약이다.

---

## 히스토리: 도입 열흘 만의 대수술

커밋 이력이 이 기능의 실제 난이도를 말해준다. 단축키 도입 커밋("feat: 단축키 단일 실행, 멀티 실행")은 딱 39줄짜리였다. 위의 addAction 두 개가 전부다. 그런데 열흘 뒤에 "단축키, 실행버튼 단일 실행 시 동작 상이 수정"이라는 커밋이 editor.jsx를 **191줄** 규모로 갈아엎는다.

같은 "단일 실행"인데 단축키로 누를 때와 툴바 버튼으로 누를 때 동작이 달랐다는 얘기다. 실행 진입점이 둘이 되는 순간, 각 진입점이 "실행할 쿼리"를 따로 계산하고 있으면 두 경로는 반드시 어긋난다. 그 수정이 실행 대상 계산을 한 경로로 모으는 정리였고, 지금의 구조가 그 결과물이다. 커서 이벤트마다 `contents.current`에 미리 계산해두고, 어느 진입점이든 같은 값을 읽는다. 단축키 등록 자체는 39줄이지만, "버튼과 단축키가 항상 같은 일을 하게 만드는 것"이 진짜 작업이었던 셈이다.

---

## Ctrl+/는 등록한 적이 없다

주석 토글(Ctrl+/)은 addAction으로 등록한 게 아니다. Monaco에 내장된 액션이고, 우리가 한 일은 언어 설정에 "이 언어의 주석 문법"을 알려준 것뿐이다.

```js
monaco.languages.setLanguageConfiguration(monacoId, {
  comments: {
    lineComment: '--',
    blockComment: ['/*', '*/'],
  },
});
```

이 설정이 없으면 Ctrl+/를 눌러도 아무 일도 일어나지 않는다. 하이라이팅용 토크나이저의 주석 정의와는 완전히 별개라는 게 함정인데, 자세한 사연은 [키워드 등록 글](/posts/monaco-sql-keywords)에 적었다. 찾기/바꾸기(Ctrl+F), 멀티 커서(Alt+클릭, `multiCursorModifier: 'alt'` 옵션으로 지정), 줄 복사 같은 것도 전부 내장이라 등록할 필요가 없다. **커스텀 단축키를 붙이기 전에, 그 기능이 이미 내장 액션으로 있는지부터 확인하는 게 순서다.**

---

## 정리

- 단축키는 `onMount`에서 `editor.addAction`으로. id/label이 있어 커맨드 팔레트에도 노출된다.
- keybinding은 `KeyMod | KeyCode` 비트 OR로 만든 정수 하나. `CtrlCmd`는 Windows의 Ctrl과 macOS의 Cmd, `WinCtrl`은 Windows의 Windows 키와 macOS의 Ctrl이다.
- Enter/Tab 계열은 suggest 위젯 등과 충돌할 수 있다. `precondition`으로 조건을 걸 수 있다.
- run 콜백은 마운트 시점 클로저다. 최신 값이 필요하면 ref를 경유하라.
- 주석 토글은 액션 등록이 아니라 `languageConfiguration.comments` 설정으로 활성화된다.

다음 글: [Ctrl+Enter가 실행할 "커서가 놓인 쿼리 한 건"을 찾아내는 법](/posts/monaco-cursor-query-extraction).
