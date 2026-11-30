import { growFlasks, type StrainCounts, type Treatment } from "@/sim/combination";

/** 薬を入れる直前の、1 本のフラスコの菌の数 */
export const FLASK_SIZE = 1e9;
/** 1 匹が、片方の薬への耐性の突然変異を持っている確率。目安 */
export const MUTATION_RATE = 3e-9;
/** 薬を入れてから見届ける時間（時） */
export const WATCH_HOURS = 24;
/** 増やす様子を描く秒数 */
const GROW_SECONDS = 2.4;
/** 薬を入れてから WATCH_HOURS 時間後までを描く秒数 */
const TREAT_SECONDS = 4.8;
const TOTAL_SECONDS = GROW_SECONDS + TREAT_SECONDS;

export type FlaskSettings = { treatment: Treatment; flasks: number; seed: number };

export type FlaskStage = "grow" | "treat" | "done";

export type FlaskSnapshot = {
  settings: FlaskSettings;
  /** フラスコごとの、薬を入れる直前の型ごとの数。薬の入れ方によらず、同じ番号なら同じ */
  contents: readonly StrainCounts[];
  stage: FlaskStage;
  /** 増やす段の進み具合（0〜1）。薬を入れたあとは 1 */
  growth: number;
  /** 薬を入れてからの時間（時）。入れる前は 0 */
  hours: number;
};

/**
 * 大腸菌のフラスコの 1 回の試行。中身は作ったときに決まり、時間だけが進む。
 * 画面は getSnapshot の写しを読み、時間を進めるたびに subscribe で知らせを受ける。条件を変えたら作り直す。
 */
export class FlaskRun {
  readonly settings: FlaskSettings;
  private readonly contents: readonly StrainCounts[];
  private readonly listeners = new Set<() => void>();
  private seconds: number;
  private snapshot: FlaskSnapshot;

  constructor(settings: FlaskSettings, finished = false) {
    this.settings = settings;
    this.contents = growFlasks(
      settings.flasks,
      { size: FLASK_SIZE, mutationRate: MUTATION_RATE },
      settings.seed,
    );
    this.seconds = finished ? TOTAL_SECONDS : 0;
    this.snapshot = this.takeSnapshot();
  }

  /** 描く時間を dt 秒進める。終わっていたら何もしない */
  advance(dt: number): void {
    if (this.snapshot.stage === "done") return;
    this.seconds = Math.min(TOTAL_SECONDS, this.seconds + dt);
    this.emit();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): FlaskSnapshot => this.snapshot;

  private emit(): void {
    this.snapshot = this.takeSnapshot();
    for (const listener of this.listeners) listener();
  }

  private takeSnapshot(): FlaskSnapshot {
    const s = this.seconds;
    return {
      settings: this.settings,
      contents: this.contents,
      stage: s >= TOTAL_SECONDS ? "done" : s >= GROW_SECONDS ? "treat" : "grow",
      growth: Math.min(1, s / GROW_SECONDS),
      hours:
        s >= TOTAL_SECONDS
          ? WATCH_HOURS
          : (Math.max(0, s - GROW_SECONDS) / TREAT_SECONDS) * WATCH_HOURS,
    };
  }
}
