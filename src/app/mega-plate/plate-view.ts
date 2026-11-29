import { formatInteger } from "@/lib/format";
import { BAND_CONCENTRATION, MAX_LEVEL, MIC_FOLD } from "@/sim/plate";
import { LIMIT_DAYS, type PlateSnapshot } from "./plate-run";

/** 帯の段ごとの見出し。もとの大腸菌の MIC に対する倍率 */
export const BAND_LABELS = BAND_CONCENTRATION.map((c) => (c === 0 ? "0" : `${c}×`));

/** 耐性の段ごとの名前。MIC の倍率 */
export const MIC_LABELS = MIC_FOLD.map((fold, level) =>
  level === 0 ? "もとのまま（1倍）" : `${formatInteger(fold)}倍`,
);

/** 同じ段が続く帯をまとめる。見出しの列の幅に使う */
export function bandRuns(layout: readonly number[]): { level: number; span: number }[] {
  const runs: { level: number; span: number }[] = [];
  for (const level of layout) {
    const last = runs.at(-1);
    if (last && last.level === level) last.span++;
    else runs.push({ level, span: 1 });
  }
  return runs;
}

export function statusText(s: PlateSnapshot): string {
  const center = s.arrivalDays[MAX_LEVEL];
  if (center !== null && center !== undefined) {
    return `中央の ${BAND_LABELS[MAX_LEVEL]} の帯に、${center.toFixed(1)} 日目に届いた。`;
  }
  if (!s.finished) return `いま、先頭は ${BAND_LABELS[s.frontLevel]} の帯にいる。`;
  if (s.frontLevel === 0) return `${LIMIT_DAYS} 日たっても、0 倍の帯から先へ進めなかった。`;
  return `${LIMIT_DAYS} 日たっても中央には届かず、先頭は ${BAND_LABELS[s.frontLevel]} の帯で止まった。`;
}

export type PlatePrediction = "faster" | "same" | "never";

/** 段なしの皿の試行が終わったら、予想と比べた解説を返す。まだなら null */
export function predictionResult(
  prediction: PlatePrediction | null,
  s: PlateSnapshot,
): string | null {
  if (prediction === null || s.settings.layout !== "jump" || !s.finished) return null;
  const reached = s.arrivalDays[MAX_LEVEL] !== null;
  const right = reached ? prediction !== "never" : prediction === "never";
  return [
    reached ? "今回は届いた。" : "届かなかった。",
    right ? "予想どおり。" : "予想とちがった。",
    "0 倍の帯で生まれた変異体は、1 段強くなっても、増えられる帯がない。3000 倍で育つには変異が 4 つ要るが、途中の型が増える場所がないので、変異が積み重ならない。本物の実験でも、0 から最高濃度へは直接は進めず、間に段を足すと進めた。",
  ].join("");
}
