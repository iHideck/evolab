import { FlyPopulation, type Generation, type GenerationRecord } from "@/sim/flies";

/** 殺虫剤で SS が死ぬ割合 */
export const KILL = 0.8;
/** RR が背負う代償。RS はその半分 */
export const COST = 0.05;
/** 初めの R の割合 */
export const INITIAL_R = 0.02;
/** 1 回の試行は、この世代まで進んだら終わる */
export const MAX_GENERATIONS = 60;

export type FlySettings = { dominance: number; size: number; seed: number };

export type FlyEnding = "extinct" | "lost" | "limit";

export type FlySnapshot = {
  settings: FlySettings;
  spray: boolean;
  /** 散布をやめた世代。まいているあいだは null */
  stopGeneration: number | null;
  history: readonly GenerationRecord[];
  /** いまびんにいる世代 */
  current: GenerationRecord | null;
  ending: FlyEnding | null;
};

/**
 * ハエの 1 回の試行。画面は getSnapshot の写しを読み、世代を進めるたびに subscribe で知らせを受ける。
 * R の性質やハエの数を変えたら、新しい試行を作り直す。殺虫剤をまくかどうかは、試行の途中でも変えられる。
 */
export class FlyRun {
  readonly settings: FlySettings;
  private readonly population: FlyPopulation;
  private readonly listeners = new Set<() => void>();
  private latestGeneration: Generation | null = null;
  private spray = true;
  private stopGeneration: number | null = null;
  private snapshot: FlySnapshot;

  constructor(settings: FlySettings, preRunGenerations = 1) {
    this.settings = settings;
    this.population = new FlyPopulation({
      size: settings.size,
      initialR: INITIAL_R,
      seed: settings.seed,
    });
    for (let g = 0; g < preRunGenerations && this.ending() === null; g++) this.runGeneration();
    this.snapshot = this.takeSnapshot();
  }

  /** いまびんにいる世代の、1 匹ずつの遺伝子型と生き死に */
  get latest(): Generation | null {
    return this.latestGeneration;
  }

  /** 次の世代へ進める。終わっていたら何もしない */
  advance(): void {
    if (this.ending() !== null) return;
    this.runGeneration();
    this.emit();
  }

  setSpray(on: boolean): void {
    if (on === this.spray) return;
    this.spray = on;
    this.stopGeneration = on ? null : this.population.generation;
    this.emit();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): FlySnapshot => this.snapshot;

  private runGeneration(): void {
    this.latestGeneration = this.population.advance({
      kill: KILL,
      dominance: this.settings.dominance,
      cost: COST,
      spray: this.spray,
    });
  }

  private ending(): FlyEnding | null {
    if (this.population.extinct) return "extinct";
    if (this.population.lost) return "lost";
    if (this.population.generation >= MAX_GENERATIONS) return "limit";
    return null;
  }

  private emit(): void {
    this.snapshot = this.takeSnapshot();
    for (const listener of this.listeners) listener();
  }

  private takeSnapshot(): FlySnapshot {
    return {
      settings: this.settings,
      spray: this.spray,
      stopGeneration: this.stopGeneration,
      history: this.population.history.slice(),
      current: this.latestGeneration?.record ?? null,
      ending: this.ending(),
    };
  }
}
