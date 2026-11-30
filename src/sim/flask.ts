import { createRandom, type Random } from "./random";

/** 耐性の段の最大。段は、入った耐性の変異の数 */
export const MAX_LEVEL = 4;

/**
 * 段ごとの MIC。もとの大腸菌を 1 とした倍率。1 段ごとに約 6.4 倍、4 段で 1680 倍
 * （Toprak ら 2012 のトリメトプリムで、4 つの変異のあとに IC50 が伸びた倍率）に合わせた目安
 */
export const MIC_FOLD: readonly number[] = Array.from(
  { length: MAX_LEVEL + 1 },
  (_, level) => 1680 ** (level / MAX_LEVEL),
);

export const STEPS_PER_HOUR = 20;
const STEP_HOURS = 1 / STEPS_PER_HOUR;

/** 薬の無いときの、1 時間あたりの増える速さ（Toprak ら 2012 の装置で約 0.8） */
export const GROWTH_RATE = 0.8;
/** 液が入れかわる速さ（1 時間あたり）。同じ装置の約 0.4 */
export const DILUTION_RATE = 0.4;
export const CAPACITY = 1e9;
/** 薬が MIC を大きく超えたときの、1 時間あたりの死ぬ速さ */
const MAX_KILL_RATE = 2;
/** 数がこれより少ない系統は、増える数と死ぬ数を乱数で決める。多い系統は平均で進める */
const STOCHASTIC_BELOW = 1000;

export type DrugPlan = "none" | "weak" | "strong" | "auto";

/** 薬の濃さは、もとの大腸菌の MIC を 1 とした倍率で表す */
type Dosing = { kind: "fixed"; concentration: number } | { kind: "auto" };

export const DOSING: Record<DrugPlan, Dosing> = {
  none: { kind: "fixed", concentration: 0 },
  // 段 0 は死に、段 1 は増える濃さ
  weak: { kind: "fixed", concentration: 2 },
  // 段 1 も死ぬが、段 2 なら増える濃さ
  strong: { kind: "fixed", concentration: 12 },
  auto: { kind: "auto" },
};

/** 自動で上げる装置が、液を足すかどうか決める間隔（12 分。本物の装置は 11 分） */
const AUTO_CYCLE_STEPS = 4;
/** 装置が薬を足すのは、数がこれより多いときだけ */
export const AUTO_THRESHOLD = 1e7;
/** 薬の無いところへ、初めて薬を足したときの濃さ */
const AUTO_FIRST_DOSE = 0.05;
/** 1 回の液で、濃さが変わる倍率 */
const AUTO_STEP = 1.08;

/**
 * 自動で上げる装置（モルビドスタット）の決まりを、簡単にした形。
 * 数がしきい値より多く、前の回より増えていたら、薬の入った液を足して濃くする。
 * そうでなければ、薬の無い液を足すので、薄まる。
 */
export function nextAutoDose(drug: number, total: number, previousTotal: number): number {
  if (total > AUTO_THRESHOLD && total > previousTotal) {
    return Math.max(AUTO_FIRST_DOSE, drug * AUTO_STEP);
  }
  return drug / AUTO_STEP;
}

/** 1 回の変異から始まる系統。最初からいた系統は、親を持たない */
export type Lineage = {
  readonly id: number;
  readonly parent: number | null;
  readonly level: number;
  /** 変異が起きた時刻（時間）。最初からいた系統は 0 */
  readonly bornAt: number;
  count: number;
};

export type FlaskOptions = {
  plan: DrugPlan;
  seed: number;
  /** 増えるときに、耐性が 1 段上がる変異が起きる確率 */
  mutationRate?: number;
  /** 一定の濃さの薬を入れる時刻（時間） */
  drugStartHour?: number;
  initialCount?: number;
  /** 液が入れかわる速さ（1 時間あたり）。0 なら、ふつうのフラスコと同じく入れかわらない */
  dilutionRate?: number;
};

export const DEFAULT_MUTATION_RATE = 1e-8;
export const DEFAULT_DRUG_START_HOUR = 24;

/**
 * 大腸菌のフラスコ。液は少しずつ入れかわる。菌は、混み具合に応じて増え、液とともに流れ出る。
 * 薬がその段の MIC に近いほど増えにくく、超えると増えずに死ぬ。超えるほど速く死ぬ。
 * 増えるたびに、まれに 1 段上の変異体が生まれ、新しい系統になる。
 */
export class Flask {
  readonly plan: DrugPlan;
  private readonly random: Random;
  private readonly mutationRate: number;
  private readonly dilutionRate: number;
  private readonly drugStartStep: number;
  private readonly all: Lineage[] = [];
  private living: Lineage[] = [];
  private steps = 0;
  private concentration = 0;
  private firstDoseStep: number | null = null;
  private lastCycleTotal = 0;
  private birthCount = 0;
  private mutationCount = 0;

  constructor(options: FlaskOptions) {
    this.plan = options.plan;
    this.random = createRandom(options.seed);
    this.mutationRate = options.mutationRate ?? DEFAULT_MUTATION_RATE;
    this.dilutionRate = options.dilutionRate ?? DILUTION_RATE;
    this.drugStartStep = Math.round(
      (options.drugStartHour ?? DEFAULT_DRUG_START_HOUR) * STEPS_PER_HOUR,
    );
    this.addLineage(null, 0, options.initialCount ?? 1e6);
  }

  get hour(): number {
    return this.steps / STEPS_PER_HOUR;
  }

  /** いまの薬の濃さ。もとの大腸菌の MIC を 1 とした倍率 */
  get drug(): number {
    return this.concentration;
  }

  /** 薬が初めて入った時刻。まだなら null */
  get drugStartHour(): number | null {
    return this.firstDoseStep === null ? null : this.firstDoseStep / STEPS_PER_HOUR;
  }

  get total(): number {
    let sum = 0;
    for (const lineage of this.living) sum += lineage.count;
    return sum;
  }

  levelCounts(): number[] {
    const counts = new Array<number>(MAX_LEVEL + 1).fill(0);
    for (const lineage of this.living) {
      counts[lineage.level] = (counts[lineage.level] ?? 0) + lineage.count;
    }
    return counts;
  }

  /** これまでに生まれたすべての系統。id は並びの番号と同じ */
  get lineages(): readonly Readonly<Lineage>[] {
    return this.all;
  }

  /** これまでに増えた（分裂して生まれた）菌の数 */
  get births(): number {
    return this.birthCount;
  }

  /** これまでに起きた、耐性が上がる変異の数 */
  get mutations(): number {
    return this.mutationCount;
  }

  step(): void {
    this.updateDrug();
    const crowding = Math.max(0, 1 - this.total / CAPACITY);
    const bornAt = this.hour;
    const newborn: Lineage[] = [];
    for (const lineage of this.living) {
      const x = this.concentration / (MIC_FOLD[lineage.level] ?? 1);
      const birthRate = GROWTH_RATE * crowding * (x < 1 ? 1 - x * x : 0);
      const deathRate = this.dilutionRate + (x > 1 ? MAX_KILL_RATE * (1 - 1 / x) : 0);
      let births: number;
      let next: number;
      if (lineage.count >= STOCHASTIC_BELOW) {
        births = lineage.count * birthRate * STEP_HOURS;
        next = lineage.count * Math.exp((birthRate - deathRate) * STEP_HOURS);
      } else {
        const n = roundRandomly(lineage.count, this.random);
        births = poisson(n * birthRate * STEP_HOURS, this.random);
        next = n + births - Math.min(n, poisson(n * deathRate * STEP_HOURS, this.random));
      }
      const mutants =
        lineage.level < MAX_LEVEL
          ? Math.min(Math.floor(births), poisson(births * this.mutationRate, this.random))
          : 0;
      lineage.count = Math.max(0, next - mutants);
      this.birthCount += births;
      this.mutationCount += mutants;
      for (let m = 0; m < mutants; m++) {
        newborn.push(this.addLineage(lineage.id, lineage.level + 1, 1, bornAt, false));
      }
    }
    this.living = this.living.filter((lineage) => lineage.count > 0).concat(newborn);
    this.steps++;
  }

  private updateDrug(): void {
    const dosing = DOSING[this.plan];
    if (dosing.kind === "fixed") {
      this.concentration = this.steps >= this.drugStartStep ? dosing.concentration : 0;
    } else if (this.steps % AUTO_CYCLE_STEPS === 0) {
      const total = this.total;
      this.concentration = nextAutoDose(this.concentration, total, this.lastCycleTotal);
      this.lastCycleTotal = total;
    }
    if (this.concentration > 0 && this.firstDoseStep === null) this.firstDoseStep = this.steps;
  }

  private addLineage(
    parent: number | null,
    level: number,
    count: number,
    bornAt = 0,
    alive = true,
  ): Lineage {
    const lineage: Lineage = { id: this.all.length, parent, level, bornAt, count };
    this.all.push(lineage);
    if (alive) this.living.push(lineage);
    return lineage;
  }
}

export type Founder = { bornAt: number; count: number };

/**
 * いまいる耐性の菌（段 1 以上）を、最初の耐性の変異が起きた系統（段 1 の祖先）ごとに数える。
 * 数の多い順に並べる
 */
export function resistantFounders(lineages: readonly Readonly<Lineage>[]): Founder[] {
  const byFounder = new Map<number, number>();
  for (const lineage of lineages) {
    if (lineage.level === 0 || lineage.count <= 0) continue;
    let founder = lineage;
    while (founder.level > 1 && founder.parent !== null) {
      founder = lineages[founder.parent] ?? founder;
    }
    byFounder.set(founder.id, (byFounder.get(founder.id) ?? 0) + lineage.count);
  }
  return [...byFounder]
    .map(([id, count]) => ({ bornAt: lineages[id]?.bornAt ?? 0, count }))
    .sort((a, b) => b.count - a.count);
}

function roundRandomly(n: number, random: Random): number {
  const whole = Math.floor(n);
  return whole + (random() < n - whole ? 1 : 0);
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
