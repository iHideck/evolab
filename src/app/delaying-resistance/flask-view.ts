import { formatInteger, formatShare } from "@/lib/format";
import { afterDrug, survivors, type StrainCounts, type Treatment } from "@/sim/combination";
import { FLASK_SIZE, MUTATION_RATE, type FlaskSnapshot } from "./flask-run";

export const TREATMENT_OPTIONS: readonly { value: Treatment; label: string }[] = [
  { value: "a", label: "A だけ" },
  { value: "b", label: "B だけ" },
  { value: "ab", label: "A と B を同時に" },
];

const DRUG_NAMES: Record<Treatment, string> = { a: "薬 A", b: "薬 B", ab: "薬 A と B" };

/** 入れた薬に耐える菌と、耐えない菌の名前 */
export function groupLabels(t: Treatment): { resistant: string; susceptible: string } {
  return t === "ab"
    ? { resistant: "両方に耐える菌", susceptible: "どちらかに耐えない菌" }
    : { resistant: `${DRUG_NAMES[t]} に耐える菌`, susceptible: `${DRUG_NAMES[t]} に耐えない菌` };
}

/**
 * はじめにグラフで見せるフラスコ。A に耐える菌と B に耐える菌の両方がいる 1 本なら、
 * 薬の入れ方を変えたときの、持ち直す・いなくなるのちがいが同じフラスコで見える。
 */
export function defaultFlask(contents: readonly StrainCounts[]): number {
  return Math.max(
    0,
    contents.findIndex((c) => c.a > 0 && c.b > 0),
  );
}

/** 入れた薬に耐える菌が 1 匹でもいれば、フラスコは持ち直す */
export function recovers(counts: StrainCounts, t: Treatment): boolean {
  return survivors(counts, t) > 0;
}

export type FlaskTally = { recovered: number; withA: number; withB: number; withBoth: number };

/** 持ち直したフラスコと、それぞれの耐性菌がいたフラスコの本数 */
export function tally(contents: readonly StrainCounts[], t: Treatment): FlaskTally {
  return {
    recovered: contents.filter((c) => recovers(c, t)).length,
    withA: contents.filter((c) => c.a > 0).length,
    withB: contents.filter((c) => c.b > 0).length,
    withBoth: contents.filter((c) => c.ab > 0).length,
  };
}

/** フラスコの濁り（0〜1）と、耐える菌の方が多いか。濁りは菌の数に比例し、フラスコいっぱいで 1 */
export function cloudiness(
  counts: StrainCounts,
  s: FlaskSnapshot,
): { level: number; resistant: boolean } {
  if (s.stage === "grow") return { level: s.growth, resistant: false };
  const [now] = afterDrug(counts, s.settings.treatment, [s.hours]);
  if (!now) return { level: 0, resistant: false };
  return {
    level: Math.min(1, (now.resistant + now.susceptible) / FLASK_SIZE),
    resistant: now.resistant > now.susceptible,
  };
}

export function statusText(s: FlaskSnapshot): string {
  const t = s.settings.treatment;
  if (s.stage === "grow") {
    return s.growth === 0
      ? "フラスコに菌を少し入れた。「再生」で、10 億匹まで増やしてから薬を入れる。"
      : "菌を 10 億匹まで増やしている。突然変異は、増えるあいだに、薬とは関係なく起きる。";
  }
  if (s.stage === "treat") return `${DRUG_NAMES[t]} を入れた。耐えない菌が死んでいく。`;
  const { recovered } = tally(s.contents, t);
  const total = s.contents.length;
  return recovered === 0
    ? `${total} 本のすべてで、菌がいなくなった。`
    : `${total} 本のうち ${recovered} 本が、${groupLabels(t).resistant}で持ち直した。`;
}

/** 持ち直すフラスコの割合の見込み。入れた薬に耐える菌が 1 匹以上いる確率（ポアソン分布） */
export function expectedRecovery(t: Treatment): number {
  const perFlask = FLASK_SIZE * (t === "ab" ? MUTATION_RATE * MUTATION_RATE : MUTATION_RATE);
  return 1 - Math.exp(-perFlask);
}

/** 選んだフラスコの、薬を入れる前の中身 */
export function contentsText(index: number, c: StrainCounts): string {
  return `フラスコ ${index + 1}（薬を入れる前）: A に耐える菌 ${formatInteger(c.a)} 匹・B に耐える菌 ${formatInteger(c.b)} 匹・両方に耐える菌 ${formatInteger(c.ab)} 匹。ほかの約 10 億匹は、どちらにも耐えない。`;
}

/** 菌の数を「10 億匹」「1.2 万匹」のように書く。1 万以上は 2 けたに丸める */
export function formatBacteria(n: number): string {
  const short = (x: number) => String(Number(x.toPrecision(2)));
  if (n >= 1e8) return `${short(n / 1e8)} 億匹`;
  if (n >= 1e4) return `${short(n / 1e4)} 万匹`;
  return `${formatInteger(n)} 匹`;
}

/** 数に助数詞を付ける。1 億以上は「1 億本」のように丸める */
function formatCount(n: number, unit: string): string {
  return n >= 1e8
    ? `${formatInteger(Math.round(n / 1e8))} 億${unit}`
    : `${formatInteger(Math.round(n))} ${unit}`;
}

export type FlaskPrediction = "same" | "half" | "none";

/** 同時に入れた試行が終わったら、予想と比べた解説を返す。まだなら null */
export function predictionResult(
  prediction: FlaskPrediction | null,
  s: FlaskSnapshot,
): string | null {
  if (prediction === null || s.settings.treatment !== "ab" || s.stage !== "done") return null;
  const { recovered } = tally(s.contents, "ab");
  const perFlask = Math.round(FLASK_SIZE * MUTATION_RATE);
  return [
    prediction === "none" ? "予想どおり。" : "予想とちがった。",
    `${s.contents.length} 本のうち、持ち直したのは ${recovered} 本。`,
    `1 本のフラスコには、A に耐える菌も B に耐える菌も、平均 ${perFlask} 匹ずついる。だから、片方の薬だけなら、約 ${formatShare(expectedRecovery("a"))} のフラスコが持ち直す。`,
    `両方に耐えるには、2 つの突然変異を両方持っていないといけない。その確率は、片方ずつの確率のかけ算になる。両方に耐える菌がいるフラスコは、約 ${formatCount(1 / expectedRecovery("ab"), "本")}に 1 本しかない。`,
  ].join("");
}
