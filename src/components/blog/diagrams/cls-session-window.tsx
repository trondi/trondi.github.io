type Shift = { time: string; score: number };

const WINDOWS: { name: string; shifts: Shift[] }[] = [
  {
    name: "묶음 1",
    shifts: [
      { time: "0.6초", score: 0.05 },
      { time: "1.2초", score: 0.04 },
    ],
  },
  {
    name: "묶음 2",
    shifts: [
      { time: "4.0초", score: 0.08 },
      { time: "4.6초", score: 0.06 },
      { time: "5.3초", score: 0.04 },
    ],
  },
  { name: "묶음 3", shifts: [{ time: "9.5초", score: 0.03 }] },
];

const BAR_HEIGHT_PER_SCORE = 900;

const sum = (shifts: Shift[]) => shifts.reduce((total, { score }) => total + score, 0);
const MAX = Math.max(...WINDOWS.map(({ shifts }) => sum(shifts)));
const TOTAL = sum(WINDOWS.flatMap(({ shifts }) => shifts));

export function ClsSessionWindowDiagram() {
  return (
    <figure className="my-2">
      <figcaption className="pb-3 text-xs leading-5 text-muted-foreground">
        막대 하나가 레이아웃 이동 한 번이다. 1초 이상 조용하면 다음 이동부터 새 묶음이 된다.
      </figcaption>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {WINDOWS.map(({ name, shifts }) => {
          const isMax = sum(shifts) === MAX;
          return (
            <div
              key={name}
              className={`flex flex-col rounded-xl border p-2 sm:p-3 ${
                isMax
                  ? "border-violet-300 bg-violet-50 dark:border-violet-400/40 dark:bg-violet-500/10"
                  : "border-border bg-secondary/40"
              }`}
            >
              <span
                className={`text-sm font-semibold ${
                  isMax ? "text-violet-800 dark:text-violet-200" : "text-foreground"
                }`}
              >
                {name}
              </span>

              <div className="flex h-28 items-end justify-center gap-1 pt-3 sm:gap-3">
                {shifts.map(({ time, score }) => (
                  <div key={time} className="flex flex-col items-center">
                    <span className="text-[11px] leading-4 text-foreground">{score.toFixed(2)}</span>
                    <span
                      aria-hidden="true"
                      className={`block w-5 rounded-t sm:w-8 ${
                        isMax ? "bg-violet-400 dark:bg-violet-400/70" : "bg-slate-300 dark:bg-slate-600"
                      }`}
                      style={{ height: score * BAR_HEIGHT_PER_SCORE }}
                    />
                  </div>
                ))}
              </div>
              <div className="border-t border-slate-400 pt-1 text-center text-[11px] leading-4 text-muted-foreground dark:border-slate-500">
                {shifts.length > 1 ? `${shifts[0].time.replace("초", "")}~${shifts[shifts.length - 1].time}` : shifts[0].time}
              </div>

              <div className="pt-2 text-center text-sm font-semibold text-foreground">합계 {sum(shifts).toFixed(2)}</div>
            </div>
          );
        })}
      </div>

      <p className="pt-3 text-center text-sm leading-6 text-foreground">
        <strong className="text-violet-800 dark:text-violet-200">CLS = {MAX.toFixed(2)}</strong>
        <span className="text-muted-foreground"> (전체를 더한 {TOTAL.toFixed(2)}이 아니라 가장 큰 묶음)</span>
      </p>
    </figure>
  );
}
