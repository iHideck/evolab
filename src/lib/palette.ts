/** 耐性の段（0〜4）の色。暗い観察装置の上で、色覚の違いでも段が見分けられることを確かめた並び */
export const RESISTANCE_COLORS = ["#7f542c", "#a76828", "#ce7e20", "#ef9d32", "#fbc77c"] as const;

/** 皿の帯（抗生物質の濃さの段 0〜4）の地の色。濃い帯ほど明るい */
export const PLATE_COLORS = ["#0c1014", "#11161d", "#161d27", "#1d2432", "#232b3d"] as const;

/** 「見たまま」で細菌を描く色。実験の動画と同じく白 */
export const RAW_BACTERIA_COLOR = "#e3e8ec";

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

/** 色の上に置く文字の色。白と黒のうち、背景との差が大きい方 */
export function inkOn(hex: string): "#0b0b0b" | "#ffffff" {
  return luminance(hex) > 0.179 ? "#0b0b0b" : "#ffffff";
}
