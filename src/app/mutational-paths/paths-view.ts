import { formatInteger } from "@/lib/format";
import { RESISTANCE_COLORS, hexToRgb } from "@/lib/palette";
import {
  addedMutation,
  climbOutcomes,
  higherNeighbors,
  topOf,
  type Genotype,
  type Outcome,
} from "@/sim/paths";
import { MUTATIONS, TEM_MIC } from "@/sim/tem-landscape";
import { mutationsOf } from "./landscape-layout";
import { isClimbing, pathKey, stepIndex, type PathsSnapshot } from "./paths-run";

export const TOP = topOf(TEM_MIC);
/** のぼって起こりうる歩みと、その確率。TEM の地形では、どれも 5 つそろった型に着く */
const OUTCOMES: readonly Outcome[] = climbOutcomes(TEM_MIC);
/** 5 つの変異が入る順番の数 */
export const ORDER_COUNT = MUTATIONS.reduce((n, _, i) => n * (i + 1), 1);
/** どの一歩でも MIC が上がる順番の数 */
export const OPEN_COUNT = OUTCOMES.filter((o) => o.genotypes.at(-1) === TOP).length;

export function micOf(g: Genotype): number {
  return TEM_MIC[g] ?? Number.NaN;
}

const twoDigits = new Intl.NumberFormat("ja-JP", {
  minimumSignificantDigits: 2,
  maximumSignificantDigits: 2,
});

/** 論文の表と同じく、上から 2 桁で書く */
export function formatMic(mic: number): string {
  return twoDigits.format(mic);
}

/** 5 つそろった型の MIC が、変異なしの何倍か */
export const FOLD_TEXT = `約 ${Math.round(micOf(TOP) / micOf(0) / 10_000)} 万倍`;

const MUTATION_BIT = Object.fromEntries(MUTATIONS.map((name, i) => [name, 1 << i]));
const genotypeOf = (...names: (typeof MUTATIONS)[number][]) =>
  names.reduce((g, name) => g | (MUTATION_BIT[name] ?? 0), 0);

export function genotypeLabel(g: Genotype): string {
  return g === 0
    ? "変異なし（TEM-1）"
    : mutationsOf(g)
        .map((i) => MUTATIONS[i])
        .join("・");
}

export function orderLabel(genotypes: readonly Genotype[]): string {
  return genotypes
    .slice(1)
    .map((g, i) => MUTATIONS[addedMutation(genotypes[i] ?? 0, g)])
    .join(" → ");
}

export function rises(from: Genotype, to: Genotype): boolean {
  return higherNeighbors(TEM_MIC, from).includes(to);
}

const LOG_MIN = Math.log10(Math.min(...TEM_MIC));
const LOG_MAX = Math.log10(Math.max(...TEM_MIC));

/** 表の最小の MIC を 0、最大を 1 とした、対数の目盛りでの位置 */
export function micPosition(mic: number): number {
  return (Math.log10(mic) - LOG_MIN) / (LOG_MAX - LOG_MIN);
}

/** MIC の色。RESISTANCE_COLORS の 5 段を、MIC の対数でなめらかにつなぐ */
export function micColor(mic: number): string {
  const t = Math.min(1, Math.max(0, micPosition(mic))) * (RESISTANCE_COLORS.length - 1);
  const i = Math.min(RESISTANCE_COLORS.length - 2, Math.floor(t));
  const a = hexToRgb(RESISTANCE_COLORS[i] ?? "#000000");
  const b = hexToRgb(RESISTANCE_COLORS[i + 1] ?? "#000000");
  const mix = a.map((v, j) => Math.round(v + ((b[j] ?? 0) - v) * (t - i)));
  return `#${mix.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function statusText(s: PathsSnapshot): string {
  const c = s.current;
  if (c === null || c.steps === 0) {
    return `変異なしの型（MIC ${formatMic(micOf(0))} µg/mL）から、のぼり始める。`;
  }
  const from = c.genotypes[c.steps - 1] ?? 0;
  const to = c.genotypes[c.steps] ?? 0;
  const step = `${c.steps} 歩目: ${MUTATIONS[addedMutation(from, to)]} が入り、MIC が ${formatMic(micOf(from))} から ${formatMic(micOf(to))} µg/mL に上がった。`;
  return isClimbing(c) ? step : `${step}5 つそろった。`;
}

export type PathsPrediction = "100" | "60" | "20";

/** 予想を選んだら、通れる道の数と、そのわけを返す */
export function predictionResult(prediction: PathsPrediction | null): string | null {
  if (prediction === null) return null;
  const m = genotypeOf("M182T");
  const gs = genotypeOf("G238S");
  return [
    prediction === "20" ? "予想どおり。" : "予想とちがった。",
    `どの一歩でも MIC が上がる道は、${ORDER_COUNT} 本のうち ${OPEN_COUNT} 本だけ。`,
    `残りの ${ORDER_COUNT - OPEN_COUNT} 本は、どこかで MIC が上がらない一歩（図の破線）を通る。自然選択は、そのときに有利な変異しか広めないので、破線の一歩は通れない。`,
    `変異の効き目は、組み合わせで変わる。たとえば M182T は、それだけでは MIC を上げない（${formatMic(micOf(0))} → ${formatMic(micOf(m))} µg/mL）が、G238S のあとなら大きく上げる（${formatMic(micOf(gs))} → ${formatMic(micOf(m | gs))} µg/mL）。`,
  ].join("");
}

type RankedPath = {
  genotypes: readonly Genotype[];
  count: number;
  share: number;
  probability: number;
};

/** 通れる道を、のぼり終えた回数の多い順に。同じ回数なら、計算の確率の高い順 */
export function rankedPaths(s: PathsSnapshot): RankedPath[] {
  return OUTCOMES.map((o) => {
    const count = s.paths.get(pathKey(o.genotypes)) ?? 0;
    return {
      genotypes: o.genotypes,
      count,
      share: s.climbs ? count / s.climbs : 0,
      probability: o.probability,
    };
  }).sort((a, b) => b.count - a.count || b.probability - a.probability);
}

export type Tip = { head: string; rows: readonly { name: string; value: string }[] };

/** 予想を選ぶまでは、通れるかどうかを書かない */
export function genotypeTip(g: Genotype, s: PathsSnapshot, revealed: boolean): Tip {
  const rows = [
    { name: "MIC", value: `${formatMic(micOf(g))} µg/mL` },
    { name: "点が来た回数", value: `${formatInteger(s.visits[g] ?? 0)} 回` },
  ];
  const next = MUTATIONS.length - mutationsOf(g).length;
  if (revealed && next > 0) {
    rows.push({
      name: "MIC が上がる次の一歩",
      value: `${higherNeighbors(TEM_MIC, g).length} / ${next}`,
    });
  }
  return { head: genotypeLabel(g), rows };
}

/** 予想を選ぶまでは、通れるかどうかを書かない */
export function stepTip(from: Genotype, to: Genotype, s: PathsSnapshot, revealed: boolean): Tip {
  const rows = [
    { name: "MIC", value: `${formatMic(micOf(from))} → ${formatMic(micOf(to))} µg/mL` },
    { name: "通った回数", value: `${formatInteger(s.steps[stepIndex(from, to)] ?? 0)} 回` },
  ];
  if (revealed) {
    rows.push({
      name: "この一歩",
      value: rises(from, to) ? "MIC が上がる（通れる）" : "MIC が上がらない（通れない）",
    });
  }
  return { head: `${genotypeLabel(from)} に ${MUTATIONS[addedMutation(from, to)]} が入る`, rows };
}
