import { createRandom, type Random } from "./random";

/** 耐性の段の最大。段は、入った耐性の変異の数 */
export const MAX_LEVEL = 4;

/** 耐性の段ごとの MIC。もとの大腸菌を 1 とした倍率 */
export const MIC_FOLD = [1, 10, 100, 1000, 10000] as const;

/** 帯の段ごとの抗生物質の濃さ。もとの大腸菌の MIC に対する倍率（Baym ら 2016 のトリメトプリムの皿と同じ） */
export const BAND_CONCENTRATION = [0, 3, 30, 300, 3000] as const;

export type PlateLayout = "steps" | "jump";

/** 皿を左から右へ 9 本の帯に分けたときの、各帯の段。両端から中央へ濃くなる */
export const LAYOUTS: Record<PlateLayout, readonly number[]> = {
  steps: [0, 1, 2, 3, 4, 3, 2, 1, 0],
  jump: [0, 4, 4, 4, 4, 4, 4, 4, 0],
};

/** 5 段の皿で、先頭が中央に届くまでが約 10 日（Baym ら 2016 のトリメトプリム）になるように合わせた、1 日あたりの手数 */
export const TICKS_PER_DAY = 34;

export type PlateOptions = {
  layout: PlateLayout;
  /** 増えるときに、耐性が 1 段上がる確率 */
  mutationRate: number;
  seed: number;
  /** 増えるときに、代償を 1 つ打ち消す確率。省くと mutationRate と同じ */
  compensationRate?: number;
  /** 打ち消されていない代償 1 つあたり、増える速さが落ちる割合 */
  costPerMutation?: number;
  width?: number;
  height?: number;
};

const NEIGHBOR_DX = [-1, 1, 0, 0] as const;
const NEIGHBOR_DY = [0, 0, -1, 1] as const;

/**
 * 抗生物質の帯がある皿。マスごとに、細菌の系統（遺伝子型）がいるか空いているかを持つ。
 * 細菌は、空いた隣のマスへ増える。帯の段より耐性の段が低い系統は、その帯へは増えられない。
 */
export class Plate {
  readonly width: number;
  readonly height: number;
  readonly layout: PlateLayout;

  private readonly band: Uint8Array;
  private readonly cell: Int32Array;
  private readonly genotypeLevel: number[] = [];
  private readonly genotypeCost: number[] = [];
  private readonly frontier: number[] = [];
  private readonly inFrontier: Uint8Array;
  private readonly growth: number[];
  private readonly mutationRate: number;
  private readonly compensationRate: number;
  private readonly random: Random;
  private readonly levelCounts = [0, 0, 0, 0, 0];
  private readonly arrivals: (number | null)[] = [0, null, null, null, null];
  private ticks = 0;
  private occupiedCells = 0;
  private resistanceMutationCount = 0;

  constructor(options: PlateOptions) {
    this.width = options.width ?? 270;
    this.height = options.height ?? 135;
    this.layout = options.layout;
    this.mutationRate = options.mutationRate;
    this.compensationRate = options.compensationRate ?? options.mutationRate;
    this.random = createRandom(options.seed);
    const cost = options.costPerMutation ?? 0.2;
    this.growth = Array.from({ length: MAX_LEVEL + 1 }, (_, c) => Math.pow(1 - cost, c));

    const cells = this.width * this.height;
    const bands = LAYOUTS[this.layout];
    const bandWidth = this.width / bands.length;
    this.band = new Uint8Array(cells);
    for (let x = 0; x < this.width; x++) {
      const level = bands[Math.min(bands.length - 1, Math.floor(x / bandWidth))] ?? 0;
      for (let y = 0; y < this.height; y++) this.band[y * this.width + x] = level;
    }
    this.cell = new Int32Array(cells).fill(-1);
    this.inFrontier = new Uint8Array(cells);

    const wild = this.addGenotype(0, 0);
    for (let y = 0; y < this.height; y++) {
      this.occupy(y * this.width, wild);
      this.occupy(y * this.width + this.width - 1, wild);
    }
  }

  get tick(): number {
    return this.ticks;
  }

  get day(): number {
    return this.ticks / TICKS_PER_DAY;
  }

  /** 耐性の段ごとの、細菌のいるマスの数 */
  get counts(): readonly number[] {
    return this.levelCounts;
  }

  /** 帯の段ごとに、先頭が初めてその帯に入った手数。まだなら null */
  get firstArrival(): readonly (number | null)[] {
    return this.arrivals;
  }

  get resistanceMutations(): number {
    return this.resistanceMutationCount;
  }

  /** 細菌のいるマスの割合 */
  get coverage(): number {
    return this.occupiedCells / (this.width * this.height);
  }

  /** まだ増えられるマスが残っているか */
  get growing(): boolean {
    return this.frontier.length > 0;
  }

  /** 先頭が入ったいちばん濃い帯の段 */
  get frontLevel(): number {
    let front = 0;
    this.arrivals.forEach((t, level) => {
      if (t !== null) front = level;
    });
    return front;
  }

  bandAt(index: number): number {
    return this.band[index] ?? 0;
  }

  maxLevel(): number {
    for (let level = MAX_LEVEL; level > 0; level--)
      if ((this.levelCounts[level] ?? 0) > 0) return level;
    return 0;
  }

  /** 各マスの耐性の段を out に書く。空いたマスは -1 */
  readLevels(out: Int8Array): void {
    for (let i = 0; i < this.cell.length; i++) {
      const g = this.cell[i] ?? -1;
      out[i] = g < 0 ? -1 : (this.genotypeLevel[g] ?? 0);
    }
  }

  /** 1 手進める。増えられるマスにいる系統が、平均 1 回ずつ増えようとする */
  step(): void {
    this.ticks++;
    const attempts = this.frontier.length;
    for (let n = 0; n < attempts && this.frontier.length > 0; n++) {
      const slot = Math.floor(this.random() * this.frontier.length);
      const i = this.frontier[slot] ?? 0;
      if (!this.hasEmptyNeighbor(i)) {
        this.frontier[slot] = this.frontier[this.frontier.length - 1] ?? i;
        this.frontier.pop();
        this.inFrontier[i] = 0;
        continue;
      }
      const g = this.cell[i] ?? 0;
      const level = this.genotypeLevel[g] ?? 0;
      const cost = this.genotypeCost[g] ?? 0;
      if (this.random() > (this.growth[cost] ?? 0)) continue;

      const d = Math.floor(this.random() * 4);
      const x = (i % this.width) + (NEIGHBOR_DX[d] ?? 0);
      const y = Math.floor(i / this.width) + (NEIGHBOR_DY[d] ?? 0);
      if (x < 0 || x >= this.width || y < 0 || y >= this.height) continue;
      const j = y * this.width + x;
      if ((this.cell[j] ?? 0) >= 0) continue;

      let childLevel = level;
      let childCost = cost;
      const r = this.random();
      if (r < this.mutationRate && level < MAX_LEVEL) {
        childLevel++;
        childCost++;
      } else if (r < this.mutationRate + this.compensationRate && cost > 0) {
        childCost--;
      }
      if (childLevel < (this.band[j] ?? 0)) continue;

      let child = g;
      if (childLevel !== level || childCost !== cost) {
        child = this.addGenotype(childLevel, childCost);
        if (childLevel !== level) this.resistanceMutationCount++;
      }
      this.occupy(j, child);
    }
  }

  private addGenotype(level: number, cost: number): number {
    this.genotypeLevel.push(level);
    this.genotypeCost.push(cost);
    return this.genotypeLevel.length - 1;
  }

  private occupy(index: number, genotype: number): void {
    this.cell[index] = genotype;
    this.occupiedCells++;
    const level = this.genotypeLevel[genotype] ?? 0;
    this.levelCounts[level] = (this.levelCounts[level] ?? 0) + 1;
    const bandLevel = this.band[index] ?? 0;
    if (this.arrivals[bandLevel] === null) this.arrivals[bandLevel] = this.ticks;
    if (!this.inFrontier[index]) {
      this.inFrontier[index] = 1;
      this.frontier.push(index);
    }
  }

  private hasEmptyNeighbor(i: number): boolean {
    const x = i % this.width;
    const y = Math.floor(i / this.width);
    return (
      (x > 0 && (this.cell[i - 1] ?? 0) < 0) ||
      (x < this.width - 1 && (this.cell[i + 1] ?? 0) < 0) ||
      (y > 0 && (this.cell[i - this.width] ?? 0) < 0) ||
      (y < this.height - 1 && (this.cell[i + this.width] ?? 0) < 0)
    );
  }
}
