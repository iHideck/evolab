"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { inkOn } from "@/lib/palette";
import type { Genotype } from "@/sim/paths";
import { MUTATIONS } from "@/sim/tem-landscape";
import { EDGES, TIERS, layoutLandscape, mutationsOf, type Chip } from "./landscape-layout";
import { stepIndex, type PathsSnapshot } from "./paths-run";
import {
  TOP,
  formatMic,
  genotypeTip,
  micColor,
  micOf,
  rises,
  stepTip,
  type Tip,
} from "./paths-view";

type Target = { kind: "genotype"; g: Genotype } | { kind: "step"; from: Genotype; to: Genotype };

/** のぼる点の半径。点は、型の四角の並びのすぐ上に置く */
const WALKER_R = 6;
const STEP_HIT_WIDTH = 14;
const TIP_WIDTH = 230;

/** 型を表す四角の並び。左上を原点に描く。塗った四角は、その変異があること */
export function ChipGlyph({ g, chip }: { g: Genotype; chip: Chip }) {
  const fill = micColor(micOf(g));
  const ink = inkOn(fill);
  const present = new Set(mutationsOf(g));
  return (
    <>
      <rect width={chip.width} height={chip.height} rx={3} fill={fill} />
      {MUTATIONS.map((name, i) => {
        const x = chip.pad + i * (chip.square + chip.gap);
        return present.has(i) ? (
          <rect key={name} x={x} y={chip.pad} width={chip.square} height={chip.square} fill={ink} />
        ) : (
          <rect
            key={name}
            x={x + 0.5}
            y={chip.pad + 0.5}
            width={chip.square - 1}
            height={chip.square - 1}
            fill="none"
            stroke={ink}
            strokeOpacity={0.6}
          />
        );
      })}
    </>
  );
}

function nextTarget(from: Genotype, key: string, xOf: (g: Genotype) => number): Genotype {
  const k = mutationsOf(from).length;
  const tier = TIERS[k] ?? [];
  const i = tier.indexOf(from);
  if (key === "ArrowLeft") return tier[Math.max(0, i - 1)] ?? from;
  if (key === "ArrowRight") return tier[Math.min(tier.length - 1, i + 1)] ?? from;
  const other = TIERS[key === "ArrowUp" ? k + 1 : k - 1];
  if (!other) return from;
  const x = xOf(from);
  return other.reduce((best, g) => (Math.abs(xOf(g) - x) < Math.abs(xOf(best) - x) ? g : best));
}

/**
 * 32 通りの型を、変異の数の段に並べた図。点が 1 歩ずつのぼり、通った回数で線が太くなる。
 * 型と一歩には、ポインターでも矢印キーでも、ツールチップを出す。
 */
export function LandscapeDiagram({
  snapshot,
  revealed,
  reducedMotion,
  stepMs,
}: {
  snapshot: PathsSnapshot;
  /** 予想を選んだあと。MIC が上がる一歩と上がらない一歩を描き分ける */
  revealed: boolean;
  reducedMotion: boolean;
  stepMs: number;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [target, setTarget] = useState<Target | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(280, entry.contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { positions, chip, height, rowY } = layoutLandscape(width);
  const at = (g: Genotype) => positions[g] ?? { x: 0, y: 0 };
  const current = snapshot.current;
  const taken = current ? current.genotypes.slice(0, current.steps + 1) : [0];
  const here = at(taken.at(-1) ?? 0);
  const perClimb = Math.max(1, snapshot.started);
  const tipWidth = Math.min(TIP_WIDTH, width);

  let tip: Tip | null = null;
  let anchor = { x: 0, y: 0 };
  if (target?.kind === "genotype") {
    tip = genotypeTip(target.g, snapshot, revealed);
    anchor = at(target.g);
  } else if (target?.kind === "step") {
    tip = stepTip(target.from, target.to, snapshot, revealed);
    const a = at(target.from);
    const b = at(target.to);
    anchor = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  function onKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const from = target?.kind === "genotype" ? target.g : (taken.at(-1) ?? 0);
    setTarget({ kind: "genotype", g: target ? nextTarget(from, e.key, (g) => at(g).x) : from });
  }

  return (
    <div ref={wrapRef} className="relative min-w-0">
      <svg
        role="img"
        aria-label="5 つの変異の有無で決まる 32 通りの型を、変異の数の段に並べ、変異を 1 つ足す一歩を線で結んだ図。点が下の段から上の段へ 1 歩ずつのぼる"
        tabIndex={0}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block w-full touch-pan-y overflow-visible rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        onPointerLeave={() => setTarget(null)}
        onBlur={() => setTarget(null)}
        onKeyDown={onKeyDown}
      >
        {rowY.map((y, k) => (
          <text
            key={k}
            x={4}
            y={y + 4}
            className="fill-panel-muted font-mono text-[11px]"
            aria-hidden="true"
          >
            {k}
          </text>
        ))}

        {EDGES.map(({ from, to }) => {
          const a = at(from);
          const b = at(to);
          const up = rises(from, to);
          return (
            <line
              key={`base-${from}-${to}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              strokeWidth={revealed && up ? 1.25 : 1}
              strokeDasharray={revealed && !up ? "3 4" : undefined}
              className={revealed && up ? "stroke-panel-muted opacity-50" : "stroke-panel-axis"}
            />
          );
        })}

        {EDGES.map(({ from, to }) => {
          const count = snapshot.steps[stepIndex(from, to)] ?? 0;
          if (count === 0) return null;
          const a = at(from);
          const b = at(to);
          return (
            <line
              key={`used-${from}-${to}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              strokeWidth={1.5 + (10 * count) / perClimb}
              strokeLinecap="round"
              className="stroke-panel-ink opacity-45"
            />
          );
        })}

        {taken.slice(1).map((to, i) => {
          const a = at(taken[i] ?? 0);
          const b = at(to);
          return (
            <line
              key={`now-${to}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              strokeWidth={2.5}
              strokeLinecap="round"
              className="stroke-panel-ink"
            />
          );
        })}

        {target?.kind === "step" && (
          <line
            x1={at(target.from).x}
            y1={at(target.from).y}
            x2={at(target.to).x}
            y2={at(target.to).y}
            strokeWidth={3}
            strokeLinecap="round"
            className="stroke-panel-ink"
          />
        )}

        {EDGES.map(({ from, to }) => {
          const a = at(from);
          const b = at(to);
          return (
            <line
              key={`hit-${from}-${to}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke="transparent"
              strokeWidth={STEP_HIT_WIDTH}
              pointerEvents="stroke"
              onPointerEnter={() => setTarget({ kind: "step", from, to })}
            />
          );
        })}

        {positions.map((p, g) => (
          <g key={g} transform={`translate(${p.x - chip.width / 2}, ${p.y - chip.height / 2})`}>
            <ChipGlyph g={g} chip={chip} />
            <rect
              x={-4}
              y={Math.min(-5, (chip.height - 24) / 2)}
              width={chip.width + 8}
              height={Math.max(24, chip.height + 10)}
              fill="transparent"
              onPointerEnter={() => setTarget({ kind: "genotype", g })}
            />
          </g>
        ))}

        {[0, TOP].map((g) => (
          <text
            key={g}
            x={at(g).x + chip.width / 2 + 8}
            y={at(g).y + 4}
            className="fill-panel-muted text-[11px]"
          >
            MIC {formatMic(micOf(g))}
            {g === TOP ? " µg/mL" : ""}
          </text>
        ))}

        {target?.kind === "genotype" && (
          <rect
            x={at(target.g).x - chip.width / 2 - 3}
            y={at(target.g).y - chip.height / 2 - 3}
            width={chip.width + 6}
            height={chip.height + 6}
            rx={5}
            fill="none"
            strokeWidth={2}
            className="pointer-events-none stroke-panel-ink"
          />
        )}

        <g
          key={snapshot.started}
          className="pointer-events-none"
          style={{
            transform: `translate(${here.x}px, ${here.y - chip.height / 2 - WALKER_R - 2}px)`,
            transition: reducedMotion ? "none" : `transform ${stepMs * 0.7}ms ease-in-out`,
          }}
        >
          <circle r={WALKER_R} fill="#ffffff" strokeWidth={2} className="stroke-panel" />
        </g>
      </svg>

      {tip && (
        <div
          className="pointer-events-none absolute z-10 rounded-lg border border-panel-tip-edge bg-panel-tip px-2.5 py-2 text-xs text-panel-ink shadow-lg"
          style={{
            width: tipWidth,
            left: Math.min(Math.max(0, anchor.x - tipWidth / 2), width - tipWidth),
            ...(anchor.y < height * 0.4
              ? { top: anchor.y + 14 }
              : { bottom: height - anchor.y + 14 }),
          }}
        >
          <div className="mb-1 text-panel-muted">{tip.head}</div>
          {tip.rows.map((row) => (
            <div
              key={row.name}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3"
            >
              <span className="whitespace-nowrap text-panel-muted">{row.name}</span>
              <b className="text-right font-mono font-medium">{row.value}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
