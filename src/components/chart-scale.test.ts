import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Chart } from "./Chart";
import { labelWidth, yScale, type ChartYAxis } from "./chart-scale";

const count: ChartYAxis = {
  kind: "log",
  min: 1,
  max: 1e10,
  format: (v) => (v >= 1e8 ? `${v / 1e8}億` : v >= 1e4 ? `${v / 1e4}万` : String(v)),
};

describe("yScale", () => {
  it("割合の軸は、0〜100% を 25% ごとに刻み、0 を下の端に描く", () => {
    const s = yScale({ kind: "share" }, 10, 110);
    expect(s.ticks.map((t) => t.label)).toEqual(["0%", "25%", "50%", "75%", "100%"]);
    expect(s.toY(0)).toBe(110);
    expect(s.toY(1)).toBe(10);
    expect(s.toY(0.5)).toBe(60);
  });

  it("対数の軸は、10 倍ごとに同じ幅で描く", () => {
    const s = yScale({ ...count, max: 1e4 }, 0, 400);
    expect(s.toY(1)).toBe(400);
    expect(s.toY(10)).toBeCloseTo(300);
    expect(s.toY(100)).toBeCloseTo(200);
    expect(s.toY(1e4)).toBe(0);
  });

  it("対数の軸では、0 と下の端より小さい値は下の端に、上の端より大きい値は上の端に描く", () => {
    const s = yScale({ ...count, min: 1e-4 }, 0, 100);
    expect(s.toY(0)).toBe(100);
    expect(s.toY(1e-9)).toBe(100);
    expect(s.toY(1e12)).toBe(0);
  });

  it("対数の目盛りが詰まるときは、10 倍おきから 100 倍おきなどに間引く", () => {
    const tall = yScale(count, 0, 400);
    expect(tall.ticks).toHaveLength(11);
    const short = yScale(count, 18, 194);
    expect(short.ticks.map((t) => t.label)).toEqual(["1", "100", "1万", "100万", "1億", "100億"]);
  });

  it("割合の対数の軸も作れる（0.01%〜100%）", () => {
    const s = yScale({ kind: "log", min: 1e-4, max: 1, format: (v) => `${v * 100}%` }, 0, 176);
    expect(s.ticks.map((t) => t.value)).toEqual([1e-4, 1e-3, 1e-2, 1e-1, 1]);
  });
});

describe("labelWidth", () => {
  it("全角の字は、半角の字より広く数える", () => {
    expect(labelWidth("100万")).toBeGreaterThan(labelWidth("1000"));
  });
});

describe("Chart", () => {
  const base = {
    ariaLabel: "数の推移",
    xs: [0, 1, 2],
    xMax: 2,
    xUnit: "日",
    tooltip: () => ({ head: "", rows: [] }),
  };

  it("対数の軸の目盛りの文字と、横の目印の線の名前を描く", () => {
    const html = renderToStaticMarkup(
      createElement(Chart, {
        ...base,
        y: count,
        lines: [{ xs: [0, 1, 2], ys: [1e9, 1e3, 1e8], color: "#fbc77c" }],
        rules: [{ y: 1e6, label: "100万" }],
      }),
    );
    for (const label of ["1万", "100万", "1億", "100億"]) expect(html).toContain(`>${label}<`);
    expect(html).toContain("stroke-dasharray");
  });

  it("横の目印の線の名前は、データの線のあとに描く（線が重なっても読める）", () => {
    const html = renderToStaticMarkup(
      createElement(Chart, {
        ...base,
        y: count,
        lines: [{ xs: [0, 1, 2], ys: [1e6, 1e6, 1e6], color: "#fbc77c" }],
        rules: [{ y: 1e6, label: "目印" }],
      }),
    );
    expect(html.indexOf(">目印<")).toBeGreaterThan(html.indexOf('stroke="#fbc77c"'));
  });

  it("軸を指定しなければ、これまでと同じ 0〜100% の軸になる", () => {
    const html = renderToStaticMarkup(
      createElement(Chart, { ...base, areas: [{ color: "#7f542c", ys: [0.2, 0.5, 1] }] }),
    );
    for (const label of ["0%", "25%", "50%", "75%", "100%"]) expect(html).toContain(`>${label}<`);
  });
});
