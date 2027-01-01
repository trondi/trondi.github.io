const APP = "bg-indigo-500/80 text-white";
const LIB = "bg-violet-500/70 text-white";
const KERNEL = "bg-emerald-600 text-white";
const BASE = "bg-slate-700 text-white";

function Box({ label, tone }: { label: string; tone: string }) {
  return (
    <div className={`rounded-lg px-2 py-2 text-center text-xs font-semibold ${tone}`}>{label}</div>
  );
}

function Title({ children }: { children: string }) {
  return <p className="mb-2 text-center text-xs font-bold text-muted-foreground">{children}</p>;
}

/** VM은 커널을 각자 가지고, 컨테이너는 커널 하나를 공유한다. */
export function KernelSharingDiagram() {
  return (
    <div className="my-2 grid gap-6 rounded-2xl border border-border bg-secondary/20 p-5 sm:grid-cols-2">
      <div>
        <Title>VM</Title>
        <div className="grid grid-cols-2 gap-1.5">
          <Box label="앱 A" tone={APP} />
          <Box label="앱 B" tone={APP} />
          <Box label="라이브러리" tone={LIB} />
          <Box label="라이브러리" tone={LIB} />
          <Box label="커널" tone={KERNEL} />
          <Box label="커널" tone={KERNEL} />
        </div>
        <p className="mt-2 text-center text-xs text-muted-foreground">커널을 각자 따로 가진다</p>
      </div>
      <div>
        <Title>컨테이너</Title>
        <div className="grid grid-cols-2 gap-1.5">
          <Box label="앱 A" tone={APP} />
          <Box label="앱 B" tone={APP} />
          <Box label="라이브러리" tone={LIB} />
          <Box label="라이브러리" tone={LIB} />
          <div className="col-span-2">
            <Box label="호스트의 커널" tone={KERNEL} />
          </div>
        </div>
        <p className="mt-2 text-center text-xs text-muted-foreground">커널 하나를 함께 쓴다</p>
      </div>
    </div>
  );
}

/** Mac에서는 Docker Desktop이 띄운 Linux VM의 커널을 공유한다. */
export function KernelDockerMacDiagram() {
  return (
    <div className="my-2 rounded-2xl border border-border bg-secondary/20 p-5">
      <div className="mx-auto grid max-w-sm grid-cols-2 gap-1.5">
        <Box label="컨테이너 A" tone={APP} />
        <Box label="컨테이너 B" tone={APP} />
        <div className="col-span-2 space-y-1.5">
          <Box label="Linux 커널 (VM)" tone={KERNEL} />
          <Box label="macOS" tone={BASE} />
          <Box label="하드웨어" tone={BASE} />
        </div>
      </div>
    </div>
  );
}
