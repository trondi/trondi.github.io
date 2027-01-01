---
title: "에디터가 분리되어 보여야 했다: DiffEditor를 못 쓴 diff 화면"
date: "2026-07-08"
summary: "정책 버전 비교 모달은 Monaco DiffEditor 대신 read-only 에디터 두 개로 만들었다. 두 버전이 각각 분리된 패널로 보여야 한다는 디자인 요구가 있었기 때문인데, 그 대가로 diff 하이라이트를 통째로 잃었다. 제약이 도구를 결정한 화면을 코드로 복기한 기록."
category: "Project"
tags:
  - Monaco Editor
  - DiffEditor
  - JSON
  - Retrospective
featured: false
series: "Monaco Editor 실전"
seriesOrder: 6
---

# 에디터가 분리되어 보여야 했다: DiffEditor를 못 쓴 diff 화면

사내 SQL 에디터에는 데이터 접근 정책을 JSON으로 관리하는 화면이 있고, 정책은 버전 이력을 가진다. 운영자가 "v3에서 v5로 오면서 뭐가 바뀌었지?"를 확인하는 버전 비교 모달이 필요했다.

Monaco에는 `DiffEditor`라는 전용 컴포넌트가 있다. 그런데 이 모달은 일반 에디터 두 개를 나란히 놓아 만들었다. 이유는 단순하다. **두 버전이 각각 분리된 패널로 보여야 한다는 디자인 요구**가 있었다. DiffEditor는 좌우를 자기 안에서 처리하는 하나의 위젯이라 그 요구를 만족시킬 수 없었다.

타당한 제약이었다. 다만 그 제약을 받아들이는 순간 함께 사라진 것들이 있었고, 그게 이 화면의 성격을 정했다.

---

## 그 화면은 JSON diff 화면이 아니었다

파일 이름이 `PolicyJsonDiff.jsx`라 JSON을 비교하는 화면처럼 보인다. 실제로는 **정책 버전 전체를 좌우로 비교하는 폼**이고, JSON은 그중 한 항목이다. 모달 안의 필드를 id 기준으로 늘어놓으면 구조가 드러난다.

| 왼쪽 (목록에서 선택한 버전) | 오른쪽 (셀렉트박스로 고른 버전) |
|---|---|
| `modalInfo_policyName` | `policyName` |
| `modalInfo_policyDesc` | `policyDesc` |
| `modalInfo_policyPeiod` | `prePolicyPeriod` |
| `modalInfo_depGrp` | `depGrp` |
| `modalInfo_policyData` (Editor) | `policyData` (Editor) |

정책명·설명·기간·배포그룹이 이미 좌우 2열로 짝지어져 있고, 왼쪽 묶음은 `modalInfo_section_left`로 감싸여 있다. **JSON 에디터는 그 2열 폼의 마지막 행**이다.

이 2열 구조는 이 화면에만 있다. 형제 화면인 정책 상세·배포 상세 모달은 1열에 에디터 하나다. 그리고 2열 폼과 에디터 두 개는 같은 최초 커밋에서 함께 만들어졌다. 화면 전체가 "왼쪽 버전 / 오른쪽 버전"으로 그려졌고, JSON은 그 마지막 행이었다.

디자인 요구도 이 구조와 같은 방향이었다. 정책명·설명·기간이 각각 왼쪽 상자와 오른쪽 상자로 분리되어 있는데 JSON 행만 하나의 통짜 위젯이 되면, 그 행에서만 "두 버전이 각각 있다"는 시각적 대응이 깨진다. DiffEditor는 `renderSideBySide: true`로 두 화면을 나란히 그리긴 하지만, 그건 하나의 위젯 안에서 나뉜 두 창이지 독립된 두 패널이 아니다.

---

## 코드와 전처리

```jsx
// 왼쪽: 현재 선택된 버전
<Editor
  height='500px'
  width='550px'
  defaultLanguage='sql'
  value={state.modalInfoData?.jsonData}
  theme='custom'
  options={{ readOnly: true, /* ... */ }}
/>

// 오른쪽: 비교 대상 버전
<Editor
  height='500px'
  width='550px'
  defaultLanguage='sql'
  value={state.selectedData?.jsonData}
  theme='custom'
  options={{ readOnly: true, /* ... */ }}
/>
```

각 버전 데이터는 이력 API에서 받아온다. 서버가 주는 건 압축된 JSON 문자열이라, 비교 가능한 형태로 만드는 전처리가 한 줄 들어간다.

```js
const jsonData = JSON.stringify(JSON.parse(res?.policyJsonStr), null, 2);
```

파싱했다가 들여쓰기 2칸으로 다시 직렬화하는 것뿐인데, 이게 없으면 한 줄짜리 JSON 두 덩어리를 눈으로 비교하게 된다. diff 화면에서 **정규화가 비교보다 먼저**라는 건 이런 단순한 구현에서도 그대로 성립한다. 여기서 키 순서까지 정렬했다면 "순서만 다르고 내용은 같은" 버전이 달라 보이는 문제도 없앨 수 있었다.

---

## 이상한 디테일: JSON인데 언어가 sql

값은 JSON인데 `defaultLanguage='sql'`이다.

이 프로젝트의 Monaco 세팅([시리즈 첫 글](/posts/monaco-editor-react-setup))은 SQL 에디터가 중심이라, `custom` 테마의 색 규칙이 전부 `keyword.sql` 같은 SQL 토큰에 걸려 있다. 정책 모달이 그 테마와 옵션 뭉치를 그대로 가져오면서 언어 지정까지 따라온 모양새다. JSON의 문자열과 숫자는 SQL 토크나이저로도 얼추 잡히기 때문에 화면상 큰 위화감이 없다. 그래서 오래 남았다.

Monaco에는 `json` 언어가 내장되어 있고 문법 검증까지 해준다. `defaultLanguage='json'` 한 줄이면 됐다. 이건 레이아웃과 아무 상관 없는, 그냥 놓친 부분이다.

---

## DiffEditor였다면 무엇이 공짜였나

JSON 행 하나만 놓고 보면 DiffEditor 쪽이 명백히 낫다.

```jsx
import { DiffEditor } from '@monaco-editor/react';

<DiffEditor
  height='500px'
  language='json'
  original={state.selectedData?.jsonData}   // 비교 기준 버전
  modified={state.modalInfoData?.jsonData}  // 현재 버전
  options={{ readOnly: true, renderSideBySide: true }}
/>
```

이것만으로 따라오는 것들:

- **변경 라인 하이라이트.** 추가·삭제·수정 라인이 색으로 표시된다. 눈으로 두 화면을 왕복하며 다른 곳을 찾아야 한다는, 지금 구현의 최대 약점이 사라진다.
- **정렬(alignment).** 한쪽에만 있는 블록이 있으면 반대쪽에 빈 공간을 넣어 라인을 맞춘다. 에디터 두 개 방식은 스크롤이 조금만 어긋나도 비교가 무너진다.
- **스크롤 동기화.** 지금은 양쪽을 따로 스크롤한다.
- **인라인 모드.** `renderSideBySide: false`면 unified 뷰가 된다.

하나 짚어두면, 라이브러리 탓은 아니었다. 이 모달의 최초 커밋 시점 `package.json`은 이미 `@monaco-editor/react` 4.5.2였고 그 버전은 `DiffEditor`를 정상적으로 export한다. 버전을 올렸으면 해결됐을 문제가 아니라, 화면이 요구한 형태가 이 컴포넌트와 맞지 않았던 것이다.

---

## 다른 프로젝트에서는 처음부터 DiffEditor로 갔다

나중에 다른 제품에서 설정 파일 버전 비교 화면을 만들 때는 시작부터 DiffEditor였다.

```tsx
<DiffEditor
  language='yaml'
  original={fileData}
  modified={diffVerFileData}
  keepCurrentOriginalModel
  keepCurrentModifiedModel
  theme='diff-custom-theme'
  onMount={(editor) => {
    // 원본/수정본 에디터를 각각 꺼내 옵션을 준다
    editor.getOriginalEditor().updateOptions({ fontSize: 14 });
    editor.getModifiedEditor().updateOptions({ readOnly: !editable });
  }}
/>
```

`defineTheme`에서 `diffEditor.insertedTextBackground` / `removedTextBackground`를 지정하면 추가·삭제 라인 색도 원하는 대로 바꿀 수 있고, `getOriginalEditor()` / `getModifiedEditor()`로 양쪽 인스턴스를 따로 꺼내 한쪽만 편집 가능하게 만들 수도 있다. 에디터 두 개를 손으로 나열해서는 흉내 내기 번거로운 지점이다.

두 화면의 차이는 **무엇을 보여주는 화면인가**이다. 이쪽은 화면 전체가 "파일 두 버전의 차이"라서 diff 위젯 하나가 화면을 다 채워도 됐다. 정책 모달은 "정책 정보를 좌우로 비교하는 폼"이었고 JSON은 그중 한 행이라, 그 행만 통짜 위젯이 될 수 없었다. 같은 라이브러리를 쓰고도 도구 선택이 갈린 건 화면이 요구한 형태가 달랐기 때문이다.

좋은 API가 있다는 것과 그 API를 쓸 수 있는 화면이라는 것은 다른 문제다. DiffEditor는 "이 화면은 두 버전의 차이를 보여주는 화면"일 때 가장 잘 맞고, 비교 폼의 한 행일 때는 그렇지 않다. 도구를 고르기 전에 화면이 무엇을 요구하는지부터 보는 게 순서다.

---

## 정리

- `PolicyJsonDiff`는 JSON diff 화면이 아니라 정책 버전 전체를 좌우로 비교하는 폼이고, JSON 에디터는 그 마지막 행이다. 폼과 에디터 두 개는 같은 커밋에서 함께 만들어졌다.
- 두 버전이 분리된 패널로 보여야 한다는 디자인 요구 때문에 DiffEditor를 쓸 수 없었다. 타당한 제약이지만, 그 대가로 diff 하이라이트·라인 정렬·스크롤 동기화가 전부 사라졌다.
- 라이브러리 버전 문제는 아니었다. 최초 커밋 시점에도 `DiffEditor`는 있었다.
- JSON에 `defaultLanguage='sql'`이 붙어 있는 건 레이아웃과 무관하게 그냥 놓친 부분이다. 세팅을 통째로 복사할 때 딸려오는 것들을 점검하자.
- diff 화면은 비교 알고리즘보다 정규화(pretty-print, 키 정렬)가 먼저다.
