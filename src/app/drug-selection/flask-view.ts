import type { ChartLabel, ChartRule } from "@/components/Chart";
import type { ChartYAxis } from "@/components/chart-scale";
import { formatInteger, formatShare } from "@/lib/format";
import { DEFAULT_DRUG_START_HOUR, MAX_LEVEL, MIC_FOLD, type DrugPlan } from "@/sim/flask";
import type { FlaskSnapshot } from "./flask-run";

export const LEVELS = Array.from({ length: MAX_LEVEL + 1 }, (_, level) => level);

const twoDigits = new Intl.NumberFormat("ja-JP", { maximumSignificantDigits: 2 });
const threeDigits = new Intl.NumberFormat("ja-JP", { maximumSignificantDigits: 3 });

/** 倍率を、有効数字 3 けたで書く（6.4、41、262、1,680 など） */
export function formatFold(x: number): string {
  return threeDigits.format(x);
}

/** 菌の数を書く。1 万からは「万」「億」を使い、有効数字 2 けたにする */
export function formatCount(n: number): string {
  if (n < 1e4) return formatInteger(Math.floor(n));
  if (n < 1e8) return `${twoDigits.format(n / 1e4)}万`;
  return `${twoDigits.format(n / 1e8)}億`;
}

/** 菌の数に「個」を付ける。数字のあとは半角のあきを入れ、「万」「億」のあとは詰める */
function cells(n: number): string {
  const text = formatCount(n);
  return /[万億]$/.test(text) ? `${text}個` : `${text} 個`;
}

/** 耐性の段ごとの名前。MIC の倍率 */
export const MIC_LABELS = MIC_FOLD.map((fold, level) =>
  level === 0 ? "もとのまま（1倍）" : `${formatFold(fold)}倍`,
);

const DIGITS = ["1", "10", "100", "1000"];
const KANJI_DIGITS = ["1", "10", "百", "千"];
const UNITS = ["", "万", "億", "兆"];

/**
 * 数の対数の軸の目盛り（10 のべき）。「100万」ではなく「百万」と書き、どの目盛りも 4 字ぶんの幅に収める。
 * 3 つのグラフの左の余白をそろえて、時間軸の位置を合わせるため
 */
export function countAxisLabel(value: number): string {
  const k = Math.round(Math.log10(value));
  if (k < 0) return String(value);
  const unit = UNITS[Math.floor(k / 4)] ?? "";
  return `${(unit ? KANJI_DIGITS : DIGITS)[k % 4]}${unit}`;
}

/** 薬の濃さの軸の目盛り。もとの大腸菌の MIC を 1 とした倍率 */
export function drugAxisLabel(value: number): string {
  return value >= 1e4 ? `${twoDigits.format(value / 1e4)}万` : String(value);
}

export const COUNT_AXIS: Extract<ChartYAxis, { kind: "log" }> = {
  kind: "log",
  min: 1,
  max: 1e10,
  format: countAxisLabel,
};

export const DRUG_AXIS: Extract<ChartYAxis, { kind: "log" }> = {
  kind: "log",
  min: 0.01,
  max: 1e4,
  format: drugAxisLabel,
};

export const MIC_RULES: ChartRule[] = MIC_FOLD.map((fold, level) => ({
  y: fold,
  label: `段${level} の MIC`,
}));

/**
 * Chart は、目印の線の名前を、データの線より先に描く。薬の線が名前に重なっても読めるように、
 * 同じ名前を同じ位置に、線のあとに描く labels でも描く
 */
export function micRuleLabels(xMax: number): ChartLabel[] {
  return MIC_RULES.map((rule) => ({ x: xMax, y: rule.y, dy: -5, anchor: "end", text: rule.label }));
}

/** 図の時間の単位。自動で上げる装置は日、ほかは時間で見る */
export function timeUnit(plan: DrugPlan): { label: string; hoursPer: number } {
  return plan === "auto" ? { label: "日", hoursPer: 24 } : { label: "時間", hoursPer: 1 };
}

export function formatTime(hour: number, plan: DrugPlan): string {
  const unit = timeUnit(plan);
  const value = hour / unit.hoursPer;
  return `${unit.hoursPer === 1 ? Math.round(value) : value.toFixed(1)} ${unit.label}`;
}

export type Rebound = {
  /** 薬を入れたあと、いちばん少なかった数と時刻 */
  lowest: number;
  lowestHour: number;
  /** 薬の前の半分まで戻った時刻。まだなら null */
  recoveredHour: number | null;
};

/** 一定の薬を入れたあとの、減り方と持ち直し方。薬がまだ入っていなければ null */
export function reboundOf(s: FlaskSnapshot): Rebound | null {
  if (s.drugStartHour === null || s.totalAtDrug === null) return null;
  const start = s.drugStartHour;
  let lowest = s.totalAtDrug;
  let lowestHour = start;
  let recoveredHour: number | null = null;
  for (const sample of s.history) {
    if (sample.hour <= start) continue;
    const total = totalOf(sample.counts);
    if (total < lowest) {
      lowest = total;
      lowestHour = sample.hour;
      recoveredHour = null;
    } else if (recoveredHour === null && lowest < s.totalAtDrug / 2 && total >= s.totalAtDrug / 2) {
      recoveredHour = sample.hour;
    }
  }
  return { lowest, lowestHour, recoveredHour };
}

function dominantLevel(counts: readonly number[]): number {
  let top = 0;
  counts.forEach((n, level) => {
    if (n > (counts[top] ?? 0)) top = level;
  });
  return top;
}

export function totalOf(counts: readonly number[]): number {
  return counts.reduce((sum, n) => sum + n, 0);
}

/** 耐性の菌（段 1 以上）の数 */
export function resistantCount(counts: readonly number[]): number {
  return counts.reduce((sum, n, level) => (level > 0 ? sum + n : sum), 0);
}

export function statusText(s: FlaskSnapshot): string {
  const resistant = resistantCount(s.counts);
  if (s.settings.plan === "auto") {
    if (s.drugStartHour === null) return "数が少ないうちは、装置は薬を足さない。";
    return `装置は、菌がよく増えているときだけ、薬を少しずつ足す。いまの濃さは、もとの MIC の ${formatFold(s.drug)} 倍。いちばん多いのは、段${dominantLevel(s.counts)} の菌。`;
  }
  if (s.settings.plan === "none") {
    return `薬は入れない。耐性の菌（段 1 以上）も、偶然生まれて ${cells(resistant)}いる。`;
  }
  const rebound = reboundOf(s);
  if (rebound === null) {
    const left = Math.ceil(DEFAULT_DRUG_START_HOUR - s.hour);
    return `あと ${left} 時間で薬を入れる。入れる前から、耐性の菌（段 1 以上）が ${cells(resistant)}いる。全体は ${cells(s.total)}。`;
  }
  const elapsed = Math.round(rebound.lowestHour - (s.drugStartHour ?? 0));
  if (s.total === 0) {
    const why =
      s.settings.mutation === "off"
        ? "突然変異を止めたので、耐性の菌がいなかった。"
        : s.settings.plan === "strong"
          ? "この濃さでは、段 1 の菌も死ぬ。段 2 の菌は、まだ生まれていなかった。"
          : "耐性の菌が、偶然すべて消えた。";
    return `薬を入れて ${elapsed} 時間で、全滅した。${why}`;
  }
  if (rebound.recoveredHour !== null) {
    return `いちばん少ないときは ${cells(rebound.lowest)}まで減った。そのあと ${cells(s.total)}まで持ち直した。いまいるのは、ほとんどが段${dominantLevel(s.counts)} の菌。`;
  }
  if (rebound.lowestHour < s.hour - 1) {
    return `いちばん少ないときは ${cells(rebound.lowest)}まで減った。いま、耐性の菌が増えている。`;
  }
  return `薬を入れた。耐性の無い菌（段 0）が減っている。いま ${cells(s.total)}。`;
}

export type FlaskPrediction = "induced" | "preexisting";

/** 予想を選んだあと、結果が出るまでに見せる手引き */
export function predictionHint(prediction: FlaskPrediction | null, s: FlaskSnapshot): string {
  if (prediction === null) return "予想を選んでから、「一定・弱い」の薬で、持ち直すまで見る。";
  if (s.settings.plan !== "weak") {
    return "予想を記録した。上の「薬」を「一定・弱い」にすると、はじめから再生する。";
  }
  return "予想を記録した。持ち直すまで見る。";
}

/** 「一定・弱い」の薬で持ち直したら、予想と比べた解説を返す。まだなら null */
export function predictionResult(
  prediction: FlaskPrediction | null,
  s: FlaskSnapshot,
): string | null {
  if (prediction === null || s.settings.plan !== "weak") return null;
  const start = s.drugStartHour;
  const rebound = reboundOf(s);
  if (start === null || rebound === null || rebound.recoveredHour === null) return null;
  const all = s.founders.reduce((sum, f) => sum + f.count, 0);
  const before = s.founders.reduce((sum, f) => (f.bornAt < start ? sum + f.count : sum), 0);
  const biggest = s.founders[0];
  if (!biggest || all === 0) return null;
  const share = before / all;
  return [
    prediction === "preexisting" ? "予想どおり。" : "予想とちがった。",
    share > 0.995
      ? "持ち直した耐性菌は、どれも、薬を入れる前に生まれた系統の子孫だった。"
      : `持ち直した耐性菌の ${formatShare(share)} は、薬を入れる前に生まれた系統の子孫だった。`,
    `いちばん大きな系統は、薬を入れる ${(start - biggest.bornAt).toFixed(1)} 時間前（${biggest.bornAt.toFixed(1)} 時間目）に、増えるときの偶然の突然変異で生まれた。`,
    "MIC を超える薬の中では、段 0 の菌は増えないので、薬の中で耐性に変わる菌は生まれない。薬は耐性菌を作らず、前からいた耐性菌を選んだ（自然選択）。",
  ].join("");
}

/** 「数値を表で見る」の行。時間の単位ごとに 1 行 */
export function tableRows(s: FlaskSnapshot): { time: string; total: string; cells: string[] }[] {
  const unit = timeUnit(s.settings.plan);
  const every = unit.hoursPer === 1 ? 4 : 24;
  return s.history
    .filter((sample) => Number.isInteger(sample.hour / every))
    .map((sample) => ({
      time: String(sample.hour / unit.hoursPer),
      total: formatCount(totalOf(sample.counts)),
      cells: [...sample.counts.map(formatCount), formatFold(sample.drug)],
    }));
}
