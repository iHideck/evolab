import { Flask, STEPS_PER_HOUR, resistantFounders, type DrugPlan, type Founder } from "@/sim/flask";

export type MutationChoice = "normal" | "off";

export type FlaskSettings = { plan: DrugPlan; mutation: MutationChoice; seed: number };

/** 試行の長さ（時間）。自動で上げる装置は、本物の実験と同じく約 20 日を見る */
export const RUN_HOURS: Record<DrugPlan, number> = { none: 96, weak: 96, strong: 96, auto: 480 };

/** 15 分ごとに記録する */
const RECORD_EVERY_STEPS = 5;
const EMIT_EVERY_STEPS = 4;

export type Sample = { hour: number; counts: readonly number[]; drug: number };

export type FlaskSnapshot = {
  settings: FlaskSettings;
  hour: number;
  counts: readonly number[];
  total: number;
  drug: number;
  /** 薬が初めて入った時刻。まだなら null */
  drugStartHour: number | null;
  /** 薬が入る直前の数 */
  totalAtDrug: number | null;
  history: readonly Sample[];
  /** いまいる耐性の菌の、最初の耐性の変異が起きた系統ごとの数 */
  founders: readonly Founder[];
  finished: boolean;
};

/**
 * フラスコの 1 回の試行。画面は getSnapshot の写しを読み、進めるたびに subscribe で知らせを受ける。
 * 条件を変えたら、新しい試行を作り直す。
 */
export class FlaskRun {
  readonly settings: FlaskSettings;
  private readonly flask: Flask;
  private readonly samples: Sample[] = [];
  private readonly listeners = new Set<() => void>();
  private snapshot: FlaskSnapshot;
  private totalAtDrug: number | null = null;
  private steps = 0;
  private lastEmitStep = 0;

  constructor(settings: FlaskSettings, preRunHours = 0) {
    this.settings = settings;
    this.flask = new Flask({
      plan: settings.plan,
      seed: settings.seed,
      mutationRate: settings.mutation === "off" ? 0 : undefined,
    });
    this.record();
    const preRunSteps = Math.round(preRunHours * STEPS_PER_HOUR);
    for (let s = 0; s < preRunSteps && !this.finished(); s++) this.stepOnce();
    this.snapshot = this.takeSnapshot();
  }

  advance(steps: number): void {
    if (this.snapshot.finished) return;
    for (let s = 0; s < steps && !this.finished(); s++) this.stepOnce();
    if (this.finished() || this.steps - this.lastEmitStep >= EMIT_EVERY_STEPS) this.emit();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): FlaskSnapshot => this.snapshot;

  private stepOnce(): void {
    const before = this.flask.total;
    this.flask.step();
    this.steps++;
    if (this.totalAtDrug === null && this.flask.drugStartHour !== null) this.totalAtDrug = before;
    if (this.steps % RECORD_EVERY_STEPS === 0 || this.finished()) this.record();
  }

  private finished(): boolean {
    const extinct = this.flask.drugStartHour !== null && this.flask.total === 0;
    return extinct || this.flask.hour >= RUN_HOURS[this.settings.plan];
  }

  private record(): void {
    this.samples.push({
      hour: this.flask.hour,
      counts: this.flask.levelCounts(),
      drug: this.flask.drug,
    });
  }

  private emit(): void {
    this.snapshot = this.takeSnapshot();
    this.lastEmitStep = this.steps;
    for (const listener of this.listeners) listener();
  }

  private takeSnapshot(): FlaskSnapshot {
    const counts = this.flask.levelCounts();
    return {
      settings: this.settings,
      hour: this.flask.hour,
      counts,
      total: counts.reduce((sum, n) => sum + n, 0),
      drug: this.flask.drug,
      drugStartHour: this.flask.drugStartHour,
      totalAtDrug: this.totalAtDrug,
      history: this.samples.slice(),
      founders: resistantFounders(this.flask.lineages),
      finished: this.finished(),
    };
  }
}
