import { describe, expect, it } from "vitest";
import { RESISTANCE_COLORS } from "@/lib/palette";
import { TEM_MIC } from "@/sim/tem-landscape";
import { PathsRun } from "./paths-run";
import {
  FOLD_TEXT,
  OPEN_COUNT,
  ORDER_COUNT,
  formatMic,
  genotypeLabel,
  genotypeTip,
  micColor,
  orderLabel,
  predictionResult,
  rankedPaths,
  statusText,
  stepTip,
} from "./paths-view";

describe("問いと札の数", () => {
  it("5 つそろうと MIC は約 5 万倍（論文の表 1: 0.088 → 4,100 µg/mL）", () => {
    expect(FOLD_TEXT).toBe("約 5 万倍");
  });

  it("120 本の道のうち、通れるのは 18 本", () => {
    expect(ORDER_COUNT).toBe(120);
    expect(OPEN_COUNT).toBe(18);
  });
});

describe("型と MIC の書き方", () => {
  it("型は変異の名前を・でつなぎ、変異なしは TEM-1 と添える", () => {
    expect(genotypeLabel(0)).toBe("変異なし（TEM-1）");
    expect(genotypeLabel(2 | 16)).toBe("A42G・G238S");
  });

  it("MIC は論文の表と同じく上から 2 桁", () => {
    expect([0.063, 0.8, 2, 360, 4100].map(formatMic)).toEqual([
      "0.063",
      "0.80",
      "2.0",
      "360",
      "4,100",
    ]);
  });

  it("色は、MIC がいちばん低い型で耐性の段の最初、いちばん高い型で最後の色", () => {
    expect(micColor(Math.min(...TEM_MIC))).toBe(RESISTANCE_COLORS[0]);
    expect(micColor(Math.max(...TEM_MIC))).toBe(RESISTANCE_COLORS[4]);
  });
});

describe("のぼる試行", () => {
  it("1 歩ずつ進み、5 歩でのぼり終える", () => {
    const run = new PathsRun(3);
    run.begin();
    expect(statusText(run.getSnapshot())).toMatch(/^変異なしの型（MIC 0\.088 µg\/mL）から/);
    for (let i = 0; i < 4; i++) run.step();
    expect(run.getSnapshot().climbs).toBe(0);
    expect(statusText(run.getSnapshot())).toMatch(
      /^4 歩目: \S+ が入り、MIC が \S+ から \S+ µg\/mL に上がった。$/,
    );
    run.step();
    run.step();
    const done = run.getSnapshot();
    expect(done.climbs).toBe(1);
    expect(done.current?.steps).toBe(5);
    expect(statusText(done)).toMatch(/5 つそろった。$/);
    expect(orderLabel(done.current?.genotypes ?? []).split(" → ")).toHaveLength(5);
  });

  it("まとめてのぼると、回数がそろって数えられる", () => {
    const run = new PathsRun(4);
    run.begin();
    run.step();
    run.climbMany(100);
    const s = run.getSnapshot();
    expect(s.climbs).toBe(101);
    expect(s.visits[0]).toBe(101);
    expect(s.visits[31]).toBe(101);
    expect(s.steps.reduce((a, b) => a + b, 0)).toBe(5 * 101);
    const ranked = rankedPaths(s);
    expect(ranked.reduce((a, p) => a + p.count, 0)).toBe(101);
    expect(ranked.map((p) => p.count)).toEqual(
      [...ranked.map((p) => p.count)].sort((a, b) => b - a),
    );
  });

  it("同じ種なら、同じ結果になる", () => {
    const a = new PathsRun(8);
    const b = new PathsRun(8);
    a.climbMany(30);
    b.climbMany(30);
    expect(b.getSnapshot()).toEqual(a.getSnapshot());
  });
});

describe("予想と答え", () => {
  it("予想を選ぶまでは、結果も、通れるかどうかも出さない", () => {
    const s = new PathsRun(1).getSnapshot();
    expect(predictionResult(null)).toBeNull();
    expect(JSON.stringify(genotypeTip(0, s, false))).not.toMatch(/上がる|通れ/);
    expect(JSON.stringify(stepTip(0, 8, s, false))).not.toMatch(/上がる|通れ/);
  });

  it("予想を選んだら、上がらない一歩を通れないと書く", () => {
    const s = new PathsRun(1).getSnapshot();
    expect(stepTip(0, 8, s, true).rows.at(-1)?.value).toBe("MIC が上がらない（通れない）");
    expect(stepTip(0, 16, s, true).rows.at(-1)?.value).toBe("MIC が上がる（通れる）");
  });

  it("「20 本くらい」が予想どおりで、18 本と、組み合わせで効き目が変わる例を添える", () => {
    const text = predictionResult("20") ?? "";
    expect(text).toMatch(/^予想どおり。/);
    expect(text).toContain("120 本のうち 18 本だけ");
    expect(text).toContain("0.088 → 0.063 µg/mL");
    expect(text).toContain("1.4 → 32 µg/mL");
    expect(predictionResult("100")).toMatch(/^予想とちがった。/);
  });
});
