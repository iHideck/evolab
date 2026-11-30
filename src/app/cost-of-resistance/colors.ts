import { RESISTANCE_COLORS } from "@/lib/palette";
import type { Strain } from "@/sim/reversal";

/**
 * 代償を打ち消すもの（大腸菌の補償の変異、ハエの M）の色。暗いパネルの上で色の検査の道具を通し、
 * 琥珀色の段 0・段 4 とも、色覚の違いで見分けられることを確かめた
 */
export const COMPENSATION_COLOR = "#2fa89f";

/** 比べる線（条件を 1 つだけ変えた集団）の色。第5章の予想の線と同じ灰色 */
export const COMPARE_COLOR = "#5f6b78";

/** 耐性菌の割合と、R の割合の線の色 */
export const RESISTANT_COLOR = RESISTANCE_COLORS[4];

/** 大腸菌の型の色。耐性の強さは琥珀色の段で表し、薬の効く型は段 0、耐性の型は段 4 */
export const STRAIN_COLORS: Readonly<Record<Strain, string>> = {
  sensitive: RESISTANCE_COLORS[0],
  resistant: RESISTANCE_COLORS[4],
  compensated: COMPENSATION_COLOR,
  reverted: RESISTANCE_COLORS[0],
};
