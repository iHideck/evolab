import { describe, expect, it } from "vitest";
import { mullerLayout } from "@/components/muller-layout";
import {
  AFTER_STOP_GENERATIONS,
  DRUG_GENERATIONS,
  RUN_GENERATIONS,
  ReversalRun,
  type ReversalSettings,
} from "./reversal-run";
import {
  MULLER_TYPES,
  counterpartShares,
  outcomeOf,
  predictionResult,
  statusText,
  tableRows,
} from "./reversal-view";

const LARGE_OFF: ReversalSettings = { cost: "large", compensation: "off", seed: 1 };
const LARGE_ON: ReversalSettings = { ...LARGE_OFF, compensation: "on" };

function finished(settings: ReversalSettings) {
  const run = new ReversalRun(settings);
  while (!run.getSnapshot().finished) run.advance(50);
  return run.getSnapshot();
}

describe("大腸菌の試行", () => {
  it("薬を 100 世代使ってやめ、さらに 300 世代で終わる", () => {
    const run = new ReversalRun(LARGE_OFF);
    expect(run.getSnapshot().drug).toBe(true);
    run.advance(DRUG_GENERATIONS);
    expect(run.getSnapshot().drug).toBe(false);
    run.advance(1000);
    const s = run.getSnapshot();
    expect(s.finished).toBe(true);
    expect(s.generation).toBe(RUN_GENERATIONS);
    expect(s.history.map((sample) => sample.generation)).toEqual(
      Array.from({ length: RUN_GENERATIONS + 1 }, (_, g) => g),
    );
  });

  it("ミュラー図の型の木は、耐性の型から、補償した型と元に戻った型が枝分かれする", () => {
    expect(MULLER_TYPES.map((t) => [t.id, t.parent])).toEqual([
      ["sensitive", null],
      ["resistant", "sensitive"],
      ["compensated", "resistant"],
      ["reverted", "resistant"],
    ]);
    expect(() => mullerLayout(MULLER_TYPES, [[1, 1, 1, 1]])).not.toThrow();
  });
});

describe("様子の文", () => {
  it("薬を使っている間は、やめるまでの世代数と、薬の効く菌が減っていることを伝える", () => {
    expect(statusText(new ReversalRun(LARGE_OFF).getSnapshot())).toBe(
      "薬を使っている。あと 100 世代でやめる。薬の効く菌（S）が減り、耐性菌（R）が増えている。",
    );
  });

  it("代償が大きく補償の変異が起きないと、終わりには元に戻った菌が主になったと伝える", () => {
    expect(statusText(finished(LARGE_OFF))).toMatch(
      /^薬をやめて 300 世代たった。元に戻った菌（S'）が [\d.]+%になった。/,
    );
  });

  it("補償の変異が起きると、終わりには補償した耐性菌が主になったと伝える", () => {
    expect(statusText(finished(LARGE_ON))).toMatch(
      /^薬をやめて 300 世代たった。補償した耐性菌（R\+C）が [\d.]+%になった。/,
    );
  });

  it("代償が無ければ、薬をやめても耐性菌は減らないと伝える", () => {
    expect(statusText(finished({ ...LARGE_OFF, cost: "none" }))).toBe(
      "薬をやめて 300 世代たった。耐性菌に代償が無いので、薬が無くても減らない。",
    );
  });
});

describe("予想と結果", () => {
  it("割合が 2 割より少なければ「ほとんど消える」、8 割より多ければ「ほとんど残る」", () => {
    expect(outcomeOf(0.05)).toBe("gone");
    expect(outcomeOf(0.5)).toBe("half");
    expect(outcomeOf(0.95)).toBe("kept");
  });

  it("試行が終わるまでは、結果を出さない", () => {
    const run = new ReversalRun(LARGE_OFF);
    run.advance(DRUG_GENERATIONS + AFTER_STOP_GENERATIONS - 1);
    const counterpart = counterpartShares(LARGE_OFF);
    expect(predictionResult("gone", run.getSnapshot(), counterpart)).toBeNull();
    expect(predictionResult(null, finished(LARGE_OFF), counterpart)).toBeNull();
  });

  it("補償の変異の有無で、答えが変わることを、もう一方の試行の割合で示す", () => {
    const off = predictionResult("gone", finished(LARGE_OFF), counterpartShares(LARGE_OFF)) ?? "";
    expect(off).toMatch(/^予想どおり。薬をやめて 300 世代で、耐性菌は [\d.]+%(未満)?まで減った。/);
    expect(off).toMatch(
      /補償の変異が「起きる」試行では、[\d.]+%残った。補償の変異は、元に戻る変異より/,
    );

    const on = predictionResult("gone", finished(LARGE_ON), counterpartShares(LARGE_ON)) ?? "";
    expect(on).toMatch(/^予想とちがった。薬をやめて 300 世代で、耐性菌は [\d.]+%残った。/);
    expect(on).toMatch(/補償の変異が「起きない」試行では、[\d.]+%(未満)?まで減った。/);
  });

  it("耐性菌が減ったときは、広がるより、減るほうに長くかかったことを世代数で示す", () => {
    const text = predictionResult("gone", finished(LARGE_OFF), counterpartShares(LARGE_OFF)) ?? "";
    const match =
      /薬を使い始めて (\d+) 世代で半分を超えたが、薬をやめてから半分を切るまでには (\d+) 世代かかった。/.exec(
        text,
      );
    expect(match).not.toBeNull();
    expect(Number(match?.[2])).toBeGreaterThan(Number(match?.[1]));
  });

  it("代償が小さいと、補償の変異の有無で答えが同じなので、代償を大きくして比べるよう示す", () => {
    const small: ReversalSettings = { ...LARGE_OFF, cost: "small" };
    expect(predictionResult("kept", finished(small), counterpartShares(small))).toMatch(
      /^予想どおり。.*補償の変異が「起きる」試行でも、[\d.]+%残った。代償を「大」にすると、補償の変異の有無で答えが変わる。$/,
    );
  });

  it("もう一方の試行の割合は、世代 0 から最後までそろっている", () => {
    expect(counterpartShares(LARGE_OFF)).toHaveLength(RUN_GENERATIONS + 1);
  });
});

describe("数値の表", () => {
  it("20 世代ごとに 1 行", () => {
    expect(tableRows(finished(LARGE_OFF)).map((row) => row.generation)).toEqual(
      Array.from({ length: RUN_GENERATIONS / 20 + 1 }, (_, i) => i * 20),
    );
  });
});
