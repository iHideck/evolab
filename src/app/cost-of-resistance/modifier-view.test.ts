import { describe, expect, it } from "vitest";
import { shareR } from "@/sim/fly-modifier";
import {
  AUTO_STOP_GENERATION,
  FLY_GENERATIONS,
  ModifierRun,
  type ModifierChoice,
} from "./modifier-run";
import {
  counterpartHistory,
  flyCounts,
  lastStop,
  predictionResult,
  sprayMarkers,
  statusText,
  tableRows,
} from "./modifier-view";

function runTo(run: ModifierRun, generation: number): ModifierRun {
  while (run.getSnapshot().generation < generation) run.advance();
  return run;
}

function finished(modifier: ModifierChoice) {
  return runTo(new ModifierRun({ modifier }), FLY_GENERATIONS).getSnapshot();
}

describe("ハエの試行", () => {
  it("殺虫剤の操作に触れなければ、20 世代目に自動でやめ、目印が 1 つ付く", () => {
    const s = runTo(new ModifierRun({ modifier: "none" }), AUTO_STOP_GENERATION).getSnapshot();
    expect(s.spray).toBe(false);
    expect(s.sprays).toEqual(Array<boolean>(AUTO_STOP_GENERATION).fill(true));
    expect(sprayMarkers(s)).toEqual([{ x: AUTO_STOP_GENERATION, label: "殺虫剤をやめた" }]);
    expect(lastStop(s)).toBe(AUTO_STOP_GENERATION);
  });

  it("自分で殺虫剤を切りかえたら、自動ではやめない。まき直すと、その目印も付く", () => {
    const run = runTo(new ModifierRun({ modifier: "none" }), 5);
    run.setSpray(false);
    runTo(run, 10);
    run.setSpray(true);
    runTo(run, 30);
    const s = run.getSnapshot();
    expect(s.spray).toBe(true);
    expect(sprayMarkers(s)).toEqual([
      { x: 5, label: "殺虫剤をやめた" },
      { x: 10, label: "殺虫剤をまいた" },
    ]);
    expect(lastStop(s)).toBeNull();
  });

  it("M の初めの割合だけを変えた集団は、同じまき方で、世代 0 からいまの世代まで進む", () => {
    const s = runTo(new ModifierRun({ modifier: "none" }), 30).getSnapshot();
    const other = counterpartHistory(s);
    expect(other).toHaveLength(s.history.length);
    expect(shareR(other[0] ?? s.history[0]!)).toBe(shareR(s.history[0]!));
  });
});

describe("様子の文", () => {
  it("殺虫剤をまいている間は、自動でやめるまでの世代数を伝える", () => {
    expect(statusText(new ModifierRun({ modifier: "none" }).getSnapshot())).toBe(
      "殺虫剤をまいている。SS のハエの 8 割が死に、R が増えている。あと 20 世代で、殺虫剤を自動でやめる（「まく」を押すと、まき続ける）。",
    );
  });

  it("選んである「まく」を押すと、自動でやめず、その案内も消える", () => {
    const run = new ModifierRun({ modifier: "none" });
    run.setSpray(true);
    expect(statusText(run.getSnapshot())).not.toMatch(/自動でやめる/);
    expect(runTo(run, 40).getSnapshot().spray).toBe(true);
  });

  it("M がいれば、R を持つハエの中で M も増えていると伝える", () => {
    expect(statusText(new ModifierRun({ modifier: "some" }).getSnapshot())).toMatch(
      /R を持つハエの中で、M も増えている。/,
    );
  });

  it("殺虫剤をやめたあと、M が広がっていれば、代償を背負わないハエが多いと伝える", () => {
    expect(statusText(finished("some"))).toMatch(
      /^120 世代まで進んだ。殺虫剤をやめた。.*いまは M が [\d.]+% あり、R を持つハエの多くが代償を背負わない。$/,
    );
  });
});

describe("予想と結果", () => {
  it("試行が終わるまでは、結果を出さない", () => {
    const s = runTo(new ModifierRun({ modifier: "some" }), 60).getSnapshot();
    expect(predictionResult("kept", s, counterpartHistory(s))).toBeNull();
    const done = finished("some");
    expect(predictionResult(null, done, counterpartHistory(done))).toBeNull();
  });

  it("20 世代でやめると、M がいない集団の R は減り、M が 1% いた集団の R はほとんど減らない", () => {
    for (const modifier of ["none", "some"] as const) {
      const s = finished(modifier);
      const text = predictionResult("kept", s, counterpartHistory(s)) ?? "";
      expect(text, modifier).toMatch(/^予想どおり。殺虫剤をやめた 20 世代目から 120 世代目までに/);
      expect(text, modifier).toMatch(/M がいない集団で 100% から [\d.]+% に/);
      expect(text, modifier).toMatch(/M が 1% いた集団で 100% から 100% になった。/);
    }
  });

  it("長くまいてからやめると、M がいなくても R が減らないので、まだ比べられないと伝える", () => {
    const run = new ModifierRun({ modifier: "none" });
    run.setSpray(true);
    runTo(run, 60);
    run.setSpray(false);
    const s = runTo(run, FLY_GENERATIONS).getSnapshot();
    expect(predictionResult("kept", s, counterpartHistory(s))).toMatch(/^まだ比べられない。/);
  });
});

describe("数の書き方", () => {
  it("割合を、合計が 100 になる整数に直す", () => {
    expect(flyCounts([1 / 3, 1 / 3, 1 / 3], 100)).toEqual([34, 33, 33]);
    expect(flyCounts([0.994, 0.006, 0], 100)).toEqual([99, 1, 0]);
    expect(flyCounts([0.2, 0.3, 0.5], 100).reduce((sum, n) => sum + n, 0)).toBe(100);
  });

  it("表は 5 世代ごとに 1 行", () => {
    expect(tableRows(finished("none")).map((row) => row[0])).toEqual(
      Array.from({ length: FLY_GENERATIONS / 5 + 1 }, (_, i) => String(i * 5)),
    );
  });
});
