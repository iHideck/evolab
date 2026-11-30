import { createRandom, type Random } from "./random";

/** 大腸菌の型。生まれたもとの型（parent）が、その型より前に来る順に並べる */
export const STRAINS = ["sensitive", "resistant", "compensated", "reverted"] as const;
export type Strain = (typeof STRAINS)[number];
export type StrainCounts = Readonly<Record<Strain, number>>;

type StrainTraits = {
  /** 薬が効かない */
  resistant: boolean;
  /** 耐性の代償を背負い、増えにくい */
  paysCost: boolean;
  /** 変異で生まれるもとの型。最初からいる型は null */
  parent: Strain | null;
};

export const STRAIN_TRAITS: Readonly<Record<Strain, StrainTraits>> = {
  sensitive: { resistant: false, paysCost: false, parent: null },
  resistant: { resistant: true, paysCost: true, parent: "sensitive" },
  // 本物の補償の変異は、代償を打ち消しきらないこともある。モデルでは、すべて打ち消すとした
  compensated: { resistant: true, paysCost: false, parent: "resistant" },
  reverted: { resistant: false, paysCost: false, parent: "resistant" },
};

export type MutationRates = {
  /** 耐性菌 1 個が 1 世代に、補償の変異を起こす確率 */
  compensation: number;
  /** 耐性菌 1 個が 1 世代に、元に戻る変異を起こす確率 */
  reversion: number;
};

/** 集団の大きさ。元に戻る変異が、数世代に 1 回起きる大きさ */
export const POPULATION_SIZE = 1e9;
export const INITIAL_RESISTANT = 100;
/** 薬があるとき、薬の効く菌の増えやすさが下がる割合 */
export const DRUG_KILL = 0.5;
/**
 * Levin ら（2000）のシミュレーションと同じ目安。補償の変異は、変われる場所が多いので、
 * 決まった 1 字を戻す変異より 20 倍起きやすい
 */
export const DEFAULT_RATES: MutationRates = { compensation: 4e-9, reversion: 2e-10 };
/** 数がこれより少ない型は、次の世代の数をポアソンの乱数で決める。多い型は平均で進める */
const STOCHASTIC_BELOW = 1000;

export type CultureOptions = {
  seed: number;
  /** 耐性の代償。代償を背負う型は、増えやすさが 1 − cost 倍になる */
  cost: number;
  /** この世代から薬を使わない。それより前の世代は使う。0 なら初めから使わない */
  drugStopGeneration: number;
  rates?: MutationRates;
  /** 初めの型ごとの数。集団の大きさは、この合計のまま変わらない */
  initial?: StrainCounts;
};

function byStrain(value: (strain: Strain) => number): Record<Strain, number> {
  return {
    sensitive: value("sensitive"),
    resistant: value("resistant"),
    compensated: value("compensated"),
    reverted: value("reverted"),
  };
}

export function totalCount(counts: StrainCounts): number {
  return STRAINS.reduce((sum, strain) => sum + counts[strain], 0);
}

/** 耐性菌（補償した型を含む）の割合 */
export function resistantShare(counts: StrainCounts): number {
  const resistant = STRAINS.reduce(
    (sum, strain) => (STRAIN_TRAITS[strain].resistant ? sum + counts[strain] : sum),
    0,
  );
  return resistant / totalCount(counts);
}

/** 1 世代の増えやすさ。薬が無いときの薬の効く菌を 1 とした比 */
export function fitness(strain: Strain, cost: number, drug: boolean): number {
  const { resistant, paysCost } = STRAIN_TRAITS[strain];
  return (drug && !resistant ? 1 - DRUG_KILL : 1) * (paysCost ? 1 - cost : 1);
}

/**
 * 大きさが一定の大腸菌の集団。世代ごとに、選択（増えやすさの比）→ 変異 → 数の少ない型の偶然のゆれ、の順に進む。
 * 変異は、耐性菌からだけ起きる（補償の変異と、元に戻る変異）。
 */
export class Culture {
  readonly size: number;
  private readonly random: Random;
  private readonly cost: number;
  private readonly rates: MutationRates;
  private readonly drugStopGeneration: number;
  private current: Record<Strain, number>;
  private generationCount = 0;
  private compensationCount = 0;
  private reversionCount = 0;

  constructor(options: CultureOptions) {
    this.random = createRandom(options.seed);
    this.cost = options.cost;
    this.rates = options.rates ?? DEFAULT_RATES;
    this.drugStopGeneration = options.drugStopGeneration;
    const initial = options.initial ?? {
      sensitive: POPULATION_SIZE - INITIAL_RESISTANT,
      resistant: INITIAL_RESISTANT,
      compensated: 0,
      reverted: 0,
    };
    this.current = byStrain((strain) => initial[strain]);
    this.size = totalCount(initial);
  }

  get generation(): number {
    return this.generationCount;
  }

  /** 次の世代で、薬を使うか */
  get drug(): boolean {
    return this.generationCount < this.drugStopGeneration;
  }

  get counts(): StrainCounts {
    return { ...this.current };
  }

  /** これまでに起きた、補償の変異の数 */
  get compensations(): number {
    return this.compensationCount;
  }

  /** これまでに起きた、元に戻る変異の数 */
  get reversions(): number {
    return this.reversionCount;
  }

  step(): void {
    const drug = this.drug;
    const weight = byStrain((strain) => this.current[strain] * fitness(strain, this.cost, drug));
    const sum = totalCount(weight);
    const next = byStrain((strain) => (this.size * weight[strain]) / sum);

    const dividing = Math.floor(next.resistant);
    const compensations = Math.min(
      dividing,
      poisson(next.resistant * this.rates.compensation, this.random),
    );
    const reversions = Math.min(
      dividing - compensations,
      poisson(next.resistant * this.rates.reversion, this.random),
    );
    next.resistant -= compensations + reversions;
    next.compensated += compensations;
    next.reverted += reversions;
    this.compensationCount += compensations;
    this.reversionCount += reversions;

    for (const strain of STRAINS) {
      const n = next[strain];
      if (n > 0 && n < STOCHASTIC_BELOW) next[strain] = poisson(n, this.random);
    }
    this.current = next;
    this.generationCount++;
  }
}

/** 平均 mean のポアソン分布の乱数。平均が大きいときは、正規分布で近似する */
function poisson(mean: number, random: Random): number {
  if (mean <= 0) return 0;
  if (mean > 30) {
    const z = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    return Math.max(0, Math.round(mean + Math.sqrt(mean) * z));
  }
  const limit = Math.exp(-mean);
  let k = 0;
  let p = random();
  while (p > limit) {
    k++;
    p *= random();
  }
  return k;
}
