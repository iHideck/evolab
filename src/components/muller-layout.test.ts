import { describe, expect, it } from "vitest";
import { mullerLayout, type MullerBand, type MullerType } from "./muller-layout";

const EPS = 1e-9;

/** 段 0 → 段 1 → 段 2 と、1 本につながった型 */
const CHAIN: MullerType[] = [
  { id: "0", parent: null },
  { id: "1", parent: "0" },
  { id: "2", parent: "1" },
];

/** 耐性の型から、代償を打ち消した型と、もとに戻った型が枝分かれする */
const BRANCHED: MullerType[] = [
  { id: "wild", parent: null },
  { id: "resistant", parent: "wild" },
  { id: "compensated", parent: "resistant" },
  { id: "reverted", parent: "resistant" },
];

const CHAIN_VALUES = [
  [100, 0, 0],
  [90, 10, 0],
  [40, 50, 10],
  [0, 30, 70],
  [0, 0, 0],
];

const BRANCHED_VALUES = [
  [10, 90, 0, 0],
  [10, 70, 15, 5],
  [5, 20, 50, 25],
];

function height(band: MullerBand | undefined, t: number): number {
  return (band?.upper[t] ?? 0) - (band?.lower[t] ?? 0);
}

/** 子の帯を除いた、その型だけの高さ */
function ownHeights(types: MullerType[], bands: MullerBand[], t: number): number[] {
  return types.map(
    (type, i) =>
      height(bands[i], t) -
      types.reduce(
        (sum, other, j) => (other.parent === type.id ? sum + height(bands[j], t) : sum),
        0,
      ),
  );
}

describe("ミュラー図の配置", () => {
  it("どの時刻も、帯の高さの合計は 1。型ごとの高さは、その型の割合", () => {
    for (const [types, values] of [
      [CHAIN, CHAIN_VALUES],
      [BRANCHED, BRANCHED_VALUES],
    ] as const) {
      const bands = mullerLayout(types, values);
      values.forEach((row, t) => {
        const total = row.reduce((sum, v) => sum + v, 0);
        if (total === 0) return;
        const own = ownHeights([...types], bands, t);
        expect(own.reduce((sum, h) => sum + h, 0)).toBeCloseTo(1, 9);
        own.forEach((h, i) => expect(h).toBeCloseTo((row[i] ?? 0) / total, 9));
        expect(bands[0]?.lower[t]).toBeCloseTo(0, 9);
        expect(bands[0]?.upper[t]).toBeCloseTo(1, 9);
      });
    }
  });

  it("子の帯は、親の帯の中に収まり、きょうだいの帯とは重ならない", () => {
    const bands = mullerLayout(BRANCHED, BRANCHED_VALUES);
    const band = (id: string) => bands.find((b) => b.id === id);
    BRANCHED_VALUES.forEach((_, t) => {
      for (const type of BRANCHED) {
        if (type.parent === null) continue;
        const child = band(type.id);
        const parent = band(type.parent);
        expect(child?.lower[t] ?? 0).toBeGreaterThanOrEqual((parent?.lower[t] ?? 0) - EPS);
        expect(child?.upper[t] ?? 0).toBeLessThanOrEqual((parent?.upper[t] ?? 0) + EPS);
      }
      const compensated = band("compensated");
      const reverted = band("reverted");
      expect(compensated?.upper[t] ?? 0).toBeLessThanOrEqual((reverted?.lower[t] ?? 0) + EPS);
    });
  });

  it("割合が 0 から現れる型は、親の帯の内側の 1 点から生えてくる", () => {
    const bands = mullerLayout(CHAIN, CHAIN_VALUES);
    const [wild, first, second] = bands;
    expect(height(first, 0)).toBe(0);
    expect(first?.lower[0] ?? 0).toBeGreaterThan(wild?.lower[0] ?? 0);
    expect(first?.upper[0] ?? 0).toBeLessThan(wild?.upper[0] ?? 0);
    expect(height(second, 1)).toBe(0);
    expect(second?.lower[1] ?? 0).toBeGreaterThan(first?.lower[1] ?? 0);
    expect(second?.upper[1] ?? 0).toBeLessThan(first?.upper[1] ?? 0);
  });

  it("菌がいない時刻は、どの帯も高さ 0", () => {
    const bands = mullerLayout(CHAIN, CHAIN_VALUES);
    const last = CHAIN_VALUES.length - 1;
    for (const band of bands) expect(height(band, last)).toBe(0);
  });

  it("親が子より後ろに並んでいたら、知らせる", () => {
    expect(() =>
      mullerLayout(
        [
          { id: "1", parent: "0" },
          { id: "0", parent: null },
        ],
        [[1, 1]],
      ),
    ).toThrow(/親 0/);
  });
});
