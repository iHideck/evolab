import { formatInteger } from "@/lib/format";
import { growCulture, summarizeCounts, type Theory } from "@/sim/fluctuation";
import { createRandom } from "@/sim/random";
import { CULTURE, type Clone, type FluctuationSnapshot } from "./fluctuation-run";

export const THEORY_LABELS: Record<Theory, string> = {
  mutation: "変異は先にある",
  acquired: "さらされてから変わる",
};

/**
 * Luria と Delbrück（1943）の表 2 の実験 16。0.2 mL の培養 20 本から 0.08 mL ずつまいて数えた耐性菌の数と、
 * 論文に載っている平均と分散（まき方のばらつきを除いた値）
 */
export const EXPERIMENT_16 = {
  counts: [1, 0, 3, 0, 0, 5, 0, 5, 0, 6, 107, 0, 0, 0, 1, 0, 0, 64, 0, 35],
  mean: 11.35,
  variance: 694,
} as const;

/** ヒストグラムの区切りの数。0・1・2〜3・4〜7… と倍ずつの幅で、最後は 256 個以上 */
const BIN_COUNT = 10;

export function binOf(count: number): number {
  return count <= 0 ? 0 : Math.min(BIN_COUNT - 1, 32 - Math.clz32(count));
}

/** 区切りごとの、横軸の目盛りの文字と、ツールチップや表の見出し */
export const BINS = Array.from({ length: BIN_COUNT }, (_, bin) => {
  const low = bin === 0 ? 0 : 2 ** (bin - 1);
  const high = 2 ** bin - 1;
  if (bin === BIN_COUNT - 1) return { tick: `${low}+`, name: `${low} 個以上` };
  return { tick: String(low), name: low === high ? `${low} 個` : `${low}〜${high} 個` };
});

export function histogram(counts: readonly number[]): number[] {
  const bins = new Array<number>(BIN_COUNT).fill(0);
  for (const count of counts) {
    const bin = binOf(count);
    bins[bin] = (bins[bin] ?? 0) + 1;
  }
  return bins;
}

/** 予想を求める試行の数。まれな大当たりの区切りでも、割合が安定する数にした */
const PREDICTION_TRIALS = 20000;
const PREDICTION_SEED = 1943;

function predictedShares(theory: Theory): number[] {
  const random = createRandom(PREDICTION_SEED);
  const counts = Array.from(
    { length: PREDICTION_TRIALS },
    () => growCulture(theory, CULTURE, random).resistant,
  );
  return histogram(counts).map((n) => n / PREDICTION_TRIALS);
}

const PREDICTED_SHARES: Record<Theory, readonly number[]> = {
  mutation: predictedShares("mutation"),
  acquired: predictedShares("acquired"),
};

/** たくさん試行して求めた区切りごとの割合を、tubes 本に直した予想 */
export function predictedHistogram(theory: Theory, tubes: number): number[] {
  return PREDICTED_SHARES[theory].map((share) => share * tubes);
}

/** 菌の数。1 万からは万、1 億からは億で書く */
export function formatCells(n: number): string {
  if (n < 1e4) return formatInteger(n);
  if (n < 1e8) return `約 ${formatInteger(Math.round(n / 1e4))} 万`;
  return `約 ${(n / 1e8).toFixed(1)} 億`;
}

/** 分散 ÷ 平均。小数 1 桁で 10 に丸まるものからは整数で書く */
export function formatRatio(ratio: number | null): string {
  if (ratio === null) return "–";
  return ratio >= 9.95 ? formatInteger(Math.round(ratio)) : ratio.toFixed(1);
}

/** 1 本の中を見るときに、はじめに選ぶ試験管。いま耐性菌がいちばん多い試験管（同じなら番号の若い方） */
export function leadingTube(s: FluctuationSnapshot): number {
  const totals = s.counts ?? s.clones.map((clones) => clones.reduce((sum, c) => sum + c.size, 0));
  let best = 0;
  totals.forEach((total, i) => {
    if (total > (totals[best] ?? 0)) best = i;
  });
  return best;
}

export type CloneRow = { doubling: number; mutants: number; size: number };

/** 同じ分裂の回に起きた変異を 1 行にまとめる。size は変異体 1 個あたりの、いまの子孫の数 */
export function cloneRows(clones: readonly Clone[]): CloneRow[] {
  const rows: CloneRow[] = [];
  for (const clone of clones) {
    const last = rows.at(-1);
    if (last && last.doubling === clone.doubling) last.mutants++;
    else rows.push({ doubling: clone.doubling, mutants: 1, size: clone.size });
  }
  return rows;
}

export function statusText(s: FluctuationSnapshot): string {
  if (s.counts !== null) {
    const fewest = Math.min(...s.counts);
    const most = Math.max(...s.counts);
    return `ファージにさらした。生き残った耐性菌は、少ない試験管で ${formatInteger(fewest)} 個、多い試験管で ${formatInteger(most)} 個。`;
  }
  if (s.settings.theory === "acquired") {
    return "この世界では、ファージにさらすまで、耐性の菌は生まれない。";
  }
  const tubes = s.clones.filter((clones) => clones.length > 0).length;
  if (tubes === 0) return "まだ、どの試験管でも耐性の変異は起きていない。";
  return `ファージにさらす前なのに、もう ${tubes} 本の試験管で耐性の変異が起きている。`;
}

export function tubeSummary(s: FluctuationSnapshot, tube: number): string {
  const count = s.counts?.[tube] ?? null;
  if (s.settings.theory === "acquired") {
    return count === null
      ? "この世界では、育つ間に変異は起きない。ファージにさらしたときに、どの菌も同じ確率で耐性になる。"
      : `ファージにさらしたときに、${formatInteger(count)} 個の菌が耐性になった。どの菌も同じ確率で耐性になるので、どの試験管も平均の近くになる。`;
  }
  const clones = s.clones[tube] ?? [];
  const first = clones[0];
  if (!first) {
    return count === null
      ? "この試験管では、まだ変異が起きていない。"
      : "この試験管では、変異が 1 回も起きなかった。だから、耐性菌は 0 個。";
  }
  const grown = s.doubling - first.doubling;
  const head = `変異が ${clones.length} 回起きた。いちばん早いのは ${first.doubling} 回目の分裂。`;
  if (grown === 0) return `${head}起きたばかりで、まだ 1 個。`;
  return `${head}そのあと ${grown} 回分裂して、${formatInteger(first.size)} 個（2 を ${grown} 回かけた数）に増えた。`;
}

export type FluctuationPrediction = "even" | "jackpot";

/** ファージにさらしたあと、予想と比べた解説を返す。まだなら null */
export function predictionResult(
  prediction: FluctuationPrediction | null,
  s: FluctuationSnapshot,
): string | null {
  if (prediction === null || s.counts === null) return null;
  const ratio = summarizeCounts(s.counts).varianceToMean;
  const realRatio = Math.round(EXPERIMENT_16.variance / EXPERIMENT_16.mean);
  return [
    prediction === "even" ? "予想どおり。" : "予想とちがった。",
    "さらされてから変わる説では、どの菌も同じ確率で耐性になるので、数は平均の近くにそろう（分散 ÷ 平均 は 1 に近い）。",
    "変異は先にある説では、早く変異が起きた試験管が大当たりになり、分散 ÷ 平均 は 1 よりずっと大きくなる。",
    `この試行（${THEORY_LABELS[s.settings.theory]}）では ${formatRatio(ratio)}。`,
    `本物の実験 16 では約 ${realRatio} で、変異は先にある説に合った。`,
  ].join("");
}
