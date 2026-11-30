import { GENOTYPE_LABELS } from "@/app/fly-dominance/fly-view";
import { DEAD_FLY_COLOR, GENOTYPE_COLORS } from "@/app/fly-dominance/vial-scene";
import { FLY_GENOTYPES } from "@/sim/fly-modifier";
import { COMPENSATION_COLOR } from "./colors";
import { flyCounts } from "./modifier-view";

const SHOWN = 100;
const COLUMNS = 10;
const CELL = 22;
const WING = "rgba(215,228,240,0.45)";

function Fly({ x, y, rCount, hasM }: { x: number; y: number; rCount: number; hasM: boolean }) {
  const color = GENOTYPE_COLORS[rCount] ?? DEAD_FLY_COLOR;
  return (
    <g transform={`translate(${x} ${y})`}>
      {hasM && <circle r={10.2} fill="none" stroke={COMPENSATION_COLOR} strokeWidth={1.6} />}
      <ellipse cx={-2} cy={-3.4} rx={5} ry={2.4} transform="rotate(-28)" fill={WING} />
      <ellipse cx={-2} cy={3.4} rx={5} ry={2.4} transform="rotate(28)" fill={WING} />
      <ellipse cx={-1} cy={0} rx={5.6} ry={3} fill={color} />
      <circle cx={5} cy={0} r={2.6} fill={color} />
    </g>
  );
}

/**
 * 生まれたハエから 100 匹を、遺伝子型の割合どおりに並べた絵。
 * shares は、FLY_GENOTYPES の並びの割合
 */
export function FlySample({ shares }: { shares: readonly number[] }) {
  const counts = flyCounts(shares, SHOWN);
  const flies = FLY_GENOTYPES.flatMap((genotype, k) =>
    Array.from({ length: counts[k] ?? 0 }, () => genotype),
  );
  const countOf = (match: (g: (typeof FLY_GENOTYPES)[number]) => boolean) =>
    FLY_GENOTYPES.reduce((sum, g, k) => (match(g) ? sum + (counts[k] ?? 0) : sum), 0);
  const byGenotype = [2, 1, 0]
    .map((rCount) => `${GENOTYPE_LABELS[rCount]} ${countOf((g) => g.rCount === rCount)} 匹`)
    .join("・");
  const summary = `${byGenotype}（M を持つのは ${countOf((g) => g.hasM)} 匹）`;
  const rows = Math.ceil(SHOWN / COLUMNS);
  return (
    <figure className="grid justify-items-center gap-2">
      <svg
        role="img"
        aria-label={`生まれたハエ 100 匹のうち、${summary}`}
        viewBox={`0 0 ${COLUMNS * CELL} ${rows * CELL}`}
        className="block w-full max-w-[260px]"
      >
        {flies.map((genotype, i) => (
          <Fly
            key={i}
            x={(i % COLUMNS) * CELL + CELL / 2}
            y={Math.floor(i / COLUMNS) * CELL + CELL / 2}
            rCount={genotype.rCount}
            hasM={genotype.hasM}
          />
        ))}
      </svg>
      <figcaption className="text-center text-xs text-panel-muted">{summary}</figcaption>
    </figure>
  );
}
