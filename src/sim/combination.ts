import { poisson } from "./fluctuation";
import { createRandom, type Random } from "./random";

export type Drug = "A" | "B";

/** 大腸菌の型。どの薬に耐えるか */
export type Strain = "none" | "a" | "b" | "ab";

export const STRAINS: readonly Strain[] = ["none", "a", "b", "ab"];

const RESISTS: Record<Strain, readonly Drug[]> = { none: [], a: ["A"], b: ["B"], ab: ["A", "B"] };

/** 薬の入れ方。A だけ・B だけ・A と B を同時に */
export type Treatment = "a" | "b" | "ab";

const DOSES: Record<Treatment, readonly Drug[]> = { a: ["A"], b: ["B"], ab: ["A", "B"] };

/** 入れた薬のすべてに耐える型だけが、生き残る */
export function survives(strain: Strain, treatment: Treatment): boolean {
  return DOSES[treatment].every((drug) => RESISTS[strain].includes(drug));
}

export type StrainCounts = Readonly<Record<Strain, number>>;

export type GrowthParams = {
  /** 薬を入れる直前の、フラスコの菌の数 */
  size: number;
  /** 1 匹が、ある薬への耐性の突然変異を持っている確率。A と B で同じとし、別々に起きる */
  mutationRate: number;
};

/**
 * 1 本のフラスコで size 匹まで増やしたときの、型ごとの数。
 * どの 1 匹も、A と B の耐性の変異を、別々にそれぞれ mutationRate の確率で持つ。
 * 変異体が生まれたあとに増える分は数えないので、片方に耐える数の平均は size × mutationRate になる。
 */
export function grow(random: Random, p: GrowthParams): StrainCounts {
  const mu = p.mutationRate;
  const ab = poisson(p.size * mu * mu, random);
  const a = poisson(p.size * mu * (1 - mu), random);
  const b = poisson(p.size * mu * (1 - mu), random);
  return { none: p.size - a - b - ab, a, b, ab };
}

/**
 * 同じ条件のフラスコを count 本、増やす。中身は薬の入れ方によらず、同じ番号なら同じになる。
 * 先頭のフラスコは、本数を変えても変わらない。
 */
export function growFlasks(count: number, p: GrowthParams, seed: number): StrainCounts[] {
  const random = createRandom(seed);
  return Array.from({ length: count }, () => grow(random, p));
}

/** 薬に耐えて生き残る数 */
export function survivors(counts: StrainCounts, treatment: Treatment): number {
  return STRAINS.reduce((sum, s) => (survives(s, treatment) ? sum + counts[s] : sum), 0);
}

/** 薬を入れたあとの、生き残った菌が 2 倍になる時間（時）。目安 */
export const DOUBLING_HOURS = 0.5;
/** 薬を入れたあとの、耐えない菌が 10 分の 1 になる時間（時）。目安 */
export const TENFOLD_KILL_HOURS = 1;

export type FlaskMoment = {
  hours: number;
  /** 入れた薬に耐える菌の数 */
  resistant: number;
  /** 入れた薬に耐えない菌の数 */
  susceptible: number;
};

/**
 * 薬を入れてから hours 時間後の、耐える菌と耐えない菌の数。
 * 耐える菌は、フラスコがいっぱい（薬を入れる前の数）になるまで増え、耐えない菌は減っていく。1 匹より少なくなったら 0。
 */
export function afterDrug(
  counts: StrainCounts,
  treatment: Treatment,
  hours: readonly number[],
): FlaskMoment[] {
  const capacity = STRAINS.reduce((sum, s) => sum + counts[s], 0);
  const resistant0 = survivors(counts, treatment);
  const susceptible0 = capacity - resistant0;
  return hours.map((h) => ({
    hours: h,
    resistant: Math.floor(Math.min(capacity, resistant0 * Math.pow(2, h / DOUBLING_HOURS))),
    susceptible: Math.floor(susceptible0 * Math.pow(10, -h / TENFOLD_KILL_HOURS)),
  }));
}
