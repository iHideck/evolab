import { describe, expect, it } from "vitest";
import { MAX_LEVEL, Plate, TICKS_PER_DAY, type PlateLayout } from "./plate";

const LIMIT_DAYS = 14;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

function runUntilCenter(layout: PlateLayout, seed: number, mutationRate = 0.002): Plate {
  const plate = new Plate({ layout, mutationRate, seed });
  while (plate.day < LIMIT_DAYS && plate.firstArrival[MAX_LEVEL] === null && plate.growing) {
    plate.step();
  }
  return plate;
}

function meanArrivalDay(mutationRate: number): number {
  const days = SEEDS.map(
    (seed) =>
      (runUntilCenter("steps", seed, mutationRate).firstArrival[MAX_LEVEL] ?? Infinity) /
      TICKS_PER_DAY,
  );
  return days.reduce((sum, d) => sum + d, 0) / days.length;
}

describe("大腸菌の皿", () => {
  it("同じ番号なら、同じ広がり方になる", () => {
    const a = new Plate({ layout: "steps", mutationRate: 0.002, seed: 7 });
    const b = new Plate({ layout: "steps", mutationRate: 0.002, seed: 7 });
    for (let t = 0; t < 200; t++) {
      a.step();
      b.step();
    }
    const levelsA = new Int8Array(a.width * a.height);
    const levelsB = new Int8Array(b.width * b.height);
    a.readLevels(levelsA);
    b.readLevels(levelsB);
    expect(levelsB).toEqual(levelsA);
    expect(b.counts).toEqual(a.counts);
  });

  it("5 段の皿では、先頭が中央の 3000 倍の帯に届く", () => {
    for (const seed of SEEDS) {
      expect(runUntilCenter("steps", seed).firstArrival[MAX_LEVEL], `試行 ${seed}`).not.toBeNull();
    }
  });

  it("途中の段が無い皿では、0 倍の帯から先へ進めない", () => {
    for (const seed of SEEDS) {
      expect(runUntilCenter("jump", seed).frontLevel, `試行 ${seed}`).toBe(0);
    }
  });

  it("中央に届くまでの日数は、平均で約 10 日（本物の実験に合わせた目盛り）", () => {
    const mean = meanArrivalDay(0.002);
    expect(mean).toBeGreaterThan(8);
    expect(mean).toBeLessThan(12);
  });

  it("突然変異が多いと、中央に早く届く", () => {
    expect(meanArrivalDay(0.01)).toBeLessThan(meanArrivalDay(0.002));
  });

  it("どのマスの系統も、その帯で育てる耐性を持つ", () => {
    const plate = runUntilCenter("steps", 3);
    const levels = new Int8Array(plate.width * plate.height);
    plate.readLevels(levels);
    let tooWeak = 0;
    levels.forEach((level, i) => {
      if (level >= 0 && level < plate.bandAt(i)) tooWeak++;
    });
    expect(tooWeak).toBe(0);
  });
});
