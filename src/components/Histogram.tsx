"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export type HistogramBin = {
  /** 横軸の目盛りの文字 */
  tick: string;
  /** ツールチップの見出し */
  name: string;
};

export type HistogramOverlay = {
  name: string;
  values: readonly number[];
  color: string;
  marker: "circle" | "square";
};

const PAD = { left: 44, right: 8, top: 26, bottom: 24 };
const HEIGHT = 230;
const MAX_BAR_WIDTH = 24;
const CORNER = 4;

function niceStep(max: number): number {
  return [1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => s * 4 >= max) ?? 1000;
}

function barPath(x: number, width: number, base: number, top: number): string {
  const r = Math.min(CORNER, width / 2, base - top);
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + width - r}Q${x + width},${top} ${x + width},${top + r}V${base}Z`;
}

function formatOverlay(value: number): string {
  return value < 0.05 ? "0" : value.toFixed(1);
}

/**
 * 区切りごとの数を柱で描き、予想などを印と線で重ねるグラフ。
 * 区切りの上にポインタを置くか、矢印キーで動かすと、その区切りの値がツールチップに出る。
 */
export function Histogram({
  ariaLabel,
  bins,
  bars,
  barName,
  barColor,
  overlays = [],
  yMax,
  unit,
  emptyText,
}: {
  ariaLabel: string;
  bins: readonly HistogramBin[];
  /** 区切りごとの柱の高さ。まだ無ければ null */
  bars: readonly number[] | null;
  barName: string;
  barColor: string;
  overlays?: readonly HistogramOverlay[];
  /** 縦軸の上端の目安。柱や印が出入りしても目盛りが動かないように、外から渡す */
  yMax: number;
  unit: string;
  /** 柱がまだ無いときに、描く場所に出す文 */
  emptyText: string;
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

  const n = bins.length;
  const band = (width - PAD.left - PAD.right) / n;
  const barWidth = Math.min(MAX_BAR_WIDTH, band * 0.62);
  const top = Math.max(yMax, ...(bars ?? []));
  const step = niceStep(top);
  const yTop = Math.ceil(top / step) * step;
  const yTicks = Array.from({ length: yTop / step + 1 }, (_, i) => i * step);
  const base = HEIGHT - PAD.bottom;
  const cx = (i: number) => PAD.left + band * (i + 0.5);
  const Y = (v: number) => base - (v / yTop) * (base - PAD.top);
  const tickSize = band < 30 ? "text-[10px]" : "text-[11px]";

  const labels = overlays.map((overlay) => {
    const peak = overlay.values.reduce(
      (best, v, i) => (v > (overlay.values[best] ?? 0) ? i : best),
      0,
    );
    const x = cx(peak);
    const anchor: "start" | "middle" | "end" =
      peak === 0 ? "start" : peak === n - 1 ? "end" : "middle";
    return {
      text: overlay.name,
      x: anchor === "start" ? x - 6 : anchor === "end" ? x + 6 : x,
      y: Y(Math.max(overlay.values[peak] ?? 0, bars?.[peak] ?? 0)) - 10,
      anchor,
    };
  });
  labels.forEach((label, k) => {
    const earlier = labels.slice(0, k).find((other) => Math.abs(other.x - label.x) < 90);
    if (earlier && Math.abs(earlier.y - label.y) < 14) label.y = earlier.y - 14;
  });

  const hoverIndex = hover === null ? null : Math.min(hover, n - 1);
  const hoverX = hoverIndex === null ? null : cx(hoverIndex);

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientX - rect.left - PAD.left) / band);
    setHover(i >= 0 && i < n ? i : null);
  }

  function onKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const from = hoverIndex ?? (e.key === "ArrowRight" ? -1 : n);
    setHover(Math.min(n - 1, Math.max(0, from + (e.key === "ArrowRight" ? 1 : -1))));
  }

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-panel-muted">
        <span>
          <i
            className="mr-1.5 inline-block size-3 rounded-[3px] align-[-1px]"
            style={{ background: barColor }}
          />
          {barName}
        </span>
        {overlays.map((overlay) => (
          <span key={overlay.name} className="inline-flex items-center">
            <svg width="22" height="12" aria-hidden="true" className="mr-1.5">
              <line x1="1" x2="21" y1="6" y2="6" stroke={overlay.color} strokeWidth="2" />
              {overlay.marker === "circle" ? (
                <circle cx="11" cy="6" r="4" fill={overlay.color} />
              ) : (
                <rect x="7" y="2" width="8" height="8" fill={overlay.color} />
              )}
            </svg>
            {overlay.name}
          </span>
        ))}
      </div>
      <div ref={wrapRef} className="relative min-w-0">
        <svg
          role="img"
          aria-label={ariaLabel}
          tabIndex={0}
          width={width}
          height={HEIGHT}
          viewBox={`0 0 ${width} ${HEIGHT}`}
          className="block w-full touch-pan-y overflow-visible rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          onPointerMove={onPointerMove}
          onPointerLeave={() => setHover(null)}
          onBlur={() => setHover(null)}
          onKeyDown={onKeyDown}
        >
          {hoverIndex !== null && (
            <rect
              x={PAD.left + band * hoverIndex}
              y={PAD.top}
              width={band}
              height={base - PAD.top}
              className="fill-panel-grid"
            />
          )}
          {yTicks.map((t, i) => (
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
                {t}
                {i === yTicks.length - 1 ? ` ${unit}` : ""}
              </text>
            </g>
          ))}
          {bins.map((bin, i) => (
            <text
              key={bin.tick}
              x={cx(i)}
              y={HEIGHT - 6}
              textAnchor="middle"
              className={`fill-panel-muted font-mono ${tickSize}`}
            >
              {bin.tick}
            </text>
          ))}
          {bars?.map((value, i) =>
            value > 0 ? (
              <path
                key={i}
                d={barPath(cx(i) - barWidth / 2, barWidth, base, Y(value))}
                fill={barColor}
              />
            ) : null,
          )}
          {bars === null && (
            <text
              x={PAD.left + (width - PAD.left - PAD.right) / 2}
              y={PAD.top + (base - PAD.top) / 2}
              textAnchor="middle"
              className="fill-panel-muted text-[13px]"
            >
              {emptyText}
            </text>
          )}
          {overlays.map((overlay) => (
            <g key={overlay.name}>
              <path
                d={overlay.values.map((v, i) => `${i ? "L" : "M"}${cx(i)},${Y(v)}`).join("")}
                fill="none"
                stroke={overlay.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {overlay.values.map((v, i) =>
                overlay.marker === "circle" ? (
                  <circle
                    key={i}
                    cx={cx(i)}
                    cy={Y(v)}
                    r={4}
                    fill={overlay.color}
                    strokeWidth={2}
                    className="stroke-panel"
                  />
                ) : (
                  <rect
                    key={i}
                    x={cx(i) - 4}
                    y={Y(v) - 4}
                    width={8}
                    height={8}
                    fill={overlay.color}
                    strokeWidth={2}
                    className="stroke-panel"
                  />
                ),
              )}
            </g>
          ))}
          {labels.map((label) => (
            <text
              key={label.text}
              x={label.x}
              y={label.y}
              textAnchor={label.anchor}
              strokeWidth={3}
              paintOrder="stroke"
              className="fill-panel-ink stroke-panel text-[11px]"
            >
              {label.text}
            </text>
          ))}
        </svg>
        {hoverIndex !== null && hoverX !== null && (
          <div
            className="pointer-events-none absolute top-2 z-10 min-w-[170px] rounded-lg border border-panel-tip-edge bg-panel-tip px-2.5 py-2 text-xs text-panel-ink shadow-lg"
            style={hoverX < width / 2 ? { left: hoverX + 14 } : { right: width - hoverX + 14 }}
          >
            <div className="mb-1 text-panel-muted">耐性菌 {bins[hoverIndex]?.name}</div>
            {bars && (
              <div className="grid grid-cols-[14px_1fr_auto] items-center gap-1.5">
                <i className="h-0.5 w-3 rounded-sm" style={{ background: barColor }} />
                <span>{barName}</span>
                <b className="font-mono font-medium">
                  {bars[hoverIndex] ?? 0} {unit}
                </b>
              </div>
            )}
            {overlays.map((overlay) => (
              <div
                key={overlay.name}
                className="grid grid-cols-[14px_1fr_auto] items-center gap-1.5"
              >
                <i className="h-0.5 w-3 rounded-sm" style={{ background: overlay.color }} />
                <span>{overlay.name}</span>
                <b className="font-mono font-medium">
                  {formatOverlay(overlay.values[hoverIndex] ?? 0)} {unit}
                </b>
              </div>
            ))}
            {!bars && overlays.length === 0 && <div>{emptyText}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
