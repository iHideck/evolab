/** 縦軸。share は 0〜100% の割合。log は min から max までを 10 倍ずつ同じ幅で描く */
export type ChartYAxis =
  { kind: "share" } | { kind: "log"; min: number; max: number; format: (value: number) => string };

export type YTick = { value: number; label: string };

export type YScale = {
  toY: (value: number) => number;
  ticks: readonly YTick[];
};

const SHARE_TICKS = [0, 0.25, 0.5, 0.75, 1];
/** 目盛りの文字が縦に重ならない間隔 */
const MIN_TICK_GAP = 28;

/** 縦軸の値を、上の端 top から下の端 bottom までの位置に直す */
export function yScale(axis: ChartYAxis, top: number, bottom: number): YScale {
  const span = bottom - top;
  if (axis.kind === "share") {
    return {
      toY: (v) => bottom - v * span,
      ticks: SHARE_TICKS.map((v) => ({ value: v, label: `${Math.round(v * 100)}%` })),
    };
  }
  const low = Math.log10(axis.min);
  const high = Math.log10(axis.max);
  const decades = Math.round(high - low);
  const every = Math.max(1, Math.ceil(decades / Math.max(1, Math.floor(span / MIN_TICK_GAP))));
  const ticks: YTick[] = [];
  for (let d = 0; d <= decades; d += every) {
    const value = Number(`1e${Math.round(low) + d}`);
    ticks.push({ value, label: axis.format(value) });
  }
  return {
    // 0 や min より小さい値（全滅など）は下の端に、max より大きい値は上の端に描く
    toY: (v) => {
      const clamped = Math.min(high, Math.max(low, v > 0 ? Math.log10(v) : low));
      return bottom - ((clamped - low) / (high - low)) * span;
    },
    ticks,
  };
}

/** 等幅の 11px の字で書いた目盛りの幅のおよそ。全角の字は半角の倍ほどになる */
export function labelWidth(text: string): number {
  let width = 0;
  for (const ch of text) width += (ch.codePointAt(0) ?? 0) > 0xff ? 11 : 6.6;
  return width;
}
