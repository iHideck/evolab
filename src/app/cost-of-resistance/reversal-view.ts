import { formatCount } from "@/app/drug-selection/flask-view";
import type { MullerPlotType } from "@/components/MullerPlot";
import { formatShare } from "@/lib/format";
import {
  STRAINS,
  STRAIN_TRAITS,
  resistantShare,
  totalCount,
  type Strain,
  type StrainCounts,
} from "@/sim/reversal";
import { STRAIN_COLORS } from "./colors";
import {
  AFTER_STOP_GENERATIONS,
  COSTS,
  DRUG_GENERATIONS,
  RUN_GENERATIONS,
  cultureFor,
  type CompensationChoice,
  type ReversalSettings,
  type ReversalSnapshot,
} from "./reversal-run";

export const STRAIN_LABELS: Readonly<Record<Strain, { name: string; short: string }>> = {
  sensitive: { name: "薬の効く菌", short: "S" },
  resistant: { name: "耐性菌", short: "R" },
  compensated: { name: "補償した耐性菌", short: "R+C" },
  reverted: { name: "元に戻った菌", short: "S'" },
};

export const COMPENSATION_LABELS: Readonly<Record<CompensationChoice, string>> = {
  on: "起きる",
  off: "起きない",
};

export const MULLER_TYPES: readonly MullerPlotType[] = STRAINS.map((strain) => ({
  id: strain,
  parent: STRAIN_TRAITS[strain].parent,
  color: STRAIN_COLORS[strain],
}));

/** 0 でない割合が小さすぎて「0%」に見えるときは、「0.1%未満」と書く */
export function shareText(share: number): string {
  return share > 0 && share < 0.001 ? "0.1%未満" : formatShare(share);
}

/** 菌の数に「個」を付ける。数字のあとは半角のあきを入れ、「万」「億」のあとは詰める */
export function countText(n: number): string {
  const text = formatCount(n);
  return /[万億]$/.test(text) ? `${text}個` : `${text} 個`;
}

export function strainName(strain: Strain): string {
  const label = STRAIN_LABELS[strain];
  return `${label.name}（${label.short}）`;
}

export function dominantStrain(counts: StrainCounts): Strain {
  return STRAINS.reduce((top, strain) => (counts[strain] > counts[top] ? strain : top), STRAINS[0]);
}

function otherChoice(choice: CompensationChoice): CompensationChoice {
  return choice === "on" ? "off" : "on";
}

/** 補償の変異だけを変えた試行の、世代 0 から最後までの耐性菌の割合 */
export function counterpartShares(settings: ReversalSettings): number[] {
  const culture = cultureFor({ ...settings, compensation: otherChoice(settings.compensation) });
  const shares = [resistantShare(culture.counts)];
  while (culture.generation < RUN_GENERATIONS) {
    culture.step();
    shares.push(resistantShare(culture.counts));
  }
  return shares;
}

export function statusText(s: ReversalSnapshot): string {
  const c = s.counts;
  const hasCost = COSTS[s.settings.cost] > 0;
  if (s.drug) {
    const head = `薬を使っている。あと ${DRUG_GENERATIONS - s.generation} 世代でやめる。`;
    if (c.sensitive >= 1) return `${head}薬の効く菌（S）が減り、耐性菌（R）が増えている。`;
    const compensated =
      hasCost && c.compensated >= 1
        ? `耐性のまま代償を打ち消す、補償の変異が入った菌（R+C）が ${countText(c.compensated)}いる。`
        : "";
    return `${head}薬の効く菌（S）は、もういない。${compensated}`;
  }
  const since = s.generation - DRUG_GENERATIONS;
  const head = s.finished
    ? `薬をやめて ${AFTER_STOP_GENERATIONS} 世代たった。`
    : since === 0
      ? "薬をやめた。"
      : `薬をやめて ${since} 世代。`;
  const total = totalCount(c);
  switch (dominantStrain(c)) {
    case "compensated":
      return `${head}補償した耐性菌（R+C）が ${shareText(c.compensated / total)}になった。代償がほぼ無いので、薬が無くても減らない。`;
    case "reverted":
      return `${head}元に戻った菌（S'）が ${shareText(c.reverted / total)}になった。耐性菌は ${shareText(resistantShare(c))}。`;
    default: {
      if (!hasCost) return `${head}耐性菌に代償が無いので、薬が無くても減らない。`;
      const rising = [
        c.reverted >= 1 ? `元に戻った菌（S'）が ${countText(c.reverted)}` : null,
        c.compensated >= 1 ? `補償した耐性菌（R+C）が ${countText(c.compensated)}` : null,
      ].filter((part) => part !== null);
      if (rising.length > 0) {
        return `${head}${rising.join("、")}いる。${rising.length > 1 ? "どちらも、" : ""}代償を背負う耐性菌（R）より速く増える。`;
      }
      return `${head}薬の効く菌がいないので、耐性菌はまだ減らない。元に戻る変異は、まれにしか起きない。`;
    }
  }
}

export type ReversalPrediction = "gone" | "half" | "kept";

export const PREDICTION_CHOICES = [
  { value: "gone", label: "ほとんど消える" },
  { value: "half", label: "半分くらい残る" },
  { value: "kept", label: "ほとんど残る" },
] as const;

export function outcomeOf(share: number): ReversalPrediction {
  if (share < 0.2) return "gone";
  return share > 0.8 ? "kept" : "half";
}

function outcomeText(share: number): string {
  return `${shareText(share)}${outcomeOf(share) === "gone" ? "まで減った" : "残った"}`;
}

function reasonText(s: ReversalSnapshot): string {
  switch (dominantStrain(s.counts)) {
    case "reverted":
      return "元に戻る変異で生まれた、薬の効く菌（S'）が、代償の無いぶん速く増え、耐性菌と入れかわった。";
    case "compensated":
      return "補償の変異が入った耐性菌（R+C）が、代償のある耐性菌（R）と入れかわった。R+C は代償がほぼ無いので、元に戻った菌にも負けない。";
    default:
      if (COSTS[s.settings.cost] === 0) {
        return "耐性に代償が無いので、薬が無くても、耐性菌は不利にならない。";
      }
      return s.settings.cost === "small"
        ? "代償が小さいので、元に戻った菌も、補償した耐性菌も、ゆっくりとしか増えない。"
        : "この試行では、元に戻る変異が偶然遅れ、元に戻った菌がまだ広がっていない。";
  }
}

/** 予想を選んだあと、結果が出るまでに見せる手引き */
export function predictionHint(prediction: ReversalPrediction | null): string {
  if (prediction === null) return "予想を選んでから、薬をやめて 300 世代たつまで見る。";
  return "予想を記録した。薬をやめて 300 世代たつまで見る。下の割合のグラフに、補償の変異だけを変えた試行の線が灰色で出る。";
}

/** 耐性菌が半分を超えるまでの世代数と、薬をやめてから半分を切るまでの世代数を比べる。切っていなければ空 */
function halfwayText(s: ReversalSnapshot): string {
  const rise = s.history.find((sample) => resistantShare(sample.counts) >= 0.5);
  const fall = s.history.find(
    (sample) => sample.generation > DRUG_GENERATIONS && resistantShare(sample.counts) < 0.5,
  );
  if (!rise || !fall) return "";
  return `耐性菌は、薬を使い始めて ${rise.generation} 世代で半分を超えたが、薬をやめてから半分を切るまでには ${fall.generation - DRUG_GENERATIONS} 世代かかった。`;
}

/** 試行が終わったら、予想と比べた解説を返す。まだなら null */
export function predictionResult(
  prediction: ReversalPrediction | null,
  s: ReversalSnapshot,
  counterpart: readonly number[],
): string | null {
  if (prediction === null || !s.finished) return null;
  const share = resistantShare(s.counts);
  const other = counterpart[s.generation] ?? 0;
  const same = outcomeOf(other) === outcomeOf(share);
  return [
    prediction === outcomeOf(share) ? "予想どおり。" : "予想とちがった。",
    `薬をやめて ${AFTER_STOP_GENERATIONS} 世代で、耐性菌は ${outcomeText(share)}。`,
    reasonText(s),
    halfwayText(s),
    `補償の変異が「${COMPENSATION_LABELS[otherChoice(s.settings.compensation)]}」試行${same ? "でも" : "では"}、${outcomeText(other)}。`,
    same && s.settings.cost !== "large"
      ? "代償を「大」にすると、補償の変異の有無で答えが変わる。"
      : "補償の変異は、元に戻る変異より 20 倍起きやすい（モデルの目安）。元に戻るには決まった 1 字を戻すしかないが、補償の変異は、変われる場所が多い。",
  ].join("");
}

/** 「数値を表で見る」の行。20 世代ごとに 1 行 */
export function tableRows(s: ReversalSnapshot): { generation: number; cells: string[] }[] {
  return s.history
    .filter((sample) => sample.generation % 20 === 0)
    .map((sample) => ({
      generation: sample.generation,
      cells: [
        ...STRAINS.map((strain) => formatCount(sample.counts[strain])),
        shareText(resistantShare(sample.counts)),
      ],
    }));
}
