import { addedMutation, climb, type Genotype } from "@/sim/paths";
import { createRandom, type Random } from "@/sim/random";
import { MUTATIONS, TEM_MIC } from "@/sim/tem-landscape";

/** 1 回ののぼり。steps は、もう進んだ歩数 */
export type Climb = { genotypes: readonly Genotype[]; steps: number };

export type PathsSnapshot = {
  seed: number;
  /** のぼり始めた回数 */
  started: number;
  /** のぼり終えた回数 */
  climbs: number;
  /** 型ごとの、点が来た回数。変異なしの型は、のぼり始めた回数 */
  visits: readonly number[];
  /** 一歩ごとの、通った回数。添え字は stepIndex */
  steps: readonly number[];
  /** 道ごとの、のぼり終えた回数。キーは pathKey */
  paths: ReadonlyMap<string, number>;
  /** のぼっている途中の 1 回か、最後にのぼり終えた 1 回 */
  current: Climb | null;
};

export function stepIndex(from: Genotype, to: Genotype): number {
  return from * MUTATIONS.length + addedMutation(from, to);
}

export function pathKey(genotypes: readonly Genotype[]): string {
  return genotypes.join();
}

export function isClimbing(current: Climb | null): boolean {
  return current !== null && current.steps < current.genotypes.length - 1;
}

/**
 * のぼる試行の積み重ね。画面は getSnapshot の写しを読み、進めるたびに subscribe で知らせを受ける。
 * はじめからやり直すときは、新しい試行を作る。
 */
export class PathsRun {
  readonly seed: number;
  private readonly random: Random;
  private readonly visits = new Array<number>(TEM_MIC.length).fill(0);
  private readonly steps = new Array<number>(TEM_MIC.length * MUTATIONS.length).fill(0);
  private readonly paths = new Map<string, number>();
  private started = 0;
  private climbs = 0;
  private current: Climb | null = null;
  private readonly listeners = new Set<() => void>();
  private snapshot: PathsSnapshot;

  constructor(seed: number) {
    this.seed = seed;
    this.random = createRandom(seed);
    this.snapshot = this.takeSnapshot();
  }

  /** 新しく 1 回のぼり始める。途中の 1 回があれば、先にのぼり終える */
  begin(): void {
    this.finishCurrent();
    this.start();
    this.emit();
  }

  /** 1 歩進める。のぼっている途中でなければ、何もしない */
  step(): void {
    if (!isClimbing(this.current)) return;
    this.advance();
    this.emit();
  }

  /** count 回、すぐにのぼり終える。途中の 1 回があれば、先にのぼり終える */
  climbMany(count: number): void {
    this.finishCurrent();
    for (let i = 0; i < count; i++) {
      this.start();
      this.finishCurrent();
    }
    this.emit();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): PathsSnapshot => this.snapshot;

  private start(): void {
    this.current = { genotypes: climb(TEM_MIC, this.random), steps: 0 };
    this.started++;
    this.visits[0] = (this.visits[0] ?? 0) + 1;
  }

  private advance(): void {
    const c = this.current;
    if (!c) return;
    const from = c.genotypes[c.steps] ?? 0;
    const to = c.genotypes[c.steps + 1] ?? 0;
    const i = stepIndex(from, to);
    this.steps[i] = (this.steps[i] ?? 0) + 1;
    this.visits[to] = (this.visits[to] ?? 0) + 1;
    this.current = { genotypes: c.genotypes, steps: c.steps + 1 };
    if (!isClimbing(this.current)) {
      this.climbs++;
      const key = pathKey(c.genotypes);
      this.paths.set(key, (this.paths.get(key) ?? 0) + 1);
    }
  }

  private finishCurrent(): void {
    while (isClimbing(this.current)) this.advance();
  }

  private emit(): void {
    this.snapshot = this.takeSnapshot();
    for (const listener of this.listeners) listener();
  }

  private takeSnapshot(): PathsSnapshot {
    return {
      seed: this.seed,
      started: this.started,
      climbs: this.climbs,
      visits: this.visits.slice(),
      steps: this.steps.slice(),
      paths: new Map(this.paths),
      current: this.current,
    };
  }
}
