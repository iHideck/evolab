"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Chart, type ChartLabel, type ChartLine } from "@/components/Chart";
import { Prediction } from "@/components/Prediction";
import { Readout } from "@/components/Readout";
import { SegmentedControl } from "@/components/SegmentedControl";
import { formatInteger, formatShare } from "@/lib/format";
import { RESISTANCE_COLORS, inkOn } from "@/lib/palette";
import { usePrefersReducedMotion } from "@/lib/use-reduced-motion";
import { FlyRun, type FlySettings } from "./fly-run";
import {
  DAYS_PER_GENERATION,
  DOMINANCE_LEVELS,
  GENOTYPE_LABELS,
  dominanceLabel,
  expectedCurves,
  halfwayGeneration,
  predictionResult,
  statusText,
  survivalShare,
  type FlyPrediction,
} from "./fly-view";
import { DEAD_FLY_COLOR, GENOTYPE_COLORS, VialScene } from "./vial-scene";

type Speed = "1" | "3";
type DominanceChoice = "0" | "0.5" | "1";
type SprayChoice = "on" | "off";
type SizeChoice = "100" | "500" | "2000";

const INITIAL: FlySettings = { dominance: 0.5, size: 500, seed: 7 };
/** 開いたときに、グラフに線が出ているところから見せる */
const PRE_RUN_GENERATIONS = 7;
/** 1 世代を描く秒数（速さ「ゆっくり」） */
const SECONDS_PER_GENERATION = 1.6;
const LIVE_COLOR = RESISTANCE_COLORS[4];
const COMPARE_COLOR = "#5f6b78";
const COMPARE_ON_COLOR = "#c3ccd5";

function GenotypeBar({ name, counts }: { name: string; counts: readonly number[] }) {
  const total = counts.reduce((s, n) => s + n, 0);
  return (
    <div className="grid gap-1">
      <span className="text-xs text-panel-muted">{name}</span>
      <div className="flex h-7 gap-0.5">
        {counts.map((count, g) => {
          const share = total ? count / total : 0;
          const color = GENOTYPE_COLORS[g] ?? DEAD_FLY_COLOR;
          const label = `${GENOTYPE_LABELS[g]} ${formatInteger(count)} 匹（${formatShare(share)}）`;
          return count === 0 ? null : (
            <div
              key={g}
              title={label}
              aria-label={label}
              className="flex items-center overflow-hidden rounded pl-1.5 font-mono text-xs whitespace-nowrap"
              style={{ flex: `${share} 1 0`, background: color, color: inkOn(color) }}
            >
              {share >= 0.12 ? `${GENOTYPE_LABELS[g]} ${formatShare(share)}` : ""}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 第5章の、びんのシミュレーションと操作と予想の札。children には、予想の札の横に並べる札を渡す */
export function FlyLab({ children }: { children?: ReactNode }) {
  const [run, setRun] = useState(() => new FlyRun(INITIAL, PRE_RUN_GENERATIONS));
  const snapshot = useSyncExternalStore(run.subscribe, run.getSnapshot, run.getSnapshot);
  const reducedMotion = usePrefersReducedMotion();
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const [speed, setSpeed] = useState<Speed>("1");
  const [prediction, setPrediction] = useState<FlyPrediction | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scene = useRef<VialScene | null>(null);
  const phase = useRef(0.4);

  const ended = snapshot.ending !== null;
  const playing = (playChoice ?? !reducedMotion) && !ended;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    scene.current ??= new VialScene();
    const vial = scene.current;
    vial.sync(run.latest, run.settings.seed);
    const draw = () => vial.draw(canvas, phase.current, snapshot.current?.spray ?? true, 0);
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [run, snapshot]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const vial = scene.current;
    if (!playing || !canvas || !vial) return;
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      phase.current += dt / (SECONDS_PER_GENERATION / Number(speed));
      if (phase.current >= 1) {
        phase.current = 0;
        run.advance();
        vial.sync(run.latest, run.settings.seed);
      }
      vial.move(dt, phase.current);
      vial.draw(canvas, phase.current, run.getSnapshot().current?.spray ?? true, now / 1000);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, run]);

  function restart(settings: FlySettings) {
    phase.current = 0;
    setRun(new FlyRun(settings));
    setPlayChoice(true);
  }

  function stepOnce() {
    setPlayChoice(false);
    run.advance();
    phase.current = 0.99;
  }

  const history = snapshot.history;
  const lastGeneration = history.at(-1)?.generation ?? 0;
  const xMax = Math.max(40, Math.ceil((lastGeneration + 1) / 10) * 10);
  const showCompare = prediction !== null;
  const curves = expectedCurves(xMax);
  const generations = Array.from({ length: xMax + 1 }, (_, g) => g);

  const lines: ChartLine[] = showCompare
    ? curves.map((c) => ({
        xs: generations,
        ys: c.rs,
        color: c.dominance === snapshot.settings.dominance ? COMPARE_ON_COLOR : COMPARE_COLOR,
        width: c.dominance === snapshot.settings.dominance ? 2 : 1.5,
      }))
    : [];
  lines.push({
    xs: history.map((r) => r.generation),
    ys: history.map((r) => r.r),
    color: LIVE_COLOR,
    width: 2,
    endDot: true,
  });

  const labels: ChartLabel[] = [];
  if (showCompare) {
    const crossings = curves
      .map((c) => ({ dominance: c.dominance, x: halfwayGeneration(c.rs) }))
      .flatMap((c) => (c.x === null ? [] : [{ dominance: c.dominance, x: c.x }]))
      .sort((a, b) => a.x - b.x);
    let previous = -99;
    let flip = 0;
    for (const c of crossings) {
      flip = c.x - previous < 6 ? flip + 1 : 0;
      labels.push({
        x: c.x,
        y: 0.5,
        dx: -6,
        dy: flip % 2 ? 16 : -6,
        anchor: "end",
        text: `予想・${dominanceLabel(c.dominance)}`,
        strong: c.dominance === snapshot.settings.dominance,
      });
      previous = c.x;
    }
  }

  const current = snapshot.current;
  const generation = current?.generation ?? 0;

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4.5 gap-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => (ended ? restart(snapshot.settings) : setPlayChoice(!playing))}
            className="min-w-[7.5em] rounded-md border border-accent bg-accent px-3 py-1.5 text-sm font-bold text-accent-ink"
          >
            {ended ? "もう一度" : playing ? "一時停止" : "再生"}
          </button>
          <button
            type="button"
            onClick={stepOnce}
            disabled={ended}
            className="rounded-md border border-line bg-card px-3 py-1.5 text-sm hover:border-muted disabled:opacity-50"
          >
            1世代すすめる
          </button>
          <button
            type="button"
            onClick={() => restart(snapshot.settings)}
            className="rounded-md border border-line bg-card px-3 py-1.5 text-sm hover:border-muted"
          >
            はじめから
          </button>
          <button
            type="button"
            onClick={() => restart({ ...snapshot.settings, seed: snapshot.settings.seed + 1 })}
            className="rounded-md border border-line bg-card px-3 py-1.5 text-sm hover:border-muted"
          >
            別の試行
          </button>
        </div>
        <SegmentedControl<Speed>
          label="速さ"
          value={speed}
          onChange={setSpeed}
          options={[
            { value: "1", label: "ゆっくり" },
            { value: "3", label: "速い" },
          ]}
        />
        <SegmentedControl<DominanceChoice>
          label="R の性質"
          value={
            snapshot.settings.dominance === 0
              ? "0"
              : snapshot.settings.dominance === 1
                ? "1"
                : "0.5"
          }
          onChange={(v) => restart({ ...snapshot.settings, dominance: Number(v) })}
          options={DOMINANCE_LEVELS.map((d) => ({
            value: d.value === 0 ? "0" : d.value === 1 ? "1" : "0.5",
            label: d.label,
          }))}
        />
        <SegmentedControl<SprayChoice>
          label="殺虫剤"
          value={snapshot.spray ? "on" : "off"}
          onChange={(v) => run.setSpray(v === "on")}
          options={[
            { value: "on", label: "まく" },
            { value: "off", label: "やめる" },
          ]}
        />
        <SegmentedControl<SizeChoice>
          label="ハエの数"
          value={
            snapshot.settings.size === 100
              ? "100"
              : snapshot.settings.size === 2000
                ? "2000"
                : "500"
          }
          onChange={(v) => restart({ ...snapshot.settings, size: Number(v) })}
          options={[
            { value: "100", label: "100" },
            { value: "500", label: "500" },
            { value: "2000", label: "2000" },
          ]}
        />
      </div>

      <section
        aria-label="びんのシミュレーション"
        className="grid min-w-0 gap-3.5 rounded-xl border border-panel-edge bg-panel p-4 text-panel-ink"
      >
        <div className="grid items-start gap-4 md:grid-cols-[minmax(200px,280px)_1fr]">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="飼育びんの中のハエ。色は遺伝子型"
            className="mx-auto block aspect-[5/8] w-full max-w-[260px] md:max-w-full"
          />
          <div className="grid min-w-0 gap-3.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-panel-muted">
              {GENOTYPE_LABELS.map((label, g) => (
                <span key={label}>
                  <i
                    className="mr-1.5 inline-block size-3 rounded-[3px] align-[-1px]"
                    style={{ background: GENOTYPE_COLORS[g] }}
                  />
                  {label}（R が {g} つ）
                </span>
              ))}
              <span>
                <i
                  className="mr-1.5 inline-block size-3 rounded-[3px] align-[-1px]"
                  style={{ background: DEAD_FLY_COLOR }}
                />
                死んだハエ
              </span>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
              <Readout
                label="世代"
                value={String(generation)}
                unit={`（約${formatInteger(generation * DAYS_PER_GENERATION)}日）`}
              />
              <Readout label="R の割合" value={formatShare(current?.r ?? 0)} />
              <Readout
                label="散布で生き残った割合"
                value={current ? survivalShare(current.before, current.after) : "–"}
              />
            </div>
            {current && (
              <>
                <GenotypeBar name="この世代・散布の前" counts={current.before} />
                <GenotypeBar name="この世代・生き残り（次の世代の親）" counts={current.after} />
              </>
            )}
            <p className="min-h-[1.75em] text-sm" aria-live="polite">
              {statusText(snapshot)}
            </p>
          </div>
        </div>

        <div>
          <p className="mb-1 text-[13px] text-panel-muted">
            R
            の割合（世代ごと）。下の「予想」を選ぶと、まき続けたときの予想の線（偶然のゆれを除いた値）が灰色で出る
          </p>
          <Chart
            ariaLabel="耐性の遺伝子 R の割合の推移"
            xs={showCompare ? generations : history.map((r) => r.generation)}
            xMax={xMax}
            xUnit="世代"
            lines={lines}
            labels={labels}
            markers={
              snapshot.stopGeneration === null
                ? []
                : [{ x: snapshot.stopGeneration, label: "散布をやめた" }]
            }
            tooltip={(i) => {
              const record = history[i];
              const rows: { color: string; name: string; value: string }[] = record
                ? [{ color: LIVE_COLOR, name: "この試行", value: formatShare(record.r) }]
                : [];
              if (showCompare) {
                for (const c of curves) {
                  rows.push({
                    color:
                      c.dominance === snapshot.settings.dominance
                        ? COMPARE_ON_COLOR
                        : COMPARE_COLOR,
                    name: `予想・${dominanceLabel(c.dominance)}`,
                    value: formatShare(c.rs[i] ?? 0),
                  });
                }
              }
              return { head: `${i} 世代目（約${formatInteger(i * DAYS_PER_GENERATION)}日）`, rows };
            }}
          />
        </div>

        <details className="text-[13px] text-panel-muted">
          <summary className="cursor-pointer">数値を表で見る</summary>
          <div className="mt-2 max-h-64 overflow-auto">
            <table className="border-collapse font-mono text-xs tabular-nums">
              <thead>
                <tr>
                  {["世代", "R の割合", ...GENOTYPE_LABELS, "生き残り"].map((h) => (
                    <th
                      key={h}
                      className="sticky top-0 border-b border-panel-grid bg-panel px-2.5 py-1 text-right font-medium whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map((r) => (
                  <tr key={r.generation}>
                    {[
                      String(r.generation),
                      formatShare(r.r),
                      ...r.before.map(formatInteger),
                      survivalShare(r.before, r.after),
                    ].map((cell, j) => (
                      <td key={j} className="border-b border-panel-grid px-2.5 py-1 text-right">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-4">
        <Prediction<FlyPrediction>
          question="R が潜性（RS は SS と同じように死ぬ）なら、顕性のときと比べて、R が広がるのは。"
          choices={[
            { value: "faster", label: "顕性より速い" },
            { value: "same", label: "同じくらい" },
            { value: "slower", label: "顕性より遅い" },
          ]}
          selected={prediction}
          onSelect={setPrediction}
          hint="予想を選ぶと、グラフに 3 つの予想の線が出る。"
          result={predictionResult(prediction)}
        />
        {children}
      </div>
    </>
  );
}
