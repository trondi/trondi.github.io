"use client";

// [start, end) — 0-indexed column range within a line
type Range = { line: number; start: number; end: number };

type Scenario = {
  id: string;
  label: string;
  cursor: { line: number; col: number };
  prefixRanges: Range[];
  suffixRanges: Range[];
  fallbackRanges: Range[];
  result: string;
  note: string;
};

const LINES = [
  "SELECT * FROM logs WHERE msg = 'done; retry';",
  "",
  "UPDATE orders SET status = 'ok'",
  "WHERE id = 10;",
  "",
  "DELETE FROM archive;",
  "",
];

const SCENARIOS: Scenario[] = [
  {
    id: "middle",
    label: "① 쿼리 한가운데",
    cursor: { line: 2, col: 18 },
    prefixRanges: [{ line: 2, start: 0, end: 18 }],
    suffixRanges: [
      { line: 2, start: 18, end: 31 },
      { line: 3, start: 0, end: 13 },
    ],
    fallbackRanges: [],
    result: "UPDATE orders SET status = 'ok' WHERE id = 10",
    note: "prefix의 마지막 조각(파랑)과 suffix의 첫 조각(주황)을 이어 붙이면 커서가 올라탄 쿼리가 된다.",
  },
  {
    id: "string",
    label: "② 문자열 안의 세미콜론",
    cursor: { line: 0, col: 19 },
    prefixRanges: [{ line: 0, start: 0, end: 19 }],
    suffixRanges: [{ line: 0, start: 19, end: 44 }],
    fallbackRanges: [],
    result: "SELECT * FROM logs WHERE msg = 'done; retry'",
    note: "'done; retry' 안의 세미콜론은 따옴표 덩어리로 통째로 매칭되어 경계가 되지 않는다. 쿼리는 진짜 끝의 ;까지 한 건이다.",
  },
  {
    id: "between",
    label: "③ 쿼리 사이 빈 줄",
    cursor: { line: 4, col: 0 },
    prefixRanges: [],
    suffixRanges: [{ line: 5, start: 0, end: 19 }],
    fallbackRanges: [],
    result: "DELETE FROM archive",
    note: "커서 앞(prefix)이 ;로 끝난다 → 앞은 완결된 쿼리라 버린다. 커서는 새 쿼리의 시작점 취급이라 suffix의 첫 조각만 남는다.",
  },
  {
    id: "end",
    label: "④ 문서 맨 끝",
    cursor: { line: 6, col: 0 },
    prefixRanges: [],
    suffixRanges: [],
    fallbackRanges: [{ line: 5, start: 0, end: 19 }],
    result: "DELETE FROM archive",
    note: "prefix는 ;로 끝나 버려지고 suffix는 비어 있다 → 아무 조각에도 안 걸리면 마지막 쿼리로 폴백(초록)한다.",
  },
];

const HIGHLIGHT = {
  prefix: "bg-sky-200/70 dark:bg-sky-500/30",
  suffix: "bg-amber-200/70 dark:bg-amber-500/30",
  fallback: "bg-emerald-200/70 dark:bg-emerald-500/30",
} as const;

type Kind = keyof typeof HIGHLIGHT;

function segmentsForLine(scenario: Scenario, lineIdx: number) {
  const marks: { start: number; end: number; kind: Kind }[] = [];
  const collect = (ranges: Range[], kind: Kind) => {
    ranges.forEach((r) => {
      if (r.line === lineIdx) marks.push({ start: r.start, end: r.end, kind });
    });
  };
  collect(scenario.prefixRanges, "prefix");
  collect(scenario.suffixRanges, "suffix");
  collect(scenario.fallbackRanges, "fallback");
  return marks.sort((a, b) => a.start - b.start);
}

function Caret() {
  return (
    <span
      className="mx-[1px] inline-block h-4 w-[2px] animate-pulse rounded-sm bg-red-500 align-middle"
      aria-label="커서 위치"
    />
  );
}

function EditorLine({ scenario, text, lineIdx }: { scenario: Scenario; text: string; lineIdx: number }) {
  const marks = segmentsForLine(scenario, lineIdx);
  const hasCursor = scenario.cursor.line === lineIdx;
  const cursorCol = scenario.cursor.col;

  const nodes: React.ReactNode[] = [];
  let pos = 0;
  const pushPlain = (from: number, to: number) => {
    if (to <= from) return;
    if (hasCursor && cursorCol >= from && cursorCol <= to) {
      nodes.push(
        <span key={`p-${from}a`}>{text.slice(from, cursorCol)}</span>,
        <Caret key={`p-${from}c`} />,
        <span key={`p-${from}b`}>{text.slice(cursorCol, to)}</span>,
      );
    } else {
      nodes.push(<span key={`p-${from}`}>{text.slice(from, to)}</span>);
    }
  };

  marks.forEach((m, i) => {
    pushPlain(pos, m.start);
    if (hasCursor && cursorCol > m.start && cursorCol < m.end) {
      nodes.push(
        <span key={`m-${i}a`} className={`rounded-sm ${HIGHLIGHT[m.kind]}`}>{text.slice(m.start, cursorCol)}</span>,
        <Caret key={`m-${i}c`} />,
        <span key={`m-${i}b`} className={`rounded-sm ${HIGHLIGHT[m.kind]}`}>{text.slice(cursorCol, m.end)}</span>,
      );
    } else {
      nodes.push(
        <span key={`m-${i}`} className={`rounded-sm ${HIGHLIGHT[m.kind]}`}>{text.slice(m.start, m.end)}</span>,
      );
    }
    pos = m.end;
  });
  pushPlain(pos, text.length);
  if (hasCursor && text.length === 0) nodes.push(<Caret key="empty-caret" />);

  return (
    <div className="flex">
      <span className="w-8 shrink-0 select-none pr-3 text-right text-muted-foreground/60">{lineIdx + 1}</span>
      <span className="whitespace-pre text-foreground/90">{nodes}</span>
    </div>
  );
}

export function MonacoCursorExtractionDiagram() {
  return (
    <div className="my-2 overflow-hidden rounded-2xl border border-border bg-secondary/20">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 border-b border-border px-4 py-2.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className={`h-3 w-3 rounded-sm ${HIGHLIGHT.prefix}`} /> prefix 마지막 조각
        </span>
        <span className="flex items-center gap-1.5">
          <span className={`h-3 w-3 rounded-sm ${HIGHLIGHT.suffix}`} /> suffix 첫 조각
        </span>
        <span className="flex items-center gap-1.5">
          <span className={`h-3 w-3 rounded-sm ${HIGHLIGHT.fallback}`} /> 폴백(마지막 쿼리)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-[2px] rounded-sm bg-red-500" /> 커서
        </span>
      </div>

      {/* One expanded section per scenario */}
      {SCENARIOS.map((scenario, idx) => (
        <div key={scenario.id} className={idx > 0 ? "border-t border-border" : undefined}>
          <div className="px-4 pt-3">
            <h4 className="text-xs font-bold uppercase tracking-widest text-foreground">{scenario.label}</h4>
          </div>
          <div className="overflow-x-auto px-4 py-3">
            <pre className="min-w-max font-mono text-[13px] leading-7">
              {LINES.map((text, i) => (
                <EditorLine key={i} scenario={scenario} text={text} lineIdx={i} />
              ))}
            </pre>
          </div>
          <div className="px-4 pb-4">
            <div className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              Ctrl+Enter로 실행될 쿼리
            </div>
            <div className="mt-1 overflow-x-auto rounded-lg bg-background px-3 py-2 font-mono text-[13px] text-foreground">
              {scenario.result}
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{scenario.note}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
