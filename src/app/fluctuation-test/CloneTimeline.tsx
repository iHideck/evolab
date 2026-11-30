"use client";

import { useState } from "react";
import { formatInteger } from "@/lib/format";
import { CULTURE, type FluctuationSnapshot } from "./fluctuation-run";
import { cloneRows, tubeSummary, type CloneRow } from "./fluctuation-view";
import { RESISTANT_COLOR } from "./TubeRack";

const WIDTH = 320;
const PAD = { left: 10, right: 12, top: 8, bottom: 30 };
const ROW = 28;
const BAR = 9;
const TICKS = [0, 6, 12, 18];

function rowText(row: CloneRow, exposure: boolean): string {
  const total = formatInteger(row.mutants * row.size);
  if (exposure) return `さらしたとき → ${total} 個`;
  const who = row.mutants > 1 ? `（${row.mutants} 個）` : "";
  return `${row.doubling} 回目の分裂${who} → ${total} 個`;
}

function rowDetail(row: CloneRow, now: number, exposure: boolean): string {
  if (exposure) return `ファージにさらしたときに、${formatInteger(row.mutants)} 個が耐性になった`;
  const grown = now - row.doubling;
  const head = `${row.doubling} 回目の分裂で ${row.mutants} 個が変異`;
  if (grown === 0) return `${head}したところ`;
  return `${head}し、そのあと ${grown} 回分裂した。1 個あたり 2 を ${grown} 回かけた ${formatInteger(row.size)} 個`;
}

/** 選んだ試験管で、変異がいつ起き、何個に増えたか。帯の長さは、変異のあとに分裂した回数 */
export function CloneTimeline({
  snapshot,
  tube,
  auto,
  onStep,
}: {
  snapshot: FluctuationSnapshot;
  tube: number;
  /** はじめに選ばれた試験管（いま耐性菌がいちばん多い）を見ているか */
  auto: boolean;
  onStep: (delta: number) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const now = snapshot.doubling;
  const count = snapshot.counts?.[tube] ?? null;
  const acquiredAtExposure = snapshot.settings.theory === "acquired" && count !== null && count > 0;
  const rows: CloneRow[] = acquiredAtExposure
    ? [{ doubling: CULTURE.doublings, mutants: count, size: 1 }]
    : cloneRows(snapshot.clones[tube] ?? []);
  const height = PAD.top + Math.max(1, rows.length) * ROW + PAD.bottom;
  const X = (d: number) => PAD.left + (d / CULTURE.doublings) * (WIDTH - PAD.left - PAD.right);
  const axisY = height - PAD.bottom;
  const hovered = hover === null ? null : rows[hover];
  const marker = snapshot.counts === null ? "いま" : "さらした";

  return (
    <div className="grid min-w-0 content-start gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">1 本の中を見る</h3>
        <div className="flex items-center gap-1" role="group" aria-label="試験管を選ぶ">
          <button
            type="button"
            onClick={() => onStep(-1)}
            aria-label="前の試験管"
            className="grid size-11 place-items-center rounded-md border border-panel-axis text-lg hover:border-panel-muted"
          >
            ‹
          </button>
          <span className="min-w-[4.5em] text-center font-mono text-sm" aria-live="polite">
            {tube + 1} 本目
          </span>
          <button
            type="button"
            onClick={() => onStep(1)}
            aria-label="次の試験管"
            className="grid size-11 place-items-center rounded-md border border-panel-axis text-lg hover:border-panel-muted"
          >
            ›
          </button>
        </div>
      </div>
      <p className="text-[13px] text-panel-muted">
        {auto
          ? "いま耐性菌がいちばん多い試験管を見ている。試験管を押すと、ほかの試験管も見られる。"
          : "上の試験管を押すと、見る試験管を選び直せる。"}
      </p>
      <div className="relative">
        <svg
          viewBox={`0 0 ${WIDTH} ${height}`}
          className="block w-full max-w-[480px]"
          role="img"
          aria-label={`${tube + 1} 本目の試験管で、変異が起きた分裂の回と、子孫の数`}
        >
          {TICKS.map((d) => (
            <g key={d}>
              <line
                x1={X(d)}
                x2={X(d)}
                y1={PAD.top}
                y2={axisY}
                className={d === 0 ? "stroke-panel-axis" : "stroke-panel-grid"}
              />
              <text
                x={X(d)}
                y={axisY + 14}
                textAnchor={d === 0 ? "start" : d === CULTURE.doublings ? "end" : "middle"}
                className="fill-panel-muted font-mono text-[11px]"
              >
                {d}
                {d === CULTURE.doublings ? " 回" : ""}
              </text>
            </g>
          ))}
          <line
            x1={PAD.left}
            x2={X(CULTURE.doublings)}
            y1={axisY}
            y2={axisY}
            className="stroke-panel-axis"
          />
          <line
            x1={X(now)}
            x2={X(now)}
            y1={PAD.top - 2}
            y2={axisY}
            className="stroke-panel-ink opacity-60"
          />
          <text
            x={WIDTH - PAD.right}
            y={axisY + 27}
            textAnchor="end"
            className="fill-panel-muted text-[10px]"
          >
            分裂の回（縦線は{marker}）
          </text>
          {rows.length === 0 && (
            <text
              x={PAD.left + 6}
              y={PAD.top + ROW / 2 + 4}
              className="fill-panel-muted text-[12px]"
            >
              {snapshot.settings.theory === "acquired" && count === null
                ? "育つ間には、変異は起きない"
                : count === null
                  ? "変異は、まだ起きていない"
                  : "変異は起きなかった"}
            </text>
          )}
          {rows.map((row, i) => {
            const y = PAD.top + i * ROW;
            const start = X(row.doubling);
            const end = Math.max(start + 4, X(now));
            const leftHalf = start < WIDTH * 0.55;
            return (
              <g
                key={row.doubling}
                tabIndex={0}
                role="img"
                aria-label={rowDetail(row, now, acquiredAtExposure)}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="outline-none focus-visible:[&>rect:first-child]:stroke-accent"
              >
                <rect x={0} y={y} width={WIDTH} height={ROW} fill="transparent" strokeWidth={1} />
                <text
                  x={leftHalf ? start : end}
                  y={y + 11}
                  textAnchor={leftHalf ? "start" : "end"}
                  strokeWidth={3}
                  paintOrder="stroke"
                  className="fill-panel-ink stroke-panel text-[11px]"
                >
                  {rowText(row, acquiredAtExposure)}
                </text>
                <rect
                  x={start}
                  y={y + 15}
                  width={end - start}
                  height={BAR}
                  rx={Math.min(4, (end - start) / 2)}
                  fill={RESISTANT_COLOR}
                />
              </g>
            );
          })}
        </svg>
        {hovered && hover !== null && (
          <div
            className="pointer-events-none absolute z-10 max-w-[260px] rounded-lg border border-panel-tip-edge bg-panel-tip px-2.5 py-2 text-xs text-panel-ink shadow-lg"
            style={{
              left: 8,
              top: `calc(${((PAD.top + (hover + 1) * ROW) / height) * 100}% + 4px)`,
            }}
          >
            {rowDetail(hovered, now, acquiredAtExposure)}
          </div>
        )}
      </div>
      <p className="text-sm">{tubeSummary(snapshot, tube)}</p>
    </div>
  );
}
