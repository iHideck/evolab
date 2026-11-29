"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export type ChartArea = { color: string; ys: readonly number[] };
export type ChartLine = {
  xs: readonly number[];
  ys: readonly number[];
  color: string;
  width?: number;
  endDot?: boolean;
};
export type ChartMarker = { x: number; label: string };
export type ChartLabel = {
  x: number;
  y: number;
  text: string;
  dx?: number;
  dy?: number;
  anchor?: "start" | "end";
  strong?: boolean;
};
export type TooltipContent = {
  head: string;
  rows: readonly { color: string; name: string; value: string }[];
};

const PAD = { left: 40, right: 8, top: 18, bottom: 26 };
const HEIGHT = 220;
const Y_TICKS = [0, 0.25, 0.5, 0.75, 1];

function niceStep(max: number, width: number): number {
  const target = max / Math.max(3, Math.floor(width / 70));
  return [1, 2, 5, 10, 20, 50, 100].find((s) => s >= target) ?? 200;
}

/**
 * 縦軸が 0〜100% のグラフ。積み上げた面・線・縦の目印を描く。
 * 十字線は一番近い xs に吸い付き、矢印キーでも動く。値はツールチップに出る。
 */
export function Chart({
  ariaLabel,
  xs,
  xMax,
  xUnit,
  areas = [],
  lines = [],
  markers = [],
  labels = [],
  tooltip,
}: {
  ariaLabel: string;
  xs: readonly number[];
  xMax: number;
  xUnit: string;
  areas?: readonly ChartArea[];
  lines?: readonly ChartLine[];
  markers?: readonly ChartMarker[];
  labels?: readonly ChartLabel[];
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

  const X = (x: number) => PAD.left + (x / xMax) * (width - PAD.left - PAD.right);
  const Y = (y: number) => HEIGHT - PAD.bottom - y * (HEIGHT - PAD.top - PAD.bottom);
  const step = niceStep(xMax, width);
  const xTicks: number[] = [];
  for (let x = 0; x <= xMax + 1e-9; x += step) xTicks.push(x);

  const stacked: { color: string; d: string }[] = [];
  if (xs.length > 1) {
    const base = new Array<number>(xs.length).fill(0);
    for (const area of areas) {
      let top = "";
      let bottom = "";
      xs.forEach((x, i) => {
        top += `${i ? "L" : "M"}${X(x).toFixed(1)},${Y((base[i] ?? 0) + (area.ys[i] ?? 0)).toFixed(1)}`;
      });
      for (let i = xs.length - 1; i >= 0; i--) {
        bottom += `L${X(xs[i] ?? 0).toFixed(1)},${Y(base[i] ?? 0).toFixed(1)}`;
      }
      stacked.push({ color: area.color, d: `${top}${bottom}Z` });
      xs.forEach((_, i) => {
        base[i] = (base[i] ?? 0) + (area.ys[i] ?? 0);
      });
    }
  }

  const hoverIndex = hover === null || xs.length === 0 ? null : Math.min(hover, xs.length - 1);
  const hoverX = hoverIndex === null ? null : X(xs[hoverIndex] ?? 0);
  const tip = hoverIndex === null ? null : tooltip(hoverIndex);

  function nearest(clientX: number, rect: DOMRect): number | null {
    if (xs.length === 0) return null;
    const x = ((clientX - rect.left - PAD.left) / (width - PAD.left - PAD.right)) * xMax;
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
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        className="block w-full touch-pan-y overflow-visible rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        onPointerMove={(e: PointerEvent<SVGSVGElement>) =>
          setHover(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))
        }
        onPointerLeave={() => setHover(null)}
        onBlur={() => setHover(null)}
        onKeyDown={onKeyDown}
      >
        {Y_TICKS.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={width - PAD.right}
              y1={Y(t)}
              y2={Y(t)}
              className={t === 0 ? "stroke-panel-axis" : "stroke-panel-grid"}
            />
            <text
              x={PAD.left - 6}
              y={Y(t) + 4}
              textAnchor="end"
              className="fill-panel-muted font-mono text-[11px]"
            >
              {Math.round(t * 100)}%
            </text>
          </g>
        ))}
        {xTicks.map((x, i) => {
          const last = i === xTicks.length - 1;
          return (
            <text
              key={x}
              x={X(x)}
              y={HEIGHT - 8}
              textAnchor={last ? "end" : "middle"}
              className="fill-panel-muted font-mono text-[11px]"
            >
              {Math.round(x)}
              {last ? ` ${xUnit}` : ""}
            </text>
          );
        })}
        {stacked.map((area, i) => (
          <path
            key={i}
            d={area.d}
            fill={area.color}
            strokeWidth={1.5}
            strokeLinejoin="round"
            className="stroke-panel"
          />
        ))}
        {markers.map((m, i) => (
          <g key={`${m.label}-${i}`}>
            <line
              x1={X(m.x)}
              x2={X(m.x)}
              y1={PAD.top - 4}
              y2={HEIGHT - PAD.bottom}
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
        {lines.map((line, i) => {
          const d = line.ys
            .map((y, j) => `${j ? "L" : "M"}${X(line.xs[j] ?? 0).toFixed(1)},${Y(y).toFixed(1)}`)
            .join("");
          const last = line.ys.length - 1;
          return (
            <g key={i}>
              <path
                d={d}
                fill="none"
                stroke={line.color}
                strokeWidth={line.width ?? 2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {line.endDot && last >= 0 && (
                <circle
                  cx={X(line.xs[last] ?? 0)}
                  cy={Y(line.ys[last] ?? 0)}
                  r={4}
                  fill={line.color}
                  strokeWidth={2}
                  className="stroke-panel"
                />
              )}
            </g>
          );
        })}
        {labels.map((label, i) => (
          <text
            key={i}
            x={X(label.x) + (label.dx ?? 0)}
            y={Y(label.y) + (label.dy ?? 0)}
            textAnchor={label.anchor ?? "start"}
            strokeWidth={3}
            paintOrder="stroke"
            className={`stroke-panel text-[11px] ${label.strong ? "fill-panel-ink" : "fill-panel-muted"}`}
          >
            {label.text}
          </text>
        ))}
        {hoverX !== null && (
          <line
            x1={hoverX}
            x2={hoverX}
            y1={PAD.top}
            y2={HEIGHT - PAD.bottom}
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
