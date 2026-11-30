import type { Genotype } from "@/sim/paths";
import { MUTATIONS } from "@/sim/tem-landscape";

export type Point = { x: number; y: number };

/** 1 つの型を表す、5 つの四角の並び */
export type Chip = { width: number; height: number; square: number; gap: number; pad: number };

export type Layout = {
  width: number;
  height: number;
  chip: Chip;
  /** 型ごとの、四角の並びの中心 */
  positions: readonly Point[];
  /** 段（変異の数）ごとの、行の高さ */
  rowY: readonly number[];
};

const LOCI = MUTATIONS.length;
/** 左の、変異の数（0〜5）の欄の幅 */
const LABEL_GUTTER = 22;
const RIGHT_PAD = 4;
const TOP_PAD = 30;
const BOTTOM_PAD = 26;
const MAX_CHIP_WIDTH = 54;

/** 隣の型との間隔に収まる、いちばん大きな四角の並び。四角は 5〜8px */
function chipFor(spacing: number): Chip {
  const square = Math.max(5, Math.min(8, Math.floor((spacing - 8) / 6)));
  const gap = square === 8 ? 2 : 1.5;
  const pad = square === 8 ? 3 : 2;
  return { square, gap, pad, width: 5 * square + 4 * gap + 2 * pad, height: square + 2 * pad };
}

export function mutationsOf(g: Genotype): number[] {
  return MUTATIONS.flatMap((_, i) => (g & (1 << i) ? [i] : []));
}

function compareMutations(a: Genotype, b: Genotype): number {
  const x = mutationsOf(a);
  const y = mutationsOf(b);
  const i = x.findIndex((m, j) => m !== y[j]);
  return i < 0 ? 0 : (x[i] ?? 0) - (y[i] ?? 0);
}

/** 段（変異の数）ごとの型。段の中は、変異の番号の辞書順にして、線の交わりを減らす */
export const TIERS: readonly (readonly Genotype[])[] = Array.from({ length: LOCI + 1 }, (_, k) =>
  Array.from({ length: 2 ** LOCI }, (_, g) => g)
    .filter((g) => mutationsOf(g).length === k)
    .sort(compareMutations),
);

export const EDGES: readonly { from: Genotype; to: Genotype }[] = Array.from(
  { length: 2 ** LOCI },
  (_, from) =>
    MUTATIONS.flatMap((_, i) => (from & (1 << i) ? [] : [{ from, to: from | (1 << i) }])),
).flat();

/**
 * 変異の数の段を下から上へ積み、段の中の型を横に等間隔で並べる。
 * 狭い画面では、10 個ある段を上下 2 列に互い違いにして、四角の並びが重ならないようにする。
 */
export function layoutLandscape(width: number): Layout {
  const plot = width - LABEL_GUTTER - RIGHT_PAD;
  const chip = chipFor((plot - MAX_CHIP_WIDTH) / 5);
  const span = plot - chip.width;
  const stagger = span / 10 < chip.width + 4;
  const rowGap = stagger ? 88 : 78;
  const rowY = TIERS.map((_, k) => TOP_PAD + (LOCI - k) * rowGap);
  const positions = Array.from({ length: 2 ** LOCI }, (_, g) => {
    const k = mutationsOf(g).length;
    const tier = TIERS[k] ?? [];
    const i = tier.indexOf(g);
    const shift = stagger && tier.length > 5 ? (i % 2 ? 1 : -1) * (chip.height / 2 + 4) : 0;
    return {
      x: LABEL_GUTTER + chip.width / 2 + ((i + 0.5) * span) / tier.length,
      y: (rowY[k] ?? 0) + shift,
    };
  });
  return { width, height: TOP_PAD + LOCI * rowGap + BOTTOM_PAD, chip, positions, rowY };
}
