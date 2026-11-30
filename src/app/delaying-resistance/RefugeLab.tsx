"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { DOMINANCE_LEVELS, GENOTYPE_LABELS } from "@/app/fly-dominance/fly-view";
import { DEAD_FLY_COLOR, GENOTYPE_COLORS } from "@/app/fly-dominance/vial-scene";
import { Chart, type ChartLabel, type ChartLine } from "@/components/Chart";
import type { ChartYAxis } from "@/components/chart-scale";
import { Prediction } from "@/components/Prediction";
import { Readout } from "@/components/Readout";
import { SegmentedControl } from "@/components/SegmentedControl";
import { downsample, formatShare } from "@/lib/format";
import { RESISTANCE_COLORS } from "@/lib/palette";
import { usePrefersReducedMotion } from "@/lib/use-reduced-motion";
import { bornShares } from "@/sim/refuge";
import { FieldScene, REFUGE_GROUND, SPRAYED_GROUND } from "./field-scene";
import {
  GOAL_SHARE,
  RefugeRun,
  refugeParams,
  runTrajectory,
  type RefugeSettings,
} from "./refuge-run";
import {
  REFUGE_LEVELS,
  bestAttempt,
  conditionText,
  formatRShare,
  predictionResult,
  recordText,
  refugeLabel,
  refugeParentShare,
  statusText,
  type Attempt,
  type RefugePrediction,
} from "./refuge-view";
import { useSeen } from "./use-seen";

type Speed = "slow" | "fast";

const INITIAL: RefugeSettings = { refuge: 0, dominance: 0 };
/** 1 世代を描く秒数（速さ「ゆっくり」） */
const SECONDS_PER_GENERATION = 1.2;
/** 速さ「速い」で、1 秒に進む世代数 */
const FAST_GENERATIONS_PER_SECOND = 20;
const LIVE_COLOR = RESISTANCE_COLORS[4];
const RECORD_COLOR = "#8d99a6";
const SHARE_AXIS: Extract<ChartYAxis, { kind: "log" }> = {
  kind: "log",
  min: 1e-4,
  max: 1,
  format: (v) => `${Number((v * 100).toPrecision(1))}%`,
};
const TABLE_ROWS = 150;

/** 第7章の、ハエの避難所の地図と操作と予想の札。children には、予想の札の横に並べる札を渡す */
export function RefugeLab({ children }: { children?: ReactNode }) {
  const [run, setRun] = useState(() => new RefugeRun(INITIAL));
  const snapshot = useSyncExternalStore(run.subscribe, run.getSnapshot, run.getSnapshot);
  const reducedMotion = usePrefersReducedMotion();
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const [speed, setSpeed] = useState<Speed>("slow");
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [prediction, setPrediction] = useState<RefugePrediction | null>(null);
  const [tableOpen, setTableOpen] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const seen = useSeen(panelRef);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scene = useRef<FieldScene | null>(null);
  const phase = useRef(0.4);

  const ended = snapshot.ending !== null;
  const playing = (playChoice ?? (!reducedMotion && seen)) && !ended;

  useEffect(() => {
    let recorded = false;
    return run.subscribe(() => {
      const s = run.getSnapshot();
      if (recorded || (s.crossing === null && s.ending === null)) return;
      recorded = true;
      setAttempts((list) => [...list, { ...run.settings, crossing: s.crossing }]);
    });
  }, [run]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    scene.current ??= new FieldScene();
    const field = scene.current;
    field.sync(run.r, refugeParams(run.settings), snapshot.generation);
    const draw = () => field.draw(canvas, phase.current, 0);
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [run, snapshot]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const field = scene.current;
    if (!playing || !canvas || !field) return;
    let frame = 0;
    let carry = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (speed === "fast") {
        carry += dt * FAST_GENERATIONS_PER_SECOND;
        const steps = Math.floor(carry);
        carry -= steps;
        for (let i = 0; i < steps; i++) run.advance();
        phase.current = 0.99;
      } else {
        phase.current += dt / SECONDS_PER_GENERATION;
        if (phase.current >= 1) {
          phase.current = 0;
          run.advance();
        }
      }
      if (run.getSnapshot().ending !== null) phase.current = 0.99;
      field.sync(run.r, refugeParams(run.settings), run.getSnapshot().generation);
      field.move(dt, phase.current);
      field.draw(canvas, phase.current, now / 1000);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, run]);

  function restart(settings: RefugeSettings) {
    phase.current = 0;
    setRun(new RefugeRun(settings));
    setPlayChoice(true);
  }

  function stepOnce() {
    setPlayChoice(false);
    run.advance();
    phase.current = 0.99;
  }

  function toEnd() {
    setPlayChoice(false);
    run.finish();
    phase.current = 0.99;
  }

  const settings = snapshot.settings;
  const history = snapshot.history;
  const r = history.at(-1) ?? 0;
  const best = bestAttempt(attempts);
  const record =
    best && (best.refuge !== settings.refuge || best.dominance !== settings.dominance)
      ? runTrajectory(best)
      : null;
  const lastX = Math.max(history.length, record?.length ?? 0) - 1;
  const xMax = Math.max(40, Math.ceil((lastX + 1) / 10) * 10);
  const xs = Array.from({ length: lastX + 1 }, (_, g) => g);
  const liveEnd = history.length - 1;
  const liveRight = liveEnd > xMax * 0.6;
  const lines: ChartLine[] = [];
  const labels: ChartLabel[] = [];
  if (record) {
    lines.push({ xs, ys: record, color: RECORD_COLOR, width: 1.5 });
    const recordEnd = record.length - 1;
    const recordY = record.at(-1) ?? 1;
    const nearLive =
      Math.abs(recordEnd - liveEnd) < xMax * 0.15 &&
      Math.abs(Math.log10(recordY) - Math.log10(Math.max(r, 1e-4))) < 0.6;
    if (!nearLive) {
      labels.push({ x: recordEnd, y: recordY, dx: -6, dy: -6, anchor: "end", text: "記録" });
    }
  }
  lines.push({ xs, ys: history, color: LIVE_COLOR, width: 2, endDot: true });
  // 右の端では、目印の線の名前（右の端の 1% の上）と重ならないように、1% の近くでは線の下に置く
  const nearGoal = Math.abs(Math.log10(Math.max(r, 1e-4)) - Math.log10(GOAL_SHARE)) < 0.4;
  labels.push({
    x: liveEnd,
    y: r,
    dx: liveRight ? -8 : 8,
    dy: (liveRight ? nearGoal : r >= 0.1) ? 16 : -8,
    anchor: liveRight ? "end" : "start",
    text: "この試行",
    strong: true,
  });
  const rows = tableOpen
    ? downsample(
        history.map((rs, g) => ({ g, rs })),
        TABLE_ROWS,
      )
    : [];

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4.5 gap-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => (ended ? restart(settings) : setPlayChoice(!playing))}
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
            onClick={toEnd}
            disabled={ended}
            className="rounded-md border border-line bg-card px-3 py-1.5 text-sm hover:border-muted disabled:opacity-50"
          >
            最後まで
          </button>
          <button
            type="button"
            onClick={() => restart(settings)}
            className="rounded-md border border-line bg-card px-3 py-1.5 text-sm hover:border-muted"
          >
            はじめから
          </button>
        </div>
        <SegmentedControl<Speed>
          label="速さ"
          value={speed}
          onChange={setSpeed}
          options={[
            { value: "slow", label: "ゆっくり" },
            { value: "fast", label: "速い" },
          ]}
        />
        <SegmentedControl<string>
          label="避難所"
          value={String(settings.refuge)}
          onChange={(v) => restart({ ...settings, refuge: Number(v) })}
          options={REFUGE_LEVELS.map((l) => ({ value: String(l.value), label: l.label }))}
        />
        <SegmentedControl<string>
          label="R の性質"
          value={String(settings.dominance)}
          onChange={(v) => restart({ ...settings, dominance: Number(v) })}
          options={DOMINANCE_LEVELS.map((d) => ({ value: String(d.value), label: d.label }))}
        />
      </div>

      <section
        ref={panelRef}
        aria-label="避難所のシミュレーション"
        className="grid min-w-0 gap-3.5 rounded-xl border border-panel-edge bg-panel p-4 text-panel-ink"
      >
        <div className="grid items-start gap-4 md:grid-cols-[minmax(260px,440px)_1fr]">
          <div className="grid gap-2">
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={`畑の地図。${refugeLabel(settings.refuge)}。ハエの色は遺伝子型`}
              className="block aspect-[2/1] w-full rounded-md"
              style={{ background: SPRAYED_GROUND }}
            />
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-panel-muted">
              {GENOTYPE_LABELS.map((label, g) => (
                <span key={label}>
                  <i
                    className="mr-1.5 inline-block size-3 rounded-[3px] align-[-1px]"
                    style={{ background: GENOTYPE_COLORS[g] }}
                  />
                  {label}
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
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-panel-muted">
              <span>
                <i
                  className="mr-1.5 inline-block size-3 rounded-[3px] border border-panel-axis align-[-1px]"
                  style={{ background: SPRAYED_GROUND }}
                />
                殺虫剤をまく区画 {Math.round((1 - settings.refuge) * 100)}%
              </span>
              <span>
                <i
                  className="mr-1.5 inline-block size-3 rounded-[3px] border border-panel-axis align-[-1px]"
                  style={{ background: REFUGE_GROUND }}
                />
                避難所（まかない） {Math.round(settings.refuge * 100)}%
              </span>
            </div>
          </div>

          <div className="grid min-w-0 gap-3.5">
            <div className="grid grid-cols-2 gap-2.5">
              <Readout label="世代" value={String(snapshot.generation)} />
              <Readout label="R の割合（遺伝子頻度）" value={formatRShare(r)} />
              <Readout
                label="1% を超えた"
                value={snapshot.crossing === null ? "まだ" : String(snapshot.crossing)}
                unit={snapshot.crossing === null ? undefined : "世代目"}
              />
              <Readout
                label="親のうち、避難所から"
                value={formatShare(refugeParentShare(r, settings))}
              />
            </div>
            <p className="min-h-[1.75em] text-sm" aria-live="polite">
              {statusText(snapshot)}
            </p>
            <p className="text-sm">{recordText(best)}</p>
          </div>
        </div>

        <div>
          <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-panel-muted">
            <span>R の割合（世代ごと。縦軸は 10 倍ごと）</span>
            <span>
              <i
                className="mr-1.5 inline-block h-0.5 w-3.5 rounded-sm align-middle"
                style={{ background: LIVE_COLOR }}
              />
              この試行（{conditionText(settings)}）
            </span>
            {record && best && (
              <span>
                <i
                  className="mr-1.5 inline-block h-0.5 w-3.5 rounded-sm align-middle"
                  style={{ background: RECORD_COLOR }}
                />
                記録（{conditionText(best)}）
              </span>
            )}
          </div>
          <Chart
            ariaLabel="R の割合の推移"
            xs={xs}
            xMax={xMax}
            xUnit="世代"
            y={SHARE_AXIS}
            lines={lines}
            labels={labels}
            rules={[{ y: GOAL_SHARE, label: "挑戦の線 1%" }]}
            tooltip={(i) => ({
              head: `${i} 世代目`,
              rows: [
                ...(i < history.length
                  ? [{ color: LIVE_COLOR, name: "この試行", value: formatRShare(history[i] ?? 0) }]
                  : []),
                ...(record && i < record.length
                  ? [{ color: RECORD_COLOR, name: "記録", value: formatRShare(record[i] ?? 0) }]
                  : []),
              ],
            })}
          />
        </div>

        <details
          className="text-[13px] text-panel-muted"
          onToggle={(e) => setTableOpen(e.currentTarget.open)}
        >
          <summary className="cursor-pointer">数値を表で見る</summary>
          <div className="mt-2 max-h-64 overflow-auto">
            <table className="border-collapse font-mono text-xs tabular-nums">
              <thead>
                <tr>
                  {["世代", "R の割合", "RS", "RR", "親のうち避難所から"].map((h) => (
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
                {rows.map(({ g, rs }) => {
                  const born = bornShares(rs);
                  return (
                    <tr key={g}>
                      {[
                        String(g),
                        formatRShare(rs),
                        formatRShare(born[1]),
                        formatRShare(born[2]),
                        formatShare(refugeParentShare(rs, settings)),
                      ].map((cell, j) => (
                        <td key={j} className="border-b border-panel-grid px-2.5 py-1 text-right">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-4">
        <Prediction<RefugePrediction>
          question="R が潜性のとき、避難所を 20% 残すと、R の割合が 1% を超えるまでの世代数は、避難所なしと比べて。"
          choices={[
            { value: "same", label: "ほとんど変わらない" },
            { value: "double", label: "2 倍くらい" },
            { value: "much", label: "ずっと長くなる" },
          ]}
          selected={prediction}
          onSelect={setPrediction}
          hint={
            prediction
              ? "予想を記録した。上の「避難所」を 20%、「R の性質」を潜性にして、1% を超えるまで進める。「速い」か「最後まで」を使うと早い。"
              : "予想を選んでから、上の「避難所」を 20%、「R の性質」を潜性にして試す。"
          }
          result={predictionResult(prediction, attempts)}
        />
        {children}
      </div>
    </>
  );
}
