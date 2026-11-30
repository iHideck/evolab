import type { Random } from "./random";

/**
 * 耐性がいつ生まれるかの決まり。
 * mutation は、増えるうちに偶然生まれる（変異は先にある）。acquired は、ファージにさらされたときに生まれる（さらされてから変わる）。
 */
export type Theory = "mutation" | "acquired";

export type CultureParams = {
  initialCells: number;
  /** 菌がそろって倍になる回数 */
  doublings: number;
  /** 分裂でできた新しい菌 1 個が、耐性の変異体になる確率 */
  mutationRate: number;
};

/** 育つ間に起きた、耐性の突然変異 1 つ */
export type Mutation = {
  /** 変異が起きた分裂の回（1 から doublings） */
  doubling: number;
  /** さらすときの子孫の数（変異体自身を含む） */
  clone: number;
};

export type Culture = {
  /** 育つ間に起きた変異。起きた順。acquired の世界では空 */
  mutations: readonly Mutation[];
  /** ファージにさらしたあとに生き残る耐性菌の数 */
  resistant: number;
};

export type CountSummary = {
  mean: number;
  /** 不偏分散（n − 1 で割る） */
  variance: number;
  /** 分散 ÷ 平均。平均が 0 なら null */
  varianceToMean: number | null;
  zeros: number;
};

const POISSON_CHUNK = 30;

function finalCells(p: CultureParams): number {
  return p.initialCells * 2 ** p.doublings;
}

/** 1 本あたりの変異の回数の平均 m。Luria と Delbrück の式 (4) の m = a(N − N0) */
export function expectedMutations(p: CultureParams): number {
  return p.mutationRate * (finalCells(p) - p.initialCells);
}

/**
 * mutation の世界の、さらしたときの耐性菌の数の平均。acquired の世界も、この平均にそろえる。
 * 最後の菌 1 個の祖先は、分裂のたびに半分の確率で新しくできた側にいて、そこで確率 μ で変異する。
 * だから耐性である確率は 1 − (1 − μ/2)^G。
 */
export function expectedResistant(p: CultureParams): number {
  return finalCells(p) * (1 - (1 - p.mutationRate / 2) ** p.doublings);
}

export function poisson(mean: number, random: Random): number {
  let count = 0;
  // 平均が大きいと e^(-mean) が 0 に丸まるので、平均を分けて足す
  for (let rest = mean; rest > 0; rest -= POISSON_CHUNK) {
    const limit = Math.exp(-Math.min(rest, POISSON_CHUNK));
    for (let product = random(); product > limit; product *= random()) count++;
  }
  return count;
}

/** 1 本の試験管で菌を育て、ファージにさらす */
export function growCulture(theory: Theory, p: CultureParams, random: Random): Culture {
  if (theory === "acquired") {
    return { mutations: [], resistant: poisson(expectedResistant(p), random) };
  }
  const mutations: Mutation[] = [];
  let sensitive = p.initialCells;
  for (let doubling = 1; doubling <= p.doublings; doubling++) {
    // ポアソンは二項分布の近似なので、新しくできた菌の数を超えないようにする
    const mutants = Math.min(sensitive, poisson(p.mutationRate * sensitive, random));
    const clone = 2 ** (p.doublings - doubling);
    for (let i = 0; i < mutants; i++) mutations.push({ doubling, clone });
    sensitive = 2 * sensitive - mutants;
  }
  return { mutations, resistant: mutations.reduce((sum, m) => sum + m.clone, 0) };
}

export function summarizeCounts(counts: readonly number[]): CountSummary {
  const n = counts.length;
  const mean = n ? counts.reduce((sum, c) => sum + c, 0) / n : 0;
  const squares = counts.reduce((sum, c) => sum + (c - mean) ** 2, 0);
  const variance = n > 1 ? squares / (n - 1) : 0;
  return {
    mean,
    variance,
    varianceToMean: mean > 0 ? variance / mean : null,
    zeros: counts.filter((c) => c === 0).length,
  };
}
