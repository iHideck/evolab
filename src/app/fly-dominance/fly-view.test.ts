import { describe, expect, it } from "vitest";
import { FlyRun } from "./fly-run";
import { expectedCurves, halfwayGeneration, predictionResult, statusText } from "./fly-view";

describe("予想の線", () => {
  it("R が半分を超えるのは、優性・中間が早く、劣性は遅い", () => {
    const [recessive, additive, dominant] = expectedCurves(60).map((c) => halfwayGeneration(c.rs));
    expect(dominant).not.toBeNull();
    expect(additive).not.toBeNull();
    expect(recessive).not.toBeNull();
    expect(dominant ?? 0).toBeLessThanOrEqual(additive ?? 0);
    expect(additive ?? 0).toBeLessThan(recessive ?? 0);
  });
});

describe("予想と結果", () => {
  it("予想を選ぶまでは出さない", () => {
    expect(predictionResult(null)).toBeNull();
  });

  it("「遅い」は予想どおりで、予想の式の世代数を添える", () => {
    const [recessive] = expectedCurves(60).map((c) => halfwayGeneration(c.rs));
    const text = predictionResult("slower") ?? "";
    expect(text).toMatch(/^予想どおり。/);
    expect(text).toContain(`劣性で約 ${recessive} 世代`);
    expect(predictionResult("faster")).toMatch(/^予想とちがった。/);
  });
});

describe("びんの様子の文", () => {
  it("散布をやめると、代償で R が減っていくと伝える", () => {
    const run = new FlyRun({ dominance: 0.5, size: 500, seed: 7 }, 3);
    expect(statusText(run.getSnapshot())).toBe("");
    run.setSpray(false);
    expect(statusText(run.getSnapshot())).toMatch(/^殺虫剤をやめた。/);
    expect(run.getSnapshot().stopGeneration).toBe(3);
  });

  it("R が偶然なくなったら、試行を終えてそう伝える", () => {
    let snapshot = new FlyRun({ dominance: 0, size: 100, seed: 1 }, 60).getSnapshot();
    for (let seed = 2; snapshot.ending !== "lost" && seed < 50; seed++) {
      snapshot = new FlyRun({ dominance: 0, size: 100, seed }, 60).getSnapshot();
    }
    expect(snapshot.ending).toBe("lost");
    expect(statusText(snapshot)).toMatch(/^R の遺伝子が、偶然すべてなくなった。/);
  });
});
