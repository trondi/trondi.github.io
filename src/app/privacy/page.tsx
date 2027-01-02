import { siteConfig } from "@/lib/blog/config";

export const metadata = {
  title: "개인정보 안내",
  description: "이 블로그가 저장하는 정보와 삭제를 요청하는 방법",
};

const UPDATED_AT = "2027년 1월 2일";

// 저장 항목은 supabase/migrations와 supabase/functions의 insert 내용과 맞춰 둔다
const storedItems = [
  {
    feature: "댓글, 방명록",
    data: "이름, 내용, 작성 시각, 비밀번호 해시(입력한 경우), IP 주소 해시, 공개용 익명 ID, 브라우저 정보(User-Agent)",
    purpose: "글 표시, 본인 삭제 확인, 도배와 스팸 방지",
  },
  {
    feature: "이모지 반응",
    data: "누른 이모지, 누른 시각, IP 주소 해시",
    purpose: "중복 방지, 본인 반응 취소",
  },
  {
    feature: "조회수",
    data: "읽은 글, 읽은 시각, IP 주소 해시",
    purpose: "조회수 집계, 중복 집계 방지",
  },
];

const externalServices = [
  { name: "Supabase", detail: "댓글, 방명록, 이모지 반응, 조회수를 저장하고 처리합니다." },
  { name: "GitHub Pages", detail: "블로그 페이지를 제공합니다." },
  { name: "Google Fonts", detail: "글꼴을 불러옵니다." },
  { name: "Open-Meteo", detail: "섬 페이지에 서울 날씨를 표시합니다. 방문자의 위치는 보내지 않습니다." },
  {
    name: "Discord",
    detail: "새 댓글과 방명록 알림을 켜 둔 경우, 작성한 이름과 내용을 운영자에게 전달합니다.",
  },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="text-xl font-semibold tracking-tight text-foreground">{title}</h2>
      <div className="mt-4 space-y-3 text-[15px] leading-7 text-muted-foreground">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <header className="border-b border-border pb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">Privacy</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-foreground">개인정보 안내</h1>
        <p className="mt-5 text-lg leading-8 text-muted-foreground">
          이 블로그가 어떤 정보를 왜 저장하는지, 삭제는 어떻게 요청하는지 안내합니다.
        </p>
        <p className="mt-3 text-xs text-muted-foreground">마지막 수정: {UPDATED_AT}</p>
      </header>

      <Section title="저장하는 정보">
        <p>로그인 기능이 없어 이메일이나 전화번호는 받지 않습니다. 기능별로 저장하는 정보는 다음과 같습니다.</p>
        <dl className="divide-y divide-border rounded-2xl border border-border bg-card/70">
          {storedItems.map((item) => (
            <div key={item.feature} className="p-5">
              <dt className="font-semibold text-foreground">{item.feature}</dt>
              <dd className="mt-2">
                <span className="text-foreground">저장 항목:</span> {item.data}
              </dd>
              <dd className="mt-1">
                <span className="text-foreground">이용 목적:</span> {item.purpose}
              </dd>
            </div>
          ))}
        </dl>
        <p>
          블로그 데이터베이스에는 IP 주소와 비밀번호의 원문을 저장하지 않고, 원래 값을 알아보기 어렵게 바꾼 해시값만
          저장합니다. 댓글과 방명록의 이름, 내용, 작성 시각, 익명 ID는 누구나 볼 수 있습니다.
        </p>
      </Section>

      <Section title="브라우저에만 저장하는 정보">
        <p>
          최근 본 글, 테마 설정, 섬 게임의 진행 상황과 소리 설정, 날씨 정보는 방문자의 브라우저(localStorage)에만
          저장합니다. 브라우저에서 사이트 데이터를 지우면 함께 사라집니다.
        </p>
      </Section>

      <Section title="이용하는 외부 서비스">
        <ul className="list-disc space-y-2 pl-5">
          {externalServices.map((service) => (
            <li key={service.name}>
              <span className="font-medium text-foreground">{service.name}:</span> {service.detail}
            </li>
          ))}
        </ul>
        <p>
          이 서비스들은 접속 과정에서 IP 주소 같은 접속 기록을 처리하거나 보안용 쿠키를 사용할 수 있으며, 각 서비스의
          개인정보 처리방침을 따릅니다. 광고와 방문 분석 도구는 사용하지 않습니다.
        </p>
      </Section>

      <Section title="보관과 삭제">
        <p>
          보관 기간은 따로 정해 두지 않았으며, 작성자가 지우거나 삭제를 요청할 때까지 보관합니다. 비밀번호를 입력하고 쓴
          댓글과 방명록은 직접 지울 수 있습니다.
        </p>
        <p>
          비밀번호 없이 썼거나 비밀번호를 잊었다면{" "}
          <a
            href={`mailto:${siteConfig.author.email}`}
            className="text-foreground underline underline-offset-4 transition-opacity hover:opacity-70"
          >
            {siteConfig.author.email}
          </a>
          로 글 주소와 작성한 이름, 내용을 보내 주세요. 그 밖의 개인정보 문의도 같은 주소로 받습니다.
        </p>
      </Section>
    </div>
  );
}
