import { Culture, DEFAULT_RATES, type StrainCounts } from "@/sim/reversal";

export type CostLevel = "none" | "small" | "large";
export type CompensationChoice = "on" | "off";

export type ReversalSettings = {
  cost: CostLevel;
  compensation: CompensationChoice;
  seed: number;
};

/** 耐性の代償。耐性菌が 1 世代に増えにくい割合（目安） */
export const COSTS: Readonly<Record<CostLevel, number>> = { none: 0, small: 0.05, large: 0.15 };
/** 薬を使う世代の数。この世代で薬をやめる */
export const DRUG_GENERATIONS = 100;
export const AFTER_STOP_GENERATIONS = 300;
export const RUN_GENERATIONS = DRUG_GENERATIONS + AFTER_STOP_GENERATIONS;

export type ReversalSample = { generation: number; counts: StrainCounts };

export type ReversalSnapshot = {
  settings: ReversalSettings;
  generation: number;
  counts: StrainCounts;
  /** いまの世代に、薬を使っているか */
  drug: boolean;
  history: readonly ReversalSample[];
  finished: boolean;
};

export function cultureFor(settings: ReversalSettings): Culture {
  return new Culture({
    seed: settings.seed,
    cost: COSTS[settings.cost],
    drugStopGeneration: DRUG_GENERATIONS,
    rates: settings.compensation === "on" ? DEFAULT_RATES : { ...DEFAULT_RATES, compensation: 0 },
  });
}

/**
 * 大腸菌の 1 回の試行。画面は getSnapshot の写しを読み、進めるたびに subscribe で知らせを受ける。
 * 条件を変えたら、新しい試行を作り直す。
 */
export class ReversalRun {
  readonly settings: ReversalSettings;
  private readonly culture: Culture;
  private readonly samples: ReversalSample[] = [];
  private readonly listeners = new Set<() => void>();
  private snapshot: ReversalSnapshot;

  constructor(settings: ReversalSettings) {
    this.settings = settings;
    this.culture = cultureFor(settings);
    this.record();
    this.snapshot = this.takeSnapshot();
  }

  advance(generations: number): void {
    if (this.snapshot.finished || generations <= 0) return;
    for (let g = 0; g < generations && !this.finished(); g++) {
      this.culture.step();
      this.record();
    }
    this.snapshot = this.takeSnapshot();
    for (const listener of this.listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): ReversalSnapshot => this.snapshot;

  private finished(): boolean {
    return this.culture.generation >= RUN_GENERATIONS;
  }

  private record(): void {
    this.samples.push({ generation: this.culture.generation, counts: this.culture.counts });
  }

  private takeSnapshot(): ReversalSnapshot {
    return {
      settings: this.settings,
      generation: this.culture.generation,
      counts: this.culture.counts,
      drug: this.culture.drug,
      history: this.samples.slice(),
      finished: this.finished(),
    };
  }
}
