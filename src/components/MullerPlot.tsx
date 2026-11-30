"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { ChartMarker, TooltipContent } from "./Chart";
import { labelWidth, yScale } from "./chart-scale";
import { mullerLayout, type MullerType } from "./muller-layout";

export type MullerPlotType = MullerType & { color: string };

// 余白と横軸の目盛りは Chart と同じにして、上下に並べたグラフの時間軸をそろえる
const PAD = { right: 8, top: 18, bottom: 26 };
/** これより細い帯は描かない。縁の線だけが残って、帯に見えないため */
const MIN_BAND_PX = 0.75;

function niceStep(max: number, width: number): number {
  const target = max / Math.max(3, Math.floor(width / 70));
  return [1, 2, 5, 10, 20, 50, 100].find((s) => s >= target) ?? 200;
}

/** 帯が見える太さの続く区間ごとに、[始め, 終わり] の番号を返す。前後の 1 点を含め、先を細く描く */
function visibleRuns(heights: readonly number[], minHeight: number): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  heights.forEach((h, i) => {
    if (h >= minHeight && start < 0) start = i;
    if (h < minHeight && start >= 0) {
      runs.push([Math.max(0, start - 1), i]);
      start = -1;
    }
  });
  if (start >= 0) runs.push([Math.max(0, start - 1), heights.length - 1]);
  return runs;
}

/**
 * ミュラー図。時刻ごとの型の割合を、子の帯を親の帯の中に入れ子にして描く。縦は全体を 100% とした割合。
 * 十字線は一番近い xs に吸い付き、矢印キーでも動く。値はツールチップに出る。
 */
export function MullerPlot({
  ariaLabel,
  xs,
  xMax,
  xUnit,
  types,
  values,
  markers = [],
  height = 200,
  tooltip,
}: {
  ariaLabel: string;
  xs: readonly number[];
  xMax: number;
  xUnit: string;
  /** 親を子より前に並べる */
  types: readonly MullerPlotType[];
  /** values[時刻][型]。子孫を含まない、その型だけの数か割合 */
  values: readonly (readonly number[])[];
  markers?: readonly ChartMarker[];
  height?: number;
  tooltip: (index: number) => TooltipContent;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(240, entry.contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const bottom = height - PAD.bottom;
  const scale = yScale({ kind: "share" }, PAD.top, bottom);
  const Y = scale.toY;
  const padLeft = Math.max(
    40,
    Math.ceil(Math.max(...scale.ticks.map((t) => labelWidth(t.label)))) + 12,
  );
  const X = (x: number) => padLeft + (x / xMax) * (width - padLeft - PAD.right);
  const step = niceStep(xMax, width);
  const xTicks: number[] = [];
  for (let x = 0; x <= xMax + 1e-9; x += step) xTicks.push(x);

  const minHeight = MIN_BAND_PX / (bottom - PAD.top);
  const bands = mullerLayout(types, values).map((band, i) => {
    const heights = band.upper.map((u, t) => u - (band.lower[t] ?? 0));
    const paths = visibleRuns(heights, minHeight).map(([from, to]) => {
      let d = "";
      for (let t = from; t <= to; t++) {
        d += `${t === from ? "M" : "L"}${X(xs[t] ?? 0).toFixed(1)},${Y(band.upper[t] ?? 0).toFixed(1)}`;
      }
      for (let t = to; t >= from; t--) {
        d += `L${X(xs[t] ?? 0).toFixed(1)},${Y(band.lower[t] ?? 0).toFixed(1)}`;
      }
      return `${d}Z`;
    });
    return { id: band.id, color: types[i]?.color ?? "transparent", paths };
  });

  const hoverIndex = hover === null || xs.length === 0 ? null : Math.min(hover, xs.length - 1);
  const hoverX = hoverIndex === null ? null : X(xs[hoverIndex] ?? 0);
  const tip = hoverIndex === null ? null : tooltip(hoverIndex);

  function nearest(clientX: number, rect: DOMRect): number | null {
    if (xs.length === 0) return null;
    const x = ((clientX - rect.left - padLeft) / (width - padLeft - PAD.right)) * xMax;
    let best = 0;
    let bestDistance = Infinity;
    xs.forEach((v, i) => {
      const d = Math.abs(v - x);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    });
    return best;
  }

  function onKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || xs.length === 0) return;
    e.preventDefault();
    const from = hoverIndex ?? xs.length - 1;
    const delta = e.key === "ArrowRight" ? 1 : -1;
    setHover(Math.min(xs.length - 1, Math.max(0, from + delta)));
  }

  return (
    <div ref={wrapRef} className="relative min-w-0">
      <svg
        role="img"
        aria-label={ariaLabel}
        tabIndex={0}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block w-full touch-pan-y overflow-visible rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        onPointerMove={(e: PointerEvent<SVGSVGElement>) =>
          setHover(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))
        }
        onPointerLeave={() => setHover(null)}
        onBlur={() => setHover(null)}
        onKeyDown={onKeyDown}
      >
        {scale.ticks.map((t, i) => (
          <g key={t.value}>
            <line
              x1={padLeft}
              x2={width - PAD.right}
              y1={Y(t.value)}
              y2={Y(t.value)}
              className={i === 0 ? "stroke-panel-axis" : "stroke-panel-grid"}
            />
            <text
              x={padLeft - 6}
              y={Y(t.value) + 4}
              textAnchor="end"
              className="fill-panel-muted font-mono text-[11px]"
            >
              {t.label}
            </text>
          </g>
        ))}
        {xTicks.map((x, i) => {
          const last = i === xTicks.length - 1;
          return (
            <text
              key={x}
              x={X(x)}
              y={height - 8}
              textAnchor={last ? "end" : "middle"}
              className="fill-panel-muted font-mono text-[11px]"
            >
              {Math.round(x)}
              {last ? ` ${xUnit}` : ""}
            </text>
          );
        })}
        {bands.map((band) =>
          band.paths.map((d, j) => (
            <path
              key={`${band.id}-${j}`}
              d={d}
              fill={band.color}
              strokeWidth={1.5}
              strokeLinejoin="round"
              className="stroke-panel"
            />
          )),
        )}
        {markers.map((m, i) => (
          <g key={`${m.label}-${i}`}>
            <line
              x1={X(m.x)}
              x2={X(m.x)}
              y1={PAD.top - 4}
              y2={bottom}
              className="stroke-panel-axis"
            />
            <text
              x={X(m.x) + 3}
              y={PAD.top - 6 + (i % 2) * 12}
              className="fill-panel-muted font-mono text-[11px]"
            >
              {m.label}
            </text>
          </g>
        ))}
        {hoverX !== null && (
          <line
            x1={hoverX}
            x2={hoverX}
            y1={PAD.top}
            y2={bottom}
            className="stroke-panel-ink opacity-60"
          />
        )}
      </svg>
      {tip && hoverX !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-[150px] rounded-lg border border-panel-tip-edge bg-panel-tip px-2.5 py-2 text-xs text-panel-ink shadow-lg"
          style={hoverX < width / 2 ? { left: hoverX + 12 } : { right: width - hoverX + 12 }}
        >
          <div className="mb-1 text-panel-muted">{tip.head}</div>
          {tip.rows.map((row) => (
            <div key={row.name} className="grid grid-cols-[14px_1fr_auto] items-center gap-1.5">
              <i className="h-0.5 w-3 rounded-sm" style={{ background: row.color }} />
              <span>{row.name}</span>
              <b className="font-mono font-medium">{row.value}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
