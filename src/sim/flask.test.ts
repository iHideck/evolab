import { describe, expect, it } from "vitest";
import {
  AUTO_THRESHOLD,
  CAPACITY,
  DEFAULT_DRUG_START_HOUR,
  DEFAULT_MUTATION_RATE,
  DILUTION_RATE,
  DOSING,
  Flask,
  GROWTH_RATE,
  MIC_FOLD,
  nextAutoDose,
  resistantFounders,
  type FlaskOptions,
} from "./flask";

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const RUN_HOURS = 96;

function runUntil(flask: Flask, hour: number): Flask {
  while (flask.hour < hour) flask.step();
  return flask;
}

/** 薬を入れたあとの、いちばん少ない数と、終わりの数 */
function afterDrug(options: FlaskOptions): {
  before: number;
  lowest: number;
  end: number;
  flask: Flask;
} {
  const flask = runUntil(new Flask(options), DEFAULT_DRUG_START_HOUR);
  const before = flask.total;
  let lowest = before;
  while (flask.hour < RUN_HOURS) {
    flask.step();
    lowest = Math.min(lowest, flask.total);
  }
  return { before, lowest, end: flask.total, flask };
}

function concentration(plan: "weak" | "strong"): number {
  const dosing = DOSING[plan];
  if (dosing.kind !== "fixed") throw new Error(`${plan} は一定の濃さのはず`);
  return dosing.concentration;
}

describe("フラスコの大腸菌", () => {
  it("同じ種なら、同じ結果になる", () => {
    const a = new Flask({ plan: "weak", seed: 5 });
    const b = new Flask({ plan: "weak", seed: 5 });
    while (a.hour < RUN_HOURS) {
      a.step();
      b.step();
      expect(b.levelCounts()).toEqual(a.levelCounts());
    }
    expect(b.lineages).toEqual(a.lineages);
  });

  it("薬も変異もなく、液も入れかわらないとき、数はロジスティックの式に近い", () => {
    const n0 = 1e6;
    const flask = new Flask({ plan: "none", seed: 1, mutationRate: 0, dilutionRate: 0 });
    for (let hour = 2; hour <= 30; hour += 2) {
      runUntil(flask, hour);
      const logistic = CAPACITY / (1 + (CAPACITY / n0 - 1) * Math.exp(-GROWTH_RATE * hour));
      expect(Math.abs(flask.total / logistic - 1), `${hour} 時間`).toBeLessThan(0.01);
    }
  });

  it("液が入れかわるときは、薄まる分を引いた速さと上限の、ロジスティックの式に近い", () => {
    const n0 = 1e6;
    const r = GROWTH_RATE - DILUTION_RATE;
    const k = CAPACITY * (1 - DILUTION_RATE / GROWTH_RATE);
    const flask = new Flask({ plan: "none", seed: 1, mutationRate: 0 });
    for (let hour = 4; hour <= 48; hour += 4) {
      runUntil(flask, hour);
      const logistic = k / (1 + (k / n0 - 1) * Math.exp(-r * hour));
      expect(Math.abs(flask.total / logistic - 1), `${hour} 時間`).toBeLessThan(0.01);
    }
  });

  it("生まれた変異体の数の平均は、変異の確率 × 増えた数 に近い（たくさんの試行）", () => {
    const runs = 200;
    let mutations = 0;
    let births = 0;
    for (let seed = 1; seed <= runs; seed++) {
      const flask = runUntil(new Flask({ plan: "none", seed, dilutionRate: 0 }), 30);
      mutations += flask.mutations;
      births += flask.births;
    }
    const expected = (DEFAULT_MUTATION_RATE * births) / runs;
    expect(expected).toBeGreaterThan(5);
    const se = Math.sqrt(expected / runs);
    expect(Math.abs(mutations / runs - expected)).toBeLessThan(4 * se);
  });

  it("薬を入れる前から、段 1 の変異体が少しいる", () => {
    const withMutants = SEEDS.filter((seed) => {
      const flask = runUntil(new Flask({ plan: "weak", seed }), DEFAULT_DRUG_START_HOUR);
      const level1 = flask.levelCounts()[1] ?? 0;
      return level1 >= 1 && level1 < flask.total * 1e-5;
    });
    expect(withMutants.length).toBeGreaterThanOrEqual(19);
  });

  it("「一定・弱い」は、段 0 の MIC と段 1 の MIC の間、「一定・強い」は段 1 と段 2 の間の濃さ", () => {
    const [mic0 = 0, mic1 = 0, mic2 = 0] = MIC_FOLD;
    expect(concentration("weak")).toBeGreaterThan(mic0);
    expect(concentration("weak")).toBeLessThan(mic1);
    expect(concentration("strong")).toBeGreaterThan(mic1);
    expect(concentration("strong")).toBeLessThan(mic2);
  });

  it("「一定・弱い」では、ほとんどの種で、いったん大きく減ってから持ち直す", () => {
    const recovered = SEEDS.filter((seed) => {
      const { before, lowest, end } = afterDrug({ plan: "weak", seed });
      return lowest < before * 1e-3 && end > before / 2;
    });
    expect(recovered.length).toBeGreaterThanOrEqual(19);
  });

  it("「一定・強い」では、ほとんどの種で、持ち直す前に消える", () => {
    const extinct = SEEDS.filter((seed) => afterDrug({ plan: "strong", seed }).end === 0);
    expect(extinct.length).toBeGreaterThanOrEqual(19);
  });

  it("持ち直した菌は、どれも、薬を入れる前に生まれた耐性の系統の子孫", () => {
    for (const seed of SEEDS.slice(0, 8)) {
      const { flask } = afterDrug({ plan: "weak", seed });
      const founders = resistantFounders(flask.lineages);
      expect(founders.length, `試行 ${seed}`).toBeGreaterThan(0);
      for (const founder of founders) {
        expect(founder.bornAt, `試行 ${seed}`).toBeLessThan(DEFAULT_DRUG_START_HOUR);
      }
    }
  });

  it("突然変異を止めると、「一定・弱い」でも消える", () => {
    for (const seed of SEEDS) {
      expect(afterDrug({ plan: "weak", seed, mutationRate: 0 }).end, `試行 ${seed}`).toBe(0);
    }
  });
});

describe("自動で上げる装置", () => {
  it("数がしきい値より多く、前より増えていたら濃くし、そうでなければ薄める", () => {
    const many = AUTO_THRESHOLD * 2;
    expect(nextAutoDose(1, many, many / 2)).toBeGreaterThan(1);
    expect(nextAutoDose(1, many, many * 2)).toBeLessThan(1);
    expect(nextAutoDose(1, AUTO_THRESHOLD / 2, AUTO_THRESHOLD / 4)).toBeLessThan(1);
    expect(nextAutoDose(0, many, many / 2)).toBeGreaterThan(0);
    expect(nextAutoDose(0, AUTO_THRESHOLD / 2, 0)).toBe(0);
  });

  it("薬が段々濃くなり、MIC の高い段の菌が主になる。菌は消えない", () => {
    const climbed = SEEDS.slice(0, 10).filter((seed) => {
      const flask = runUntil(new Flask({ plan: "auto", seed }), 20 * 24);
      const counts = flask.levelCounts();
      const top = counts.indexOf(Math.max(...counts));
      return flask.total > 0 && top >= 3 && flask.drug > (MIC_FOLD[2] ?? 0);
    });
    expect(climbed.length).toBeGreaterThanOrEqual(8);
  });
});
