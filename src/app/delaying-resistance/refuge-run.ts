import { firstGenerationAtLeast, refugeTrajectory, type RefugeParams } from "@/sim/refuge";

/** 散布する区画で SS が死ぬ割合。R が潜性なら RS も同じだけ死ぬ（高い濃さ） */
export const KILL = 0.99;
/** 初めの R の割合 */
export const INITIAL_R = 0.001;
/** 挑戦の線。R の割合が、これを超えるまでの世代数を競う */
export const GOAL_SHARE = 0.01;
/** R の割合がこれを超えたら、試行を終える */
export const END_SHARE = 0.5;
/** どの条件でも、この世代までに R の割合が半分を超える */
export const MAX_GENERATIONS = 1100;

export type RefugeSettings = { refuge: number; dominance: number };

export function refugeParams(s: RefugeSettings): RefugeParams {
  return { kill: KILL, dominance: s.dominance, cost: 0, refuge: s.refuge };
}

/** 世代 0 から、R の割合が半分を超えた世代（または上限）までの、R の割合 */
export function runTrajectory(s: RefugeSettings): number[] {
  const all = refugeTrajectory(INITIAL_R, refugeParams(s), MAX_GENERATIONS);
  const end = firstGenerationAtLeast(all, END_SHARE) ?? MAX_GENERATIONS;
  return all.slice(0, end + 1);
}

export type RefugeEnding = "half" | "limit";

export type RefugeSnapshot = {
  settings: RefugeSettings;
  generation: number;
  /** 世代 0 から今の世代までの、生まれたときの R の割合 */
  history: readonly number[];
  /** R の割合が 1% を超えた世代。まだなら null */
  crossing: number | null;
  ending: RefugeEnding | null;
};

/**
 * ハエの避難所の 1 回の試行。偶然のゆれが無いので、R の割合の歩みは作ったときに決まり、世代を 1 つずつ見せていく。
 * 画面は getSnapshot の写しを読み、世代を進めるたびに subscribe で知らせを受ける。条件を変えたら作り直す。
 */
export class RefugeRun {
  readonly settings: RefugeSettings;
  private readonly rs: readonly number[];
  private readonly listeners = new Set<() => void>();
  private shown = 0;
  private snapshot: RefugeSnapshot;

  constructor(settings: RefugeSettings, preRunGenerations = 0) {
    this.settings = settings;
    this.rs = runTrajectory(settings);
    this.shown = Math.min(preRunGenerations, this.rs.length - 1);
    this.snapshot = this.takeSnapshot();
  }

  /** いまの世代の、生まれたときの R の割合 */
  get r(): number {
    return this.rs[this.shown] ?? INITIAL_R;
  }

  /** 次の世代へ進める。終わっていたら何もしない */
  advance(): void {
    if (this.shown >= this.rs.length - 1) return;
    this.shown++;
    this.emit();
  }

  /** 終わりまで進める */
  finish(): void {
    if (this.shown >= this.rs.length - 1) return;
    this.shown = this.rs.length - 1;
    this.emit();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): RefugeSnapshot => this.snapshot;

  private emit(): void {
    this.snapshot = this.takeSnapshot();
    for (const listener of this.listeners) listener();
  }

  private takeSnapshot(): RefugeSnapshot {
    const history = this.rs.slice(0, this.shown + 1);
    const last = this.rs.length - 1;
    return {
      settings: this.settings,
      generation: this.shown,
      history,
      crossing: firstGenerationAtLeast(history, GOAL_SHARE),
      ending: this.shown < last ? null : (this.rs[last] ?? 0) >= END_SHARE ? "half" : "limit",
    };
  }
}
