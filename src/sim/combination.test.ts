import { describe, expect, it } from "vitest";
import {
  STRAINS,
  afterDrug,
  growFlasks,
  survivors,
  survives,
  type GrowthParams,
  type StrainCounts,
  type Treatment,
} from "./combination";

/** 画面と同じ。10 億匹で、1 匹が片方の耐性を持つ確率は 3 億分の 1 ほど */
const SCREEN: GrowthParams = { size: 1e9, mutationRate: 3e-9 };

function mean(xs: readonly number[]): number {
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}

function recovered(flasks: readonly StrainCounts[], treatment: Treatment): number {
  return flasks.filter((f) => survivors(f, treatment) > 0).length;
}

describe("薬が選ぶ型", () => {
  it("入れた薬のすべてに耐える型だけが生き残る", () => {
    const table = STRAINS.map((s) => [s, survives(s, "a"), survives(s, "b"), survives(s, "ab")]);
    expect(table).toEqual([
      ["none", false, false, false],
      ["a", true, false, false],
      ["b", false, true, false],
      ["ab", true, true, true],
    ]);
  });
});

describe("フラスコで増やす", () => {
  it("同じ番号なら同じ中身になり、本数を増やしても先頭の中身は変わらない", () => {
    const twenty = growFlasks(20, SCREEN, 5);
    expect(growFlasks(20, SCREEN, 5)).toEqual(twenty);
    expect(growFlasks(100, SCREEN, 5).slice(0, 20)).toEqual(twenty);
  });

  it("型ごとの数を足すと、フラスコの菌の数になる", () => {
    for (const f of growFlasks(50, SCREEN, 2)) {
      expect(f.none + f.a + f.b + f.ab).toBe(SCREEN.size);
    }
  });

  it("片方に耐える変異体の数の平均は N × μ に近い（ポアソン分布の平均）", () => {
    const runs = 4000;
    const flasks = growFlasks(runs, SCREEN, 11);
    const expected = SCREEN.size * SCREEN.mutationRate;
    const tolerance = 4 * Math.sqrt(expected / runs);
    expect(Math.abs(mean(flasks.map((f) => f.a)) - expected)).toBeLessThan(tolerance);
    expect(Math.abs(mean(flasks.map((f) => f.b)) - expected)).toBeLessThan(tolerance);
  });

  it("片方に耐える変異体がいないフラスコの割合は e^(−N × μ) に近い", () => {
    const runs = 4000;
    const flasks = growFlasks(runs, SCREEN, 12);
    const p = Math.exp(-SCREEN.size * SCREEN.mutationRate);
    const share = flasks.filter((f) => f.a + f.ab === 0).length / runs;
    expect(Math.abs(share - p)).toBeLessThan(4 * Math.sqrt((p * (1 - p)) / runs));
  });

  it("両方に耐える変異体の数の平均は N × μ × μ に近い", () => {
    // 画面の値では 1 億本に 1 匹ほどで数えられないので、変異を多くして確かめる
    const p: GrowthParams = { size: 1e6, mutationRate: 1e-3 };
    const runs = 4000;
    const flasks = growFlasks(runs, p, 13);
    const expectedBoth = p.size * p.mutationRate ** 2;
    const expectedOne = p.size * p.mutationRate * (1 - p.mutationRate);
    expect(Math.abs(mean(flasks.map((f) => f.ab)) - expectedBoth)).toBeLessThan(
      4 * Math.sqrt(expectedBoth / runs),
    );
    expect(Math.abs(mean(flasks.map((f) => f.a)) - expectedOne)).toBeLessThan(
      4 * Math.sqrt(expectedOne / runs),
    );
  });
});

describe("薬の入れ方とフラスコの結果", () => {
  it("単独ではほとんどのフラスコが持ち直し、併用ではほとんど持ち直さない", () => {
    const flasks = growFlasks(100, SCREEN, 3);
    expect(recovered(flasks, "a")).toBeGreaterThanOrEqual(85);
    expect(recovered(flasks, "b")).toBeGreaterThanOrEqual(85);
    expect(recovered(flasks, "ab")).toBe(0);
  });

  it("薬を入れると、耐えない菌は 1 匹もいなくなり、耐える菌はフラスコいっぱいまで増える", () => {
    const counts: StrainCounts = { none: 1e9 - 7, a: 3, b: 4, ab: 0 };
    const hours = [0, 1, 12, 24];
    const [start, , , end] = afterDrug(counts, "a", hours);
    expect(start).toEqual({ hours: 0, resistant: 3, susceptible: 1e9 - 3 });
    expect(end).toEqual({ hours: 24, resistant: 1e9, susceptible: 0 });
    const both = afterDrug(counts, "ab", hours).at(-1);
    expect(both).toEqual({ hours: 24, resistant: 0, susceptible: 0 });
  });
});
