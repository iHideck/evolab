"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Chart, type ChartLabel, type ChartLine } from "@/components/Chart";
import type { ChartYAxis } from "@/components/chart-scale";
import { Prediction } from "@/components/Prediction";
import { Readout } from "@/components/Readout";
import { SegmentedControl } from "@/components/SegmentedControl";
import { formatInteger } from "@/lib/format";
import { RESISTANCE_COLORS } from "@/lib/palette";
import { usePrefersReducedMotion } from "@/lib/use-reduced-motion";
import { afterDrug, type StrainCounts, type Treatment } from "@/sim/combination";
import { FlaskRun, WATCH_HOURS, type FlaskSettings, type FlaskSnapshot } from "./flask-run";
import {
  TREATMENT_OPTIONS,
  cloudiness,
  contentsText,
  defaultFlask,
  formatBacteria,
  groupLabels,
  predictionResult,
  recovers,
  statusText,
  tally,
  type FlaskPrediction,
} from "./flask-view";
import { useSeen } from "./use-seen";

type FlaskCount = "20" | "100";

const INITIAL: FlaskSettings = { treatment: "a", flasks: 20, seed: 1 };
/** グラフの点。薬を入れてから 30 分ごと */
const HOURS = Array.from({ length: WATCH_HOURS * 2 + 1 }, (_, i) => i / 2);
const COUNT_AXIS: Extract<ChartYAxis, { kind: "log" }> = {
  kind: "log",
  min: 1,
  max: 1e10,
  format: (v) => (v >= 1e8 ? `${v / 1e8}億` : v >= 1e4 ? `${v / 1e4}万` : String(v)),
};
const SUSCEPTIBLE_COLOR = RESISTANCE_COLORS[0];
const LIQUID_COLOR = "#141b22";
const GLASS_COLOR = "#5d6b78";
const GLASS_PATH = "M14.5 3H25.5M16 3V16L6.5 39.5Q5 44 9.5 44H30.5Q35 44 33.5 39.5L24 16V3";
const LIQUID_PATH = "M12.8 24H27.2L33.5 39.5Q35 44 30.5 44H9.5Q5 44 6.5 39.5Z";

/** 入れた薬に耐える菌の色。耐える薬の数で、耐性の段を選ぶ */
function resistantColor(t: Treatment): string {
  return t === "ab" ? RESISTANCE_COLORS[4] : RESISTANCE_COLORS[2];
}

function FlaskTile({
  index,
  counts,
  snapshot,
  selected,
  onSelect,
}: {
  index: number;
  counts: StrainCounts;
  snapshot: FlaskSnapshot;
  selected: boolean;
  onSelect: () => void;
}) {
  const t = snapshot.settings.treatment;
  const { level, resistant } = cloudiness(counts, snapshot);
  const cleared = snapshot.stage === "done" && !recovers(counts, t);
  const outcome = snapshot.stage !== "done" ? "" : cleared ? "。菌がいなくなった" : "。持ち直した";
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`フラスコ ${index + 1}${outcome}`}
      title={`フラスコ ${index + 1}${outcome}`}
      onClick={onSelect}
      className="min-w-0 rounded-md p-0.5 hover:bg-panel-grid aria-pressed:bg-panel-tip aria-pressed:ring-1 aria-pressed:ring-panel-muted"
    >
      <svg viewBox="0 0 40 48" className="block w-full" aria-hidden="true">
        <path d={LIQUID_PATH} fill={LIQUID_COLOR} />
        {level >= 0.01 && (
          <path
            d={LIQUID_PATH}
            fill={resistant ? resistantColor(t) : SUSCEPTIBLE_COLOR}
            fillOpacity={level}
          />
        )}
        <path
          d={GLASS_PATH}
          fill="none"
          stroke={GLASS_COLOR}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray={cleared ? "3 2.5" : undefined}
        />
      </svg>
    </button>
  );
}

/** 第7章の、大腸菌のフラスコの並びと操作と予想の札。children には、予想の札の横に並べる札を渡す */
export function FlaskLab({ children }: { children?: ReactNode }) {
  const [run, setRun] = useState(() => new FlaskRun(INITIAL));
  const snapshot = useSyncExternalStore(run.subscribe, run.getSnapshot, run.getSnapshot);
  const reducedMotion = usePrefersReducedMotion();
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [prediction, setPrediction] = useState<FlaskPrediction | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const seen = useSeen(panelRef);

  const done = snapshot.stage === "done";
  const playing = (playChoice ?? (!reducedMotion && seen)) && !done;

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      run.advance(Math.min(0.05, (now - last) / 1000));
      last = now;
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing, run]);

  function restart(settings: FlaskSettings) {
    setRun(new FlaskRun(settings));
    setPlayChoice(true);
  }

  const t = snapshot.settings.treatment;
  const names = groupLabels(t);
  const counts = tally(snapshot.contents, t);
  const shown =
    selected !== null && selected < snapshot.contents.length
      ? selected
      : defaultFlask(snapshot.contents);
  const flask = snapshot.contents[shown];
  const hours =
    snapshot.stage === "grow" ? [] : [...HOURS.filter((h) => h < snapshot.hours), snapshot.hours];
  const course = flask ? afterDrug(flask, t, hours) : [];
  const series = [
    { name: names.resistant, color: resistantColor(t), ys: course.map((m) => m.resistant) },
    { name: names.susceptible, color: SUSCEPTIBLE_COLOR, ys: course.map((m) => m.susceptible) },
  ];
  const lines: ChartLine[] = series.map((s) => ({
    xs: hours,
    ys: s.ys,
    color: s.color,
    width: 2,
    endDot: true,
  }));
  const ends = series.map((s) => s.ys.at(-1) ?? 0);
  const apart = Math.abs(Math.log10((ends[0] ?? 0) + 1) - Math.log10((ends[1] ?? 0) + 1)) > 1.2;
  const labels: ChartLabel[] =
    snapshot.stage === "grow"
      ? [{ x: 0.4, y: 3e4, text: "薬を入れると、ここに菌の数が出る" }]
      : series.flatMap((s, i) =>
          (ends[i] ?? 0) > 0 && (apart || i === 0)
            ? [
                {
                  x: hours.at(-1) ?? 0,
                  y: ends[i] ?? 0,
                  dx: -8,
                  dy: -8,
                  anchor: "end",
                  text: s.name,
                },
              ]
            : [],
        );

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4.5 gap-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => (done ? restart(snapshot.settings) : setPlayChoice(!playing))}
            className="min-w-[7.5em] rounded-md border border-accent bg-accent px-3 py-1.5 text-sm font-bold text-accent-ink"
          >
            {done ? "もう一度" : playing ? "一時停止" : "再生"}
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
            onClick={() => {
              setSelected(null);
              restart({ ...snapshot.settings, seed: snapshot.settings.seed + 1 });
            }}
            className="rounded-md border border-line bg-card px-3 py-1.5 text-sm hover:border-muted"
          >
            別の試行
          </button>
        </div>
        <SegmentedControl<Treatment>
          label="薬の入れ方"
          value={t}
          onChange={(treatment) => restart({ ...snapshot.settings, treatment })}
          options={TREATMENT_OPTIONS}
        />
        <SegmentedControl<FlaskCount>
          label="フラスコ"
          value={snapshot.settings.flasks === 100 ? "100" : "20"}
          onChange={(v) => restart({ ...snapshot.settings, flasks: Number(v) })}
          options={[
            { value: "20", label: "20 本" },
            { value: "100", label: "100 本" },
          ]}
        />
      </div>

      <section
        ref={panelRef}
        aria-label="フラスコのシミュレーション"
        className="grid min-w-0 gap-3.5 rounded-xl border border-panel-edge bg-panel p-4 text-panel-ink"
      >
        <div className="grid items-start gap-4 md:grid-cols-[minmax(240px,380px)_1fr]">
          <div className="grid gap-2">
            <div className="grid grid-cols-10 gap-1">
              {snapshot.contents.map((c, i) => (
                <FlaskTile
                  key={i}
                  index={i}
                  counts={c}
                  snapshot={snapshot}
                  selected={i === shown}
                  onSelect={() => setSelected(i)}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-panel-muted">
              {[
                { color: SUSCEPTIBLE_COLOR, label: "どちらにも耐えない菌" },
                { color: RESISTANCE_COLORS[2], label: "片方の薬に耐える菌" },
                { color: RESISTANCE_COLORS[4], label: "両方に耐える菌" },
              ].map((item) => (
                <span key={item.label}>
                  <i
                    className="mr-1.5 inline-block size-3 rounded-[3px] align-[-1px]"
                    style={{ background: item.color }}
                  />
                  {item.label}
                </span>
              ))}
            </div>
            <p className="text-[13px] text-panel-muted">
              濁りは菌の多さ。点線のフラスコは、菌がいなくなった。フラスコを押すと、その中の菌の数を下のグラフで見る。
            </p>
          </div>

          <div className="grid min-w-0 gap-3.5">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
              <Readout
                label="持ち直したフラスコ"
                value={done ? `${counts.recovered} / ${snapshot.contents.length}` : "–"}
                unit={done ? "本" : undefined}
              />
              <Readout label="A に耐える菌がいた" value={String(counts.withA)} unit="本" />
              <Readout label="B に耐える菌がいた" value={String(counts.withB)} unit="本" />
              <Readout label="両方に耐える菌がいた" value={String(counts.withBoth)} unit="本" />
            </div>
            <p className="min-h-[1.75em] text-sm" aria-live="polite">
              {statusText(snapshot)}
            </p>
            {flask && <p className="text-[13px] text-panel-muted">{contentsText(shown, flask)}</p>}
          </div>
        </div>

        <div>
          <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-panel-muted">
            <span>フラスコ {shown + 1} の菌の数（薬を入れてから。縦軸は 10 倍ごと）</span>
            {series.map((s) => (
              <span key={s.name}>
                <i
                  className="mr-1.5 inline-block h-0.5 w-3.5 rounded-sm align-middle"
                  style={{ background: s.color }}
                />
                {s.name}
              </span>
            ))}
          </div>
          <Chart
            ariaLabel={`フラスコ ${shown + 1} の、薬を入れてからの菌の数`}
            xs={hours}
            xMax={WATCH_HOURS}
            xUnit="時間"
            y={COUNT_AXIS}
            lines={lines}
            labels={labels}
            tooltip={(i) => ({
              head: `薬を入れてから ${hours[i] ?? 0} 時間`,
              rows: series.map((s) => ({
                color: s.color,
                name: s.name,
                value: formatBacteria(s.ys[i] ?? 0),
              })),
            })}
          />
        </div>

        <details className="text-[13px] text-panel-muted">
          <summary className="cursor-pointer">数値を表で見る</summary>
          <div className="mt-2 max-h-64 overflow-auto">
            <table className="border-collapse font-mono text-xs tabular-nums">
              <thead>
                <tr>
                  {["フラスコ", "A に耐える", "B に耐える", "両方に耐える", "結果"].map((h) => (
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
                {snapshot.contents.map((c, i) => (
                  <tr key={i}>
                    {[
                      String(i + 1),
                      formatInteger(c.a),
                      formatInteger(c.b),
                      formatInteger(c.ab),
                      !done ? "–" : recovers(c, t) ? "持ち直した" : "いなくなった",
                    ].map((cell, j) => (
                      <td
                        key={j}
                        className="border-b border-panel-grid px-2.5 py-1 text-right whitespace-nowrap"
                      >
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
        <Prediction<FlaskPrediction>
          question="2 つの薬を同時に使うと、耐性菌で持ち直すフラスコは。"
          choices={[
            { value: "same", label: "単独と同じくらい" },
            { value: "half", label: "単独の半分くらい" },
            { value: "none", label: "ほとんど無い" },
          ]}
          selected={prediction}
          onSelect={setPrediction}
          hint={
            prediction
              ? "予想を記録した。上の「薬の入れ方」を「A と B を同時に」にすると、はじめから試す。"
              : "予想を選んでから、上の「薬の入れ方」を「A と B を同時に」にして試す。"
          }
          result={predictionResult(prediction, snapshot)}
        />
        {children}
      </div>
    </>
  );
}
