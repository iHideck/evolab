import { describe, expect, it } from "vitest";
import { FlaskRun, type FlaskSettings } from "./flask-run";
import {
  cloudiness,
  contentsText,
  defaultFlask,
  expectedRecovery,
  formatBacteria,
  predictionResult,
  statusText,
  tally,
} from "./flask-view";

const ONLY_A: FlaskSettings = { treatment: "a", flasks: 20, seed: 3 };
const BOTH: FlaskSettings = { treatment: "ab", flasks: 20, seed: 3 };

describe("菌の数の書き方", () => {
  it("億と万で、2 けたに丸めて書く", () => {
    expect(formatBacteria(1e9)).toBe("10 億匹");
    expect(formatBacteria(3.24e8)).toBe("3.2 億匹");
    expect(formatBacteria(12288)).toBe("1.2 万匹");
    expect(formatBacteria(3)).toBe("3 匹");
    expect(formatBacteria(0)).toBe("0 匹");
  });
});

describe("はじめに見せるフラスコ", () => {
  it("A に耐える菌と B に耐える菌の両方がいる、最初のフラスコを選ぶ", () => {
    const none = { none: 1e9, a: 0, b: 0, ab: 0 };
    const onlyA = { none: 1e9 - 2, a: 2, b: 0, ab: 0 };
    const both = { none: 1e9 - 5, a: 2, b: 3, ab: 0 };
    expect(defaultFlask([none, onlyA, both, both])).toBe(2);
    expect(defaultFlask([none, onlyA])).toBe(0);
  });
});

describe("フラスコの中身の文", () => {
  it("選んだフラスコの番号と、耐性菌の型ごとの数を伝える", () => {
    const text = contentsText(2, { none: 1e9 - 7, a: 3, b: 4, ab: 0 });
    expect(text).toMatch(/^フラスコ 3（薬を入れる前）: /);
    expect(text).toContain("A に耐える菌 3 匹・B に耐える菌 4 匹・両方に耐える菌 0 匹。");
  });
});

describe("見込み", () => {
  it("片方の薬なら 95% ほどのフラスコが持ち直し、同時なら 1 億本に 1 本ほど", () => {
    expect(expectedRecovery("a")).toBeCloseTo(1 - Math.exp(-3), 6);
    expect(expectedRecovery("ab")).toBeLessThan(1e-7);
  });
});

describe("フラスコの様子", () => {
  it("同じ番号なら、薬の入れ方を変えても中身は同じで、結果だけが変わる", () => {
    const a = new FlaskRun(ONLY_A, true).getSnapshot();
    const both = new FlaskRun(BOTH, true).getSnapshot();
    expect(both.contents).toEqual(a.contents);
    expect(tally(a.contents, "a").recovered).toBeGreaterThan(15);
    expect(tally(both.contents, "ab").recovered).toBe(0);
  });

  it("薬を入れると濁りが消え、耐える菌がいたフラスコだけが、また濁る", () => {
    const run = new FlaskRun(ONLY_A);
    run.advance(2.4 + 1.2);
    const middle = run.getSnapshot();
    expect(middle.stage).toBe("treat");
    for (const counts of middle.contents)
      expect(cloudiness(counts, middle).level).toBeLessThan(0.01);
    run.advance(10);
    const end = run.getSnapshot();
    const levels = end.contents.map((c) => cloudiness(c, end));
    expect(levels.filter((l) => l.level === 1 && l.resistant)).toHaveLength(
      tally(end.contents, "a").recovered,
    );
  });
});

describe("フラスコの様子の文", () => {
  it("増やす・薬を入れる・結果の順に伝える", () => {
    const run = new FlaskRun(ONLY_A);
    expect(statusText(run.getSnapshot())).toMatch(/^フラスコに菌を少し入れた。/);
    run.advance(1);
    expect(statusText(run.getSnapshot())).toMatch(/^菌を 10 億匹まで増やしている。/);
    run.advance(2);
    expect(statusText(run.getSnapshot())).toBe("薬 A を入れた。耐えない菌が死んでいく。");
    run.advance(10);
    const { recovered } = tally(run.getSnapshot().contents, "a");
    expect(statusText(run.getSnapshot())).toBe(
      `20 本のうち ${recovered} 本が、薬 A に耐える菌で持ち直した。`,
    );
    expect(statusText(new FlaskRun(BOTH, true).getSnapshot())).toBe(
      "20 本のすべてで、菌がいなくなった。",
    );
  });
});

describe("予想と結果", () => {
  it("同時に入れた試行が終わるまでは、結果を出さない", () => {
    expect(predictionResult("none", new FlaskRun(BOTH).getSnapshot())).toBeNull();
    expect(predictionResult("none", new FlaskRun(ONLY_A, true).getSnapshot())).toBeNull();
    expect(predictionResult(null, new FlaskRun(BOTH, true).getSnapshot())).toBeNull();
  });

  it("「ほとんど無い」は予想どおりで、見込みの数を添える", () => {
    const done = new FlaskRun(BOTH, true).getSnapshot();
    const text = predictionResult("none", done) ?? "";
    expect(text).toMatch(/^予想どおり。20 本のうち、持ち直したのは 0 本。/);
    expect(text).toContain("平均 3 匹ずつ");
    expect(text).toContain("約 95% のフラスコが持ち直す");
    expect(text).toContain("約 1 億本に 1 本");
    expect(predictionResult("same", done)).toMatch(/^予想とちがった。/);
    expect(predictionResult("half", done)).toMatch(/^予想とちがった。/);
  });
});
