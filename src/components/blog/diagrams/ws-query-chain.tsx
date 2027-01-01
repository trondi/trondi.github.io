"use client";

type Event =
  | { type: "send"; label: string; sub?: string; danger?: boolean }
  | { type: "recv"; label: string; sub?: string; fail?: boolean }
  | { type: "note"; label: string; tone?: "info" | "warn" | "done" };

type Flow = { id: string; title: string; events: Event[] };

const FLOWS: Flow[] = [
  {
    id: "ok",
    title: "정상 완료: 응답이 다음 전송을 민다",
    events: [
      { type: "send", label: "INIT", sub: "cumSeq · poolType · connType" },
      { type: "recv", label: "INIT 응답", sub: "maxQueryCnt = 50" },
      { type: "note", label: "onmessage: INIT 확인 → 첫 QUERY 전송", tone: "info" },
      { type: "send", label: "QUERY #1" },
      { type: "recv", label: "결과 #1 (Success)", sub: "결과 탭 #1 생성" },
      { type: "note", label: "onmessage가 다음 send를 민다", tone: "info" },
      { type: "send", label: "QUERY #2" },
      { type: "recv", label: "결과 #2 (Success)", sub: "결과 탭 #2 생성" },
      { type: "note", label: "onmessage가 다음 send를 민다", tone: "info" },
      { type: "send", label: "QUERY #3", sub: "isLast: true" },
      { type: "recv", label: "결과 #3 (Success)", sub: "결과 탭 #3 생성" },
      { type: "note", label: "체인 완료: 스피너 종료", tone: "done" },
    ],
  },
  {
    id: "fail",
    title: "중간 실패: 체인이 끊긴다",
    events: [
      { type: "send", label: "INIT", sub: "cumSeq · poolType · connType" },
      { type: "recv", label: "INIT 응답", sub: "maxQueryCnt = 50" },
      { type: "note", label: "onmessage: INIT 확인 → 첫 QUERY 전송", tone: "info" },
      { type: "send", label: "QUERY #1" },
      { type: "recv", label: "결과 #1 (Success)", sub: "결과 탭 #1 생성" },
      { type: "note", label: "onmessage가 다음 send를 민다", tone: "info" },
      { type: "send", label: "QUERY #2" },
      { type: "recv", label: "결과 #2 (Fail)", sub: "결과 탭에 Fail 표시", fail: true },
      { type: "note", label: "체인 끊김: QUERY #3은 전송되지 않는다", tone: "warn" },
    ],
  },
  {
    id: "stop",
    title: "STOP 버튼: wsStop 플래그로 중단",
    events: [
      { type: "send", label: "INIT", sub: "cumSeq · poolType · connType" },
      { type: "recv", label: "INIT 응답", sub: "maxQueryCnt = 50" },
      { type: "note", label: "onmessage: INIT 확인 → 첫 QUERY 전송", tone: "info" },
      { type: "send", label: "QUERY #1" },
      { type: "send", label: "STOP", sub: "사용자가 Stop 클릭 → wsStop = true", danger: true },
      { type: "recv", label: "결과 #1", sub: "이미 실행된 건까지만 도착" },
      { type: "note", label: "wsStop 플래그 확인 → 다음 send 없음, 체인 중단", tone: "warn" },
    ],
  },
];

const NOTE_TONE = {
  info: "border-border bg-background text-muted-foreground",
  warn: "border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300",
  done: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300",
} as const;

function EventRow({ e }: { e: Event }) {
  if (e.type === "note") {
    return (
      <div className="flex justify-center">
        <span className={`rounded-full border px-3 py-1 text-[11px] ${NOTE_TONE[e.tone ?? "info"]}`}>{e.label}</span>
      </div>
    );
  }
  const isSend = e.type === "send";
  const fail = e.type === "recv" && e.fail;
  const danger = e.type === "send" && e.danger;
  const boxClass = `rounded-lg border px-3 py-1.5 font-mono text-xs ${
    fail || danger
      ? "border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300"
      : "border-border bg-background text-foreground"
  }`;

  return (
    <div className="relative z-10 flex items-center gap-2">
      <div className="flex w-1/2 items-center justify-end">
        {!isSend && <span className="mr-1 text-muted-foreground">◀</span>}
        {isSend && (
          <span className={boxClass}>
            <span className="font-semibold">{e.label}</span>
            {e.sub && <span className="ml-2 text-muted-foreground">{e.sub}</span>}
          </span>
        )}
      </div>
      <div className="flex w-1/2 items-center">
        {isSend && <span className="mr-1 text-muted-foreground">▶</span>}
        {!isSend && (
          <span className={boxClass}>
            <span className="font-semibold">{e.label}</span>
            {e.sub && <span className="ml-2 text-muted-foreground">{e.sub}</span>}
          </span>
        )}
      </div>
    </div>
  );
}

export function WsQueryChainDiagram() {
  return (
    <div className="my-2 overflow-hidden rounded-2xl border border-border bg-secondary/20">
      {FLOWS.map((flow, idx) => (
        <div key={flow.id} className={idx > 0 ? "border-t border-border" : undefined}>
          <div className="px-4 pt-3">
            <h4 className="text-xs font-bold uppercase tracking-widest text-foreground">{flow.title}</h4>
          </div>

          {/* Lifeline header */}
          <div className="mt-2 grid grid-cols-2 border-y border-border text-center text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
            <div className="py-1.5">에디터 (Client)</div>
            <div className="border-l border-border py-1.5">쿼리 서버</div>
          </div>

          {/* Sequence: fully expanded */}
          <div className="relative px-4 py-4">
            <div className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-border" />
            <div className="flex flex-col gap-2">
              {flow.events.map((e, i) => (
                <EventRow key={i} e={e} />
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
