---
title: "Web Vitals: LCP·CLS·INP 측정하고 개선하기"
date: "2026-04-19"
summary: "Google이 정의한 Core Web Vitals 세 가지, LCP·CLS·INP가 각각 무엇을 측정하는지, 어떻게 확인하고 어디서 개선할 수 있는지 정리했다."
category: "Frontend"
tags:
  - Performance
  - Web Vitals
  - LCP
  - CLS
  - INP
featured: false
---

# Web Vitals: LCP · CLS · INP

Core Web Vitals는 Google이 정의한 사용자 경험 지표 세 가지다. 검색 순위에도 영향을 주지만, 그보다 사용자가 실제로 느끼는 성능을 수치로 표현한다는 점에서 의미가 있다.

세 지표 모두 실제 방문 기록의 [75번째 백분위수](https://web.dev/articles/defining-core-web-vitals-thresholds)로 판정한다. 방문 100번을 빠른 순서로 줄 세웠을 때 75번째에 오는 값이다. 이 값이 Good 기준을 만족하면 방문 네 번 중 세 번 이상이 좋은 경험이었다는 뜻이다.

모바일과 데스크톱은 나눠서 보고, [세 지표가 모두 Good이어야](https://web.dev/articles/vitals) Core Web Vitals를 통과한다. 내 컴퓨터에서 한 번 잰 값이 좋다고 해서 통과한 것은 아니다.

---

## LCP(Largest Contentful Paint)

**뷰포트에서 가장 큰 콘텐츠가 렌더링되는 시점.**

"페이지의 주요 내용이 언제 보이기 시작하는가"를 측정한다. 히어로 이미지, 큰 텍스트 블록, 비디오 썸네일 등이 대상이 된다.

| 점수 | 기준 |
|---|---|
| Good | 2.5초 이하 |
| Needs Improvement | 2.5 ~ 4.0초 |
| Poor | 4.0초 초과 |

### LCP가 느린 주요 원인과 해결책

**느린 서버 응답 (TTFB)**
```
→ CDN 사용, 서버 사이드 캐싱, 응답 스트리밍
```

**렌더링 블로킹 리소스**
```html
<!-- 스크립트에 defer 추가 -->
<script src="app.js" defer></script>

<!-- 중요하지 않은 CSS 비동기 로드 -->
<link rel="preload" href="non-critical.css" as="style" onload="this.rel='stylesheet'">
```

**LCP 이미지 늦게 발견**
```html
<!-- preload로 미리 다운로드 시작 -->
<link rel="preload" as="image" href="hero.jpg" fetchpriority="high">

<!-- 또는 fetchpriority 속성 직접 사용 -->
<img src="hero.jpg" fetchpriority="high" alt="히어로">
```

LCP 이미지에는 `loading="lazy"`를 쓰지 않는다. 이미지가 화면 안에 있는지 레이아웃으로 확인한 뒤에야 내려받기 시작해서 [항상 늦어진다](https://web.dev/articles/optimize-lcp).

**이미지 파일 크기**
```
→ WebP/AVIF 포맷 사용, srcset으로 적절한 해상도 제공
→ 이미지 CDN으로 자동 최적화 (Cloudinary, imgix, Next.js Image 컴포넌트 등)
```

---

## CLS(Cumulative Layout Shift)

**예상치 못한 레이아웃 이동이 가장 심하게 몰린 구간의 점수.**

광고가 갑자기 나타나 버튼이 밀리거나, 폰트가 로드되면서 텍스트 위치가 변하는 현상을 수치화한다. 로드할 때뿐 아니라 페이지를 보는 동안 계속 측정한다.

모든 이동을 더하지는 않는다. 간격이 1초보다 짧은 이동을 최대 5초까지 한 묶음으로 보고, [점수가 가장 큰 묶음](https://web.dev/articles/cls)을 CLS로 쓴다.

```diagram
cls-session-window
```

사용자가 입력한 뒤 500ms 안에 생긴 이동은 계산에서 뺀다. 버튼을 눌러 목록이 펼쳐지는 것처럼 사용자가 예상할 수 있는 이동이기 때문이다.

| 점수 | 기준 |
|---|---|
| Good | 0.1 이하 |
| Needs Improvement | 0.1 ~ 0.25 |
| Poor | 0.25 초과 |

### CLS 유발 패턴과 해결책

**이미지/미디어에 크기 미지정**
```html
<!-- 나쁜 예: 이미지 다운로드 전까지 크기를 모름 -->
<img src="photo.jpg" alt="사진">

<!-- 좋은 예: aspect-ratio 공간 예약 -->
<img src="photo.jpg" width="800" height="600" alt="사진">
```

**동적으로 삽입되는 콘텐츠**
```css
/* 광고, 배너 등의 자리를 미리 예약 */
.ad-container {
  min-height: 250px;
}
```

**커스텀 폰트 로딩**

`font-display: swap`은 폰트를 받는 동안 대체 폰트로 글자를 먼저 보여준다. 글자가 빨리 보이는 대신, 두 폰트의 크기가 다르면 교체되는 순간 레이아웃이 움직인다. [대체 폰트의 크기를 미리 맞춰 두면](https://developer.chrome.com/blog/font-fallbacks) 이동을 줄일 수 있다.

```css
@font-face {
  font-family: 'MyFont';
  src: url('font.woff2');
  font-display: swap;
}

/* 대체 폰트를 MyFont의 크기에 맞춘다. 값은 폰트마다 다르다 */
@font-face {
  font-family: 'MyFont-fallback';
  src: local('Arial');
  size-adjust: 105%;
  ascent-override: 90%;
}

body {
  font-family: 'MyFont', 'MyFont-fallback', sans-serif;
}
```

폰트를 꼭 보여주지 않아도 된다면 `font-display: optional`을 쓴다. 폰트가 제때 준비되지 않으면 대체 폰트를 그대로 쓰므로 교체로 인한 이동이 생기지 않는다.

**애니메이션으로 요소 이동**
```css
/* 나쁜 예: top/margin 변경 → 레이아웃 이동으로 CLS 발생 */
.slide-in {
  animation: slide 0.5s;
}
@keyframes slide {
  from { margin-top: -100px; }
  to { margin-top: 0; }
}

/* 좋은 예: transform → 레이아웃에 영향 없음 */
@keyframes slide {
  from { transform: translateY(-100px); }
  to { transform: translateY(0); }
}
```

---

## INP(Interaction to Next Paint)

**사용자 입력(클릭, 탭, 키보드)에서 다음 화면 업데이트까지의 지연.**

2024년 FID(First Input Delay)를 대체했다. FID는 첫 번째 입력이 처리되기 시작할 때까지의 지연만 측정했다. INP는 페이지를 보는 동안의 모든 인터랙션을 대상으로, 이벤트 핸들러가 실행되고 화면이 바뀔 때까지의 전체 시간을 잰다.

그중 [가장 느린 인터랙션](https://web.dev/articles/inp)이 기준이 된다. 인터랙션이 많은 페이지에서는 50번마다 가장 느린 하나를 제외해, 어쩌다 한 번 느린 경우의 영향을 줄인다. 스크롤과 hover는 측정 대상이 아니다.

| 점수 | 기준 |
|---|---|
| Good | 200ms 이하 |
| Needs Improvement | 200 ~ 500ms |
| Poor | 500ms 초과 |

### INP가 느린 주요 원인

**무거운 이벤트 핸들러**
```js
// 나쁜 예: 클릭 시 무거운 연산
button.addEventListener('click', () => {
  const result = heavyComputation(); // 메인 스레드 차단
  updateUI(result);
});

// 좋은 예: 연산을 Web Worker로 오프로드
button.addEventListener('click', () => {
  worker.postMessage({ type: 'compute' });
});
worker.onmessage = (e) => updateUI(e.data);
```

**Long Task**

메인 스레드를 50ms 넘게 차지하는 작업을 Long Task라고 한다. 이 작업이 끝날 때까지 브라우저는 클릭이나 키 입력에 응답하지 못한다.

```js
// scheduler.yield를 지원하지 않는 브라우저에서는 setTimeout 사용
function yieldToMain() {
  if (globalThis.scheduler?.yield) return scheduler.yield();
  return new Promise(resolve => setTimeout(resolve, 0));
}

// 긴 작업을 작게 나누기
async function processLargeArray(items) {
  for (let i = 0; i < items.length; i++) {
    process(items[i]);

    // 100개마다 메인 스레드에 양보
    if ((i + 1) % 100 === 0) {
      await yieldToMain();
    }
  }
}
```

`setTimeout`만 쓰면 남은 작업이 대기열의 맨 뒤로 밀리고, 여러 번 반복하면 매번 최소 5ms의 지연이 붙는다. `scheduler.yield()`는 양보한 뒤 [남은 작업을 먼저 이어서 실행](https://web.dev/articles/optimize-long-tasks)하므로 전체 시간이 덜 늘어난다.

**React에서 INP 개선**

검색어를 입력할 때마다 무거운 필터링을 한다면, 입력값을 먼저 화면에 그리고 필터링은 그다음에 하도록 나눈다.

```tsx
import { useDeferredValue, useMemo, useState } from 'react';

function Search({ items }: { items: string[] }) {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query); // 한발 늦게 따라오는 검색어

  // deferredQuery가 바뀔 때만 다시 계산
  const results = useMemo(
    () => filterResults(items, deferredQuery),
    [items, deferredQuery],
  );

  return (
    <>
      <input value={query} onChange={(e) => setQuery(e.target.value)} />
      <ResultList results={results} />
    </>
  );
}
```

`useTransition`을 쓸 때는 무거운 계산의 위치를 조심해야 한다. `startTransition`에 넘긴 함수는 나중에 실행되지 않고 [바로 실행된다](https://react.dev/reference/react/useTransition). 미뤄지는 것은 그 안에서 바꾼 상태를 다시 렌더링하는 일이다.

```tsx
// 나쁜 예: filterResults가 입력 이벤트 안에서 바로 실행됨
startTransition(() => {
  setResults(filterResults(items, e.target.value));
});
```

두 방법 모두 계산 자체를 빠르게 만들지는 않는다. `filterResults` 한 번이 오래 걸리면 그동안 들어온 다음 입력은 기다려야 하므로, 그때는 위에서 본 것처럼 작업을 나누거나 Web Worker로 옮긴다.

---

## 측정 방법

### Chrome DevTools의 Performance 패널

가장 빠르게 확인하는 방법이다. 녹화하지 않아도 된다.

1. DevTools를 열고 Performance 패널을 선택한다.
2. 현재 페이지의 LCP와 CLS가 바로 표시된다.
3. 페이지에서 버튼을 누르거나 글자를 입력하면 INP가 표시된다.

내 컴퓨터에서 잰 값이므로 사용자의 기기에서는 더 느릴 수 있다. 같은 화면에서 CPU와 네트워크 속도를 낮추면 사용자 환경에 더 가깝게 확인할 수 있다.

어디서 시간이 걸렸는지 자세히 보려면 녹화해서 타임라인을 확인한다. 타임라인을 읽는 방법은 [브라우저 렌더링 파이프라인과 Chrome 동작 원리](/posts/browser-rendering-and-chrome-internals)에 정리했다.

### Chrome DevTools의 Lighthouse

Lighthouse 패널에서 분석을 실행하면 점수와 개선할 항목을 보여준다. 정해진 환경에서 페이지를 불러와 측정하는 실험실(Lab) 데이터라서 실제 사용자 환경과 다를 수 있다.

페이지를 불러오기만 하고 조작하지는 않으므로 INP는 측정하지 못한다. 대신 메인 스레드가 막힌 시간인 TBT(Total Blocking Time)를 보여준다. TBT가 높으면 INP도 나쁠 가능성이 있지만, 둘은 같은 값이 아니다.

### PageSpeed Insights

URL을 입력하면 Lighthouse 결과와 함께 실제 사용자 데이터(Field Data)를 보여준다. Chrome 사용자의 최근 28일 기록을 모은 값이라, 방문자가 적은 페이지는 데이터가 없을 수 있다. 이때는 사이트 전체의 데이터를 대신 보여주고, 그것도 부족하면 실제 사용자 데이터가 나오지 않는다.

### web-vitals 라이브러리

```js
import { onLCP, onCLS, onINP } from 'web-vitals';

onLCP(({ value }) => console.log('LCP:', value));
onCLS(({ value }) => console.log('CLS:', value));
onINP(({ value }) => console.log('INP:', value));
```

실제 사용자의 수치를 직접 모아 모니터링 서비스(GA4, Datadog 등)로 보낼 때 사용한다.

---

## 정리

| 지표 | 측정 대상 | 주요 원인 | 해결 방향 |
|---|---|---|---|
| LCP | 주요 콘텐츠 로딩 속도 | 이미지, 블로킹 리소스 | preload, 이미지 최적화 |
| CLS | 레이아웃 이동 | 크기 미지정, 동적 삽입 | 공간 예약, transform 사용 |
| INP | 인터랙션 응답 속도 | Long Task, 무거운 핸들러 | 작업 분산, Web Worker |

---

## 참고 문서

- [Web Vitals](https://web.dev/articles/vitals)
- [Core Web Vitals 기준을 정한 방법](https://web.dev/articles/defining-core-web-vitals-thresholds)
- [LCP 최적화](https://web.dev/articles/optimize-lcp)
- [CLS 최적화](https://web.dev/articles/optimize-cls)
- [Long Task 최적화](https://web.dev/articles/optimize-long-tasks)
- [DevTools에서 Core Web Vitals 확인하기](https://developer.chrome.com/blog/devtools-realtime-cwv)
- [PageSpeed Insights 안내](https://developers.google.com/speed/docs/insights/v5/about)
- [React useDeferredValue](https://react.dev/reference/react/useDeferredValue)
