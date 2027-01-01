import { ReactNode } from "react";

import { Hint, HintGroup } from "@/components/blog/hint";

/** 흐름도의 용어를 누르거나 가리켰을 때 보여 줄 설명 */
const DESCRIPTIONS = {
  "URL 입력 또는 링크 클릭": "사용자가 페이지에 접근하는 시작점이다. 이때부터 Navigation이 시작된다.",
  Navigation: "주소로 요청을 보내고 HTML 응답을 받아 Renderer Process에 넘기기까지의 과정이다.",
  "서버에 요청": "도메인의 IP 주소를 찾고 서버와 연결한 뒤 HTTP 요청을 보낸다.",
  "HTML 응답 받기": "응답이 HTML이면 이 페이지를 그릴 Renderer Process를 정해 데이터를 넘긴다.",
  Loading: "DevTools Performance 패널의 분류 이름이다. 파일을 내려받는 일보다 HTML과 CSS를 파싱하는 일을 주로 가리킨다.",
  "HTML 파싱": "HTML 문자열을 읽어 노드로 바꾼다. HTML을 다 받을 때까지 기다리지 않고 받는 대로 진행한다.",
  "CSS 다운로드": "HTML에서 link 태그를 발견하면 CSS 파일을 요청한다. Main Thread가 아니라 네트워크 쪽에서 처리하므로 그동안 HTML 파싱은 계속된다.",
  "CSS 파싱": "CSS 문자열을 읽어 어떤 선택자에 어떤 스타일이 붙는지 정리한다.",
  DOM: "Document Object Model. HTML을 트리 구조로 바꾼 결과물이다. JavaScript는 이 트리를 통해 문서를 읽고 고친다.",
  CSSOM: "CSS Object Model. CSS 규칙을 브라우저가 다룰 수 있는 구조로 바꾼 결과물이다. 이것이 없으면 스타일을 확정할 수 없다.",
  Rendering: "DevTools Performance 패널의 분류 이름이다. 스타일과 레이아웃을 계산하는 작업이 들어간다.",
  Style: "DOM의 각 노드에 어떤 CSS 규칙이 적용되는지 따져 최종 스타일을 계산한다. DevTools에는 Recalculate Style로 나온다.",
  Layout: "각 요소의 위치와 크기를 계산한다. 결과는 화면에 필요한 요소만 담은 Layout Tree에 남는다.",
  Painting: "DevTools Performance 패널의 분류 이름이다. 그릴 내용을 기록하고, 픽셀로 바꾸고, 합치는 작업이 들어간다.",
  Paint: "무엇을 어떤 순서로 그릴지 명령으로 기록한다. 아직 픽셀은 없다. 기록이 끝나면 페이지를 레이어로 나눈 Layer Tree를 정리해 넘긴다.",
  Raster: "Paint가 남긴 명령을 실제 픽셀로 바꾼다. 페이지를 타일로 나누어 화면에 가까운 부분부터 처리한다.",
  Composite: "따로 칠한 레이어를 위치와 순서에 맞게 겹쳐 프레임 하나로 만든다. transform과 opacity 애니메이션은 이 단계만으로 처리될 수 있다.",
  "화면 표시": "완성된 프레임을 GPU가 화면에 출력한다.",
  "Browser Process": "주소창, 탭, 페이지 이동처럼 브라우저 전체에 걸친 일을 맡는 프로세스다.",
  "Main Thread": "JavaScript 실행, DOM, Style, Layout, Paint 기록을 모두 맡는 스레드다. 싱글 스레드인 것은 브라우저가 아니라 여기서 실행되는 JavaScript다. JS가 오래 걸리면 나머지 작업도 함께 밀린다.",
  "Raster Thread": "그리기 명령을 픽셀로 칠하는 스레드다. 보통 여러 개가 타일을 나눠 처리한다.",
  "Compositor Thread": "레이어를 합쳐 프레임을 만드는 스레드다. Main Thread가 바빠도 이미 칠해 둔 레이어는 옮길 수 있어서 스크롤이 부드럽게 유지될 수 있다.",
  "GPU Process": "GPU에 보낼 명령을 처리해 최종 화면을 그리는 프로세스다.",
} as const;

type Term = keyof typeof DESCRIPTIONS;
type Tone = "neutral" | "loading" | "rendering" | "painting";

const STAGE_CLASS: Record<Tone, string> = {
  neutral: "border-border bg-secondary/40",
  loading: "border-blue-300 bg-blue-50 dark:border-blue-400/40 dark:bg-blue-500/10",
  rendering: "border-violet-300 bg-violet-50 dark:border-violet-400/40 dark:bg-violet-500/10",
  painting: "border-green-300 bg-green-50 dark:border-green-400/40 dark:bg-green-500/10",
};

const TITLE_CLASS: Record<Tone, string> = {
  neutral: "text-foreground",
  loading: "text-blue-800 dark:text-blue-200",
  rendering: "text-violet-800 dark:text-violet-200",
  painting: "text-green-800 dark:text-green-200",
};

function TermHint({ term, className, children }: { term: Term; className: string; children: ReactNode }) {
  return (
    <Hint title={term} description={DESCRIPTIONS[term]} className={className}>
      {children}
    </Hint>
  );
}

/** 작업을 맡는 프로세스나 스레드 이름. 보조 정보라 눈에 띄지 않는 회색 칩으로 둔다. */
function Where({ term }: { term: Term }) {
  return (
    <TermHint
      term={term}
      className="whitespace-nowrap rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs leading-4 text-slate-600 transition-colors hover:border-slate-400 hover:text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-500 dark:hover:text-slate-100"
    >
      {term}
    </TermHint>
  );
}

const LINE = "bg-slate-400 dark:bg-slate-500";
const LINE_BORDER = "border-slate-400 dark:border-slate-500";

/** 세로 연결선. 부모의 높이를 채운다. */
function Line({ arrow = false, className = "" }: { arrow?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={`relative block w-px ${LINE} ${className}`}>
      {arrow && (
        <span className="absolute bottom-0.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rotate-45 border-b border-r border-slate-400 dark:border-slate-500" />
      )}
    </span>
  );
}

function StepArrow() {
  return <Line arrow className="mx-auto h-5" />;
}

const BOX_CLASS =
  "rounded-lg border border-border bg-background shadow-sm transition hover:border-foreground/40 hover:shadow-md";

function Box({ term, note }: { term: Term; note: string }) {
  return (
    <TermHint term={term} className={`block w-full px-2 py-2 text-center ${BOX_CLASS}`}>
      <span className="block text-sm font-semibold leading-5 text-foreground">{term}</span>
      <span className="block text-xs leading-5 text-muted-foreground">{note}</span>
    </TermHint>
  );
}

/** 작업마다 맡는 스레드가 다른 구역용. 넓은 화면에서는 칩을 오른쪽 끝에, 좁은 화면에서는 상자 아래쪽에 둔다. */
function BoxWithWhere({ term, note, where }: { term: Term; note: string; where: Term }) {
  return (
    <div className="relative">
      <div className={`mx-auto flex max-w-80 flex-col items-center ${BOX_CLASS}`}>
        <TermHint term={term} className="w-full rounded-lg px-2 pb-1 pt-2 text-center min-[700px]:pb-2">
          <span className="block text-sm font-semibold leading-5 text-foreground">{term}</span>
          <span className="block text-xs leading-5 text-muted-foreground">{note}</span>
        </TermHint>
        <div className="pb-2.5 leading-none min-[700px]:hidden">
          <Where term={where} />
        </div>
      </div>
      <div className="absolute right-0 top-1/2 hidden -translate-y-1/2 leading-none min-[700px]:block">
        <Where term={where} />
      </div>
    </div>
  );
}

/** 작업이 만든 결과물. 구역 색과 겹치지 않는 호박색 칩으로 작업 상자와 구분한다. */
function ResultChip({ term }: { term: Term }) {
  return (
    <TermHint
      term={term}
      className="mx-auto block min-w-28 rounded-full border border-amber-300/70 bg-amber-50 px-4 py-1.5 text-sm font-semibold leading-5 text-amber-900 transition-colors hover:border-amber-500 dark:border-amber-200/25 dark:bg-amber-200/10 dark:text-amber-100 dark:hover:border-amber-200/50"
    >
      {term}
    </TermHint>
  );
}

function EndPoint({ term, where }: { term: Term; where?: Term }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <TermHint
        term={term}
        className="rounded-full border border-foreground/30 bg-background px-6 py-2.5 shadow-sm text-sm font-semibold leading-5 text-foreground transition-colors hover:border-foreground/60"
      >
        {term}
      </TermHint>
      {where && <Where term={where} />}
    </div>
  );
}

/**
 * 단계 구역. 화살표는 구역 테두리가 아니라 상자끼리 이어져야 해서,
 * 머리글과 바닥 여백에도 연결선을 그려 구역을 통과시킨다.
 */
function Stage({
  term,
  where,
  tone,
  entry = "center",
  exit = "center",
  children,
}: {
  term: Term;
  where?: Term;
  tone: Tone;
  entry?: "center" | "left";
  exit?: "center" | "both";
  children: ReactNode;
}) {
  return (
    <div className={`rounded-xl border px-3 ${STAGE_CLASS[tone]}`}>
      <div className="relative flex h-11 items-start justify-between pt-2.5">
        <TermHint
          term={term}
          className={`rounded text-sm font-semibold leading-5 transition-opacity hover:opacity-70 ${TITLE_CLASS[tone]}`}
        >
          {term}
        </TermHint>
        {where && <Where term={where} />}
        <Line arrow className={`!absolute inset-y-0 ${entry === "left" ? LEFT : "left-1/2"}`} />
      </div>
      {children}
      <div className="relative h-3">
        {exit === "both" ? (
          <>
            <Line className={`!absolute inset-y-0 ${LEFT}`} />
            <Line className={`!absolute inset-y-0 ${RIGHT}`} />
          </>
        ) : (
          <Line className="!absolute inset-y-0 left-1/2" />
        )}
      </div>
    </div>
  );
}

/** Loading 구역 두 열의 가운데 위치. 열 사이 간격(1.5rem)에 맞춘다. */
const LEFT = "left-[calc((100%-1.5rem)/4)]";
const RIGHT = "right-[calc((100%-1.5rem)/4)]";

/** 구역 사이의 꺾인 연결선. 구역과 같은 좌우 여백을 써서 선의 위치를 맞춘다. */
function Gap({ shape = "straight" }: { shape?: "straight" | "toLeft" | "merge" }) {
  return (
    <div aria-hidden="true" className="px-[13px]">
      <div className="relative h-6">
        {shape === "straight" && <Line className="!absolute inset-y-0 left-1/2" />}
        {shape === "toLeft" && (
          <>
            <span
              className={`absolute right-[calc(50%-1px)] top-0 ml-3 h-3 rounded-br-lg border-b border-r ${LINE_BORDER} ${LEFT}`}
            />
            <span className={`absolute bottom-0 top-[11px] w-3 rounded-tl-lg border-l border-t ${LINE_BORDER} ${LEFT}`} />
          </>
        )}
        {shape === "merge" && (
          <>
            <span className={`absolute right-1/2 top-0 h-3 rounded-bl-lg border-b border-l ${LINE_BORDER} ${LEFT}`} />
            <span className={`absolute left-1/2 top-0 h-3 rounded-br-lg border-b border-r ${LINE_BORDER} ${RIGHT}`} />
            <Line className="!absolute bottom-0 left-1/2 top-3" />
          </>
        )}
      </div>
    </div>
  );
}

function Column({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-80">{children}</div>;
}

export function BrowserRenderingPipelineDiagram() {
  return (
    <HintGroup>
      <figure className="my-2">
        <figcaption className="pb-4 text-xs leading-5 text-muted-foreground">
          상자나 이름에 마우스를 올리거나 탭하면 설명이 나온다. 둥근 호박색 칩은 작업의 결과물이고, Loading,
          Rendering, Painting은 DevTools Performance 패널의 분류 이름이다.
        </figcaption>

        <EndPoint term="URL 입력 또는 링크 클릭" />
        <Gap />

        <Stage term="Navigation" where="Browser Process" tone="neutral">
          <Column>
            <Box term="서버에 요청" note="DNS 조회, TCP와 TLS 연결" />
            <StepArrow />
            <Box term="HTML 응답 받기" note="Renderer Process로 전달" />
          </Column>
        </Stage>
        <Gap shape="toLeft" />

        <Stage term="Loading" where="Main Thread" tone="loading" entry="left" exit="both">
          <div className="grid grid-cols-2 gap-6">
            <div className="relative flex flex-col">
              <div className="relative">
                <Box term="HTML 파싱" note="태그를 노드로 변환" />
                <span aria-hidden="true" className={`absolute left-full top-1/2 h-px w-6 ${LINE}`}>
                  <span className="absolute right-0.5 top-1/2 h-1.5 w-1.5 -translate-y-1/2 -rotate-45 border-b border-r border-slate-400 dark:border-slate-500" />
                </span>
              </div>
              <Line arrow className="mx-auto flex-1" />
              <ResultChip term="DOM" />
            </div>
            <div className="flex flex-col">
              <Box term="CSS 다운로드" note="네트워크에서 처리" />
              <StepArrow />
              <Box term="CSS 파싱" note="스타일 규칙 해석" />
              <StepArrow />
              <ResultChip term="CSSOM" />
            </div>
          </div>
        </Stage>
        <Gap shape="merge" />

        <Stage term="Rendering" where="Main Thread" tone="rendering">
          <Column>
            <Box term="Style" note="DOM과 CSSOM으로 스타일 계산" />
            <StepArrow />
            <Box term="Layout" note="위치와 크기 계산" />
          </Column>
        </Stage>
        <Gap />

        <Stage term="Painting" tone="painting">
          <BoxWithWhere term="Paint" note="그릴 명령 기록" where="Main Thread" />
          <StepArrow />
          <BoxWithWhere term="Raster" note="명령을 픽셀로 변환" where="Raster Thread" />
          <StepArrow />
          <BoxWithWhere term="Composite" note="레이어 합치기" where="Compositor Thread" />
        </Stage>
        <Line arrow className="mx-auto h-6" />

        <EndPoint term="화면 표시" where="GPU Process" />
      </figure>
    </HintGroup>
  );
}
