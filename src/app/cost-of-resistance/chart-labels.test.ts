import { describe, expect, it } from "vitest";
import { endLabels } from "./chart-labels";

describe("線の端の名前", () => {
  it("離れた線の名前は、線の高さに置く", () => {
    const labels = endLabels(100, 120, [
      { y: 0.9, text: "R" },
      { y: 0.4, text: "M" },
    ]);
    expect(labels.map((l) => [l.text, l.y])).toEqual([
      ["R", 0.9],
      ["M", 0.4],
    ]);
  });

  it("近い線の名前は、上下にずらして、互いに 0.1 以上離す", () => {
    const labels = endLabels(100, 120, [
      { y: 1, text: "R" },
      { y: 0.98, text: "M" },
      { y: 1, text: "比べる R" },
    ]);
    const ys = labels.map((l) => l.y).sort((a, b) => b - a);
    expect((ys[0] ?? 0) - (ys[1] ?? 0)).toBeGreaterThanOrEqual(0.1 - 1e-12);
    expect((ys[1] ?? 0) - (ys[2] ?? 0)).toBeGreaterThanOrEqual(0.1 - 1e-12);
  });

  it("線の端が横軸の左半分なら名前を線の右に、右半分なら線の左に置く", () => {
    const [early] = endLabels(10, 120, [{ y: 0.5, text: "R" }]);
    const [late] = endLabels(110, 120, [{ y: 0.5, text: "R" }]);
    expect([early?.anchor, Math.sign(early?.dx ?? 0)]).toEqual(["start", 1]);
    expect([late?.anchor, Math.sign(late?.dx ?? 0)]).toEqual(["end", -1]);
  });

  it("下の端に集まった名前は、横軸の字より上へ押し上げる", () => {
    const ys = endLabels(100, 120, [
      { y: 0, text: "R" },
      { y: 0, text: "M" },
    ]).map((l) => l.y);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0.06);
    expect(Math.abs((ys[0] ?? 0) - (ys[1] ?? 0))).toBeGreaterThanOrEqual(0.1 - 1e-12);
  });
});
