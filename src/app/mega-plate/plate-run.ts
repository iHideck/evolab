import { Plate, TICKS_PER_DAY, type PlateLayout } from "@/sim/plate";

/** 皿の 1 回の試行は、この日数か、皿が埋まったところで終わる */
export const LIMIT_DAYS = 14;
const EMIT_EVERY_TICKS = 4;

export type PlateSettings = { layout: PlateLayout; mutationRate: number; seed: number };

export type Sample = { day: number; shares: readonly number[] };

export type PlateSnapshot = {
  settings: PlateSettings;
  day: number;
  maxLevel: number;
  resistanceMutations: number;
  coverage: number;
  frontLevel: number;
  /** 帯の段ごとに、先頭が初めて入った日。まだなら null */
  arrivalDays: readonly (number | null)[];
  /** 1 手ごとの、耐性の段ごとの皿に占める割合 */
  history: readonly Sample[];
  finished: boolean;
};

/**
 * 皿の 1 回の試行。画面は getSnapshot の写しを読み、進めるたびに subscribe で知らせを受ける。
 * 条件を変えたら、新しい試行を作り直す。
 */
export class PlateRun {
  readonly settings: PlateSettings;
  private readonly plate: Plate;
  private readonly samples: Sample[] = [];
  private readonly listeners = new Set<() => void>();
  private snapshot: PlateSnapshot;
  private lastEmitTick = 0;

  constructor(settings: PlateSettings, preRunDays = 0) {
    this.settings = settings;
    this.plate = new Plate(settings);
    this.record();
    const preRunTicks = Math.round(preRunDays * TICKS_PER_DAY);
    for (let t = 0; t < preRunTicks && !this.finished(); t++) {
      this.plate.step();
      this.record();
    }
    this.snapshot = this.takeSnapshot();
  }

  get width(): number {
    return this.plate.width;
  }

  get height(): number {
    return this.plate.height;
  }

  bandAt(index: number): number {
    return this.plate.bandAt(index);
  }

  readLevels(out: Int8Array): void {
    this.plate.readLevels(out);
  }

  advance(ticks: number): void {
    if (this.snapshot.finished) return;
    for (let t = 0; t < ticks && !this.finished(); t++) {
      this.plate.step();
      this.record();
    }
    if (this.finished() || this.plate.tick - this.lastEmitTick >= EMIT_EVERY_TICKS) this.emit();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): PlateSnapshot => this.snapshot;

  private finished(): boolean {
    return this.plate.day >= LIMIT_DAYS || !this.plate.growing;
  }

  private record(): void {
    const cells = this.plate.width * this.plate.height;
    this.samples.push({ day: this.plate.day, shares: this.plate.counts.map((c) => c / cells) });
  }

  private emit(): void {
    this.snapshot = this.takeSnapshot();
    this.lastEmitTick = this.plate.tick;
    for (const listener of this.listeners) listener();
  }

  private takeSnapshot(): PlateSnapshot {
    return {
      settings: this.settings,
      day: this.plate.day,
      maxLevel: this.plate.maxLevel(),
      resistanceMutations: this.plate.resistanceMutations,
      coverage: this.plate.coverage,
      frontLevel: this.plate.frontLevel,
      arrivalDays: this.plate.firstArrival.map((t) => (t === null ? null : t / TICKS_PER_DAY)),
      history: this.samples.slice(),
      finished: this.finished(),
    };
  }
}
