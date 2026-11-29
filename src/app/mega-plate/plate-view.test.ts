import { describe, expect, it } from "vitest";
import { LAYOUTS } from "@/sim/plate";
import { PlateRun, type PlateSettings } from "./plate-run";
import { bandRuns, predictionResult, statusText } from "./plate-view";

const JUMP: PlateSettings = { layout: "jump", mutationRate: 0.002, seed: 1 };
const STEPS: PlateSettings = { layout: "steps", mutationRate: 0.002, seed: 1 };

function finishedRun(settings: PlateSettings) {
  const run = new PlateRun(settings);
  while (!run.getSnapshot().finished) run.advance(50);
  return run.getSnapshot();
}

describe("帯の見出し", () => {
  it("同じ段が続く帯は、1 つの見出しにまとめる", () => {
    expect(bandRuns(LAYOUTS.jump)).toEqual([
      { level: 0, span: 1 },
      { level: 4, span: 7 },
      { level: 0, span: 1 },
    ]);
    expect(bandRuns(LAYOUTS.steps)).toHaveLength(9);
  });
});

describe("皿の様子の文", () => {
  it("試行の途中は、先頭のいる帯を伝える", () => {
    expect(statusText(new PlateRun(STEPS).getSnapshot())).toBe("いま、先頭は 0 の帯にいる。");
  });

  it("5 段の皿で中央に届いたら、届いた日を伝える", () => {
    expect(statusText(finishedRun(STEPS))).toMatch(/^中央の 3000× の帯に、\d+\.\d 日目に届いた。$/);
  });

  it("段なしの皿で終わったら、0 倍の帯から進めなかったと伝える", () => {
    expect(statusText(finishedRun(JUMP))).toBe("14 日たっても、0 倍の帯から先へ進めなかった。");
  });
});

describe("予想と結果", () => {
  it("段なしの皿の試行が終わるまでは、結果を出さない", () => {
    expect(predictionResult("never", new PlateRun(JUMP).getSnapshot())).toBeNull();
    expect(predictionResult("never", finishedRun(STEPS))).toBeNull();
    expect(predictionResult(null, finishedRun(JUMP))).toBeNull();
  });

  it("届かなかったとき、「届かない」は予想どおり、ほかは予想ちがい", () => {
    const done = finishedRun(JUMP);
    expect(predictionResult("never", done)).toMatch(/^届かなかった。予想どおり。/);
    expect(predictionResult("faster", done)).toMatch(/^届かなかった。予想とちがった。/);
  });
});
