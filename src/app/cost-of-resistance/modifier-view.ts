import type { ChartMarker } from "@/components/Chart";
import { formatShare } from "@/lib/format";
import { gametesFrom, shareM, shareR, trajectory, type GameteShares } from "@/sim/fly-modifier";
import {
  AUTO_STOP_GENERATION,
  FLY_GENERATIONS,
  FLY_PARAMS,
  INITIAL_M,
  INITIAL_R,
  type ModifierChoice,
  type ModifierSnapshot,
} from "./modifier-run";

export const MODIFIER_LABELS: Readonly<Record<ModifierChoice, string>> = {
  none: "0（いない）",
  some: "1%",
};

export const POPULATION_NAMES: Readonly<Record<ModifierChoice, string>> = {
  none: "M がいない集団",
  some: "M が 1% いた集団",
};

export function otherModifier(choice: ModifierChoice): ModifierChoice {
  return choice === "none" ? "some" : "none";
}

/** 殺虫剤のまき方は同じで、M の初めの割合だけを変えた集団の、世代 0 からいまの世代まで */
export function counterpartHistory(s: ModifierSnapshot): GameteShares[] {
  const initial = gametesFrom(INITIAL_R, INITIAL_M[otherModifier(s.settings.modifier)]);
  return trajectory(initial, s.sprays, FLY_PARAMS);
}

/** 世代 0 からいまの世代まで、それぞれの世代に殺虫剤をまくか */
function spraySchedule(s: ModifierSnapshot): boolean[] {
  return [...s.sprays, s.spray];
}

/** 殺虫剤をやめた世代と、まき直した世代の目印 */
export function sprayMarkers(s: ModifierSnapshot): ChartMarker[] {
  const schedule = spraySchedule(s);
  return schedule.flatMap((spray, g) =>
    g > 0 && spray !== schedule[g - 1]
      ? [{ x: g, label: spray ? "殺虫剤をまいた" : "殺虫剤をやめた" }]
      : [],
  );
}

/** いま殺虫剤をやめているなら、最後にやめた世代。まいているなら null */
export function lastStop(s: ModifierSnapshot): number | null {
  if (s.spray) return null;
  const schedule = spraySchedule(s);
  for (let g = schedule.length - 1; g > 0; g--) {
    if (!schedule[g] && schedule[g - 1]) return g;
  }
  return null;
}

export function statusText(s: ModifierSnapshot): string {
  const x = s.history.at(-1) ?? gametesFrom(INITIAL_R, 0);
  const m = shareM(x);
  const head = s.finished ? `${FLY_GENERATIONS} 世代まで進んだ。` : "";
  if (s.spray) {
    const withM =
      m > 0 ? "M を持つハエは R の代償を背負わないので、R を持つハエの中で、M も増えている。" : "";
    const auto =
      !s.manual && s.generation < AUTO_STOP_GENERATION
        ? `あと ${AUTO_STOP_GENERATION - s.generation} 世代で、殺虫剤を自動でやめる（「まく」を押すと、まき続ける）。`
        : "";
    return `${head}殺虫剤をまいている。SS のハエの ${FLY_PARAMS.kill * 10} 割が死に、R が増えている。${withM}${auto}`;
  }
  const withM =
    m >= 0.3
      ? `いまは M が ${formatShare(m)} あり、R を持つハエの多くが代償を背負わない。`
      : m > 0
        ? `M は、まだ ${formatShare(m)} しかいない。`
        : "";
  return `${head}殺虫剤をやめた。M を持たない RR と RS のハエは、代償のぶん生き残りにくい。${withM}`;
}

export type ModifierPrediction = "same" | "slower" | "kept";

export const MODIFIER_PREDICTION_CHOICES = [
  { value: "same", label: "M がいないときと同じく減る" },
  { value: "slower", label: "M がいないときより、ゆっくり減る" },
  { value: "kept", label: "ほとんど減らない" },
] as const;

export function predictionHint(prediction: ModifierPrediction | null): string {
  if (prediction === null) {
    return "予想を選ぶと、グラフに、M の初めの割合だけを変えた集団の R の線が灰色で出る。";
  }
  return "予想を記録した。殺虫剤をやめたまま、120 世代まで見る。";
}

/** 試行が終わり、殺虫剤をやめていたら、M がいない集団と 1% いた集団の、R の減り方を比べる。まだなら null */
export function predictionResult(
  prediction: ModifierPrediction | null,
  s: ModifierSnapshot,
  counterpart: readonly GameteShares[],
): string | null {
  const stop = lastStop(s);
  if (prediction === null || !s.finished || stop === null) return null;
  const histories: Record<ModifierChoice, readonly GameteShares[]> =
    s.settings.modifier === "some"
      ? { some: s.history, none: counterpart }
      : { none: s.history, some: counterpart };
  const at = (choice: ModifierChoice, g: number) => {
    const x = histories[choice][g];
    return x ? shareR(x) : 0;
  };
  const end = s.generation;
  const dropNone = at("none", stop) - at("none", end);
  const dropSome = at("some", stop) - at("some", end);
  if (dropNone < 0.05) {
    return `まだ比べられない。M がいない集団でも、殺虫剤をやめた ${stop} 世代目から ${end} 世代目までに、R はほとんど減らなかった。長くまいたので、S がとても少なくなっていたから。「はじめから」を押し、もっと早くやめて比べよう。`;
  }
  const outcome: ModifierPrediction =
    dropSome < 0.05 ? "kept" : dropSome >= 0.8 * dropNone ? "same" : "slower";
  const mAtStop = histories.some[stop];
  return [
    prediction === outcome ? "予想どおり。" : "予想とちがった。",
    `殺虫剤をやめた ${stop} 世代目から ${end} 世代目までに、R の割合は、M がいない集団で ${formatShare(at("none", stop))} から ${formatShare(at("none", end))} に、M が 1% いた集団で ${formatShare(at("some", stop))} から ${formatShare(at("some", end))} になった。`,
    `M は、殺虫剤をまいている間に R を持つハエの中で広がり、やめたときには ${formatShare(mAtStop ? shareM(mAtStop) : 0)} あった。`,
    "M を 1 つでも持つハエは、R の代償を背負わない。だから殺虫剤をやめても、R を持つハエが不利になりにくい。",
  ].join("");
}

/** 割合を、合計が total になる整数の数に直す（最大剰余法） */
export function flyCounts(shares: readonly number[], total: number): number[] {
  const raw = shares.map((share) => share * total);
  const counts = raw.map((v) => Math.floor(v));
  let left = total - counts.reduce((sum, n) => sum + n, 0);
  const order = raw.map((v, i) => ({ i, rest: v - Math.floor(v) })).sort((a, b) => b.rest - a.rest);
  for (const { i } of order) {
    if (left <= 0) break;
    counts[i] = (counts[i] ?? 0) + 1;
    left--;
  }
  return counts;
}

/** 「数値を表で見る」の行。5 世代ごとに 1 行 */
export function tableRows(s: ModifierSnapshot): string[][] {
  const schedule = spraySchedule(s);
  return s.history.flatMap((x, g) =>
    g % 5 === 0
      ? [
          [
            String(g),
            schedule[g] ? "まく" : "やめた",
            formatShare(shareR(x)),
            formatShare(shareM(x)),
          ],
        ]
      : [],
  );
}
