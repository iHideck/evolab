"use client";

import { formatInteger } from "@/lib/format";
import { RESISTANCE_COLORS } from "@/lib/palette";
import { createRandom } from "@/sim/random";
import { CULTURE, type Clone, type FluctuationSnapshot, type TubeCount } from "./fluctuation-run";

/** ファージに弱い菌の濁り。耐性の段のいちばん弱い色 */
export const SENSITIVE_COLOR = RESISTANCE_COLORS[0];
/** 耐性菌の点・集落・柱。耐性の段のいちばん強い色 */
export const RESISTANT_COLOR = RESISTANCE_COLORS[4];
const GLASS_COLOR = "#5d6b78";
/** 皿に描く集落の上限。数そのものは、試験管の下の数字と表で読む */
const MAX_COLONY_DOTS = 30;

const GRID_CLASSES: Record<TubeCount, string> = {
  20: "grid-cols-10 gap-1 sm:grid-cols-20",
  100: "grid-cols-20 gap-0.5 md:grid-cols-25 lg:grid-cols-50",
};

type Dot = { x: number; y: number; r: number };

function cloneRadius(size: number): number {
  return Math.min(5, 0.9 + 0.42 * Math.log2(size));
}

/** 試験管ごとに決まった並びの乱数で点を置く。点が増えても、前からある点は動かない */
function placeClones(clones: readonly Clone[], seed: number): Dot[] {
  const random = createRandom(seed);
  return clones.map((clone) => {
    const r = cloneRadius(clone.size);
    return { x: 6 + r + (12 - 2 * r) * random(), y: 19 + r + (36 - 2 * r) * random(), r };
  });
}

function placeColonies(count: number, seed: number): Dot[] {
  const random = createRandom(seed);
  return Array.from({ length: Math.min(count, MAX_COLONY_DOTS) }, () => {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random());
    return {
      x: 12 + 8.4 * distance * Math.cos(angle),
      y: 76 + 3 * distance * Math.sin(angle),
      r: 0.9,
    };
  });
}

function Tube({
  clones,
  count,
  growth,
  seed,
}: {
  clones: readonly Clone[];
  count: number | null;
  growth: number;
  seed: number;
}) {
  const exposed = count !== null;
  // さらされてから変わる世界では、育つ間の変異が無く、さらしたときに 1 個ずつ耐性になる
  const survivors =
    exposed && clones.length === 0
      ? Array.from({ length: Math.min(count, MAX_COLONY_DOTS) }, () => ({ doubling: 0, size: 1 }))
      : clones;
  return (
    <svg viewBox="0 0 24 84" className="block w-full" aria-hidden="true">
      <path
        d="M6,16V51A6,6 0 0 0 18,51V16Z"
        fill={SENSITIVE_COLOR}
        className="motion-safe:transition-opacity motion-safe:duration-700"
        style={{ opacity: exposed ? 0.06 : 0.12 + 0.7 * growth }}
      />
      {placeClones(survivors, seed).map((dot, i) => (
        <circle key={i} cx={dot.x} cy={dot.y} r={dot.r} fill={RESISTANT_COLOR} />
      ))}
      <path
        d="M5,3V51A7,7 0 0 0 19,51V3M3,3H21"
        fill="none"
        stroke={GLASS_COLOR}
        strokeWidth={1.2}
        strokeLinecap="round"
      />
      <ellipse
        cx={12}
        cy={76}
        rx={10.5}
        ry={4.5}
        fill="none"
        stroke={GLASS_COLOR}
        strokeWidth={1}
      />
      {exposed &&
        placeColonies(count, seed + 1).map((dot, i) => (
          <circle key={i} cx={dot.x} cy={dot.y} r={dot.r} fill={RESISTANT_COLOR} />
        ))}
    </svg>
  );
}

/** 試験管の並び。試験管を押すと選ぶ。さらしたあとは、下の皿に耐性菌の集落と数が出る */
export function TubeRack({
  snapshot,
  selected,
  onSelect,
}: {
  snapshot: FluctuationSnapshot;
  selected: number;
  onSelect: (tube: number) => void;
}) {
  const { tubes, seed } = snapshot.settings;
  const growth = snapshot.doubling / CULTURE.doublings;
  const showCounts = tubes <= 20;
  return (
    <div className={`grid ${GRID_CLASSES[tubes]}`}>
      {snapshot.clones.map((clones, i) => {
        const count = snapshot.counts?.[i] ?? null;
        const label =
          count === null
            ? `${i + 1} 本目。変異 ${clones.length} 回`
            : `${i + 1} 本目。耐性菌 ${formatInteger(count)} 個`;
        return (
          <button
            key={i}
            type="button"
            aria-pressed={i === selected}
            aria-label={label}
            title={label}
            onClick={() => onSelect(i)}
            className="grid min-w-0 justify-items-center rounded-md px-px pt-1 pb-0.5 hover:bg-panel-grid aria-pressed:bg-panel-tip aria-pressed:ring-1 aria-pressed:ring-panel-muted"
          >
            <Tube clones={clones} count={count} growth={growth} seed={seed * 1000 + i * 7} />
            {showCounts && (
              <span className="h-4 font-mono text-[11px] leading-4 text-panel-ink tabular-nums">
                {count === null ? "" : formatInteger(count)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
