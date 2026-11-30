"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { GENOTYPE_LABELS } from "@/app/fly-dominance/fly-view";
import { GENOTYPE_COLORS } from "@/app/fly-dominance/vial-scene";
import { Chart, type ChartLine } from "@/components/Chart";
import { Prediction } from "@/components/Prediction";
import { Readout } from "@/components/Readout";
import { SegmentedControl } from "@/components/SegmentedControl";
import { formatShare } from "@/lib/format";
import { usePrefersReducedMotion } from "@/lib/use-reduced-motion";
import { genotypeShares, shareM, shareR } from "@/sim/fly-modifier";
import { endLabels } from "./chart-labels";
import { COMPARE_COLOR, COMPENSATION_COLOR, RESISTANT_COLOR } from "./colors";
import { FlySample } from "./FlySample";
import {
  FLY_GENERATIONS,
  ModifierRun,
  type ModifierChoice,
  type ModifierSettings,
} from "./modifier-run";
import {
  MODIFIER_LABELS,
  MODIFIER_PREDICTION_CHOICES,
  POPULATION_NAMES,
  counterpartHistory,
  otherModifier,
  predictionHint,
  predictionResult,
  sprayMarkers,
  statusText,
  tableRows,
  type ModifierPrediction,
} from "./modifier-view";
import { Swatch } from "./Swatch";
import { useSeen } from "./use-seen";

type SprayChoice = "on" | "off";

const INITIAL: ModifierSettings = { modifier: "none" };
/** 1 世代を見せる秒数 */
const SECONDS_PER_GENERATION = 0.3;

/** 第6章の、ハエの 2 つの遺伝子座のシミュレーションと操作と予想の札。children には、予想の札の横に並べる札を渡す */
export function ModifierLab({ children }: { children?: ReactNode }) {
  const [run, setRun] = useState(() => new ModifierRun(INITIAL));
  const snapshot = useSyncExternalStore(run.subscribe, run.getSnapshot, run.getSnapshot);
  const reducedMotion = usePrefersReducedMotion();
  const panelRef = useRef<HTMLElement>(null);
  const seen = useSeen(panelRef);
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const [prediction, setPrediction] = useState<ModifierPrediction | null>(null);

  const playing = (playChoice ?? (!reducedMotion && seen)) && !snapshot.finished;

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let carry = 0;
    let last = performance.now();
    const loop = (now: number) => {
      carry += Math.min(0.05, (now - last) / 1000);
      last = now;
      if (carry >= SECONDS_PER_GENERATION) {
        carry = 0;
        run.advance();
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing, run]);

  function restart(settings: ModifierSettings) {
    setRun(new ModifierRun(settings));
    setPlayChoice(true);
  }

  const history = snapshot.history;
  const generations = history.map((_, g) => g);
  const rs = history.map(shareR);
  const ms = history.map(shareM);
  const counterpart = counterpartHistory(snapshot);
  const compareRs = counterpart.map(shareR);
  const showCompare = prediction !== null;
  const compareName = `R（${POPULATION_NAMES[otherModifier(snapshot.settings.modifier)]}）`;
  const lastX = generations.at(-1) ?? 0;
  const current = history.at(-1);

  const lines: ChartLine[] = [];
  const named = [
    { y: rs.at(-1) ?? 0, text: "R" },
    { y: ms.at(-1) ?? 0, text: "M" },
  ];
  if (showCompare) {
    lines.push({ xs: generations, ys: compareRs, color: COMPARE_COLOR });
    named.push({ y: compareRs.at(-1) ?? 0, text: compareName });
  }
  lines.push(
    { xs: generations, ys: ms, color: COMPENSATION_COLOR },
    { xs: generations, ys: rs, color: RESISTANT_COLOR, endDot: true },
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4.5 gap-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() =>
              snapshot.finished ? restart(snapshot.settings) : setPlayChoice(!playing)
            }
            className="min-w-[7.5em] rounded-md border border-accent bg-accent px-3 py-1.5 text-sm font-bold text-accent-ink"
          >
            {snapshot.finished ? "もう一度" : playing ? "一時停止" : "再生"}
          </button>
          <button
            type="button"
            onClick={() => restart(snapshot.settings)}
            className="rounded-md border border-line bg-card px-3 py-1.5 text-sm hover:border-muted"
          >
            はじめから
          </button>
        </div>
        <SegmentedControl<SprayChoice>
          label="殺虫剤"
          value={snapshot.spray ? "on" : "off"}
          onChange={(value) => run.setSpray(value === "on")}
          options={[
            { value: "on", label: "まく" },
            { value: "off", label: "やめる" },
          ]}
        />
        <SegmentedControl<ModifierChoice>
          label="M の初めの割合"
          value={snapshot.settings.modifier}
          onChange={(value) => restart({ modifier: value })}
          options={[
            { value: "none", label: MODIFIER_LABELS.none },
            { value: "some", label: MODIFIER_LABELS.some },
          ]}
        />
      </div>

      <section
        ref={panelRef}
        aria-label="ハエの集団のシミュレーション"
        className="grid min-w-0 gap-3.5 rounded-xl border border-panel-edge bg-panel p-4 text-panel-ink"
      >
        <div className="grid items-start gap-4 md:grid-cols-[minmax(200px,260px)_1fr]">
          <div className="grid gap-1.5">
            <p className="text-center text-[13px] text-panel-muted">
              生まれたハエ 100 匹（割合どおり）
            </p>
            <FlySample shares={current ? genotypeShares(current) : []} />
          </div>
          <div className="grid min-w-0 gap-3.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-panel-muted">
              {GENOTYPE_LABELS.map((label, g) => (
                <span key={label}>
                  <Swatch color={GENOTYPE_COLORS[g] ?? RESISTANT_COLOR} />
                  {label}（R が {g} つ）
                </span>
              ))}
              <span>
                <i
                  className="mr-1.5 inline-block size-3.5 rounded-full border-2 align-[-2px]"
                  style={{ borderColor: COMPENSATION_COLOR }}
                />
                M を持つ
              </span>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2.5">
              <Readout label="世代" value={String(snapshot.generation)} unit="世代目" />
              <Readout label="殺虫剤" value={snapshot.spray ? "まいている" : "やめた"} />
              <Readout label="R の割合" value={formatShare(rs.at(-1) ?? 0)} />
              <Readout label="M の割合" value={formatShare(ms.at(-1) ?? 0)} />
            </div>
            <p className="min-h-[3.5em] text-sm" aria-live="polite">
              {statusText(snapshot)}
            </p>
            <p className="text-[13px] text-panel-muted">
              M は、R の代償を打ち消す遺伝子。M を 1 つでも持つハエは、R
              を持っていても代償を背負わない（M は顕性）。R を持たないハエには、効き目が無い。
            </p>
          </div>
        </div>

        <div>
          <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-panel-muted">
            <span>割合（遺伝子頻度）</span>
            <span>
              <Swatch color={RESISTANT_COLOR} line />R
            </span>
            <span>
              <Swatch color={COMPENSATION_COLOR} line />M
            </span>
            {showCompare && (
              <span>
                <Swatch color={COMPARE_COLOR} line />
                {compareName}
              </span>
            )}
          </div>
          <Chart
            ariaLabel="耐性の遺伝子 R と、代償を打ち消す遺伝子 M の割合の推移"
            xs={generations}
            xMax={FLY_GENERATIONS}
            xUnit="世代"
            lines={lines}
            labels={endLabels(lastX, FLY_GENERATIONS, named)}
            markers={sprayMarkers(snapshot)}
            height={190}
            tooltip={(i) => {
              const rows = [
                { color: RESISTANT_COLOR, name: "R", value: formatShare(rs[i] ?? 0) },
                { color: COMPENSATION_COLOR, name: "M", value: formatShare(ms[i] ?? 0) },
              ];
              if (showCompare) {
                rows.push({
                  color: COMPARE_COLOR,
                  name: compareName,
                  value: formatShare(compareRs[i] ?? 0),
                });
              }
              return { head: `${i} 世代目`, rows };
            }}
          />
        </div>

        <details className="text-[13px] text-panel-muted">
          <summary className="cursor-pointer">数値を表で見る</summary>
          <div className="mt-2 max-h-64 overflow-auto">
            <table className="border-collapse font-mono text-xs tabular-nums">
              <thead>
                <tr>
                  {["世代", "殺虫剤", "R の割合", "M の割合"].map((h) => (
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
                {tableRows(snapshot).map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, j) => (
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
        <Prediction<ModifierPrediction>
          question="M が 1% いる集団で、殺虫剤をやめると、R の割合は。"
          choices={MODIFIER_PREDICTION_CHOICES}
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
