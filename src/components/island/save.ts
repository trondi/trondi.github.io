/** 섬 진행 상황 — 방문자 브라우저(localStorage)에만 저장된다 */

export type ItemType = "apple" | "orange" | "seed";
/** 땅에 떨어지는 것 — 가방 아이템과 돈주머니(코인) */
export type GroundType = ItemType | "coin";

export type PlantedFlower = { id: string; x: number; z: number; color: number; at: number };
export type GroundItem = { id: string; type: GroundType; x: number; z: number; /** 돈주머니에 든 코인 */ amount?: number };
export type Hat =
  | "none" | "straw" | "beanie" | "cap" | "bow"
  | "cloche" | "beret" | "hardhat" | "crown" | "elf" | "grad" | "tophat" | "antler" | "headphones"
  | "santa" | "rudolph";
export type Glasses = "none" | "round" | "pixel" | "visor" | "star";
export type Neck = "none" | "scarf_red" | "scarf_green";
export type Look = {
  body: "a" | "b";
  skin: number;
  /** 아래 팔레트의 색 번호 — 예전 저장에는 없을 수 있다 */
  shirt?: number;
  pants?: number;
  hair?: number;
  hat?: Hat;
  glasses?: Glasses;
  neck?: Neck;
  top?: TopStyle;
};
export type TopStyle = "tee" | "stripe" | "hoodie" | "collar" | "knit" | "overalls" | "dress";
export const TOPS: { id: TopStyle; name: string }[] = [
  { id: "tee", name: "티셔츠" },
  { id: "stripe", name: "줄무늬 티" },
  { id: "hoodie", name: "후드티" },
  { id: "collar", name: "셔츠·넥타이" },
  { id: "knit", name: "터틀넥 니트" },
  { id: "overalls", name: "멜빵바지" },
  { id: "dress", name: "원피스" },
];

// 팔레트 뒤쪽 색은 크리스마스 선물(상의 10·11)과 상점(상의 12~15, 하의 8·9, 머리 8·9)에서 얻는다 — 순서를 바꾸지 말 것
export const SHIRT_COLORS = [
  "#4f4a8a", "#7d5bb0", "#e8707a", "#f0a24a", "#f5d26b", "#6faa4f", "#4f9fd0", "#ffffff", "#3a3a44", "#c96f5a", "#c8323a", "#2f7a4a",
  "#8fd3c1", "#b9a3e3", "#f7b7c8", "#2b3f6b",
];
export const PANTS_COLORS = ["#1f2a44", "#3b4a6b", "#5a4632", "#7a8796", "#2f2f35", "#d9c7a6", "#6f5aa8", "#4a6b4a", "#a9cbe0", "#efe3c8"];
export const HAIR_COLORS = ["#4a1f1a", "#2a1f1a", "#7a4a2a", "#c98f4a", "#e8d6a8", "#d66fa0", "#6f8fd0", "#9a9aa6", "#ef8a5a", "#7fcfb8"];
export const HATS: { id: Hat; name: string }[] = [
  { id: "none", name: "없음" },
  { id: "straw", name: "밀짚모자" },
  { id: "beanie", name: "비니" },
  { id: "cap", name: "캡" },
  { id: "bow", name: "리본" },
  { id: "cloche", name: "클로슈" },
  { id: "beret", name: "베레모" },
  { id: "tophat", name: "실크햇" },
  { id: "grad", name: "학사모" },
  { id: "hardhat", name: "안전모" },
  { id: "elf", name: "요정 모자" },
  { id: "crown", name: "왕관" },
  { id: "antler", name: "사슴뿔" },
  { id: "headphones", name: "헤드폰" },
  { id: "santa", name: "산타 모자" },
  { id: "rudolph", name: "루돌프 머리띠" },
];
export const GLASSES: { id: Glasses; name: string }[] = [
  { id: "none", name: "없음" },
  { id: "round", name: "동그란 선글라스" },
  { id: "visor", name: "고글 선글라스" },
  { id: "pixel", name: "도트 선글라스" },
  { id: "star", name: "별 안경" },
];
export const NECKS: { id: Neck; name: string }[] = [
  { id: "none", name: "없음" },
  { id: "scarf_red", name: "빨간 목도리" },
  { id: "scarf_green", name: "초록 목도리" },
];

/**
 * 크리스마스 선물 상자에서만 나오는 꾸미기 아이템 — 받기 전에는 옷장에서 잠겨 있다.
 * id는 "종류:값" (상의는 색 번호)
 */
export const XMAS_ITEMS: { id: string; name: string; emoji: string }[] = [
  { id: "hat:santa", name: "산타 모자", emoji: "🎅" },
  { id: "hat:rudolph", name: "루돌프 머리띠", emoji: "🦌" },
  { id: "neck:scarf_red", name: "빨간 목도리", emoji: "🧣" },
  { id: "neck:scarf_green", name: "초록 목도리", emoji: "🧣" },
  { id: "glasses:star", name: "별 안경", emoji: "🌟" },
  { id: "shirt:10", name: "빨간 크리스마스 스웨터", emoji: "🧶" },
  { id: "shirt:11", name: "초록 크리스마스 스웨터", emoji: "🧶" },
];
const XMAS_IDS = new Set(XMAS_ITEMS.map((x) => x.id));

/** 상점에서만 파는 꾸미기 — 사기 전에는 옷장에서 잠겨 있다. id는 "종류:색 번호" */
export const SHOP_WEAR: { id: string; name: string; price: number }[] = [
  { id: "shirt:12", name: "민트 상의", price: 500 },
  { id: "shirt:13", name: "라벤더 상의", price: 500 },
  { id: "shirt:14", name: "벚꽃 분홍 상의", price: 500 },
  { id: "shirt:15", name: "네이비 상의", price: 500 },
  { id: "pants:8", name: "연청 하의", price: 400 },
  { id: "pants:9", name: "크림 하의", price: 400 },
  { id: "hair:8", name: "주황 머리 염색", price: 800 },
  { id: "hair:9", name: "민트 머리 염색", price: 800 },
];
const SHOP_IDS = new Map(SHOP_WEAR.map((x) => [x.id, x]));

/** 이 꾸미기를 쓸 수 있나 — 선물·상점 아이템이 아니거나 이미 얻었으면 true */
export const canWear = (save: IslandSave | null, id: string) =>
  (!XMAS_IDS.has(id) && !SHOP_IDS.has(id)) || !!save?.unlocked?.includes(id);
/** 잠긴 꾸미기를 어디서 얻는지 */
export const unlockHint = (id: string) =>
  SHOP_IDS.has(id) ? `상점에서 ${SHOP_IDS.get(id)!.price.toLocaleString()}코인에 살 수 있어요` : "크리스마스 선물 상자에서 나와요";

export type DexEntry = { count: number; best: number; first: number };
/** 모카와의 사이 — 수다 횟수, 하트(선물로 오른다), 마지막 수다·선물 날짜 */
export type NpcState = {
  talks: number;
  hearts: number;
  lastTalk: string | null;
  lastGift: string | null;
  /** lastGift 날짜에 준 선물 수 (예전 저장에는 없다 — 그날 선물을 줬다면 1로 본다) */
  giftsToday?: number;
};

export type IslandSave = {
  v: 1;
  look: Look | null;
  bag: Record<ItemType, number>;
  flowers: PlantedFlower[];
  /** 나무를 마지막으로 흔든 날짜 (YYYY-MM-DD) */
  shaken: Record<string, string>;
  /** 과일을 마지막으로 딴 날짜 — 다음 날 다시 열린다 */
  harvested: Record<string, string>;
  ground: GroundItem[];
  /** 마지막으로 읽은 편지(글 slug) */
  mailRead: string | null;
  /** 가방 속 물고기 (종류별 마리 수) */
  fish: Record<string, number>;
  /** 도감 — 한 번이라도 낚은 것 */
  dex: Record<string, DexEntry>;
  npc?: NpcState;
  /** 모카 말고 다른 주민들 (주민 id → 사이) */
  npcs?: Record<string, NpcState>;
  /** 크리스마스 트리 밑 선물 — 오늘 연 상자 번호 */
  xmasGifts?: { day: string; opened: number[] };
  /** 선물로 받거나 상점에서 산 꾸미기 아이템 (XMAS_ITEMS·SHOP_WEAR의 id) */
  unlocked?: string[];
  /** 모은 코인 — 크리스마스 트리의 돈주머니, 상점에 판 것에서 */
  coins?: number;
  /** 바닷가에서 주운 조개 (SHELL_KINDS의 id → 개수) */
  shells?: Record<string, number>;
  /** 오늘 바닷가에 놓인 조개 중 이미 주운 것의 번호 — 날이 바뀌면 새로 놓인다 */
  beach?: { day: string; picked: number[] };
  /** 오늘 구경한 주민 집 (주민 id) — 주민들이 그 집 이야기를 한다 */
  houseVisits?: { day: string; ids: string[] };
};

const KEY = "trond-island:v1";

export function emptySave(): IslandSave {
  return {
    v: 1,
    look: null,
    bag: { apple: 0, orange: 0, seed: 3 },
    flowers: [],
    shaken: {},
    harvested: {},
    ground: [],
    mailRead: null,
    fish: {},
    dex: {},
  };
}

export function loadSave(): IslandSave {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return emptySave();
    const parsed = JSON.parse(raw) as Partial<IslandSave>;
    if (parsed.v !== 1) return emptySave();
    const base = emptySave();
    return { ...base, ...parsed, bag: { ...base.bag, ...parsed.bag } };
  } catch {
    return emptySave();
  }
}

export function writeSave(save: IslandSave) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // 사생활 보호 모드 등 — 저장 없이 계속 플레이
  }
}

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 꽃 성장 단계 0~3 — 심은 뒤 실제 시간이 지나야 자란다 */
export function flowerStage(at: number, now = Date.now()) {
  const h = (now - at) / 3_600_000;
  if (h < 0.5) return 0;
  if (h < 3) return 1;
  if (h < 12) return 2;
  return 3;
}

export const FLOWER_STAGE_LABEL = ["새싹", "줄기", "꽃봉오리", "활짝 핀 꽃"] as const;
