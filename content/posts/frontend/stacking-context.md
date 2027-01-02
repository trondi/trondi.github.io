---
title: "Stacking Context: z-index가 왜 가끔 말을 안 듣는가"
date: "2026-04-19"
summary: "z-index를 높게 설정했는데도 요소가 가려지는 이유는 Stacking Context 때문이다. 어떤 CSS 속성이 새로운 Stacking Context를 만드는지, 어떻게 디버깅하는지 정리했다."
category: "Frontend"
tags:
  - CSS
  - z-index
  - Stacking Context
  - Layout
featured: false
---

# Stacking Context: z-index가 왜 가끔 말을 안 듣는가

모달을 만들었는데 다른 요소에 가린다. `z-index: 9999`를 줬는데도 소용없다. 이 문제의 원인은 거의 항상 Stacking Context다.

---

## z-index는 같은 Stacking Context 안에서만 비교된다

```html
<div class="parent-a" style="position: relative; z-index: 1">
  <div class="child-a" style="position: relative; z-index: 100">
    z-index 100
  </div>
</div>

<div class="parent-b" style="position: relative; z-index: 2">
  <div class="child-b" style="position: relative; z-index: 1">
    z-index 1
  </div>
</div>
```

`child-a`의 `z-index`는 100이고 `child-b`는 1이지만, **`child-b`가 `child-a` 위에 표시된다.**

`child-a`가 속한 `parent-a`의 `z-index`는 1이고, `child-b`가 속한 `parent-b`의 `z-index`는 2이기 때문이다. 부모 Stacking Context끼리 먼저 비교하고, 자식의 `z-index`는 그 안에서만 유효하다.

```diagram
stacking-context-order
```

---

## Stacking Context를 만드는 조건

문서의 루트인 `html`은 항상 Stacking Context를 만든다. 그 밖에는 아래 조건에 해당하는 요소가 새로 만든다. `z-index`가 동작하지 않을 때 이 목록 중 하나가 원인인 경우가 많다. 전체 조건은 [MDN 문서](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Positioned_layout/Stacking_context)에서 볼 수 있다.

**가장 흔한 경우:**
```css
/* position이 있고 z-index가 auto가 아닌 경우 */
position: relative; z-index: 1;
position: absolute; z-index: 0;
position: fixed; /* z-index 없어도 생성 */
position: sticky; /* z-index 없어도 생성 */
```

**flex나 grid의 자식인 경우:**
```css
.parent { display: flex; } /* grid도 같다 */
.child  { z-index: 1; }    /* position이 없어도 z-index가 적용되고 생성 */
```

**덜 알려진 경우:**
```css
opacity: 0.99;           /* opacity가 1 미만인 경우 */
transform: translateX(0); /* transform이 none이 아닌 경우 */
scale: 1;                 /* scale, rotate, translate도 none이 아니면 생성 */
filter: blur(0px);        /* filter가 none이 아닌 경우 */
backdrop-filter: blur(8px); /* 반투명 헤더에서 자주 쓴다 */
clip-path: circle(50%);   /* clip-path, mask, perspective도 같다 */
mix-blend-mode: multiply; /* normal이 아닌 경우 */
will-change: transform;   /* 위 속성들처럼 생성 조건인 속성을 지정한 경우 */
isolation: isolate;       /* 명시적으로 Stacking Context 생성 */
```

`transform: translateX(0)`처럼 값이 "아무것도 안 하는" 경우에도 Stacking Context가 생성된다.

---

## 실제 문제 사례

### 사례 1: 모달이 헤더에 가린다

```html
<header class="header">헤더</header>

<main class="content">
  <div class="modal">모달</div>
</main>
```

```css
.header {
  position: sticky;
  top: 0;
  z-index: 10;
}

.content {
  position: relative;
  z-index: 0; /* 여기서 Stacking Context 생성 */
}

.modal {
  position: fixed;
  inset: 0;
  z-index: 1000; /* .content 안에서만 유효 */
}
```

모달의 `z-index`는 1000이지만 헤더에 가린다. 모달이 `.content`의 Stacking Context 안에 갇혀 있어서, 헤더와 비교되는 값은 모달의 1000이 아니라 `.content`의 0이기 때문이다. 모달의 `z-index`를 더 올려도 결과는 같다.

`.content`에 `z-index`가 꼭 필요하지 않다면 지우면 된다. 지울 수 없다면 모달을 `.content` 밖으로 옮긴다. React에서는 [createPortal](https://react.dev/reference/react-dom/createPortal)로 `body` 바로 아래에 렌더링하는 방법을 많이 쓴다.

```jsx
createPortal(<div className="modal">모달</div>, document.body);
```

### 사례 2: 마우스를 올리면 카드 안의 메뉴가 가려진다

```css
.card {
  transition: transform 0.3s;
}

.card:hover {
  transform: scale(1.05); /* 호버하는 동안 Stacking Context 생성 */
}

.card .menu {
  position: absolute;
  z-index: 10;
}

.banner { /* 카드 다음에 오는 요소 */
  position: relative;
  z-index: 1;
}
```

평소에는 메뉴의 10과 배너의 1이 직접 비교되어 메뉴가 위에 나온다. 카드에 마우스를 올리면 `transform` 때문에 카드가 Stacking Context를 만들고, 메뉴의 10은 카드 안에서만 유효해진다. 이제 배너와 비교되는 것은 카드다. 카드는 `z-index: 0`인 것처럼 취급되므로 메뉴까지 함께 배너 아래로 내려간다.

카드 자체의 순서를 올리면 해결된다.

```css
.card:hover {
  position: relative;
  z-index: 2; /* 배너보다 높게 */
  transform: scale(1.05);
}
```

### 사례 3: 툴팁이 다 나타난 순간 뒤로 숨는다

```css
.tooltip {
  opacity: 0;
  transition: opacity 0.2s;
  z-index: 500; /* position이 없어서 적용되지 않음 */
}

.tooltip.visible {
  opacity: 1;
}
```

이 `z-index: 500`은 처음부터 적용되지 않는다. `z-index`는 `position`이 `static`이 아닌 요소나 flex, grid의 자식에만 [적용되기 때문이다](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/z-index).

그런데도 나타나는 동안에는 제대로 동작하는 것처럼 보인다. `opacity`가 1보다 작으면 Stacking Context가 생겨서, 겹쳐 있는 일반 요소보다 위에 그려지기 때문이다. `opacity`가 1이 되는 순간 Stacking Context가 사라지고, 툴팁은 뒤에 오는 요소에 가려진다.

`position`을 지정하면 `z-index`가 적용되고, `opacity` 값과 관계없이 순서가 유지된다.

```css
.tooltip {
  position: absolute;
  z-index: 500;
  opacity: 0;
  transition: opacity 0.2s;
}
```

---

## isolation: isolate로 의도적으로 Stacking Context 만들기

외부 `z-index` 경쟁에서 컴포넌트를 격리하고 싶을 때 사용한다. `position`이나 `z-index`를 바꾸지 않고 Stacking Context만 만든다.

```css
/* 이 컴포넌트 내부의 z-index 전쟁이 외부에 영향을 주지 않음 */
.card-component {
  isolation: isolate;
}

.card-component .overlay {
  z-index: 10; /* card-component 안에서만 유효 */
}
```

라이브러리 컴포넌트나 재사용 가능한 컴포넌트에서 `z-index` 충돌을 방지하는 패턴으로 유용하다.

---

## 디버깅 방법

### 부모를 거슬러 올라가며 확인

가려지는 요소에서 시작해 부모 중 누가 Stacking Context를 만드는지 찾는다. Elements 패널에서 요소를 선택하고 Computed 탭에서 `transform`, `opacity`, `filter` 같은 속성이 예상치 못하게 적용되어 있는지 본다.

부모가 많다면 Console에서 한 번에 확인할 수 있다. Elements 패널에서 요소를 선택한 뒤 아래 코드를 실행한다. `$0`은 현재 선택한 요소를 가리킨다.

```js
const props = [
  "transform", "translate", "scale", "rotate",
  "filter", "backdropFilter", "perspective", "clipPath",
];

for (let el = $0; el; el = el.parentElement) {
  const s = getComputedStyle(el);
  const parent = el.parentElement && getComputedStyle(el.parentElement);
  const zIndexApplies = s.position !== "static" || /flex|grid/.test(parent?.display);

  const reasons = [
    /fixed|sticky/.test(s.position) && `position: ${s.position}`,
    zIndexApplies && s.zIndex !== "auto" && `z-index: ${s.zIndex}`,
    s.opacity < 1 && `opacity: ${s.opacity}`,
    ...props.filter((name) => s[name] && s[name] !== "none"),
    s.mixBlendMode !== "normal" && "mix-blend-mode",
    s.isolation === "isolate" && "isolation",
    s.willChange !== "auto" && `will-change: ${s.willChange}`,
  ].filter(Boolean);

  if (reasons.length) console.log(el, reasons.join(", "));
}
```

출력된 요소가 Stacking Context를 만드는 후보다. 맨 처음에는 선택한 요소 자신이 나올 수도 있다. 가리는 쪽 요소에서도 같은 코드를 실행해 보면, 두 요소가 어느 부모에서 갈라져 비교되는지 알 수 있다. `will-change`는 값에 따라 Stacking Context를 만들지 않을 수도 있으니, 출력되면 값까지 확인한다. 자주 만나는 조건만 검사하므로 `mask` 같은 나머지 조건은 MDN 목록에서 확인한다.

### Layers 패널은 용도가 다르다

DevTools의 [Layers 패널](https://developer.chrome.com/docs/devtools/layers)은 페이지를 3D로 보여주지만, 여기에 나오는 것은 Stacking Context가 아니라 **합성 레이어**다. 합성 레이어는 브라우저가 따로 칠해 두고 합치는 단위이고, Stacking Context를 만든 요소가 모두 합성 레이어가 되지는 않는다. `z-index` 문제를 찾을 때보다 레이어가 너무 많이 생기는 성능 문제를 볼 때 쓴다.

### 임시로 격리

문제 요소에 `isolation: isolate`를 추가하거나 부모에 `z-index`를 명시해서 범위를 좁혀가며 원인을 찾는다.

---

## 정리

`z-index`가 말을 안 들을 때 확인할 것:

1. **같은 Stacking Context 안에 있는가?** 부모가 다른 Stacking Context를 만들고 있지 않은가
2. **부모에 `transform`, `opacity`, `filter`, `will-change`가 있는가?** 값이 "아무것도 안 한다"고 생각해도 Stacking Context를 만든다
3. **`position: sticky` / `fixed`가 있는가?** `z-index` 없이도 Stacking Context가 생긴다
4. **`z-index`가 적용되는 요소인가?** `position`이 `static`이고 flex나 grid의 자식도 아니라면 `z-index`는 무시된다

`z-index`를 무작정 올리는 것은 해결책이 아니다. Stacking Context 구조를 이해하고 원인을 찾는 것이 올바른 접근이다.

---

## 참고 문서

- [MDN: Stacking context](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Positioned_layout/Stacking_context)
- [MDN: z-index](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/z-index)
- [MDN: isolation](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/isolation)
- [MDN: will-change](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/will-change)
- [React createPortal](https://react.dev/reference/react-dom/createPortal)
- [Chrome DevTools Layers 패널](https://developer.chrome.com/docs/devtools/layers)
