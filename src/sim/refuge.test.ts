import { describe, expect, it } from "vitest";
import { expectedTrajectory } from "./flies";
import {
  firstGenerationAtLeast,
  parents,
  refugeSurvival,
  refugeTrajectory,
  type RefugeParams,
} from "./refuge";

/** 高い濃さ（SS の 99% が死ぬ）・代償なし */
const highDose = (dominance: number, refuge: number): RefugeParams => ({
  kill: 0.99,
  dominance,
  cost: 0,
  refuge,
});

/** R の割合が 0.1% から 1% を超えるまでの世代数 */
function generationsTo1Percent(p: RefugeParams): number {
  const g = firstGenerationAtLeast(refugeTrajectory(0.001, p, 3000), 0.01);
  if (g === null) throw new Error("3000 世代で 1% に届くはず");
  return g;
}

describe("避難所のモデル", () => {
  it("避難所が 0 のとき、R の割合の変わり方は第5章のモデル（びんに毎世代まく）と同じ", () => {
    for (const dominance of [0, 0.5, 1]) {
      const fly = { kill: 0.8, dominance, cost: 0.05 };
      const here = refugeTrajectory(0.02, { ...fly, refuge: 0 }, 60);
      const chapter5 = expectedTrajectory(0.02, { ...fly, spray: true }, 60);
      here.forEach((r, g) =>
        expect(r, `R の性質 ${dominance}・${g} 世代目`).toBeCloseTo(chapter5[g] ?? -1, 12),
      );
    }
  });

  it("全部が避難所で代償が無いとき、選択が無いので、R の割合は変わらない", () => {
    for (const r0 of [0.001, 0.3, 0.9]) {
      for (const dominance of [0, 0.5, 1]) {
        const rs = refugeTrajectory(r0, highDose(dominance, 1), 50);
        for (const r of rs) expect(r).toBeCloseTo(r0, 12);
      }
    }
  });

  it("両方の区画の親を合わせた R の割合が、次の世代の R の割合になる", () => {
    for (const p of [highDose(0, 0.2), highDose(0.5, 0.05), { ...highDose(1, 0.5), cost: 0.05 }]) {
      for (const r of [0.001, 0.2, 0.7]) {
        const { sprayed, refuge } = parents(r, p);
        const all = sprayed.map((x, g) => x + (refuge[g] ?? 0));
        const total = all.reduce((s, x) => s + x, 0);
        const rShare = ((all[1] ?? 0) / 2 + (all[2] ?? 0)) / total;
        expect(rShare).toBeCloseTo(refugeTrajectory(r, p, 1)[1] ?? -1, 12);
      }
    }
  });

  it("R が潜性で高い濃さのとき、避難所が広いほど、1% を超えるまでの世代数が長くなる", () => {
    const generations = [0, 0.05, 0.2, 0.5].map((f) => generationsTo1Percent(highDose(0, f)));
    for (let i = 1; i < generations.length; i++) {
      expect(generations[i], `避難所 ${[0, 0.05, 0.2, 0.5][i]}`).toBeGreaterThan(
        generations[i - 1] ?? 0,
      );
    }
  });

  it("避難所の効き目（避難所 0 と 20% の世代数の比）は、R が潜性のときの方が、顕性のときより大きい", () => {
    const effect = (dominance: number) =>
      generationsTo1Percent(highDose(dominance, 0.2)) /
      generationsTo1Percent(highDose(dominance, 0));
    expect(effect(0)).toBeGreaterThan(5 * effect(1));
    expect(effect(0)).toBeGreaterThan(5 * effect(0.5));
  });

  it("潜性の R が少ないとき、1/r は 1 世代に約 s ずつ減る（s は RR の SS に対する有利さ）", () => {
    for (const refuge of [0.2, 0.5]) {
      const w = refugeSurvival(highDose(0, refuge));
      const s = w[2] / w[0] - 1;
      const approx = (1 / 0.001 - 1 / 0.01) / s;
      const exact = generationsTo1Percent(highDose(0, refuge));
      expect(Math.abs(exact - approx) / approx, `避難所 ${refuge}`).toBeLessThan(0.05);
    }
  });
});
