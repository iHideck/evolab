import type { Random } from "./random";

/** 型の番号。i 番目の位が 1 なら、i 番目の変異がある。0 は変異なし */
export type Genotype = number;

/** 型ごとの値（耐性など）。添え字は型の番号で、長さは 2 の「変異の数」乗 */
export type Landscape = readonly number[];

/** 歩みの 1 つ。変異なしの型から、止まった型までの並び */
export type Outcome = { genotypes: readonly Genotype[]; probability: number };

function lociOf(landscape: Landscape): number {
  return Math.round(Math.log2(landscape.length));
}

/** すべての変異がそろった型 */
export function topOf(landscape: Landscape): Genotype {
  return landscape.length - 1;
}

/** 変異を 1 つ足した隣のうち、値が今より高い型。同じ値の隣へは進まない */
export function higherNeighbors(landscape: Landscape, g: Genotype): Genotype[] {
  const here = landscape[g] ?? Number.NaN;
  const out: Genotype[] = [];
  for (let i = 0; i < lociOf(landscape); i++) {
    const next = g | (1 << i);
    if (next !== g && (landscape[next] ?? Number.NaN) > here) out.push(next);
  }
  return out;
}

/** 隣り合う 2 つの型の、足された変異の番号 */
export function addedMutation(from: Genotype, to: Genotype): number {
  return 31 - Math.clz32(from ^ to);
}

export function mutationOrder(genotypes: readonly Genotype[]): number[] {
  return genotypes.slice(1).map((g, i) => addedMutation(genotypes[i] ?? 0, g));
}

/**
 * 変異なしの型から 1 回のぼる。値が上がる隣の中から、どれも同じ確率で 1 つ選んで進み、
 * 上がる隣が無くなったら止まる。
 */
export function climb(landscape: Landscape, random: Random): Genotype[] {
  const genotypes: Genotype[] = [0];
  for (;;) {
    const options = higherNeighbors(landscape, genotypes.at(-1) ?? 0);
    const next = options[Math.floor(random() * options.length)];
    if (next === undefined) return genotypes;
    genotypes.push(next);
  }
}

/**
 * climb で起こりうる歩みを、すべて確率つきで並べる。確率の高い順。
 * 最後の型が topOf でなければ、その歩みは途中の行き止まりで止まっている。
 */
export function climbOutcomes(landscape: Landscape): Outcome[] {
  const outcomes: Outcome[] = [];
  const walk = (genotypes: Genotype[], probability: number) => {
    const options = higherNeighbors(landscape, genotypes.at(-1) ?? 0);
    if (options.length === 0) outcomes.push({ genotypes, probability });
    for (const next of options) walk([...genotypes, next], probability / options.length);
  };
  walk([0], 1);
  return outcomes.sort((a, b) => b.probability - a.probability);
}
