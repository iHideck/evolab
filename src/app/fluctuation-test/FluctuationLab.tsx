"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Histogram, type HistogramOverlay } from "@/components/Histogram";
import { Prediction } from "@/components/Prediction";
import { Readout } from "@/components/Readout";
import { SegmentedControl } from "@/components/SegmentedControl";
import { formatInteger } from "@/lib/format";
import { usePrefersReducedMotion } from "@/lib/use-reduced-motion";
import { summarizeCounts, type Theory } from "@/sim/fluctuation";
import { CloneTimeline } from "./CloneTimeline";
import { CULTURE, FluctuationRun, type FluctuationSettings } from "./fluctuation-run";
import {
  BINS,
  THEORY_LABELS,
  formatCells,
  formatRatio,
  histogram,
  leadingTube,
  predictedHistogram,
  predictionResult,
  statusText,
  type FluctuationPrediction,
} from "./fluctuation-view";
import { RESISTANT_COLOR, SENSITIVE_COLOR, TubeRack } from "./TubeRack";

type Speed = "0.5" | "1" | "3";
type TubeChoice = "20" | "100";

const INITIAL: FluctuationSettings = { theory: "mutation", tubes: 20, seed: 32 };
/** 開いたときに、いくつかの試験管に変異の点が見えているところから見せる */
const PRE_RUN_DOUBLINGS = 13;
/** 1 回の分裂を描く秒数（速さ「ふつう」） */
const SECONDS_PER_DOUBLING = 0.8;
const THEORIES: readonly Theory[] = ["mutation", "acquired"];
/** 予想の印。灰色の濃さと印の形で、2 つの説を見分ける */
const PREDICTION_STYLE: Record<Theory, Pick<HistogramOverlay, "color" | "marker">> = {
  mutation: { color: "#98a3ae", marker: "circle" },
  acquired: { color: "#5a6571", marker: "square" },
};

const th =
  "sticky top-0 border-b border-panel-grid bg-panel px-2.5 py-1 text-right font-medium whitespace-nowrap";
const td = "border-b border-panel-grid px-2.5 py-1 text-right";

/** 第1章の、試験管のシミュレーションと操作と予想の札。children には、予想の札の横に並べる札を渡す */
export function FluctuationLab({ children }: { children?: ReactNode }) {
  const [run, setRun] = useState(() => new FluctuationRun(INITIAL, PRE_RUN_DOUBLINGS));
  const snapshot = useSyncExternalStore(run.subscribe, run.getSnapshot, run.getSnapshot);
  const reducedMotion = usePrefersReducedMotion();
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const [speed, setSpeed] = useState<Speed>("1");
  const [prediction, setPrediction] = useState<FluctuationPrediction | null>(null);
  const [picked, setPicked] = useState<number | null>(null);

  const { tubes, theory } = snapshot.settings;
  const counts = snapshot.counts;
  const finished = counts !== null;
  const playing = (playChoice ?? !reducedMotion) && !finished;
  const tube = picked ?? leadingTube(snapshot);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let carry = 0;
    let last = performance.now();
    const loop = (now: number) => {
      carry += Math.min(0.1, (now - last) / 1000) * Number(speed);
      last = now;
      if (carry >= SECONDS_PER_DOUBLING) {
        carry -= SECONDS_PER_DOUBLING;
        run.advance();
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, run]);

  function restart(settings: FluctuationSettings) {
    setRun(new FluctuationRun(settings));
    setPlayChoice(true);
    setPicked(null);
  }

  const summary = counts ? summarizeCounts(counts) : null;
  const mutations = snapshot.clones.reduce((sum, clones) => sum + clones.length, 0);
  const showCompare = prediction !== null;
  const predicted = THEORIES.map((t) => ({ theory: t, values: predictedHistogram(t, tubes) }));
  const overlays: HistogramOverlay[] = showCompare
    ? predicted.map((p) => ({
        name: `予想・${THEORY_LABELS[p.theory]}`,
        values: p.values,
        ...PREDICTION_STYLE[p.theory],
      }))
    : [];
  const bars = counts ? histogram(counts) : null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4.5 gap-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => (finished ? restart(snapshot.settings) : setPlayChoice(!playing))}
            className="min-w-[7.5em] rounded-md border border-accent bg-accent px-3 py-1.5 text-sm font-bold text-accent-ink"
          >
            {finished ? "もう一度" : playing ? "一時停止" : "再生"}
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
            { value: "3", label: "速い" },
          ]}
        />
        <SegmentedControl<Theory>
          label="この世界の決まり"
          value={theory}
          onChange={(t) => restart({ ...snapshot.settings, theory: t })}
          options={THEORIES.map((t) => ({ value: t, label: THEORY_LABELS[t] }))}
        />
        <SegmentedControl<TubeChoice>
          label="試験管"
          value={tubes === 100 ? "100" : "20"}
          onChange={(v) => restart({ ...snapshot.settings, tubes: v === "100" ? 100 : 20 })}
          options={[
            { value: "20", label: "20 本" },
            { value: "100", label: "100 本" },
          ]}
        />
      </div>

      <section
        aria-label="試験管のシミュレーション"
        className="grid min-w-0 gap-3.5 rounded-xl border border-panel-edge bg-panel p-4 text-panel-ink"
      >
        <div className="grid gap-2">
          <TubeRack snapshot={snapshot} selected={tube} onSelect={setPicked} />
          <p className="text-[13px] text-panel-muted">
            {tubes} 本の試験管に、{CULTURE.initialCells}
            個ずつの大腸菌を入れて育てる。育ち終わったら、ファージにさらし、生き残った耐性菌を皿にまいて数える。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-panel-muted">
          <span>
            <i
              className="mr-1.5 inline-block size-3 rounded-[3px] align-[-1px]"
              style={{ background: SENSITIVE_COLOR }}
            />
            ファージに弱い菌（濁り）
          </span>
          <span>
            <i
              className="mr-1.5 inline-block size-3 rounded-full align-[-1px]"
              style={{ background: RESISTANT_COLOR }}
            />
            耐性菌（点が大きいほど、子孫が多い）
          </span>
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
          <Readout
            label="分裂"
            value={String(snapshot.doubling)}
            unit={`/ ${CULTURE.doublings} 回`}
          />
          <Readout
            label="1 本の菌"
            value={formatCells(CULTURE.initialCells * 2 ** snapshot.doubling)}
            unit="個"
          />
          <Readout label="育つ間の変異（全部で）" value={formatInteger(mutations)} unit="回" />
          <Readout label="耐性菌の平均" value={summary ? summary.mean.toFixed(1) : "–"} unit="個" />
          <Readout
            label="分散 ÷ 平均"
            value={summary ? formatRatio(summary.varianceToMean) : "–"}
          />
          <Readout
            label="耐性菌が 0 の試験管"
            value={summary ? String(summary.zeros) : "–"}
            unit={`/ ${tubes} 本`}
          />
        </div>
        <p className="min-h-[1.75em] text-sm" aria-live="polite">
          {statusText(snapshot)}
        </p>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="grid min-w-0 content-start gap-1">
            <p className="text-[13px] text-panel-muted">
              耐性菌の数ごとの試験管の本数。横は 0・1・2〜3・4〜7… と倍ずつの幅で区切った。
              {showCompare
                ? `灰色は 2 つの説の予想（たくさん試行した割合を、${tubes} 本に直した値）`
                : "下の「予想」を選ぶと、2 つの説の予想が灰色で出る"}
            </p>
            <Histogram
              ariaLabel="耐性菌の数ごとの、試験管の本数"
              bins={BINS}
              bars={bars}
              barName="この実験"
              barColor={RESISTANT_COLOR}
              overlays={overlays}
              yMax={Math.max(...predicted.flatMap((p) => p.values))}
              unit="本"
              emptyText="ファージにさらすと、ここに結果が出る"
            />
          </div>
          <CloneTimeline
            snapshot={snapshot}
            tube={tube}
            auto={picked === null}
            onStep={(delta) => setPicked((tube + delta + tubes) % tubes)}
          />
        </div>

        <details className="text-[13px] text-panel-muted">
          <summary className="cursor-pointer">数値を表で見る</summary>
          <div className="mt-2 grid gap-4 md:grid-cols-2">
            <div className="max-h-64 overflow-auto">
              <table className="border-collapse font-mono text-xs tabular-nums">
                <thead>
                  <tr>
                    {["試験管", "変異（回）", "最初の変異（回目）", "耐性菌（個）"].map((h) => (
                      <th key={h} className={th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {snapshot.clones.map((clones, i) => (
                    <tr key={i}>
                      <td className={td}>{i + 1}</td>
                      <td className={td}>{clones.length}</td>
                      <td className={td}>{clones[0]?.doubling ?? "–"}</td>
                      <td className={td}>{counts ? formatInteger(counts[i] ?? 0) : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="max-h-64 overflow-auto">
              <table className="border-collapse font-mono text-xs tabular-nums">
                <thead>
                  <tr>
                    {[
                      "耐性菌",
                      "この実験（本）",
                      ...(showCompare ? overlays.map((o) => `${o.name}（本）`) : []),
                    ].map((h) => (
                      <th key={h} className={th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {BINS.map((bin, b) => (
                    <tr key={bin.name}>
                      <td className={td}>{bin.name}</td>
                      <td className={td}>{bars ? (bars[b] ?? 0) : "–"}</td>
                      {overlays.map((o) => (
                        <td key={o.name} className={td}>
                          {(o.values[b] ?? 0).toFixed(1)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      </section>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-4">
        <Prediction<FluctuationPrediction>
          question={`さらされてから変わる説が正しいなら、${tubes} 本の耐性菌の数はどうなるか。`}
          choices={[
            { value: "even", label: "どれも平均の近くにそろう" },
            { value: "jackpot", label: "たまに大当たりが出る" },
          ]}
          selected={prediction}
          onSelect={setPrediction}
          hint={
            prediction
              ? "予想を記録した。ファージにさらすと、結果と比べた解説が出る。"
              : "予想を選ぶと、上のヒストグラムに 2 つの説の予想が灰色で出る。"
          }
          result={predictionResult(prediction, snapshot)}
        />
        {children}
      </div>
    </>
  );
}
