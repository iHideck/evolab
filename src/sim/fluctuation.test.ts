import { describe, expect, it } from "vitest";
import {
  expectedMutations,
  expectedResistant,
  growCulture,
  poisson,
  summarizeCounts,
  type CultureParams,
  type Theory,
} from "./fluctuation";
import { createRandom } from "./random";

/** 画面と同じ条件。400 個から 18 回の分裂で約 1 億個 */
const SCREEN: CultureParams = { initialCells: 400, doublings: 18, mutationRate: 1e-8 };
/** Luria と Delbrück の式 (4) m = a(N − N0) で求めた、SCREEN の 1 本あたりの変異の回数の平均 */
const SCREEN_M = 1e-8 * (400 * 2 ** 18 - 400);

/**
 * 平均を比べるための条件。耐性菌の数は裾が重く、早い回の変異がまれに大当たりを作る。
 * 分裂を 8 回にすると、いちばん早い回の変異も 2 万本の中で約 80 回起き、平均が安定する。
 */
const SHORT: CultureParams = { initialCells: 1000, doublings: 8, mutationRate: 4e-6 };

function grow(theory: Theory, params: CultureParams, tubes: number, seed: number) {
  const random = createRandom(seed);
  return Array.from({ length: tubes }, () => growCulture(theory, params, random));
}

/** 分裂ごとの変異の数（ポアソン）と、その子孫の数から求めた、耐性菌の数の分散 */
function mutationVariance(p: CultureParams): number {
  let variance = 0;
  for (let t = 1; t <= p.doublings; t++) {
    variance += p.mutationRate * p.initialCells * 2 ** (t - 1) * 4 ** (p.doublings - t);
  }
  return variance;
}

describe("数の要約", () => {
  it("平均・不偏分散・分散 ÷ 平均・0 の数を返す", () => {
    expect(summarizeCounts([0, 2, 4])).toEqual({
      mean: 2,
      variance: 4,
      varianceToMean: 2,
      zeros: 1,
    });
  });

  it("平均が 0 なら、分散 ÷ 平均 は出さない", () => {
    expect(summarizeCounts([0, 0, 0]).varianceToMean).toBeNull();
  });
});

describe("ポアソンの乱数", () => {
  it.each([0.3, 4, 75])("平均 %s なら、たくさん引いた平均と分散が %s に近い", (mean) => {
    const random = createRandom(5);
    const n = 20000;
    const draws = Array.from({ length: n }, () => poisson(mean, random));
    const summary = summarizeCounts(draws);
    expect(Math.abs(summary.mean - mean)).toBeLessThan(4 * Math.sqrt(mean / n));
    expect(Math.abs(summary.variance / mean - 1)).toBeLessThan(0.08);
  });

  it("0 になる割合は e^(-平均)", () => {
    const random = createRandom(8);
    const n = 20000;
    const zeros = Array.from({ length: n }, () => poisson(1.2, random)).filter((k) => k === 0);
    const p0 = Math.exp(-1.2);
    expect(Math.abs(zeros.length / n - p0)).toBeLessThan(4 * Math.sqrt((p0 * (1 - p0)) / n));
  });

  it("平均が 0 なら、いつも 0", () => {
    const random = createRandom(1);
    expect(Array.from({ length: 100 }, () => poisson(0, random)).every((k) => k === 0)).toBe(true);
  });
});

describe("ゆらぎ試験の試験管", () => {
  it("同じ番号なら、同じ結果になる", () => {
    for (const theory of ["mutation", "acquired"] as const) {
      expect(grow(theory, SCREEN, 50, 3), theory).toEqual(grow(theory, SCREEN, 50, 3));
    }
  });

  it("画面の条件では、1 本あたりの変異の回数の平均 m は約 1", () => {
    expect(expectedMutations(SCREEN)).toBeCloseTo(SCREEN_M, 10);
    expect(SCREEN_M).toBeGreaterThan(1);
    expect(SCREEN_M).toBeLessThan(1.1);
  });

  it("変異体の子孫は、残りの分裂のたびに倍になる", () => {
    for (const culture of grow("mutation", SCREEN, 2000, 4)) {
      for (const m of culture.mutations) expect(m.clone).toBe(2 ** (SCREEN.doublings - m.doubling));
      expect(culture.resistant).toBe(culture.mutations.reduce((sum, m) => sum + m.clone, 0));
    }
  });

  it("変異が 1 つも起きない試験管の割合は e^(-m)（Luria と Delbrück の P0 法）", () => {
    const n = 4000;
    const zeros = grow("mutation", SCREEN, n, 6).filter((c) => c.mutations.length === 0).length;
    const p0 = Math.exp(-SCREEN_M);
    expect(Math.abs(zeros / n - p0)).toBeLessThan(4 * Math.sqrt((p0 * (1 - p0)) / n));
  });

  it("平均の式は、分裂ごとの変異の数の平均を手で足した値と合う", () => {
    // 1 個から 2 回。1 回目: 新しい 1 個が 0.5 個変異し、2 倍に増えて 1。生き残る感受性の菌は 2 − 0.5 = 1.5 個
    // 2 回目: 新しい 1.5 個のうち 0.75 個が変異し、増えずに 0.75。合わせて 1.75
    expect(expectedResistant({ initialCells: 1, doublings: 2, mutationRate: 0.5 })).toBeCloseTo(
      1.75,
      12,
    );
  });

  it("変異は先にある世界の耐性菌の数の平均は、平均の式に合う", () => {
    const n = 20000;
    const { mean } = summarizeCounts(grow("mutation", SHORT, n, 7).map((c) => c.resistant));
    const se = Math.sqrt(mutationVariance(SHORT) / n);
    expect(Math.abs(mean - expectedResistant(SHORT))).toBeLessThan(4 * se);
  });

  it("さらされてから変わる世界の平均も、同じ式にそろう", () => {
    const n = 4000;
    const expected = expectedResistant(SCREEN);
    const { mean } = summarizeCounts(grow("acquired", SCREEN, n, 9).map((c) => c.resistant));
    expect(Math.abs(mean - expected)).toBeLessThan(4 * Math.sqrt(expected / n));
  });

  it("さらされてから変わる世界では、育つ間に変異は起きない", () => {
    expect(grow("acquired", SCREEN, 200, 2).every((c) => c.mutations.length === 0)).toBe(true);
  });

  it("さらされてから変わる世界では、分散 ÷ 平均 が 1 に近い", () => {
    const counts = grow("acquired", SCREEN, 4000, 10).map((c) => c.resistant);
    expect(Math.abs((summarizeCounts(counts).varianceToMean ?? 0) - 1)).toBeLessThan(0.1);
  });

  it("変異は先にある世界では、分散 ÷ 平均 が 1 よりずっと大きい（10 を超える）", () => {
    const counts = grow("mutation", SCREEN, 4000, 10).map((c) => c.resistant);
    expect(summarizeCounts(counts).varianceToMean ?? 0).toBeGreaterThan(10);
  });
});
