const TONE = {
  a: {
    parent: "border-blue-300 bg-blue-50 dark:border-blue-400/40 dark:bg-blue-500/10",
    title: "text-blue-800 dark:text-blue-200",
  },
  b: {
    parent: "border-violet-300 bg-violet-50 dark:border-violet-400/40 dark:bg-violet-500/10",
    title: "text-violet-800 dark:text-violet-200",
  },
} as const;

type Tone = keyof typeof TONE;

function ZIndex({ value }: { value: number }) {
  return (
    <span className="whitespace-nowrap rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs leading-4 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
      z-index {value}
    </span>
  );
}

function Parent({ tone, zIndex, childZIndex }: { tone: Tone; zIndex: number; childZIndex: number }) {
  return (
    <div className={`rounded-xl border p-3 ${TONE[tone].parent}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <span className={`text-sm font-semibold ${TONE[tone].title}`}>parent-{tone}</span>
        <ZIndex value={zIndex} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2.5 shadow-sm">
        <span className="text-sm font-semibold text-foreground">child-{tone}</span>
        <ZIndex value={childZIndex} />
      </div>
    </div>
  );
}

function Step({ number, title, note }: { number: number; title: string; note: string }) {
  return (
    <div className="pb-3">
      <p className="text-sm font-semibold leading-6 text-foreground">
        {number}. {title}
      </p>
      <p className="text-xs leading-5 text-muted-foreground">{note}</p>
    </div>
  );
}

/** 위에 그려지는 것부터 */
const RESULT: { name: string; tone: Tone }[] = [
  { name: "child-b", tone: "b" },
  { name: "parent-b", tone: "b" },
  { name: "child-a", tone: "a" },
  { name: "parent-a", tone: "a" },
];

export function StackingContextOrderDiagram() {
  return (
    <figure className="my-2 space-y-6">
      <div>
        <Step
          number={1}
          title="부모끼리 비교한다"
          note="parent-b의 2가 parent-a의 1보다 크다. 자식의 100과 1은 서로 비교되지 않는다."
        />
        <div className="grid grid-cols-2 gap-3">
          <Parent tone="a" zIndex={1} childZIndex={100} />
          <Parent tone="b" zIndex={2} childZIndex={1} />
        </div>
      </div>

      <div>
        <Step
          number={2}
          title="자식은 부모와 함께 움직인다"
          note="위에 있을수록 화면 앞에 보인다. child-a는 parent-a 바로 위까지만 올라갈 수 있다."
        />
        <ol className="space-y-1.5">
          {RESULT.map(({ name, tone }, index) => (
            <li
              key={name}
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm font-semibold ${TONE[tone].parent} ${TONE[tone].title}`}
            >
              {name}
              {index === 0 && <span className="text-xs font-normal">맨 앞</span>}
              {index === RESULT.length - 1 && <span className="text-xs font-normal">맨 뒤</span>}
            </li>
          ))}
        </ol>
      </div>
    </figure>
  );
}
