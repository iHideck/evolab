"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  Chart,
  type ChartLabel,
  type ChartLine,
  type ChartMarker,
  type TooltipContent,
} from "@/components/Chart";
import { MullerPlot } from "@/components/MullerPlot";
import { Prediction } from "@/components/Prediction";
import { Readout } from "@/components/Readout";
import { SegmentedControl } from "@/components/SegmentedControl";
import { downsample } from "@/lib/format";
import { usePrefersReducedMotion } from "@/lib/use-reduced-motion";
import { STRAINS, resistantShare, totalCount } from "@/sim/reversal";
import { endLabels } from "./chart-labels";
import { COMPARE_COLOR, RESISTANT_COLOR, STRAIN_COLORS } from "./colors";
import {
  COSTS,
  DRUG_GENERATIONS,
  RUN_GENERATIONS,
  ReversalRun,
  type CompensationChoice,
  type CostLevel,
  type ReversalSettings,
} from "./reversal-run";
import {
  COMPENSATION_LABELS,
  MULLER_TYPES,
  PREDICTION_CHOICES,
  STRAIN_LABELS,
  counterpartShares,
  countText,
  predictionHint,
  predictionResult,
  shareText,
  statusText,
  strainName,
  tableRows,
  type ReversalPrediction,
} from "./reversal-view";
import { Swatch } from "./Swatch";
import { useSeen } from "./use-seen";

type Speed = "0.5" | "1" | "2.5";

const INITIAL: ReversalSettings = { cost: "large", compensation: "off", seed: 1 };
/** 速さ「ふつう」で、1 回の試行を見終わる秒数 */
const SECONDS_PER_RUN = 32;
const STOP_MARKER: ChartMarker = { x: DRUG_GENERATIONS, label: "薬をやめた" };
const COST_OPTIONS: { value: CostLevel; label: string }[] = [
  { value: "none", label: "なし" },
  { value: "small", label: `小（${Math.round(COSTS.small * 100)}%）` },
  { value: "large", label: `大（${Math.round(COSTS.large * 100)}%）` },
];

/** 第6章の、大腸菌のシミュレーションと操作と予想の札。children には、予想の札の横に並べる札を渡す */
export function ReversalLab({ children }: { children?: ReactNode }) {
  const [run, setRun] = useState(() => new ReversalRun(INITIAL));
  const snapshot = useSyncExternalStore(run.subscribe, run.getSnapshot, run.getSnapshot);
  const reducedMotion = usePrefersReducedMotion();
  const panelRef = useRef<HTMLElement>(null);
  const seen = useSeen(panelRef);
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const [speed, setSpeed] = useState<Speed>("1");
  const [prediction, setPrediction] = useState<ReversalPrediction | null>(null);
  const counterpart = useMemo(() => counterpartShares(run.settings), [run]);

  const playing = (playChoice ?? (!reducedMotion && seen)) && !snapshot.finished;
  const settings = snapshot.settings;

  useEffect(() => {
    if (!playing) return;
    const perSecond = (RUN_GENERATIONS / SECONDS_PER_RUN) * Number(speed);
    let frame = 0;
    let carry = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      carry += perSecond * dt;
      const steps = Math.floor(carry);
      carry -= steps;
      if (steps > 0) run.advance(steps);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, run]);

  function restart(next: ReversalSettings) {
    setRun(new ReversalRun(next));
    setPlayChoice(true);
  }

  const samples = downsample(snapshot.history, 200);
  const xs = samples.map((s) => s.generation);
  const shares = samples.map((s) => resistantShare(s.counts));
  const markers = snapshot.generation >= DRUG_GENERATIONS ? [STOP_MARKER] : [];
  const showCompare = prediction !== null;
  const compareName = `補償の変異が${COMPENSATION_LABELS[settings.compensation === "on" ? "off" : "on"]}試行`;
  const lastX = xs.at(-1) ?? 0;

  const lines: ChartLine[] = [];
  const labels: ChartLabel[] = [];
  if (showCompare) {
    const compare = xs.map((g) => counterpart[g] ?? 0);
    lines.push({ xs, ys: compare, color: COMPARE_COLOR });
    labels.push(
      ...endLabels(lastX, RUN_GENERATIONS, [
        { y: shares.at(-1) ?? 0, text: "この試行" },
        { y: compare.at(-1) ?? 0, text: compareName },
      ]),
    );
  }
  lines.push({ xs, ys: shares, color: RESISTANT_COLOR, endDot: true });

  const c = snapshot.counts;

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4.5 gap-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => (snapshot.finished ? restart(settings) : setPlayChoice(!playing))}
            className="min-w-[7.5em] rounded-md border border-accent bg-accent px-3 py-1.5 text-sm font-bold text-accent-ink"
          >
            {snapshot.finished ? "もう一度" : playing ? "一時停止" : "再生"}
          </button>
          <button
            type="button"
            onClick={() => restart(settings)}
            className="rounded-md border border-line bg-card px-3 py-1.5 text-sm hover:border-muted"
          >
            はじめから
          </button>
          <button
            type="button"
            onClick={() => restart({ ...settings, seed: settings.seed + 1 })}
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
            { value: "0.5", label: "ゆっくり" },
            { value: "1", label: "ふつう" },
            { value: "2.5", label: "速い" },
          ]}
        />
        <SegmentedControl<CostLevel>
          label="耐性の代償"
          value={settings.cost}
          onChange={(value) => restart({ ...settings, cost: value })}
          options={COST_OPTIONS}
        />
        <SegmentedControl<CompensationChoice>
          label="補償の変異"
          value={settings.compensation}
          onChange={(value) => restart({ ...settings, compensation: value })}
          options={[
            { value: "on", label: COMPENSATION_LABELS.on },
            { value: "off", label: COMPENSATION_LABELS.off },
          ]}
        />
      </div>

      <section
        ref={panelRef}
        aria-label="大腸菌のシミュレーション"
        className="grid min-w-0 gap-3.5 rounded-xl border border-panel-edge bg-panel p-4 text-panel-ink"
      >
        <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2.5">
          <Readout label="世代" value={String(snapshot.generation)} unit="世代目" />
          <Readout label="薬" value={snapshot.drug ? "使っている" : "やめた"} />
          <Readout label="耐性菌の割合" value={shareText(resistantShare(c))} />
          <Readout label={strainName("compensated")} value={countText(c.compensated)} />
          <Readout label={strainName("reverted")} value={countText(c.reverted)} />
        </div>
        <p className="min-h-[3.5em] text-sm" aria-live="polite">
          {statusText(snapshot)}
        </p>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-panel-muted">
          {STRAINS.map((strain) => (
            <span key={strain}>
              <Swatch color={STRAIN_COLORS[strain]} />
              {strainName(strain)}
            </span>
          ))}
        </div>

        <div className="grid gap-2">
          <p className="text-[13px] text-panel-muted">ミュラー図（型ごとの割合）</p>
          <MullerPlot
            ariaLabel="大腸菌の型ごとの割合の推移（ミュラー図）"
            xs={xs}
            xMax={RUN_GENERATIONS}
            xUnit="世代"
            types={MULLER_TYPES}
            values={samples.map((s) => STRAINS.map((strain) => s.counts[strain]))}
            markers={markers}
            tooltip={(i) => {
              const sample = samples[i];
              const all = sample ? totalCount(sample.counts) : 0;
              return {
                head: `${sample?.generation ?? 0} 世代目`,
                rows: STRAINS.map((strain) => ({
                  color: STRAIN_COLORS[strain],
                  name: strainName(strain),
                  value: all > 0 ? shareText((sample?.counts[strain] ?? 0) / all) : "–",
                })),
              };
            }}
          />
          <p className="text-[13px] text-panel-muted">
            帯の太さが、その型の割合。新しい型は、もとの型の帯の中から生まれて広がる。元に戻った菌（S&apos;）は、もとの薬の効く菌（S）と同じ性質なので、同じ色で描く。生まれたばかりの型は、細すぎて帯が見えない。少ないうちの数は、上の数字で見る。
          </p>
        </div>

        <div>
          <p className="mb-1 text-[13px] text-panel-muted">
            耐性菌（{STRAIN_LABELS.resistant.short} と {STRAIN_LABELS.compensated.short}
            ）の割合
          </p>
          <Chart
            ariaLabel="耐性菌の割合の推移"
            xs={xs}
            xMax={RUN_GENERATIONS}
            xUnit="世代"
            lines={lines}
            labels={labels}
            markers={markers}
            height={190}
            tooltip={(i) => {
              const generation = samples[i]?.generation ?? 0;
              const rows: TooltipContent["rows"][number][] = [
                { color: RESISTANT_COLOR, name: "この試行", value: shareText(shares[i] ?? 0) },
              ];
              if (showCompare) {
                rows.push({
                  color: COMPARE_COLOR,
                  name: compareName,
                  value: shareText(counterpart[generation] ?? 0),
                });
              }
              return { head: `${generation} 世代目`, rows };
            }}
          />
        </div>

        <details className="text-[13px] text-panel-muted">
          <summary className="cursor-pointer">数値を表で見る</summary>
          <div className="mt-2 max-h-64 overflow-auto">
            <table className="border-collapse font-mono text-xs tabular-nums">
              <thead>
                <tr>
                  {["世代", ...STRAINS.map((s) => STRAIN_LABELS[s].short), "耐性菌の割合"].map(
                    (h) => (
                      <th
                        key={h}
                        className="sticky top-0 border-b border-panel-grid bg-panel px-2.5 py-1 text-right font-medium whitespace-nowrap"
                      >
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {tableRows(snapshot).map((row) => (
                  <tr key={row.generation}>
                    {[String(row.generation), ...row.cells].map((cell, j) => (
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
        <Prediction<ReversalPrediction>
          question="薬をやめて 300 世代たつと、耐性菌は。"
          choices={PREDICTION_CHOICES}
          selected={prediction}
          onSelect={setPrediction}
          hint={predictionHint(prediction)}
          result={predictionResult(prediction, snapshot, counterpart)}
        />
        {children}
      </div>
    </>
  );
}
