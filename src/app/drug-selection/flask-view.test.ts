import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Chart } from "@/components/Chart";
import { MullerPlot } from "@/components/MullerPlot";
import { FlaskRun, type FlaskSettings } from "./flask-run";
import { dotQuota, turbidity } from "./flask-scene";
import {
  COUNT_AXIS,
  DRUG_AXIS,
  MIC_RULES,
  countAxisLabel,
  formatCount,
  formatFold,
  micRuleLabels,
  predictionHint,
  predictionResult,
  reboundOf,
  statusText,
  tableRows,
} from "./flask-view";

const WEAK: FlaskSettings = { plan: "weak", mutation: "normal", seed: 1 };
const STRONG: FlaskSettings = { ...WEAK, plan: "strong" };

function finished(settings: FlaskSettings) {
  const run = new FlaskRun(settings);
  while (!run.getSnapshot().finished) run.advance(200);
  return run.getSnapshot();
}

/** 横軸の目盛りの文字（「0」）の x 座標 */
function firstXTick(html: string): string | undefined {
  return /<text x="([\d.]+)" y="[\d.]+" text-anchor="middle"[^>]*>0<\/text>/.exec(html)?.[1];
}

describe("数の書き方", () => {
  it("菌の数は、1 万から「万」「億」を使う", () => {
    expect(formatCount(37)).toBe("37");
    expect(formatCount(2750)).toBe("2,750");
    expect(formatCount(8.4e6)).toBe("840万");
    expect(formatCount(4.45e8)).toBe("4.5億");
  });

  it("倍率は、有効数字 3 けたで書く", () => {
    expect(formatFold(6.402)).toBe("6.4");
    expect(formatFold(262.4)).toBe("262");
    expect(formatFold(1680)).toBe("1,680");
  });

  it("数の軸の目盛りは、どれも 4 字ぶんの幅に収まる", () => {
    const labels = [0, 2, 4, 6, 8, 10].map((k) => countAxisLabel(10 ** k));
    expect(labels).toEqual(["1", "100", "1万", "百万", "1億", "百億"]);
  });
});

describe("3 つのグラフ", () => {
  it("菌の数・ミュラー図・薬の濃さの、時間軸の位置がそろう", () => {
    const base = {
      ariaLabel: "",
      xs: [0, 48, 96],
      xMax: 96,
      xUnit: "時間",
      tooltip: () => ({ head: "", rows: [] }),
    };
    const count = renderToStaticMarkup(createElement(Chart, { ...base, y: COUNT_AXIS }));
    const drug = renderToStaticMarkup(createElement(Chart, { ...base, y: DRUG_AXIS }));
    const muller = renderToStaticMarkup(
      createElement(MullerPlot, {
        ...base,
        types: [{ id: "0", parent: null, color: "#7f542c" }],
        values: [[1], [1], [1]],
      }),
    );
    const x = firstXTick(count);
    expect(x).toBeDefined();
    expect(firstXTick(drug)).toBe(x);
    expect(firstXTick(muller)).toBe(x);
  });
});

describe("薬の濃さのグラフ", () => {
  it("段ごとの MIC の名前は、目印の線と同じ位置に、薬の線より後にも描く", () => {
    const html = renderToStaticMarkup(
      createElement(Chart, {
        ariaLabel: "",
        xs: [0, 96],
        xMax: 96,
        xUnit: "時間",
        tooltip: () => ({ head: "", rows: [] }),
        y: DRUG_AXIS,
        lines: [{ xs: [0, 96], ys: [2, 2], color: "#5b9bd5" }],
        rules: MIC_RULES,
        labels: micRuleLabels(96),
      }),
    );
    const line = html.indexOf('stroke="#5b9bd5"');
    for (const rule of MIC_RULES) {
      const found = [...html.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]+)<\/text>/g)]
        .filter((m) => m[3] === rule.label)
        .map((m) => ({ at: m.index, position: `${m[1]},${m[2]}` }));
      expect(found, rule.label).toHaveLength(2);
      expect(found[1]?.position, rule.label).toBe(found[0]?.position);
      expect(found[1]?.at ?? 0, rule.label).toBeGreaterThan(line);
    }
  });
});

describe("フラスコの様子の文", () => {
  it("薬を入れる前は、入れる前から耐性の菌が少しいることを伝える", () => {
    const text = statusText(new FlaskRun(WEAK, 20).getSnapshot());
    expect(text).toMatch(
      /^あと 4 時間で薬を入れる。入れる前から、耐性の菌（段 1 以上）が \d+ 個いる。/,
    );
  });

  it("「一定・弱い」で持ち直したら、いちばん少なかった数と、持ち直した数を伝える", () => {
    expect(statusText(finished(WEAK))).toMatch(
      /^いちばん少ないときは [\d,]+ 個まで減った。そのあと [\d.]+億個まで持ち直した。/,
    );
  });

  it("「一定・強い」で全滅したら、段 1 の菌も死ぬ濃さだと伝える", () => {
    expect(statusText(finished(STRONG))).toMatch(
      /^薬を入れて \d+ 時間で、全滅した。この濃さでは、段 1 の菌も死ぬ。/,
    );
  });

  it("突然変異を止めて全滅したら、耐性の菌がいなかったと伝える", () => {
    expect(statusText(finished({ ...WEAK, mutation: "off" }))).toMatch(
      /全滅した。突然変異を止めたので、耐性の菌がいなかった。$/,
    );
  });

  it("「一定・弱い」では、薬の前の 1000 分の 1 より少なく減ってから、半分より多く戻る", () => {
    const s = finished(WEAK);
    const rebound = reboundOf(s);
    expect(rebound?.lowest ?? Infinity).toBeLessThan((s.totalAtDrug ?? 0) / 1000);
    expect(rebound?.recoveredHour ?? 0).toBeGreaterThan(rebound?.lowestHour ?? Infinity);
  });
});

describe("予想と結果", () => {
  it("持ち直すまでは、結果を出さない", () => {
    expect(predictionResult("preexisting", new FlaskRun(WEAK, 30).getSnapshot())).toBeNull();
    expect(predictionResult(null, finished(WEAK))).toBeNull();
    expect(predictionResult("preexisting", finished(STRONG))).toBeNull();
  });

  it("持ち直したら、耐性の系統が薬の前に生まれた時刻を添えて答える", () => {
    const done = finished(WEAK);
    const text = predictionResult("preexisting", done) ?? "";
    expect(text).toMatch(
      /^予想どおり。持ち直した耐性菌は、どれも、薬を入れる前に生まれた系統の子孫だった。/,
    );
    expect(text).toMatch(/いちばん大きな系統は、薬を入れる [\d.]+ 時間前（[\d.]+ 時間目）に/);
    expect(predictionResult("induced", done)).toMatch(/^予想とちがった。/);
  });

  it("予想を選んだら、「一定・弱い」で確かめる手順を示す", () => {
    expect(predictionHint("induced", new FlaskRun(STRONG).getSnapshot())).toMatch(/「一定・弱い」/);
    expect(predictionHint("induced", new FlaskRun(WEAK).getSnapshot())).toBe(
      "予想を記録した。持ち直すまで見る。",
    );
  });
});

describe("数値の表", () => {
  it("一定の薬は 4 時間ごと、自動で上げる装置は 1 日ごとに 1 行", () => {
    expect(tableRows(finished({ ...WEAK, plan: "none" })).map((r) => r.time)).toEqual(
      Array.from({ length: 25 }, (_, i) => String(i * 4)),
    );
    const auto = tableRows(finished({ ...WEAK, plan: "auto" }));
    expect(auto.map((r) => r.time)).toEqual(Array.from({ length: 21 }, (_, i) => String(i)));
  });
});

describe("フラスコの絵", () => {
  it("菌が多いほど濁り、少しでもいる段は点を 1 つは描く", () => {
    expect(turbidity(1e3)).toBe(0);
    expect(turbidity(1e8)).toBeGreaterThan(turbidity(1e7));
    expect(turbidity(5e8)).toBe(1);
    const quota = dotQuota([5e8, 30, 0, 0, 0]);
    expect(quota[1]).toBe(1);
    expect(quota[2]).toBe(0);
    expect(quota[0] ?? 0).toBeGreaterThan(100);
    expect(dotQuota([0, 0, 0, 0, 0])).toEqual([0, 0, 0, 0, 0]);
  });
});
