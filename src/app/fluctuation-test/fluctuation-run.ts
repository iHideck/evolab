import { growCulture, type Culture, type CultureParams, type Theory } from "@/sim/fluctuation";
import { createRandom } from "@/sim/random";

/** 1 本の試験管の条件（目安）。1 本あたりの変異の回数が約 1 になり、0 の試験管と大当たりの両方が見える */
export const CULTURE: CultureParams = { initialCells: 400, doublings: 18, mutationRate: 1e-8 };

export type TubeCount = 20 | 100;

export type FluctuationSettings = { theory: Theory; tubes: TubeCount; seed: number };

/** 1 つの変異体と、その子孫 */
export type Clone = {
  /** 変異が起きた分裂の回 */
  doubling: number;
  /** いまの子孫の数（変異体自身を含む） */
  size: number;
};

export type FluctuationSnapshot = {
  settings: FluctuationSettings;
  /** 終えた分裂の回数 */
  doubling: number;
  /** 試験管ごとの、いままでに起きた変異。起きた順 */
  clones: readonly (readonly Clone[])[];
  /** 試験管ごとの、ファージにさらしたあとの耐性菌の数。さらす前は null */
  counts: readonly number[] | null;
};

/**
 * ゆらぎ試験の 1 回の試行。画面は getSnapshot の写しを読み、進めるたびに subscribe で知らせを受ける。
 * 結果は作ったときに決まっていて、写しには、いままでに起きたことだけを出す。条件を変えたら、新しい試行を作り直す。
 */
export class FluctuationRun {
  readonly settings: FluctuationSettings;
  private readonly cultures: readonly Culture[];
  private readonly listeners = new Set<() => void>();
  /** 0〜doublings は終えた分裂の回数。その次の 1 手で、ファージにさらす */
  private step: number;
  private snapshot: FluctuationSnapshot;

  constructor(settings: FluctuationSettings, preRunDoublings = 0) {
    this.settings = settings;
    const random = createRandom(settings.seed);
    this.cultures = Array.from({ length: settings.tubes }, () =>
      growCulture(settings.theory, CULTURE, random),
    );
    this.step = Math.min(preRunDoublings, CULTURE.doublings);
    this.snapshot = this.takeSnapshot();
  }

  /** 1 回分裂させる。育ち終わっていたら、ファージにさらす。さらしたあとは何もしない */
  advance(): void {
    if (this.step > CULTURE.doublings) return;
    this.step++;
    this.snapshot = this.takeSnapshot();
    for (const listener of this.listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): FluctuationSnapshot => this.snapshot;

  private takeSnapshot(): FluctuationSnapshot {
    const doubling = Math.min(this.step, CULTURE.doublings);
    return {
      settings: this.settings,
      doubling,
      clones: this.cultures.map((culture) =>
        culture.mutations
          .filter((m) => m.doubling <= doubling)
          .map((m) => ({ doubling: m.doubling, size: 2 ** (doubling - m.doubling) })),
      ),
      counts: this.step > CULTURE.doublings ? this.cultures.map((c) => c.resistant) : null,
    };
  }
}
