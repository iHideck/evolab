import { describe, expect, it } from "vitest";
import { growCulture, summarizeCounts } from "@/sim/fluctuation";
import { createRandom } from "@/sim/random";
import { CULTURE, FluctuationRun, type FluctuationSettings } from "./fluctuation-run";
import {
  BINS,
  EXPERIMENT_16,
  binOf,
  cloneRows,
  formatCells,
  formatRatio,
  histogram,
  leadingTube,
  predictedHistogram,
  predictionResult,
  statusText,
  tubeSummary,
} from "./fluctuation-view";

const MUTATION: FluctuationSettings = { theory: "mutation", tubes: 20, seed: 32 };
const ACQUIRED: FluctuationSettings = { theory: "acquired", tubes: 20, seed: 32 };

function exposedRun(settings: FluctuationSettings) {
  const run = new FluctuationRun(settings);
  for (let i = 0; i <= CULTURE.doublings; i++) run.advance();
  return run.getSnapshot();
}

describe("ヒストグラムの区切り", () => {
  it.each([
    [0, 0],
    [1, 1],
    [2, 2],
    [3, 2],
    [4, 3],
    [7, 3],
    [8, 4],
    [255, 8],
    [256, 9],
    [100000, 9],
  ])("耐性菌 %i 個は、%i 番目の区切りに入る", (count, bin) => {
    expect(binOf(count)).toBe(bin);
  });

  it("区切りの名前は、倍ずつの幅で、最後は「以上」", () => {
    expect(BINS.map((b) => b.name)).toEqual([
      "0 個",
      "1 個",
      "2〜3 個",
      "4〜7 個",
      "8〜15 個",
      "16〜31 個",
      "32〜63 個",
      "64〜127 個",
      "128〜255 個",
      "256 個以上",
    ]);
    expect(BINS.at(-1)?.tick).toBe("256+");
  });

  it("試験管を、耐性菌の数の区切りごとに数える", () => {
    expect(histogram([0, 0, 1, 5, 6, 300])).toEqual([2, 1, 0, 2, 0, 0, 0, 0, 0, 1]);
  });
});

describe("2 つの説の予想", () => {
  it("どちらも合わせて試験管の本数になる", () => {
    for (const theory of ["mutation", "acquired"] as const) {
      const sum = predictedHistogram(theory, 20).reduce((s, n) => s + n, 0);
      expect(sum, theory).toBeCloseTo(20, 9);
    }
  });

  it("変異は先にある説で 0 の試験管は、e^(-m) × 本数に近い", () => {
    const m = CULTURE.mutationRate * (CULTURE.initialCells * 2 ** CULTURE.doublings - 400);
    const p0 = Math.exp(-m);
    const se = Math.sqrt((p0 * (1 - p0)) / 20000) * 20;
    expect(Math.abs((predictedHistogram("mutation", 20)[0] ?? 0) - p0 * 20)).toBeLessThan(4 * se);
  });

  it("さらされてから変わる説では 0 や大当たりがほとんど無く、変異は先にある説では大当たりがある", () => {
    const acquired = predictedHistogram("acquired", 100);
    const mutation = predictedHistogram("mutation", 100);
    const jackpots = (bins: number[]) => bins.slice(6).reduce((s, n) => s + n, 0);
    // 平均 9.4 のポアソンで 0 になるのは 100 本あたり約 0.008 本。2 万回の試行のばらつきを見込んで 0.05 本まで許す
    expect(acquired[0]).toBeLessThan(0.05);
    expect(jackpots(acquired)).toBeLessThan(0.01);
    expect(jackpots(mutation)).toBeGreaterThan(1);
  });
});

describe("本物の実験 16 の写し", () => {
  it("20 本の平均は論文の 11.35 で、0 は 11 本、いちばん多いのは 107 個", () => {
    const summary = summarizeCounts(EXPERIMENT_16.counts);
    expect(EXPERIMENT_16.counts).toHaveLength(20);
    expect(summary.mean).toBeCloseTo(EXPERIMENT_16.mean, 10);
    expect(summary.zeros).toBe(11);
    expect(Math.max(...EXPERIMENT_16.counts)).toBe(107);
  });
});

describe("試行", () => {
  it("途中の写しには、その回までに起きた変異だけが、いまの子孫の数で出る", () => {
    const snapshot = new FluctuationRun({ ...MUTATION, tubes: 100 }, 12).getSnapshot();
    const clones = snapshot.clones.flat();
    expect(snapshot.counts).toBeNull();
    expect(clones.length).toBeGreaterThan(0);
    for (const clone of clones) {
      expect(clone.doubling).toBeLessThanOrEqual(12);
      expect(clone.size).toBe(2 ** (12 - clone.doubling));
    }
  });

  it("さらしたあとの数は、同じ番号で 1 本ずつ育てた結果と同じで、それ以上は進まない", () => {
    const random = createRandom(MUTATION.seed);
    const expected = Array.from(
      { length: 20 },
      () => growCulture("mutation", CULTURE, random).resistant,
    );
    const run = new FluctuationRun(MUTATION, 5);
    for (let i = 5; i <= CULTURE.doublings; i++) run.advance();
    const done = run.getSnapshot();
    expect(done.counts).toEqual(expected);
    run.advance();
    expect(run.getSnapshot()).toBe(done);
  });
});

describe("数の書き方", () => {
  it.each([
    [400, "400"],
    [9999, "9,999"],
    [10000, "約 1 万"],
    [3276800, "約 328 万"],
    [104857600, "約 1.0 億"],
  ])("菌 %i 個は「%s」", (n, text) => {
    expect(formatCells(n)).toBe(text);
  });

  it.each([
    [null, "–"],
    [1.04, "1.0"],
    [9.94, "9.9"],
    [9.96, "10"],
    [31.2, "31"],
  ])("分散 ÷ 平均 %s は「%s」", (ratio, text) => {
    expect(formatRatio(ratio)).toBe(text);
  });
});

describe("試験管の様子の文", () => {
  it("育つ途中は、変異が起きた試験管の数を伝える", () => {
    const start = new FluctuationRun(MUTATION).getSnapshot();
    expect(statusText(start)).toBe("まだ、どの試験管でも耐性の変異は起きていない。");
    const later = new FluctuationRun(MUTATION, CULTURE.doublings).getSnapshot();
    expect(statusText(later)).toMatch(/^ファージにさらす前なのに、もう \d+ 本の試験管で/);
  });

  it("さらされてから変わる世界では、育つ間に耐性の菌は生まれないと伝える", () => {
    expect(statusText(new FluctuationRun(ACQUIRED, 10).getSnapshot())).toBe(
      "この世界では、ファージにさらすまで、耐性の菌は生まれない。",
    );
  });

  it("さらしたあとは、いちばん少ない試験管と多い試験管の耐性菌の数を伝える", () => {
    const done = exposedRun(MUTATION);
    const counts = done.counts ?? [];
    expect(statusText(done)).toBe(
      `ファージにさらした。生き残った耐性菌は、少ない試験管で ${Math.min(...counts)} 個、多い試験管で ${Math.max(...counts)} 個。`,
    );
  });
});

describe("1 本の中を見る", () => {
  it("はじめは、耐性菌がいちばん多い試験管を選び、同じなら番号の若い方", () => {
    const done = exposedRun(MUTATION);
    const counts = done.counts ?? [];
    expect(counts[leadingTube(done)]).toBe(Math.max(...counts));
    expect(leadingTube(new FluctuationRun(MUTATION).getSnapshot())).toBe(0);
  });

  it("同じ分裂の回の変異は 1 行にまとめる", () => {
    expect(
      cloneRows([
        { doubling: 12, size: 64 },
        { doubling: 17, size: 2 },
        { doubling: 17, size: 2 },
      ]),
    ).toEqual([
      { doubling: 12, mutants: 1, size: 64 },
      { doubling: 17, mutants: 2, size: 2 },
    ]);
  });

  it("いちばん早い変異が、何回分裂して何個に増えたかを伝える", () => {
    const done = exposedRun(MUTATION);
    const tube = leadingTube(done);
    const first = done.clones[tube]?.[0];
    if (!first) throw new Error("いちばん多い試験管には変異があるはず");
    const grown = CULTURE.doublings - first.doubling;
    expect(tubeSummary(done, tube)).toContain(
      `いちばん早いのは ${first.doubling} 回目の分裂。そのあと ${grown} 回分裂して、${first.size} 個（2 を ${grown} 回かけた数）に増えた。`,
    );
    expect(first.size).toBe(2 ** grown);
  });

  it("変異が起きなかった試験管は、耐性菌が 0 個だと伝える", () => {
    const done = exposedRun(MUTATION);
    const empty = done.clones.findIndex((clones) => clones.length === 0);
    expect(empty).toBeGreaterThanOrEqual(0);
    expect(tubeSummary(done, empty)).toBe(
      "この試験管では、変異が 1 回も起きなかった。だから、耐性菌は 0 個。",
    );
  });
});

describe("予想と結果", () => {
  it("予想を選び、ファージにさらすまでは、結果を出さない", () => {
    expect(predictionResult("even", new FluctuationRun(MUTATION, 10).getSnapshot())).toBeNull();
    expect(predictionResult(null, exposedRun(MUTATION))).toBeNull();
  });

  it("「平均の近くにそろう」は予想どおりで、この試行と本物の実験の 分散 ÷ 平均 を添える", () => {
    const done = exposedRun(MUTATION);
    const ratio = formatRatio(summarizeCounts(done.counts ?? []).varianceToMean);
    const text = predictionResult("even", done) ?? "";
    expect(text).toMatch(/^予想どおり。/);
    expect(text).toContain(`この試行（変異は先にある）では ${ratio}。`);
    expect(text).toContain("本物の実験 16 では約 61 で");
    expect(predictionResult("jackpot", done)).toMatch(/^予想とちがった。/);
  });
});
