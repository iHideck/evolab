import { dominanceLabel } from "@/app/fly-dominance/fly-view";
import { formatShare } from "@/lib/format";
import { firstGenerationAtLeast, parents, type GenotypeShares } from "@/sim/refuge";
import {
  GOAL_SHARE,
  MAX_GENERATIONS,
  refugeParams,
  runTrajectory,
  type RefugeSettings,
  type RefugeSnapshot,
} from "./refuge-run";

export const REFUGE_LEVELS = [
  { value: 0, label: "なし" },
  { value: 0.05, label: "5%" },
  { value: 0.2, label: "20%" },
  { value: 0.5, label: "50%" },
] as const;

export function refugeLabel(refuge: number): string {
  return refuge === 0 ? "避難所なし" : `避難所 ${Math.round(refuge * 100)}%`;
}

/** 「避難所 20%・潜性」のような、条件の短い名前 */
export function conditionText(s: RefugeSettings): string {
  return `${refugeLabel(s.refuge)}・${dominanceLabel(s.dominance)}`;
}

/** R の割合を書く。0.1% からの小さな増え方が見えるように、1% 未満は小数 2 桁まで */
export function formatRShare(r: number): string {
  return r < 0.01 ? `${(r * 100).toFixed(2)}%` : formatShare(r);
}

/** R の割合が 1% を超える世代。偶然のゆれが無いので、条件だけで決まる */
export function goalGeneration(s: RefugeSettings): number | null {
  return firstGenerationAtLeast(runTrajectory(s), GOAL_SHARE);
}

const sum = (xs: GenotypeShares) => xs[0] + xs[1] + xs[2];

/** 次の世代の親のうち、避難所で生き残ったハエの割合 */
export function refugeParentShare(r: number, s: RefugeSettings): number {
  const p = parents(r, refugeParams(s));
  return sum(p.refuge) / (sum(p.refuge) + sum(p.sprayed));
}

/** 1 回の挑戦の結果。crossing が null なら、上限の世代まで 1% を超えなかった */
export type Attempt = RefugeSettings & { crossing: number | null };

/** いちばん長く 1% より低く保てた挑戦。同じ長さなら、先の挑戦を残す */
export function bestAttempt(attempts: readonly Attempt[]): Attempt | null {
  let best: Attempt | null = null;
  for (const a of attempts) {
    if (best === null || (a.crossing ?? Infinity) > (best.crossing ?? Infinity)) best = a;
  }
  return best;
}

/** これまででいちばん長く 1% より低く保てた記録 */
export function recordText(best: Attempt | null): string {
  if (best === null) return "記録: まだ無い。R の割合が 1% を超えるまで進めると、記録に残る。";
  const span = best.crossing === null ? `${MAX_GENERATIONS} 世代より長く` : `${best.crossing} 世代`;
  return `いちばん長く保てた記録: ${span}（${conditionText(best)}）`;
}

export function statusText(s: RefugeSnapshot): string {
  if (s.ending === "half") return `R の割合が半分を超えた（${s.generation} 世代目）。`;
  if (s.ending === "limit") {
    return s.crossing === null
      ? `${s.generation} 世代まで進んだ。R の割合は 1% より低いまま。`
      : `${s.generation} 世代まで進んだ。`;
  }
  if (s.crossing !== null) return `R の割合が 1% を超えた（${s.crossing} 世代目）。`;
  return "";
}

export type RefugePrediction = "same" | "double" | "much";

/** 「避難所 20%・潜性」で 1% を超えるまで試したら、予想と比べた解説を返す。まだなら null */
export function predictionResult(
  prediction: RefugePrediction | null,
  attempts: readonly Attempt[],
): string | null {
  if (prediction === null || !attempts.some((a) => a.refuge === 0.2 && a.dominance === 0)) {
    return null;
  }
  const recessive = [0, 0.2].map((refuge) => goalGeneration({ refuge, dominance: 0 }) ?? 0);
  const dominant = [0, 0.2].map((refuge) => goalGeneration({ refuge, dominance: 1 }) ?? 0);
  const [none = 0, twenty = 0] = recessive;
  return [
    prediction === "much" ? "予想どおり。" : "予想とちがった。",
    `R が潜性のとき、1% を超えたのは、避難所なしで ${none} 世代目、20% で ${twenty} 世代目。約 ${Math.round(twenty / Math.max(1, none))} 倍、長く保てた。`,
    "避難所で生き残った SS がたくさん親になるので、まれな R の多くは RS の中に入る。R が潜性なら、RS は散布でほとんど死ぬ。",
    `R が顕性だと RS も生き残るので、避難所を 20% にしても、${dominant[0]} 世代目が ${dominant[1]} 世代目になるだけ。`,
  ].join("");
}
