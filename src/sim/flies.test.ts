import { describe, expect, it } from "vitest";
import { expectedTrajectory, FlyPopulation, type SelectionParams } from "./flies";

const NO_SELECTION: SelectionParams = { kill: 0, dominance: 0.5, cost: 0, spray: false };
const spray = (dominance: number): SelectionParams => ({
  kill: 0.8,
  dominance,
  cost: 0.05,
  spray: true,
});

function firstGenerationAtLeast(trajectory: number[], share: number): number {
  return trajectory.findIndex((r) => r >= share);
}

describe("ハエの集団", () => {
  it("同じ番号なら、同じ歩みになる", () => {
    const a = new FlyPopulation({ size: 500, initialR: 0.02, seed: 9 });
    const b = new FlyPopulation({ size: 500, initialR: 0.02, seed: 9 });
    for (let g = 0; g < 10; g++) {
      a.advance(spray(0.5));
      b.advance(spray(0.5));
    }
    expect(b.history).toEqual(a.history);
  });

  it("選択が無ければ、生まれる遺伝子型はハーディ・ワインベルグの比になる", () => {
    const size = 20000;
    const r = 0.3;
    const generation = new FlyPopulation({ size, initialR: r, seed: 11 }).advance(NO_SELECTION);
    if (!generation) throw new Error("全滅しないはず");
    const expected = [(1 - r) ** 2, 2 * r * (1 - r), r ** 2];
    generation.record.before.forEach((count, g) => {
      const p = expected[g] ?? 0;
      const sd = Math.sqrt(size * p * (1 - p));
      expect(Math.abs(count - size * p), `R が ${g} つ`).toBeLessThan(4 * sd);
    });
  });

  it("多数回の平均は、偶然のゆれを除いた予想に近い", () => {
    const params = spray(0.5);
    const generations = 5;
    const runs = 200;
    let sum = 0;
    for (let seed = 1; seed <= runs; seed++) {
      const pop = new FlyPopulation({ size: 2000, initialR: 0.05, seed });
      for (let g = 0; g < generations; g++) pop.advance(params);
      sum += pop.r;
    }
    const expected = expectedTrajectory(0.05, params, generations)[generations] ?? 0;
    expect(Math.abs(sum / runs - expected)).toBeLessThan(0.03);
  });

  it("中立な R が集団全体に広がる割合は、初めの割合に近い", () => {
    const runs = 400;
    let fixed = 0;
    for (let seed = 1; seed <= runs; seed++) {
      const pop = new FlyPopulation({ size: 50, initialR: 0.2, seed });
      while (pop.r > 0 && pop.r < 1) pop.advance(NO_SELECTION);
      if (pop.r === 1) fixed++;
    }
    const sd = Math.sqrt((0.2 * 0.8) / runs);
    expect(Math.abs(fixed / runs - 0.2)).toBeLessThan(3 * sd);
  });

  it("R が優性なら早く広がり、劣性だと R が少ないうちはほとんど増えない", () => {
    const half = (dominance: number) =>
      firstGenerationAtLeast(expectedTrajectory(0.02, spray(dominance), 80), 0.5);
    expect(half(1)).toBeLessThanOrEqual(half(0.5));
    expect(half(0.5)).toBeLessThan(half(0));
    expect(half(0)).toBeGreaterThanOrEqual(15);
  });

  it("R が優性だと、最後に残った S が RS に隠れて、90% を超えるのが中間より遅い", () => {
    const most = (dominance: number) =>
      firstGenerationAtLeast(expectedTrajectory(0.02, spray(dominance), 80), 0.9);
    expect(most(1)).toBeGreaterThan(most(0.5));
  });

  it("散布で全員が死ぬと全滅し、それ以上は進まない", () => {
    const pop = new FlyPopulation({ size: 100, initialR: 0, seed: 1 });
    pop.advance({ kill: 1, dominance: 0, cost: 0, spray: true });
    expect(pop.extinct).toBe(true);
    expect(pop.advance(NO_SELECTION)).toBeNull();
  });
});
