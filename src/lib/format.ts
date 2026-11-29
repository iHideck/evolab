const integer = new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 0 });

export function formatInteger(n: number): string {
  return integer.format(n);
}

/** 割合を % で書く。10% 未満は小数 1 桁まで */
export function formatShare(share: number): string {
  const pct = share * 100;
  if (pct > 0 && pct < 10) return `${pct.toFixed(1)}%`;
  return `${Math.round(pct)}%`;
}

/** 並びを max 個以下に間引く。最後の 1 つは必ず残す */
export function downsample<T>(items: readonly T[], max: number): T[] {
  if (items.length <= max) return [...items];
  const step = Math.ceil(items.length / max);
  return items.filter((_, i) => i % step === 0 || i === items.length - 1);
}
