import { describe, expect, it } from "vitest";
import { RefugeRun } from "./refuge-run";
import {
  bestAttempt,
  conditionText,
  formatRShare,
  goalGeneration,
  predictionResult,
  recordText,
  refugeParentShare,
  statusText,
  type Attempt,
} from "./refuge-view";

const RECESSIVE_20: Attempt = { refuge: 0.2, dominance: 0, crossing: 240 };

describe("挑戦の世代数", () => {
  it("R が潜性なら、避難所が広いほど長く 1% より低く保て、顕性ならどの広さでも数世代で超える", () => {
    const recessive = [0, 0.05, 0.2, 0.5].map((refuge) => goalGeneration({ refuge, dominance: 0 }));
    expect(recessive).toEqual([...recessive].sort((a, b) => (a ?? 0) - (b ?? 0)));
    expect(new Set(recessive).size).toBe(4);
    for (const refuge of [0, 0.05, 0.2, 0.5]) {
      expect(goalGeneration({ refuge, dominance: 1 })).toBeLessThanOrEqual(10);
    }
  });

  it("試行を進めると、1% を超えた世代で止まらず、R が半分を超えるまで進む", () => {
    const run = new RefugeRun({ refuge: 0, dominance: 0 });
    const goal = goalGeneration(run.settings);
    while (run.getSnapshot().crossing === null) run.advance();
    expect(run.getSnapshot().crossing).toBe(goal);
    expect(run.getSnapshot().ending).toBeNull();
    expect(statusText(run.getSnapshot())).toBe(`R の割合が 1% を超えた（${goal} 世代目）。`);
    run.finish();
    const end = run.getSnapshot();
    expect(end.ending).toBe("half");
    expect(end.history.at(-1)).toBeGreaterThanOrEqual(0.5);
    expect(statusText(end)).toBe(`R の割合が半分を超えた（${end.generation} 世代目）。`);
  });
});

describe("数の書き方", () => {
  it("R の割合は、1% 未満を小数 2 桁で書く", () => {
    expect(formatRShare(0.001)).toBe("0.10%");
    expect(formatRShare(0.0034)).toBe("0.34%");
    expect(formatRShare(0.0123)).toBe("1.2%");
    expect(formatRShare(0.5)).toBe("50%");
  });

  it("条件は、避難所の広さと R の性質で書く", () => {
    expect(conditionText({ refuge: 0, dominance: 0 })).toBe("避難所なし・潜性");
    expect(conditionText({ refuge: 0.2, dominance: 1 })).toBe("避難所 20%・顕性");
  });

  it("避難所が広いほど、親の多くが避難所から来る", () => {
    expect(refugeParentShare(0.001, { refuge: 0, dominance: 0 })).toBe(0);
    expect(refugeParentShare(0.001, { refuge: 0.2, dominance: 0 })).toBeGreaterThan(0.95);
  });
});

describe("記録", () => {
  it("いちばん長く 1% より低く保てた挑戦を選び、超えなかった挑戦がいちばん長い", () => {
    const short: Attempt = { refuge: 0, dominance: 0, crossing: 12 };
    expect(bestAttempt([])).toBeNull();
    expect(bestAttempt([short, RECESSIVE_20])).toEqual(RECESSIVE_20);
    const never: Attempt = { refuge: 0.5, dominance: 0, crossing: null };
    expect(bestAttempt([RECESSIVE_20, never, short])).toEqual(never);
  });

  it("記録は、保てた世代数と条件で書く", () => {
    expect(recordText(null)).toMatch(/^記録: まだ無い。/);
    expect(recordText(RECESSIVE_20)).toBe("いちばん長く保てた記録: 240 世代（避難所 20%・潜性）");
  });
});

describe("予想と結果", () => {
  it("「避難所 20%・潜性」を試すまでは、結果を出さない", () => {
    expect(predictionResult("much", [])).toBeNull();
    expect(predictionResult("much", [{ refuge: 0.2, dominance: 1, crossing: 2 }])).toBeNull();
    expect(predictionResult(null, [RECESSIVE_20])).toBeNull();
  });

  it("「ずっと長くなる」は予想どおりで、避難所なしとの比べと、顕性のときを添える", () => {
    const none = goalGeneration({ refuge: 0, dominance: 0 });
    const twenty = goalGeneration({ refuge: 0.2, dominance: 0 });
    const text = predictionResult("much", [RECESSIVE_20]) ?? "";
    expect(text).toMatch(/^予想どおり。/);
    expect(text).toContain(`避難所なしで ${none} 世代目、20% で ${twenty} 世代目`);
    expect(text).toMatch(/R が顕性だと RS も生き残る/);
    expect(predictionResult("double", [RECESSIVE_20])).toMatch(/^予想とちがった。/);
    expect(predictionResult("same", [RECESSIVE_20])).toMatch(/^予想とちがった。/);
  });
});
