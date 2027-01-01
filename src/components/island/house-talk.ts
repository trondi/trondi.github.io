import type { ChatCtx } from "./resident-core";

/**
 * 집 이야기 — 주민마다 자기 집과 이웃집 이야기를 한다. 겨울·눈 오는 날엔 지붕 위 눈, 크리스마스 시즌엔 문에 단 리스,
 * 그리고 플레이어가 오늘 누구네 집에 다녀왔으면 그 이야기를 먼저 꺼낸다 (집주인은 반기고, 이웃은 그 집을 소개한다).
 */

/** 이웃이 부르는 이름 (…네 집) */
const NAME: Record<string, string> = { mocha: "모카", tori: "토리", seolgi: "설기", dungi: "둥이", danpung: "단풍이", mongsil: "몽실이" };
/** 그 집을 한마디로 */
const FEATURE: Record<string, string> = {
  mocha: "바다가 보이는 빨간 지붕 집",
  tori: "창가에 꽃이 가득한 초록 지붕 집",
  seolgi: "바다색 파란 지붕 집",
  dungi: "햇볕 드는 강가의 노란 지붕 집",
  danpung: "과수원 앞 2층 집",
  mongsil: "연못이 내려다보이는 언덕 위 집",
};

const OWN: Record<string, string[]> = {
  mocha: [
    "우리 집은 바닷가 꽃밭 마을의 빨간 지붕이야! 근데 나는 trond네 집 앞이 더 좋아서 자꾸 거기 있게 돼 🐕",
    "우리 집 창문에서 바다가 보여. 밤엔 파도 소리 들으면서 자!",
  ],
  tori: [
    "저희 집은 초록 지붕이에요… 꽃밭이랑 색이 잘 어울려서 골랐어요.",
    "창가에 말린 꽃을 걸어 뒀어요… 언젠가 구경 오세요.",
  ],
  seolgi: [
    "우리 집은 파란 지붕!! 바다색이라 딱이지?!",
    "우리 집에서 바다까지 스무 걸음이야! 매일 세면서 뛰어!!",
  ],
  dungi: [
    "우리 집은 노란 지붕이다냥. 햇볕 잘 드는 창가가 내 자리다냥.",
    "강가라서 창문 열면 물소리가 들린다냥. 낮잠 자기 딱이다냥.",
  ],
  danpung: [
    "우리 집은 과수원 바로 앞이야. 오렌지 지키기 딱 좋은 자리지! 흐흥.",
    "2층 창문에서 과수원이 한눈에 보여. 누가 오렌지 따 가면 다 보인다구!",
  ],
  mongsil: [
    "우리 집은 연못이 내려다보이는 언덕 위야… 창문이 꼭 액자 같아.",
    "파란 지붕은 하늘이랑 닮아서 골랐어… 구름이 지나가면 지붕에 그림자가 져.",
  ],
};

const NEIGHBOR: Record<string, string[]> = {
  mocha: [
    "토리네는 바로 옆집이야. 아침마다 꽃 냄새가 넘어와서 좋아!",
    "설기네는 맨날 시끄러워. 헤헤, 그래도 같이 뛰면 재밌어!",
  ],
  tori: [
    "양옆이 모카 언니네랑 설기네라 든든해요… 조금 시끌벅적하지만요. 헤헤.",
    "몽실 언니네는 언덕 위라서 놀러 가려면 숨이 차요… 그래도 경치가 정말 좋아요.",
  ],
  seolgi: [
    "토리네 창가엔 꽃이 한가득이야! 냄새 맡으면 재채기 나!! 에취!",
    "둥이네는 강가에 있어서 맨날 생선 냄새가 나! 부러워!!",
  ],
  dungi: [
    "단풍이네가 강 건너에 보인다냥. 밤에 불 켜지면 여우 눈처럼 반짝인다냥.",
    "꽃밭 마을 세 집은 너무 시끄럽다냥. 나는 조용한 강가가 좋다냥.",
  ],
  danpung: [
    "강 건너 둥이네 지붕 보여? 노란색이라 꼭 오렌지 같아.",
    "몽실이네는 언덕 위라 경치가 제일 좋아. 나도 거기 살 걸 그랬나? 흐흥.",
  ],
  mongsil: [
    "밤이면 꽃밭 마을 불빛이 보여… 세 개가 나란히 반짝여.",
    "토리가 자주 놀러 와… 우리 집 앞에 앉아서 같이 연못을 봐.",
  ],
};

/** 지붕에 눈이 쌓였을 때 (겨울이거나 눈 오는 날) */
const SNOW_ROOF: Record<string, string> = {
  mocha: "지붕에 눈이 쌓이니까 우리 집이 생크림 케이크 같아! 🍰",
  tori: "지붕에 눈이 소복이 쌓였어요… 꼭 솜이불을 덮은 것 같아요.",
  seolgi: "지붕에 눈 쌓인 거 봤어?! 올라가서 미끄럼 타고 싶어!!",
  dungi: "지붕에 눈 쌓이면 고드름이 생긴다냥. 건드리면 안 된다냥… 차갑다냥.",
  danpung: "눈 쌓인 우리 집, 꽤 근사하지? 흐흥, 과수원도 하얘졌어.",
  mongsil: "지붕 위 눈이… 구름이 내려앉은 것 같아.",
};

/** 크리스마스 시즌 (11월 ~ 1월 6일) — 집마다 문에 리스, 처마에 전구 */
const HOLIDAY: Record<string, string> = {
  mocha: "우리 집 문에도 리스 달았어! trond네 집 거랑 똑같지? 🎄",
  tori: "처마에 전구를 달았더니… 밤에 꽃밭이 알록달록해졌어요.",
  seolgi: "우리 집 전구가 제일 반짝여!! 밤에 와서 봐봐!!",
  dungi: "문에 리스 달았다냥. 솔잎이 코에 닿아서 간지럽다냥.",
  danpung: "우리 집 리스에 오렌지 하나 몰래 걸어 뒀어. 흐흥, 찾아봐!",
  mongsil: "언덕 위라서… 우리 집 전구는 섬 어디서든 보일 거야.",
};

/** 오늘 우리 집에 와 줬을 때 (집주인) */
const WELCOMED: Record<string, string> = {
  mocha: "아까 우리 집 구경했지? 헤헤, 조금 어질러져 있었는데… 못 본 걸로 해 줘!",
  tori: "저희 집 와 주셨죠…? 창가 꽃 봤어요? 헤헤, 부끄럽네요.",
  seolgi: "우리 집 왔었다며!! 나 없을 때 왔구나! 다음엔 같이 바다까지 뛰자!!",
  dungi: "우리 집 앞에서 어슬렁거리는 거 봤다냥. …구경은 괜찮다냥. 창가는 내 자리다냥.",
  danpung: "우리 집 구경 왔었지? 흐흥, 2층은 비밀이야. 오렌지 창고거든!",
  mongsil: "우리 집까지 올라와 줬구나… 언덕 힘들었지? 다음엔 같이 연못 보자.",
};

/** 오늘 다른 주민 집에 다녀왔을 때 (이웃이 그 집 이야기) */
const VISITED: Record<string, (name: string, feature: string) => string> = {
  mocha: (n, f) => `${n}네 놀러 갔었어? ${f}, 예쁘지! 나도 자주 가!`,
  tori: (n, f) => `${n}네 다녀오셨어요…? ${f}, 저도 정말 좋아해요.`,
  seolgi: (n, f) => `${n}네 갔었어?! ${f}, 멋지지?! 다음엔 나도 데려가!!`,
  dungi: (n, f) => `${n}네 갔었다냥? ${f}… 나쁘지 않다냥.`,
  danpung: (n, f) => `${n}네 갔다 왔구나? ${f}, 흐흥, 우리 집만큼은 아니지만!`,
  mongsil: (n, f) => `${n}네 다녀왔구나… 거기 ${f}, 나도 좋아해.`,
};

const isHoliday = (d: Date) => d.getMonth() >= 10 || (d.getMonth() === 0 && d.getDate() <= 6);

export function houseLines(id: string, ctx: ChatCtx, today: string): { contextual: string[]; general: string[] } {
  const contextual: string[] = [];
  const general: string[] = [...(OWN[id] ?? []), ...(NEIGHBOR[id] ?? [])];
  const visits = ctx.save.houseVisits?.day === today ? ctx.save.houseVisits.ids : [];
  if (visits.includes(id) && WELCOMED[id]) contextual.push(WELCOMED[id]);
  const other = visits.find((v) => v !== id && NAME[v]);
  if (other && VISITED[id]) contextual.push(VISITED[id](NAME[other], FEATURE[other]));
  if ((ctx.season === "winter" || ctx.weather === "snow") && SNOW_ROOF[id]) contextual.push(SNOW_ROOF[id]);
  if (isHoliday(ctx.now) && HOLIDAY[id]) general.push(HOLIDAY[id]);
  return { contextual, general };
}
