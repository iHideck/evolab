import { describe, expect, it } from "vitest";
import {
  Culture,
  DEFAULT_RATES,
  DRUG_KILL,
  POPULATION_SIZE,
  resistantShare,
  type CultureOptions,
  type StrainCounts,
} from "./reversal";

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const NO_MUTATION = { compensation: 0, reversion: 0 };
const HALF_AND_HALF: StrainCounts = {
  sensitive: 5e8,
  resistant: 5e8,
  compensated: 0,
  reverted: 0,
};
const DRUG_GENERATIONS = 100;
const RUN_GENERATIONS = DRUG_GENERATIONS + 300;

function runFor(options: CultureOptions, generations: number): Culture {
  const culture = new Culture(options);
  while (culture.generation < generations) culture.step();
  return culture;
}

/** 薬を 100 世代使ってやめ、さらに 300 世代たったとき */
function afterStopping(cost: number, compensation: boolean, seed: number): StrainCounts {
  const rates = compensation ? DEFAULT_RATES : { ...DEFAULT_RATES, compensation: 0 };
  return runFor({ seed, cost, drugStopGeneration: DRUG_GENERATIONS, rates }, RUN_GENERATIONS)
    .counts;
}

describe("薬をやめたあとの大腸菌", () => {
  it("同じ種なら、同じ結果になる", () => {
    const options: CultureOptions = { seed: 3, cost: 0.15, drugStopGeneration: DRUG_GENERATIONS };
    const a = new Culture(options);
    const b = new Culture(options);
    while (a.generation < RUN_GENERATIONS) {
      a.step();
      b.step();
      expect(b.counts).toEqual(a.counts);
    }
    expect(b.compensations).toBe(a.compensations);
    expect(b.reversions).toBe(a.reversions);
  });

  it("代償が 0 で変異が無ければ、薬が無いとき、型の割合は変わらない", () => {
    const initial: StrainCounts = { sensitive: 3e8, resistant: 7e8, compensated: 0, reverted: 0 };
    const culture = runFor(
      { seed: 1, cost: 0, drugStopGeneration: 0, rates: NO_MUTATION, initial },
      200,
    );
    expect(culture.counts.sensitive).toBeCloseTo(initial.sensitive, 0);
    expect(culture.counts.resistant).toBeCloseTo(initial.resistant, 0);
  });

  it("数の少ない型は偶然でゆれるが、たくさんの試行の平均は変わらない", () => {
    const initial: StrainCounts = {
      sensitive: 1e6 - 500,
      resistant: 500,
      compensated: 0,
      reverted: 0,
    };
    const runs = 400;
    let sum = 0;
    const seen = new Set<number>();
    for (let seed = 1; seed <= runs; seed++) {
      const n = runFor({ seed, cost: 0, drugStopGeneration: 0, rates: NO_MUTATION, initial }, 20)
        .counts.resistant;
      sum += n;
      seen.add(n);
    }
    expect(seen.size).toBeGreaterThan(50);
    // 20 世代のゆれの分散は、およそ 500 × 20。平均の標準誤差は約 5
    expect(Math.abs(sum / runs - 500)).toBeLessThan(20);
  });

  it("代償 c があれば、薬が無いとき、耐性菌と薬の効く菌の比が毎世代 (1 − c) 倍になる", () => {
    const cost = 0.1;
    const culture = new Culture({
      seed: 1,
      cost,
      drugStopGeneration: 0,
      rates: NO_MUTATION,
      initial: HALF_AND_HALF,
    });
    for (let g = 1; g <= 30; g++) {
      culture.step();
      const ratio = culture.counts.resistant / culture.counts.sensitive;
      expect(ratio / (1 - cost) ** g, `${g} 世代`).toBeCloseTo(1, 9);
    }
  });

  it("薬を使うと、薬の効く菌と耐性菌の比が毎世代 (1 − 薬の効き目) ÷ (1 − c) 倍になる", () => {
    const cost = 0.1;
    const culture = new Culture({
      seed: 1,
      cost,
      drugStopGeneration: 1000,
      rates: NO_MUTATION,
      initial: HALF_AND_HALF,
    });
    for (let g = 1; g <= 20; g++) {
      culture.step();
      const ratio = culture.counts.sensitive / culture.counts.resistant;
      expect(ratio / ((1 - DRUG_KILL) / (1 - cost)) ** g, `${g} 世代`).toBeCloseTo(1, 9);
    }
  });

  it("変異の数の平均は、変異の確率 × 耐性菌の数 × 世代数 に近い（たくさんの試行）", () => {
    const allResistant: StrainCounts = {
      sensitive: 0,
      resistant: POPULATION_SIZE,
      compensated: 0,
      reverted: 0,
    };
    const generations = 100;
    const runs = 20;
    let compensations = 0;
    let reversions = 0;
    for (let seed = 1; seed <= runs; seed++) {
      const culture = runFor(
        { seed, cost: 0, drugStopGeneration: 0, initial: allResistant },
        generations,
      );
      compensations += culture.compensations;
      reversions += culture.reversions;
    }
    for (const [observed, rate] of [
      [compensations, DEFAULT_RATES.compensation],
      [reversions, DEFAULT_RATES.reversion],
    ] as const) {
      const expected = rate * POPULATION_SIZE * generations;
      const se = Math.sqrt(expected / runs);
      expect(Math.abs(observed / runs - expected)).toBeLessThan(4 * se);
    }
  });

  it("代償が大きいとき、補償の変異が起きなければ、薬をやめて 300 世代で耐性はほとんど消える", () => {
    const lost = SEEDS.filter((seed) => resistantShare(afterStopping(0.15, false, seed)) < 0.1);
    expect(lost.length).toBeGreaterThanOrEqual(19);
  });

  it("補償の変異が起きると、薬をやめて 300 世代たっても耐性が残り、元に戻った菌はほとんどいない", () => {
    const kept = SEEDS.filter((seed) => {
      const counts = afterStopping(0.15, true, seed);
      return resistantShare(counts) > 0.9 && counts.reverted < POPULATION_SIZE * 0.05;
    });
    expect(kept.length).toBeGreaterThanOrEqual(19);
  });

  it("代償が小さいと、補償の変異が起きなくても、300 世代では耐性がほとんど減らない", () => {
    const kept = SEEDS.filter((seed) => resistantShare(afterStopping(0.05, false, seed)) > 0.9);
    expect(kept.length).toBeGreaterThanOrEqual(19);
  });
});
