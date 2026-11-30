import { gametesFrom, nextGametes, type GameteShares } from "@/sim/fly-modifier";

/**
 * 殺虫剤で SS が死ぬ割合と、R の性質（中間）は第5章と同じ。
 * 代償は、RR が 20%、RS がその半分（目安）。殺虫剤をやめたあとの減り方を、120 世代で見られる大きさ
 */
export const FLY_PARAMS = { kill: 0.8, dominance: 0.5, cost: 0.2 };
/** 初めの R の割合。第5章と同じ */
export const INITIAL_R = 0.02;

export type ModifierChoice = "none" | "some";
export const INITIAL_M: Readonly<Record<ModifierChoice, number>> = { none: 0, some: 0.01 };
/** 殺虫剤の操作に触れなければ、この世代で殺虫剤を自動でやめる */
export const AUTO_STOP_GENERATION = 20;
export const FLY_GENERATIONS = 120;

export type ModifierSettings = { modifier: ModifierChoice };

export type ModifierSnapshot = {
  settings: ModifierSettings;
  generation: number;
  /** 世代 0 からいまの世代までの、生まれたハエの配偶子の割合 */
  history: readonly GameteShares[];
  /** 終わった世代ごとに、殺虫剤をまいたか */
  sprays: readonly boolean[];
  /** いまの世代に、殺虫剤をまくか */
  spray: boolean;
  /** 自動でやめる前に、殺虫剤の操作に触れた */
  manual: boolean;
  finished: boolean;
};

/**
 * ハエの 1 回の試行。偶然のゆれが無いので、同じ操作なら同じ結果になる。
 * M の初めの割合を変えたら作り直す。殺虫剤をまくかどうかは、試行の途中でも変えられる。
 */
export class ModifierRun {
  readonly settings: ModifierSettings;
  private readonly gametes: GameteShares[];
  private readonly sprays: boolean[] = [];
  private readonly listeners = new Set<() => void>();
  private spray = true;
  private manual = false;
  private snapshot: ModifierSnapshot;

  constructor(settings: ModifierSettings) {
    this.settings = settings;
    this.gametes = [gametesFrom(INITIAL_R, INITIAL_M[settings.modifier])];
    this.snapshot = this.takeSnapshot();
  }

  /** 次の世代へ進める。終わっていたら何もしない */
  advance(): void {
    const current = this.gametes.at(-1);
    if (this.snapshot.finished || !current) return;
    this.sprays.push(this.spray);
    this.gametes.push(nextGametes(current, { ...FLY_PARAMS, spray: this.spray }));
    if (!this.manual && this.generation() === AUTO_STOP_GENERATION) this.spray = false;
    this.emit();
  }

  /** 選んである方をもう一度選んでも、自動でやめるのを取りやめる */
  setSpray(on: boolean): void {
    if (on === this.spray && this.manual) return;
    this.spray = on;
    this.manual = true;
    this.emit();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): ModifierSnapshot => this.snapshot;

  private generation(): number {
    return this.gametes.length - 1;
  }

  private emit(): void {
    this.snapshot = this.takeSnapshot();
    for (const listener of this.listeners) listener();
  }

  private takeSnapshot(): ModifierSnapshot {
    return {
      settings: this.settings,
      generation: this.generation(),
      history: this.gametes.slice(),
      sprays: this.sprays.slice(),
      spray: this.spray,
      manual: this.manual,
      finished: this.generation() >= FLY_GENERATIONS,
    };
  }
}
