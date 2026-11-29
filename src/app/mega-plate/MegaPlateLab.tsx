"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Chart } from "@/components/Chart";
import { Prediction } from "@/components/Prediction";
import { Readout } from "@/components/Readout";
import { SegmentedControl } from "@/components/SegmentedControl";
import { downsample, formatInteger, formatShare } from "@/lib/format";
import { PLATE_COLORS, RAW_BACTERIA_COLOR, RESISTANCE_COLORS, hexToRgb } from "@/lib/palette";
import { usePrefersReducedMotion } from "@/lib/use-reduced-motion";
import { LAYOUTS, MAX_LEVEL, MIC_FOLD, TICKS_PER_DAY, type PlateLayout } from "@/sim/plate";
import { LIMIT_DAYS, PlateRun, type PlateSettings } from "./plate-run";
import {
  BAND_LABELS,
  MIC_LABELS,
  bandRuns,
  predictionResult,
  statusText,
  type PlatePrediction,
} from "./plate-view";

type Speed = "0.5" | "1" | "3";
type MutationChoice = "0.002" | "0.01";
type ColorMode = "resistance" | "raw";

const INITIAL: PlateSettings = { layout: "steps", mutationRate: 0.002, seed: 3 };
/** 開いたときに、皿に色が出ているところから見せる */
const PRE_RUN_DAYS = 4.2;
const LEVELS = [0, 1, 2, 3, 4] as const;

const BAND_RGB = PLATE_COLORS.map(hexToRgb);
const LEVEL_RGB = RESISTANCE_COLORS.map(hexToRgb);
const RAW_RGB = hexToRgb(RAW_BACTERIA_COLOR);

type Buffers = { levels: Int8Array; image: ImageData; offscreen: HTMLCanvasElement };

function drawPlate(
  canvas: HTMLCanvasElement,
  run: PlateRun,
  mode: ColorMode,
  buffers: { current: Buffers | null },
) {
  const cells = run.width * run.height;
  let b = buffers.current;
  if (!b || b.levels.length !== cells) {
    const offscreen = document.createElement("canvas");
    offscreen.width = run.width;
    offscreen.height = run.height;
    const ctx = offscreen.getContext("2d");
    if (!ctx) return;
    b = {
      levels: new Int8Array(cells),
      image: ctx.createImageData(run.width, run.height),
      offscreen,
    };
    buffers.current = b;
  }
  run.readLevels(b.levels);
  const data = b.image.data;
  for (let i = 0; i < cells; i++) {
    const level = b.levels[i] ?? -1;
    const rgb = level < 0 ? BAND_RGB[run.bandAt(i)] : mode === "raw" ? RAW_RGB : LEVEL_RGB[level];
    data[i * 4] = rgb?.[0] ?? 0;
    data[i * 4 + 1] = rgb?.[1] ?? 0;
    data[i * 4 + 2] = rgb?.[2] ?? 0;
    data[i * 4 + 3] = 255;
  }
  b.offscreen.getContext("2d")?.putImageData(b.image, 0, 0);

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(b.offscreen, 0, 0, w, h);
  const layout = LAYOUTS[run.settings.layout];
  ctx.strokeStyle = "rgba(255,255,255,0.07)";
  ctx.lineWidth = 1;
  for (let i = 1; i < layout.length; i++) {
    if (layout[i] === layout[i - 1]) continue;
    const x = Math.round((i / layout.length) * w) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
}

/** 第3章の、皿のシミュレーションと操作と予想の札。children には、予想の札の横に並べる札を渡す */
export function MegaPlateLab({ children }: { children?: ReactNode }) {
  const [run, setRun] = useState(() => new PlateRun(INITIAL, PRE_RUN_DAYS));
  const snapshot = useSyncExternalStore(run.subscribe, run.getSnapshot, run.getSnapshot);
  const reducedMotion = usePrefersReducedMotion();
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const [speed, setSpeed] = useState<Speed>("0.5");
  const [colorMode, setColorMode] = useState<ColorMode>("resistance");
  const [prediction, setPrediction] = useState<PlatePrediction | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const buffers = useRef<Buffers | null>(null);

  const playing = (playChoice ?? !reducedMotion) && !snapshot.finished;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawPlate(canvas, run, colorMode, buffers);
    const observer = new ResizeObserver(() => drawPlate(canvas, run, colorMode, buffers));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [run, colorMode, snapshot]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!playing || !canvas) return;
    let frame = 0;
    let carry = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      carry += Number(speed) * dt * 60;
      const ticks = Math.floor(carry);
      carry -= ticks;
      if (ticks > 0) {
        run.advance(ticks);
        drawPlate(canvas, run, colorMode, buffers);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, run, colorMode]);

  function restart(settings: PlateSettings) {
    setRun(new PlateRun(settings));
    setPlayChoice(true);
  }

  const samples = downsample(snapshot.history, 240);
  const xs = samples.map((s) => s.day);
  const markers = snapshot.arrivalDays.flatMap((day, level) =>
    level > 0 && day !== null ? [{ x: day, label: BAND_LABELS[level] ?? "" }] : [],
  );
  const dailyRows = snapshot.history.filter((_, tick) => tick % TICKS_PER_DAY === 0);
  const layout = LAYOUTS[snapshot.settings.layout];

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
            { value: "3", label: "速い" },
          ]}
        />
        <SegmentedControl<PlateLayout>
          label="皿"
          value={snapshot.settings.layout}
          onChange={(layout) => restart({ ...snapshot.settings, layout })}
          options={[
            { value: "steps", label: "5段" },
            { value: "jump", label: "段なし" },
          ]}
        />
        <SegmentedControl<MutationChoice>
          label="突然変異"
          value={snapshot.settings.mutationRate === 0.01 ? "0.01" : "0.002"}
          onChange={(v) => restart({ ...snapshot.settings, mutationRate: Number(v) })}
          options={[
            { value: "0.002", label: "ふつう" },
            { value: "0.01", label: "多い" },
          ]}
        />
        <SegmentedControl<ColorMode>
          label="色"
          value={colorMode}
          onChange={setColorMode}
          options={[
            { value: "resistance", label: "耐性で色分け" },
            { value: "raw", label: "見たまま" },
          ]}
        />
      </div>

      <section
        aria-label="皿のシミュレーション"
        className="grid min-w-0 gap-3.5 rounded-xl border border-panel-edge bg-panel p-4 text-panel-ink"
      >
        <div>
          <div
            aria-hidden="true"
            className="grid text-center font-mono text-[10px] text-panel-muted sm:text-xs"
            style={{ gridTemplateColumns: `repeat(${layout.length}, minmax(0, 1fr))` }}
          >
            {bandRuns(layout).map((band, i) => (
              <span
                key={i}
                className="overflow-hidden border-l border-panel-grid pb-0.5 whitespace-nowrap first:border-l-0"
                style={{ gridColumn: `span ${band.span}` }}
              >
                {BAND_LABELS[band.level]}
              </span>
            ))}
          </div>
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="抗生物質の帯がある皿で、大腸菌が広がっていく様子"
            className="block aspect-[2/1] w-full max-w-full rounded-md"
            style={{ background: PLATE_COLORS[0] }}
          />
          <p className="mt-1.5 text-[13px] text-panel-muted">
            帯の数字は、もとの大腸菌が育たなくなる濃さ（MIC）の何倍の抗生物質が入っているか。両端に大腸菌を置いて始める。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-panel-muted">
          {colorMode === "raw" ? (
            <span>
              <i
                className="mr-1.5 inline-block size-3 rounded-[3px] align-[-1px]"
                style={{ background: RAW_BACTERIA_COLOR }}
              />
              細菌がいるところ（実験の動画と同じく白で表示）
            </span>
          ) : (
            <>
              <span>耐性（MIC）</span>
              {LEVELS.map((level) => (
                <span key={level}>
                  <i
                    className="mr-1.5 inline-block size-3 rounded-[3px] align-[-1px]"
                    style={{ background: RESISTANCE_COLORS[level] }}
                  />
                  {MIC_LABELS[level]}
                </span>
              ))}
            </>
          )}
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
          <Readout label="経過" value={snapshot.day.toFixed(1)} unit="日" />
          <Readout
            label="いちばん強い耐性（MIC）"
            value={formatInteger(MIC_FOLD[snapshot.maxLevel] ?? 1)}
            unit="倍"
          />
          <Readout
            label="耐性の突然変異"
            value={formatInteger(snapshot.resistanceMutations)}
            unit="回"
          />
          <Readout
            label="皿に広がった割合"
            value={String(Math.round(snapshot.coverage * 100))}
            unit="%"
          />
        </div>
        <p className="min-h-[1.75em] text-sm" aria-live="polite">
          {statusText(snapshot)}
        </p>

        <div>
          <p className="mb-1 text-[13px] text-panel-muted">
            皿に占める割合（耐性の段ごと）。縦の線は、先頭が各帯に入った日
          </p>
          <Chart
            ariaLabel="耐性の段ごとの、皿に占める割合の推移"
            xs={xs}
            xMax={Math.max(LIMIT_DAYS, xs.at(-1) ?? 0)}
            xUnit="日"
            areas={LEVELS.map((level) => ({
              color: RESISTANCE_COLORS[level],
              ys: samples.map((s) => s.shares[level] ?? 0),
            }))}
            markers={markers}
            tooltip={(i) => {
              const sample = samples[i];
              return {
                head: `${(sample?.day ?? 0).toFixed(1)} 日目`,
                rows: [...LEVELS].reverse().map((level) => ({
                  color: RESISTANCE_COLORS[level],
                  name: MIC_LABELS[level] ?? "",
                  value: formatShare(sample?.shares[level] ?? 0),
                })),
              };
            }}
          />
        </div>

        <details className="text-[13px] text-panel-muted">
          <summary className="cursor-pointer">数値を表で見る</summary>
          <div className="mt-2 max-h-64 overflow-auto">
            <table className="border-collapse font-mono text-xs tabular-nums">
              <thead>
                <tr>
                  {["日", ...MIC_LABELS].map((h) => (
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
                {dailyRows.map((row, day) => (
                  <tr key={day}>
                    <td className="border-b border-panel-grid px-2.5 py-1 text-right">{day}</td>
                    {LEVELS.map((level) => (
                      <td key={level} className="border-b border-panel-grid px-2.5 py-1 text-right">
                        {formatShare(row.shares[level] ?? 0)}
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
        <Prediction<PlatePrediction>
          question={`途中の段をなくし、0 倍のすぐ隣を ${BAND_LABELS[MAX_LEVEL]} にしたら、大腸菌はどうなるか。`}
          choices={[
            { value: "faster", label: "もっと早く届く" },
            { value: "same", label: "同じくらいで届く" },
            { value: "never", label: "届かない" },
          ]}
          selected={prediction}
          onSelect={setPrediction}
          hint={
            prediction
              ? "予想を記録した。上の「皿」を「段なし」にすると、はじめから再生する。"
              : "予想を選んでから、上の「皿」を「段なし」にして再生する。"
          }
          result={predictionResult(prediction, snapshot)}
        />
        {children}
      </div>
    </>
  );
}
