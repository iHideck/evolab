import { createRandom, type Random } from "./random";

/** 耐性の遺伝子 R をいくつ持つか。0 が SS、1 が RS、2 が RR */
export type Genotype = 0 | 1 | 2;

export type GenotypeCounts = readonly [ss: number, rs: number, rr: number];

export type SelectionParams = {
  /** 殺虫剤で SS が死ぬ割合 */
  kill: number;
  /** R の顕性の度合い。0 は潜性（RS は SS と同じく死ぬ）、1 は顕性（RS は RR と同じく生き残る） */
  dominance: number;
  /** RR が背負う代償。RS はその半分 */
  cost: number;
  spray: boolean;
};

export type GenerationRecord = {
  generation: number;
  /** 生まれたときの R の割合 */
  r: number;
  spray: boolean;
  /** 散布の前の、遺伝子型ごとの数 */
  before: GenotypeCounts;
  /** 生き残って親になった、遺伝子型ごとの数 */
  after: GenotypeCounts;
};

export type Generation = {
  record: GenerationRecord;
  /** 1 匹ずつの遺伝子型 */
  genotypes: Uint8Array;
  /** 1 匹ずつ、生き残ったら 1 */
  alive: Uint8Array;
};

/** 遺伝子型ごとの、1 世代を生き延びて親になる割合 */
export function survival(p: SelectionParams): readonly [number, number, number] {
  const ss = p.spray ? 1 - p.kill : 1;
  const rs = p.spray ? 1 - p.kill * (1 - p.dominance) : 1;
  return [ss, rs * (1 - p.cost / 2), 1 - p.cost];
}

/** 偶然のゆれが無いときの、次の世代の R の割合 */
export function nextR(r: number, w: readonly [number, number, number]): number {
  const ss = (1 - r) * (1 - r) * w[0];
  const rs = 2 * r * (1 - r) * w[1];
  const rr = r * r * w[2];
  const mean = ss + rs + rr;
  return mean > 0 ? (rs / 2 + rr) / mean : r;
}

/** 偶然のゆれが無いときの、世代 0 から generations までの R の割合 */
export function expectedTrajectory(
  initialR: number,
  params: SelectionParams,
  generations: number,
): number[] {
  const w = survival(params);
  const out = [initialR];
  for (let g = 0; g < generations; g++) out.push(nextR(out[g] ?? initialR, w));
  return out;
}

/**
 * 1 つの遺伝子座に S と R を持つハエの集団。毎世代、決まった数が任意交配で生まれ、
 * 遺伝子型ごとの割合で生き残り、生き残りの R の割合が次の世代に引き継がれる。
 */
export class FlyPopulation {
  readonly size: number;
  private readonly random: Random;
  private currentR: number;
  private generationCount = 0;
  private dead = false;
  private readonly records: GenerationRecord[] = [];

  constructor(options: { size: number; initialR: number; seed: number }) {
    this.size = options.size;
    this.currentR = options.initialR;
    this.random = createRandom(options.seed);
  }

  /** 次に生まれる世代の R の割合 */
  get r(): number {
    return this.currentR;
  }

  get generation(): number {
    return this.generationCount;
  }

  /** 散布で全滅した */
  get extinct(): boolean {
    return this.dead;
  }

  /** R が集団から消えた */
  get lost(): boolean {
    return this.records.length > 0 && this.currentR === 0;
  }

  get history(): readonly GenerationRecord[] {
    return this.records;
  }

  /** 1 世代進める。全滅していたら null */
  advance(params: SelectionParams): Generation | null {
    if (this.dead) return null;
    const w = survival(params);
    const genotypes = new Uint8Array(this.size);
    const alive = new Uint8Array(this.size);
    const before: [number, number, number] = [0, 0, 0];
    const after: [number, number, number] = [0, 0, 0];
    for (let i = 0; i < this.size; i++) {
      const g = (this.random() < this.currentR ? 1 : 0) + (this.random() < this.currentR ? 1 : 0);
      genotypes[i] = g;
      before[g === 0 ? 0 : g === 1 ? 1 : 2]++;
      if (this.random() < (g === 0 ? w[0] : g === 1 ? w[1] : w[2])) {
        alive[i] = 1;
        after[g === 0 ? 0 : g === 1 ? 1 : 2]++;
      }
    }
    const record: GenerationRecord = {
      generation: this.generationCount,
      r: this.currentR,
      spray: params.spray,
      before,
      after,
    };
    this.records.push(record);
    const survivors = after[0] + after[1] + after[2];
    if (survivors === 0) {
      this.dead = true;
    } else {
      this.currentR = (after[1] + 2 * after[2]) / (2 * survivors);
      this.generationCount++;
    }
    return { record, genotypes, alive };
  }
}
