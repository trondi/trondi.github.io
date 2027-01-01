import { SPECIES_BY_ID, type Species } from "./fish";
import { type IslandSave, SHOP_WEAR } from "./save";
import { SHELL_KINDS, type ShellKind } from "./shells";

/**
 * 섬 상점 — 과일·조개·물고기를 팔아 코인을 벌고, 코인으로 꽃씨와 상점 전용 꾸미기를 산다.
 * 값은 모두 여기에서 정한다.
 */

export const FRUIT_PRICE = 40;
export const SHELL_PRICE: Record<ShellKind, number> = { pink: 60, white: 60, conch: 150, star: 300 };

/** 물고기 값 — 드물수록(weight가 작을수록), 클수록 비싸다. 쓰레기는 10코인 */
export function fishPrice(s: Species) {
  if (s.junk) return 10;
  const rare = 1000 / (s.weight + 2.5);
  const big = ((s.size[0] + s.size[1]) / 2) * 2.5;
  return Math.max(50, Math.round((rare + big) / 10) * 10);
}

export type SellKey = { kind: "apple" } | { kind: "orange" } | { kind: "shell"; id: ShellKind } | { kind: "fish"; id: string };
export type Sellable = { key: SellKey; emoji: string; name: string; count: number; price: number };

/** 가방에서 팔 수 있는 것 (가진 것만) */
export function sellables(save: IslandSave): Sellable[] {
  const out: Sellable[] = [];
  if (save.bag.apple > 0) out.push({ key: { kind: "apple" }, emoji: "🍎", name: "사과", count: save.bag.apple, price: FRUIT_PRICE });
  if (save.bag.orange > 0) out.push({ key: { kind: "orange" }, emoji: "🍊", name: "오렌지", count: save.bag.orange, price: FRUIT_PRICE });
  for (const k of SHELL_KINDS) {
    const n = save.shells?.[k.id] ?? 0;
    if (n > 0) out.push({ key: { kind: "shell", id: k.id }, emoji: k.emoji, name: k.name, count: n, price: SHELL_PRICE[k.id] });
  }
  for (const [id, n] of Object.entries(save.fish)) {
    const s = SPECIES_BY_ID.get(id);
    if (s && n > 0) out.push({ key: { kind: "fish", id }, emoji: s.emoji, name: s.name, count: n, price: fishPrice(s) });
  }
  return out;
}

/** n개 판다 (save를 직접 고친다) — 번 코인을 돌려준다 */
export function sell(save: IslandSave, key: SellKey, n: number): number {
  const item = sellables(save).find((x) => JSON.stringify(x.key) === JSON.stringify(key));
  if (!item) return 0;
  const k = Math.min(n, item.count);
  if (key.kind === "apple" || key.kind === "orange") save.bag[key.kind] -= k;
  else if (key.kind === "shell") save.shells = { ...save.shells, [key.id]: item.count - k };
  else save.fish[key.id] = item.count - k;
  const earned = k * item.price;
  save.coins = (save.coins ?? 0) + earned;
  return earned;
}

export type Good =
  | { id: string; kind: "seed"; name: string; emoji: string; price: number; amount: number }
  | { id: string; kind: "wear"; name: string; price: number; swatch: "shirt" | "pants" | "hair"; color: number };

/** 상점에서 파는 것 */
export const GOODS: Good[] = [
  { id: "seed-3", kind: "seed", name: "꽃씨 3개", emoji: "🌱", price: 300, amount: 3 },
  ...SHOP_WEAR.map((w): Good => {
    const [swatch, n] = w.id.split(":");
    return { id: w.id, kind: "wear", name: w.name, price: w.price, swatch: swatch as "shirt" | "pants" | "hair", color: Number(n) };
  }),
];

/** 받침 유무로 을/를 */
const eulReul = (word: string) => {
  const c = word.charCodeAt(word.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return "를";
  return (c - 0xac00) % 28 ? "을" : "를";
};

export type BuyResult = { ok: true; text: string } | { ok: false; text: string };

/** 산다 (save를 직접 고친다) */
export function buy(save: IslandSave, id: string): BuyResult {
  const g = GOODS.find((x) => x.id === id);
  if (!g) return { ok: false, text: "지금은 팔지 않는 물건이에요" };
  if (g.kind === "wear" && save.unlocked?.includes(g.id)) return { ok: false, text: "이미 가지고 있어요" };
  const coins = save.coins ?? 0;
  if (coins < g.price) return { ok: false, text: `코인이 ${(g.price - coins).toLocaleString()}개 모자라요` };
  save.coins = coins - g.price;
  if (g.kind === "seed") {
    save.bag.seed += g.amount;
    return { ok: true, text: `🌱 꽃씨 ${g.amount}개를 샀어요` };
  }
  save.unlocked = [...(save.unlocked ?? []), g.id];
  return { ok: true, text: `🛍️ ${g.name}${eulReul(g.name)} 샀어요! 옷장에서 입어 볼 수 있어요` };
}
