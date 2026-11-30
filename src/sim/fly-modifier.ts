import { survival, type SelectionParams } from "./flies";

/** 配偶子の型。R/S は耐性の遺伝子、M/m は耐性の代償を打ち消す遺伝子 */
export const GAMETES = ["RM", "Rm", "SM", "Sm"] as const;
export type Gamete = (typeof GAMETES)[number];
export type GameteShares = Readonly<Record<Gamete, number>>;

const ALLELES: Readonly<Record<Gamete, { r: 0 | 1; m: 0 | 1 }>> = {
  RM: { r: 1, m: 1 },
  Rm: { r: 1, m: 0 },
  SM: { r: 0, m: 1 },
  Sm: { r: 0, m: 0 },
};

/** 2 つの遺伝子座が別々の染色体にあるときの組換え価 */
export const UNLINKED = 0.5;

/** ハエの遺伝子型。R をいくつ持つかと、M を 1 つでも持つか */
export const FLY_GENOTYPES = [
  { rCount: 2, hasM: true },
  { rCount: 2, hasM: false },
  { rCount: 1, hasM: true },
  { rCount: 1, hasM: false },
  { rCount: 0, hasM: true },
  { rCount: 0, hasM: false },
] as const;

function gameteOf(r: 0 | 1, m: 0 | 1): Gamete {
  return `${r ? "R" : "S"}${m ? "M" : "m"}`;
}

/** R の割合と M の割合から、2 つの遺伝子座にかたよりの無い配偶子の割合を作る */
export function gametesFrom(r: number, m: number): GameteShares {
  return { RM: r * m, Rm: r * (1 - m), SM: (1 - r) * m, Sm: (1 - r) * (1 - m) };
}

/** R の割合（遺伝子頻度） */
export function shareR(x: GameteShares): number {
  return x.RM + x.Rm;
}

/** M の割合（遺伝子頻度） */
export function shareM(x: GameteShares): number {
  return x.RM + x.SM;
}

/** 2 つの遺伝子座のかたより（連鎖不平衡）D */
export function linkageDisequilibrium(x: GameteShares): number {
  return x.RM * x.Sm - x.Rm * x.SM;
}

/**
 * 遺伝子型ごとの、1 世代を生き延びて親になる割合。殺虫剤と代償は第5章と同じ形。
 * M は顕性で、1 つでも持つハエは R の代償を背負わない。R を持たないハエには、もともと代償が無い
 */
export function survivalOf(rCount: number, hasM: boolean, params: SelectionParams): number {
  return survival(hasM ? { ...params, cost: 0 } : params)[rCount] ?? 0;
}

/** 任意交配で生まれたハエの、FLY_GENOTYPES の並びの遺伝子型ごとの割合 */
export function genotypeShares(x: GameteShares): number[] {
  const shares = FLY_GENOTYPES.map(() => 0);
  for (const a of GAMETES) {
    for (const b of GAMETES) {
      const rCount = ALLELES[a].r + ALLELES[b].r;
      const hasM = ALLELES[a].m + ALLELES[b].m > 0;
      const k = FLY_GENOTYPES.findIndex((g) => g.rCount === rCount && g.hasM === hasM);
      shares[k] = (shares[k] ?? 0) + x[a] * x[b];
    }
  }
  return shares;
}

/**
 * 偶然のゆれが無いときの、次の世代の配偶子の割合。
 * 配偶子が任意に受精し、遺伝子型ごとの割合で生き残り、生き残りが配偶子を作る。
 * 両方の遺伝子座でヘテロのハエだけが、組換えで、新しい組み合わせの配偶子を作る
 */
export function nextGametes(
  x: GameteShares,
  params: SelectionParams,
  recombination = UNLINKED,
): GameteShares {
  const out: Record<Gamete, number> = { RM: 0, Rm: 0, SM: 0, Sm: 0 };
  let mean = 0;
  for (const a of GAMETES) {
    for (const b of GAMETES) {
      const p = ALLELES[a];
      const q = ALLELES[b];
      const w = x[a] * x[b] * survivalOf(p.r + q.r, p.m + q.m > 0, params);
      if (w === 0) continue;
      mean += w;
      const crossed = p.r !== q.r && p.m !== q.m ? recombination : 0;
      out[a] += (w * (1 - crossed)) / 2;
      out[b] += (w * (1 - crossed)) / 2;
      out[gameteOf(p.r, q.m)] += (w * crossed) / 2;
      out[gameteOf(q.r, p.m)] += (w * crossed) / 2;
    }
  }
  if (mean === 0) return x;
  return { RM: out.RM / mean, Rm: out.Rm / mean, SM: out.SM / mean, Sm: out.Sm / mean };
}

/** sprays[g] は、世代 g に殺虫剤をまくか。世代 0 から sprays.length までの配偶子の割合を返す */
export function trajectory(
  initial: GameteShares,
  sprays: readonly boolean[],
  params: Omit<SelectionParams, "spray">,
  recombination = UNLINKED,
): GameteShares[] {
  const out = [initial];
  let x = initial;
  for (const spray of sprays) {
    x = nextGametes(x, { ...params, spray }, recombination);
    out.push(x);
  }
  return out;
}
