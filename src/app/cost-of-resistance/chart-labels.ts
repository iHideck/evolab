import type { ChartLabel } from "@/components/Chart";

/** 割合の軸で、名前どうしが重ならない縦の間（高さ 190 の Chart で、11px の字 1 行より少し広い） */
const MIN_GAP = 0.1;
/** 名前を、横軸の目盛りの字に重ならない高さより上に置く */
const LOWEST = 0.06;

/**
 * 線の端に添える名前。端が横軸の左半分にあるうちは線の右に、右半分に来たら線の左に置き、
 * 縦軸の目盛りの字やグラフの外にはみ出さないようにする。
 * 値の近い線どうしは、名前を上下にずらして重ならないようにする。y は割合の軸の値
 */
export function endLabels(
  x: number,
  xMax: number,
  items: readonly { y: number; text: string }[],
): ChartLabel[] {
  const placed = [...items].sort((a, b) => b.y - a.y).map((item) => ({ ...item }));
  for (let i = 1; i < placed.length; i++) {
    const above = placed[i - 1];
    const item = placed[i];
    if (above && item) item.y = Math.min(item.y, above.y - MIN_GAP);
  }
  for (let i = placed.length - 1; i >= 0; i--) {
    const below = placed[i + 1];
    const item = placed[i];
    if (item) item.y = Math.max(item.y, below ? below.y + MIN_GAP : LOWEST);
  }
  const right = x < xMax / 2;
  return placed.map((item) => ({
    x,
    y: item.y,
    dx: right ? 8 : -6,
    dy: -5,
    anchor: right ? "start" : "end",
    text: item.text,
  }));
}
