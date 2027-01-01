"use client";

const TABLES = ["users", "orders", "archive"];
const STEPS = [1, 2, 3];

function ProviderStack({ count, disposed }: { count: number; disposed: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {Array.from({ length: count }, (_, i) => {
        const isLast = i === count - 1;
        const dead = disposed && !isLast;
        return (
          <span
            key={i}
            className={`rounded-md border px-2 py-1 font-mono text-[11px] ${
              dead
                ? "border-border text-muted-foreground/50 line-through"
                : "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300"
            }`}
          >
            provider #{i + 1}
            {dead && <span className="ml-1 no-underline">disposed</span>}
          </span>
        );
      })}
    </div>
  );
}

function SuggestList({ times }: { times: number }) {
  const items: { name: string; nth: number }[] = [];
  for (let t = 0; t < times; t++) {
    TABLES.forEach((name) => items.push({ name, nth: t }));
  }
  items.sort((a, b) => a.nth - b.nth || TABLES.indexOf(a.name) - TABLES.indexOf(b.name));

  return (
    <div className="mt-2 overflow-hidden rounded-lg border border-border bg-background">
      <div className="border-b border-border px-2 py-1 text-[10px] uppercase tracking-widest text-muted-foreground">
        3회 갱신 후 자동완성 제안
      </div>
      <ul className="py-1 font-mono text-xs">
        {items.map((it, i) => (
          <li
            key={i}
            className={`flex items-center gap-2 px-2 py-0.5 ${
              it.nth > 0 ? "text-red-600 dark:text-red-400" : "text-foreground"
            }`}
          >
            <span className="text-muted-foreground/60">▦</span>
            {it.name}
            {it.nth > 0 && <span className="text-[10px]">← 중복</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MonacoProviderDisposeDiagram() {
  return (
    <div className="my-2 overflow-hidden rounded-2xl border border-border bg-secondary/20">
      <div className="border-b border-border px-4 py-2.5 text-xs text-muted-foreground">
        테이블 목록이 3회 갱신되어 effect가 다시 돈다고 가정했을 때 두 방식의 차이
      </div>

      <div className="grid gap-px bg-border sm:grid-cols-2">
        {/* Left: no dispose */}
        <div className="bg-secondary/20 p-4">
          <h4 className="text-xs font-bold uppercase tracking-widest text-red-600 dark:text-red-400">dispose 없음</h4>
          <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
            register는 추가일 뿐 교체가 아니다. provider가 계속 쌓인다.
          </p>
          <div className="mt-3 flex flex-col gap-3">
            {STEPS.map((n) => (
              <div key={n}>
                <div className="mb-1 text-[10px] uppercase tracking-widest text-muted-foreground">갱신 {n}회째</div>
                <ProviderStack count={n} disposed={false} />
              </div>
            ))}
          </div>
          <SuggestList times={3} />
        </div>

        {/* Right: dispose in cleanup */}
        <div className="bg-secondary/20 p-4">
          <h4 className="text-xs font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
            cleanup에서 dispose
          </h4>
          <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
            effect 재실행 전에 이전 provider를 dispose하므로 어느 시점이든 하나다.
          </p>
          <div className="mt-3 flex flex-col gap-3">
            {STEPS.map((n) => (
              <div key={n}>
                <div className="mb-1 text-[10px] uppercase tracking-widest text-muted-foreground">갱신 {n}회째</div>
                <ProviderStack count={n} disposed={true} />
              </div>
            ))}
          </div>
          <SuggestList times={1} />
        </div>
      </div>

      <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
        Monaco는 자동완성 시점에 등록된 모든 provider의 결과를 합쳐서 보여준다. 왼쪽 목록의 중복이 그 결과다.
      </div>
    </div>
  );
}
