"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Chart, type ChartLine, type ChartMarker } from "@/components/Chart";
import { MullerPlot, type MullerPlotType } from "@/components/MullerPlot";
import { Prediction } from "@/components/Prediction";
import { Readout } from "@/components/Readout";
import { SegmentedControl } from "@/components/SegmentedControl";
import { downsample, formatShare } from "@/lib/format";
import { RESISTANCE_COLORS } from "@/lib/palette";
import { usePrefersReducedMotion } from "@/lib/use-reduced-motion";
import { MIC_FOLD, STEPS_PER_HOUR, type DrugPlan } from "@/sim/flask";
import {
  FlaskRun,
  RUN_HOURS,
  type FlaskSettings,
  type MutationChoice,
  type Sample,
} from "./flask-run";
import { FlaskScene } from "./flask-scene";
import {
  COUNT_AXIS,
  DRUG_AXIS,
  LEVELS,
  MIC_LABELS,
  MIC_RULES,
  formatCount,
  formatFold,
  formatTime,
  micRuleLabels,
  predictionHint,
  predictionResult,
  resistantCount,
  statusText,
  tableRows,
  timeUnit,
  totalOf,
  type FlaskPrediction,
} from "./flask-view";

type Speed = "0.5" | "1" | "2.5";

const INITIAL: FlaskSettings = { plan: "weak", mutation: "normal", seed: 1 };
/** 開いたときは、薬を入れる少し前から見せる */
const PRE_RUN_HOURS = 20;
/** 速さ「ふつう」で、1 回の試行を見終わる秒数 */
const SECONDS_PER_RUN = 32;
/** 全体の数の線。段の色と取りちがえない灰色 */
const TOTAL_COLOR = "#c3ccd5";
/** 薬の濃さの線。段の色と取りちがえない青 */
const DRUG_COLOR = "#5b9bd5";

const MULLER_TYPES: MullerPlotType[] = RESISTANCE_COLORS.map((color, level) => ({
  id: String(level),
  parent: level === 0 ? null : String(level - 1),
  color,
}));

/** 0 でない割合が小さすぎて「0%」に見えるときは、「0.1%未満」と書く */
function shareText(share: number): string {
  return share > 0 && share < 0.001 ? "0.1%未満" : formatShare(share);
}

/** その段がいた区間だけの線。消えたときは、0（下の端）へ落ちるところまで描く */
function levelLine(samples: readonly Sample[], xs: readonly number[], level: number): ChartLine {
  const present = samples.map((s) => (s.counts[level] ?? 0) >= 1);
  const first = present.indexOf(true);
  const last = present.lastIndexOf(true);
  const end = first < 0 ? -1 : Math.min(samples.length - 1, last + 1);
  return {
    xs: first < 0 ? [] : xs.slice(first, end + 1),
    ys: first < 0 ? [] : samples.slice(first, end + 1).map((s) => s.counts[level] ?? 0),
    color: RESISTANCE_COLORS[level] ?? TOTAL_COLOR,
  };
}

function Swatch({ color, line = false }: { color: string; line?: boolean }) {
  return (
    <i
      className={`mr-1.5 inline-block align-middle ${line ? "h-1 w-3.5 rounded-sm" : "size-3 rounded-[3px] align-[-1px]"}`}
      style={{ background: color }}
    />
  );
}

/** 第2章の、フラスコのシミュレーションと操作と予想の札。children には、予想の札の横に並べる札を渡す */
export function DrugSelectionLab({ children }: { children?: ReactNode }) {
  const [run, setRun] = useState(() => new FlaskRun(INITIAL, PRE_RUN_HOURS));
  const snapshot = useSyncExternalStore(run.subscribe, run.getSnapshot, run.getSnapshot);
  const reducedMotion = usePrefersReducedMotion();
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const [speed, setSpeed] = useState<Speed>("1");
  const [prediction, setPrediction] = useState<FlaskPrediction | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scene = useRef<FlaskScene | null>(null);
  // 点のゆらぎの時刻。再生の外で描き直すときも同じ時刻で描き、点が跳ばないようにする
  const sceneTime = useRef(0);

  const playing = (playChoice ?? !reducedMotion) && !snapshot.finished;
  const plan = snapshot.settings.plan;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    scene.current ??= new FlaskScene();
    const flask = scene.current;
    const draw = () => flask.draw(canvas, snapshot.counts, sceneTime.current);
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [snapshot]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const flask = scene.current;
    if (!playing || !canvas || !flask) return;
    const hoursPerSecond = (RUN_HOURS[run.settings.plan] / SECONDS_PER_RUN) * Number(speed);
    let frame = 0;
    let carry = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      carry += hoursPerSecond * dt * STEPS_PER_HOUR;
      const steps = Math.floor(carry);
      carry -= steps;
      if (steps > 0) run.advance(steps);
      if (!reducedMotion) sceneTime.current = now / 1000;
      flask.draw(canvas, run.getSnapshot().counts, sceneTime.current);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, run, reducedMotion]);

  function restart(settings: FlaskSettings) {
    setRun(new FlaskRun(settings));
    setPlayChoice(true);
  }

  const unit = timeUnit(plan);
  const samples = downsample(snapshot.history, 240);
  const xs = samples.map((s) => s.hour / unit.hoursPer);
  const xMax = RUN_HOURS[plan] / unit.hoursPer;
  const markers: ChartMarker[] =
    snapshot.drugStartHour === null
      ? []
      : [
          {
            x: snapshot.drugStartHour / unit.hoursPer,
            label: plan === "auto" ? "薬を足し始めた" : "薬を入れた",
          },
        ];
  const headOf = (i: number) => formatTime(samples[i]?.hour ?? 0, plan);

  const countLines: ChartLine[] = [
    { xs, ys: samples.map((s) => totalOf(s.counts)), color: TOTAL_COLOR, width: 4 },
    ...LEVELS.map((level) => levelLine(samples, xs, level)),
  ];
  const firstDose = samples.findIndex((s) => s.drug > 0);
  const drugLines: ChartLine[] =
    firstDose < 0
      ? []
      : [
          {
            xs: xs.slice(Math.max(0, firstDose - 1)),
            ys: samples.slice(Math.max(0, firstDose - 1)).map((s) => s.drug),
            color: DRUG_COLOR,
          },
        ];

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
            { value: "0.5", label: "ゆっくり" },
            { value: "1", label: "ふつう" },
            { value: "2.5", label: "速い" },
          ]}
        />
        <SegmentedControl<DrugPlan>
          label="薬"
          value={plan}
          onChange={(value) => restart({ ...snapshot.settings, plan: value })}
          options={[
            { value: "none", label: "なし" },
            { value: "weak", label: "一定・弱い" },
            { value: "strong", label: "一定・強い" },
            { value: "auto", label: "自動で上げる" },
          ]}
        />
        <SegmentedControl<MutationChoice>
          label="突然変異"
          value={snapshot.settings.mutation}
          onChange={(value) => restart({ ...snapshot.settings, mutation: value })}
          options={[
            { value: "normal", label: "ふつう" },
            { value: "off", label: "止める" },
          ]}
        />
      </div>

      <section
        aria-label="フラスコのシミュレーション"
        className="grid min-w-0 gap-3.5 rounded-xl border border-panel-edge bg-panel p-4 text-panel-ink"
      >
        <div className="grid items-start gap-4 md:grid-cols-[minmax(180px,230px)_1fr]">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="フラスコの中の大腸菌。濁りが濃いほど菌が多く、点の色は耐性の段"
            className="mx-auto block aspect-[4/5] w-full max-w-[220px] md:max-w-full"
          />
          <div className="grid min-w-0 gap-3.5">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2.5">
              <Readout label="経過" value={formatTime(snapshot.hour, plan)} />
              <Readout label="菌の数" value={formatCount(snapshot.total)} unit="個" />
              <Readout label="薬（もとの MIC の何倍）" value={formatFold(snapshot.drug)} />
              <Readout
                label="耐性の菌（段 1 以上）"
                value={
                  snapshot.total > 0
                    ? shareText(resistantCount(snapshot.counts) / snapshot.total)
                    : "–"
                }
              />
            </div>
            <p className="min-h-[3.5em] text-sm" aria-live="polite">
              {statusText(snapshot)}
            </p>
            <p className="text-[13px] text-panel-muted">
              薬の濃さは、もとの大腸菌が増えられなくなる、いちばん薄い濃さ（MIC）を 1
              とした倍率で表す。耐性の段が 1 つ上がると、MIC が約 {formatFold(MIC_FOLD[1] ?? 1)}
              {"\u00a0"}倍になる。
            </p>
            <p className="text-[13px] text-panel-muted">
              フラスコには、新しい液が少しずつ入り、同じだけ出ていく。濁りが濃いほど、菌が多い。点の色は耐性の段。少しでもいる段は点を
              1 つは描き、いちばん多い段より強い菌には白い縁を付ける。
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-panel-muted">
          <span>
            <Swatch color={TOTAL_COLOR} line />
            全体
          </span>
          <span>耐性の段（MIC）</span>
          {LEVELS.map((level) => (
            <span key={level}>
              <Swatch color={RESISTANCE_COLORS[level] ?? TOTAL_COLOR} />段{level}{" "}
              {MIC_LABELS[level]}
            </span>
          ))}
        </div>

        <div>
          <p className="mb-1 text-[13px] text-panel-muted">
            菌の数（対数の目盛り。1 目盛りで 100 倍）
          </p>
          <Chart
            ariaLabel="耐性の段ごとの、菌の数の推移"
            xs={xs}
            xMax={xMax}
            xUnit={unit.label}
            y={COUNT_AXIS}
            lines={countLines}
            markers={markers}
            tooltip={(i) => {
              const sample = samples[i];
              return {
                head: headOf(i),
                rows: [
                  {
                    color: TOTAL_COLOR,
                    name: "全体",
                    value: formatCount(totalOf(sample?.counts ?? [])),
                  },
                  ...[...LEVELS].reverse().map((level) => ({
                    color: RESISTANCE_COLORS[level] ?? TOTAL_COLOR,
                    name: `段${level}`,
                    value: formatCount(sample?.counts[level] ?? 0),
                  })),
                ],
              };
            }}
          />
        </div>

        <div className="grid gap-2">
          <p className="text-[13px] text-panel-muted">ミュラー図（耐性の段ごとの割合）</p>
          <MullerPlot
            ariaLabel="耐性の段ごとの割合の推移（ミュラー図）"
            xs={xs}
            xMax={xMax}
            xUnit={unit.label}
            types={MULLER_TYPES}
            values={samples.map((s) => s.counts)}
            markers={markers}
            tooltip={(i) => {
              const sample = samples[i];
              const total = totalOf(sample?.counts ?? []);
              return {
                head: headOf(i),
                rows: [...LEVELS].reverse().map((level) => ({
                  color: RESISTANCE_COLORS[level] ?? TOTAL_COLOR,
                  name: `段${level}`,
                  value: total > 0 ? shareText((sample?.counts[level] ?? 0) / total) : "–",
                })),
              };
            }}
          />
          <div className="grid gap-1 rounded-lg border border-panel-grid px-3 py-2.5 text-[13px]">
            <h3 className="font-bold">ミュラー図の読み方</h3>
            <p>
              横は時間、縦は全体を 100%
              とした割合。帯の太さが、その段の菌の割合。新しい段の菌は、もとの段の帯の中から生まれて広がる。
            </p>
            <p className="text-panel-muted">
              生まれたばかりの段は、細すぎて帯が見えない。少ないうちの数は、上の菌の数のグラフで見る。
            </p>
          </div>
        </div>

        <div>
          <p className="mb-1 text-[13px] text-panel-muted">
            薬の濃さ（もとの大腸菌の MIC を 1 とした倍率。対数の目盛り）。点線は段ごとの MIC
          </p>
          <Chart
            ariaLabel="薬の濃さの推移"
            xs={xs}
            xMax={xMax}
            xUnit={unit.label}
            y={DRUG_AXIS}
            height={190}
            lines={drugLines}
            rules={MIC_RULES}
            labels={micRuleLabels(xMax)}
            markers={markers}
            tooltip={(i) => ({
              head: headOf(i),
              rows: [
                {
                  color: DRUG_COLOR,
                  name: "薬の濃さ",
                  value: `${formatFold(samples[i]?.drug ?? 0)}倍`,
                },
              ],
            })}
          />
        </div>

        <details className="text-[13px] text-panel-muted">
          <summary className="cursor-pointer">数値を表で見る</summary>
          <div className="mt-2 max-h-64 overflow-auto">
            <table className="border-collapse font-mono text-xs tabular-nums">
              <thead>
                <tr>
                  {[unit.label, "全体", ...LEVELS.map((l) => `段${l}`), "薬（倍）"].map((h) => (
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
                  <tr key={row.time}>
                    {[row.time, row.total, ...row.cells].map((cell, j) => (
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
        <Prediction<FlaskPrediction>
          question="薬を入れたあと、持ち直したとき、増えていた耐性菌はどちらか。"
          choices={[
            { value: "induced", label: "薬で耐性に変わった菌" },
            { value: "preexisting", label: "薬を入れる前からいた耐性菌の子孫" },
          ]}
          selected={prediction}
          onSelect={setPrediction}
          hint={predictionHint(prediction, snapshot)}
          result={predictionResult(prediction, snapshot)}
        />
        {children}
      </div>
    </>
  );
}
