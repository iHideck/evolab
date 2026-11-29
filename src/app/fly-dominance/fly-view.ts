import { formatShare } from "@/lib/format";
import { expectedTrajectory } from "@/sim/flies";
import { COST, INITIAL_R, KILL, MAX_GENERATIONS, type FlySnapshot } from "./fly-run";

/** 1 世代の日数の目安。25 ℃ で卵から成虫まで約 9〜10 日 */
export const DAYS_PER_GENERATION = 10;

export const GENOTYPE_LABELS = ["SS", "RS", "RR"] as const;

export const DOMINANCE_LEVELS = [
  { value: 0, label: "劣性" },
  { value: 0.5, label: "中間" },
  { value: 1, label: "優性" },
] as const;

export function dominanceLabel(dominance: number): string {
  return DOMINANCE_LEVELS.find((d) => d.value === dominance)?.label ?? "";
}

/** 殺虫剤をまき続けたときの、偶然のゆれを除いた R の割合。R の性質ごと */
export function expectedCurves(generations: number): { dominance: number; rs: number[] }[] {
  return DOMINANCE_LEVELS.map((d) => ({
    dominance: d.value,
    rs: expectedTrajectory(
      INITIAL_R,
      { kill: KILL, dominance: d.value, cost: COST, spray: true },
      generations,
    ),
  }));
}

/** R の割合が初めて半分を超える世代。超えなければ null */
export function halfwayGeneration(rs: readonly number[]): number | null {
  const g = rs.findIndex((r) => r >= 0.5);
  return g < 0 ? null : g;
}

export function statusText(s: FlySnapshot): string {
  switch (s.ending) {
    case "extinct":
      return "散布で、びんのハエが全滅した。";
    case "lost":
      return "R の遺伝子が、偶然すべてなくなった。R が少ないうちは、こうなることがある。";
    case "limit":
      return `${MAX_GENERATIONS} 世代まで進んだ。`;
    default:
      return s.spray ? "" : "殺虫剤をやめた。R には代償があるので、少しずつ減っていく。";
  }
}

export type FlyPrediction = "faster" | "same" | "slower";

/** 劣性の R の広がり方の予想に、予想の式で求めた世代数を添えて答える */
export function predictionResult(prediction: FlyPrediction | null): string | null {
  if (prediction === null) return null;
  const halfway = expectedCurves(MAX_GENERATIONS).map((c) => halfwayGeneration(c.rs));
  const [recessive, additive, dominant] = halfway.map((g) =>
    g === null ? `${MAX_GENERATIONS} 世代たっても半分に届かない` : `約 ${g} 世代`,
  );
  return [
    prediction === "slower" ? "予想どおり。" : "予想とちがった。",
    `灰色の予想の線で、R が半分を超えるのは、劣性で${recessive}、中間で${additive}、優性で${dominant}。`,
    "劣性だと、R が少ないうちは、R のほとんどが RS の中にあり、SS と同じように死ぬので、選ばれにくい。「R の性質」を劣性にして、びんの中を見てみよう。",
  ].join("");
}

export function survivalShare(before: readonly number[], after: readonly number[]): string {
  const b = before.reduce((s, n) => s + n, 0);
  const a = after.reduce((s, n) => s + n, 0);
  return formatShare(b ? a / b : 0);
}
