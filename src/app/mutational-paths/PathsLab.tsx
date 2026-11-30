"use client";

import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { Prediction } from "@/components/Prediction";
import { Readout } from "@/components/Readout";
import { formatInteger, formatShare } from "@/lib/format";
import { RESISTANCE_COLORS } from "@/lib/palette";
import { usePrefersReducedMotion } from "@/lib/use-reduced-motion";
import { MUTATIONS } from "@/sim/tem-landscape";
import { TIERS, type Chip } from "./landscape-layout";
import { ChipGlyph, LandscapeDiagram } from "./LandscapeDiagram";
import { PathsRun, isClimbing } from "./paths-run";
import {
  OPEN_COUNT,
  ORDER_COUNT,
  formatMic,
  genotypeLabel,
  micOf,
  micPosition,
  orderLabel,
  predictionResult,
  rankedPaths,
  statusText,
  type PathsPrediction,
} from "./paths-view";

/** auto は続けてのぼる、once は 1 回のぼったら止まる、stop は止まっている */
type Motion = "auto" | "once" | "stop";

const INITIAL_SEED = 4;
const STEP_MS = 550;
/** のぼり終えてから、次をのぼり始めるまで */
const REST_MS = 900;
const BATCH = 100;
const TOP_PATHS = 5;
const LEGEND_CHIP: Chip = { width: 54, height: 14, square: 8, gap: 2, pad: 3 };
/** 凡例の見本。A42G と G238S がある型 */
const LEGEND_GENOTYPE = (1 << MUTATIONS.indexOf("A42G")) | (1 << MUTATIONS.indexOf("G238S"));
const MIC_TICKS = [0.1, 1, 10, 100, 1000];

const button = "rounded-md border border-line bg-card px-3 py-1.5 text-sm hover:border-muted";
const cell = "border-b border-panel-grid px-2.5 py-1 text-right";
const head =
  "sticky top-0 border-b border-panel-grid bg-panel px-2.5 py-1 text-right font-medium whitespace-nowrap";

function MicScale() {
  const id = useId();
  const width = 150;
  return (
    <svg width={width + 40} height={30} aria-hidden="true" className="overflow-visible">
      <defs>
        <linearGradient id={id}>
          {RESISTANCE_COLORS.map((color, i) => (
            <stop key={color} offset={i / (RESISTANCE_COLORS.length - 1)} stopColor={color} />
          ))}
        </linearGradient>
      </defs>
      <rect width={width} height={8} rx={2} fill={`url(#${id})`} />
      {MIC_TICKS.map((mic) => (
        <text
          key={mic}
          x={micPosition(mic) * width}
          y={22}
          textAnchor="middle"
          className="fill-panel-muted font-mono text-[10px]"
        >
          {mic < 1 ? String(mic) : formatInteger(mic)}
        </text>
      ))}
      <text x={width + 6} y={22} className="fill-panel-muted text-[10px]">
        µg/mL
      </text>
    </svg>
  );
}

function Legend({ revealed }: { revealed: boolean }) {
  return (
    <div className="grid gap-1.5 text-[13px] text-panel-muted">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
        <span className="inline-flex items-center gap-2">
          色は耐性（MIC）
          <MicScale />
        </span>
        <span className="inline-flex items-center gap-2">
          <svg width={LEGEND_CHIP.width} height={LEGEND_CHIP.height} aria-hidden="true">
            <ChipGlyph g={LEGEND_GENOTYPE} chip={LEGEND_CHIP} />
          </svg>
          四角は左から {MUTATIONS.join("・")}。塗った四角は、その変異があること
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
        <span>左の数字は変異の数。下の段から上の段へ、変異が 1 つずつ増える</span>
        <span className="inline-flex items-center gap-1.5">
          <svg width={14} height={14} aria-hidden="true">
            <circle cx={7} cy={7} r={5} fill="#ffffff" strokeWidth={2} className="stroke-panel" />
          </svg>
          のぼる点
        </span>
        <span>線の太さは、その一歩を通った回数</span>
        {revealed && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <svg width={26} height={8} aria-hidden="true">
                <line
                  x1={0}
                  y1={4}
                  x2={26}
                  y2={4}
                  strokeWidth={1.5}
                  className="stroke-panel-muted"
                />
              </svg>
              MIC が上がる一歩
            </span>
            <span className="inline-flex items-center gap-1.5">
              <svg width={26} height={8} aria-hidden="true">
                <line
                  x1={0}
                  y1={4}
                  x2={26}
                  y2={4}
                  strokeDasharray="3 4"
                  className="stroke-panel-muted"
                />
              </svg>
              MIC が上がらない一歩（通れない）
            </span>
          </>
        )}
      </div>
    </div>
  );
}

/** 第4章の、のぼる図と操作と予想の札。children には、予想の札の横に並べる札を渡す */
export function PathsLab({ children }: { children?: ReactNode }) {
  const [run, setRun] = useState(() => new PathsRun(INITIAL_SEED));
  const snapshot = useSyncExternalStore(run.subscribe, run.getSnapshot, run.getSnapshot);
  const reducedMotion = usePrefersReducedMotion();
  const [choice, setChoice] = useState<Motion | null>(null);
  const [prediction, setPrediction] = useState<PathsPrediction | null>(null);

  const motion = choice ?? (reducedMotion ? "stop" : "auto");
  const climbing = isClimbing(snapshot.current);
  const revealed = prediction !== null;

  useEffect(() => {
    if (motion === "stop") return;
    if (climbing) {
      const timer = window.setTimeout(() => run.step(), STEP_MS);
      return () => window.clearTimeout(timer);
    }
    if (motion === "auto") {
      const timer = window.setTimeout(() => run.begin(), snapshot.current ? REST_MS : STEP_MS);
      return () => window.clearTimeout(timer);
    }
  }, [motion, climbing, run, snapshot]);

  const current = snapshot.current;
  const taken = current ? current.genotypes.slice(0, current.steps + 1) : [0];
  const ranked = rankedPaths(snapshot);

  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setChoice(motion === "auto" ? "stop" : "auto")}
          className="min-w-[7.5em] rounded-md border border-accent bg-accent px-3 py-1.5 text-sm font-bold text-accent-ink"
        >
          {motion === "auto" ? "一時停止" : "再生"}
        </button>
        <button
          type="button"
          onClick={() => {
            setChoice("once");
            run.begin();
          }}
          className={button}
        >
          1 回のぼる
        </button>
        <button
          type="button"
          onClick={() => {
            setChoice("stop");
            run.climbMany(BATCH);
          }}
          className={button}
        >
          {BATCH} 回のぼる
        </button>
        <button
          type="button"
          onClick={() => {
            setRun(new PathsRun(run.seed + 1));
            setChoice("auto");
          }}
          className={button}
        >
          はじめから
        </button>
      </div>

      <section
        aria-label="変異の組み合わせをのぼるシミュレーション"
        className="grid min-w-0 gap-3.5 rounded-xl border border-panel-edge bg-panel p-4 text-panel-ink"
      >
        <Legend revealed={revealed} />
        <LandscapeDiagram
          snapshot={snapshot}
          revealed={revealed}
          reducedMotion={reducedMotion}
          stepMs={STEP_MS}
        />

        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
          <Readout label="のぼった回数" value={formatInteger(snapshot.climbs)} unit="回" />
          {revealed && (
            <>
              <Readout
                label={`${ORDER_COUNT} 本のうち、通れる道`}
                value={String(OPEN_COUNT)}
                unit="本"
              />
              <Readout label="のぼった道の種類" value={String(snapshot.paths.size)} unit="本" />
            </>
          )}
        </div>
        <div className="grid gap-1 text-sm">
          <p>
            <span className="text-panel-muted">この試行の道: </span>
            <span className="font-mono">
              {taken.length > 1 ? orderLabel(taken) : genotypeLabel(0)}
              {climbing ? " → …" : ""}
            </span>
          </p>
          <p className="min-h-[1.75em]" aria-live="polite">
            {statusText(snapshot)}
          </p>
        </div>

        {snapshot.climbs > 0 && (
          <div className="grid gap-1.5">
            <p className="text-[13px] text-panel-muted">
              よく通った道（上位 {TOP_PATHS} 本）
              {revealed ? "。計算は、のぼり方のモデルから求めた確率" : ""}
            </p>
            <ol className="grid gap-1.5">
              {ranked.slice(0, TOP_PATHS).map((p, i) => (
                <li
                  key={p.genotypes.join()}
                  className="grid grid-cols-[1.25em_1fr] gap-x-2 rounded-lg border border-panel-grid px-2.5 py-1.5"
                >
                  <span className="font-mono text-panel-muted">{i + 1}</span>
                  <span className="grid gap-0.5">
                    <span className="font-mono text-[13px]">{orderLabel(p.genotypes)}</span>
                    <span className="text-xs text-panel-muted">
                      {formatInteger(p.count)} 回（{formatShare(p.share)}）
                      {revealed ? `・計算 ${formatShare(p.probability)}` : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}

        <details className="text-[13px] text-panel-muted">
          <summary className="cursor-pointer">数値を表で見る</summary>
          <div className="mt-2 grid gap-4">
            <div className="max-h-64 overflow-auto">
              <table className="border-collapse font-mono text-xs tabular-nums">
                <caption className="pb-1 text-left font-body">32 通りの型</caption>
                <thead>
                  <tr>
                    {["変異の数", "型", "MIC（µg/mL）", "点が来た回数"].map((h) => (
                      <th key={h} className={head}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {TIERS.flatMap((tier, k) =>
                    tier.map((g) => (
                      <tr key={g}>
                        <td className={cell}>{k}</td>
                        <td className={`${cell} text-left`}>{genotypeLabel(g)}</td>
                        <td className={cell}>{formatMic(micOf(g))}</td>
                        <td className={cell}>{formatInteger(snapshot.visits[g] ?? 0)}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
            {revealed && (
              <div className="max-h-64 overflow-auto">
                <table className="border-collapse font-mono text-xs tabular-nums">
                  <caption className="pb-1 text-left font-body">通れる {OPEN_COUNT} 本の道</caption>
                  <thead>
                    <tr>
                      {["変異が入る順番", "計算の確率", "のぼった回数"].map((h) => (
                        <th key={h} className={head}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...ranked]
                      .sort((a, b) => b.probability - a.probability)
                      .map((p) => (
                        <tr key={p.genotypes.join()}>
                          <td className={`${cell} text-left`}>{orderLabel(p.genotypes)}</td>
                          <td className={cell}>{formatShare(p.probability)}</td>
                          <td className={cell}>{formatInteger(p.count)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </details>
      </section>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-4">
        <Prediction<PathsPrediction>
          question={`${ORDER_COUNT} 本の道のうち、どの一歩でも耐性（MIC）が上がる道は。`}
          choices={[
            { value: "100", label: "100 本くらい" },
            { value: "60", label: "60 本くらい" },
            { value: "20", label: "20 本くらい" },
          ]}
          selected={prediction}
          onSelect={setPrediction}
          hint="予想を選ぶと、MIC が上がる一歩と上がらない一歩が、図で見分けられるようになる。"
          result={predictionResult(prediction)}
        />
        {children}
      </div>
    </>
  );
}
