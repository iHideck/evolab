import { describe, expect, it } from "vitest";
import { expectedTrajectory, type SelectionParams } from "./flies";
import {
  FLY_GENOTYPES,
  gametesFrom,
  genotypeShares,
  linkageDisequilibrium,
  nextGametes,
  shareM,
  shareR,
  trajectory,
  type GameteShares,
} from "./fly-modifier";

const NO_SELECTION: SelectionParams = { kill: 0, dominance: 0.5, cost: 0, spray: false };
const FIELD = { kill: 0.8, dominance: 0.5, cost: 0.2 };
/** RM と Sm にかたよった配偶子。R も M も 0.5、D = 0.4 × 0.4 − 0.1 × 0.1 = 0.15 */
const LINKED: GameteShares = { RM: 0.4, Rm: 0.1, SM: 0.1, Sm: 0.4 };

/** 20 世代まいて、100 世代やめる */
const SPRAY_THEN_STOP = [...Array<boolean>(20).fill(true), ...Array<boolean>(100).fill(false)];

describe("ハエの 2 つの遺伝子座", () => {
  it("選択が無ければ、R と M の割合は変わらず、かたより D は毎世代 (1 − 0.5) 倍になる", () => {
    let x = LINKED;
    for (let g = 1; g <= 10; g++) {
      x = nextGametes(x, NO_SELECTION);
      expect(shareR(x), `${g} 世代`).toBeCloseTo(0.5, 12);
      expect(shareM(x), `${g} 世代`).toBeCloseTo(0.5, 12);
      expect(linkageDisequilibrium(x) / (0.15 * 0.5 ** g), `${g} 世代`).toBeCloseTo(1, 9);
    }
  });

  it("2 つの遺伝子座が同じ染色体の近くにあれば（組換え価 0）、かたよりは減らない", () => {
    const x = nextGametes(LINKED, NO_SELECTION, 0);
    expect(linkageDisequilibrium(x)).toBeCloseTo(0.15, 12);
  });

  it("かたよりが無ければ、生まれるハエの遺伝子型は、2 つの遺伝子座のハーディ・ワインベルグの比の積", () => {
    const r = 0.3;
    const m = 0.2;
    const rShares = [(1 - r) ** 2, 2 * r * (1 - r), r ** 2];
    const withM = 1 - (1 - m) ** 2;
    const shares = genotypeShares(gametesFrom(r, m));
    FLY_GENOTYPES.forEach((g, k) => {
      const expected = (rShares[g.rCount] ?? 0) * (g.hasM ? withM : 1 - withM);
      expect(shares[k], `R が ${g.rCount} つ、M ${g.hasM ? "あり" : "なし"}`).toBeCloseTo(
        expected,
        12,
      );
    });
  });

  it("M が無ければ、R の割合は、第5章の 1 つの遺伝子座の式と同じに進む", () => {
    const sprays = Array<boolean>(30).fill(true);
    const rs = trajectory(gametesFrom(0.02, 0), sprays, FIELD).map(shareR);
    const expected = expectedTrajectory(0.02, { ...FIELD, spray: true }, 30);
    rs.forEach((r, g) => expect(r, `${g} 世代`).toBeCloseTo(expected[g] ?? -1, 12));
  });

  it("すべてのハエが M を持てば、R の割合は、代償の無い 1 つの遺伝子座の式と同じに進む", () => {
    const sprays = [...Array<boolean>(10).fill(true), ...Array<boolean>(20).fill(false)];
    const rs = trajectory(gametesFrom(0.02, 1), sprays, FIELD).map(shareR);
    let r = 0.02;
    sprays.forEach((spray, g) => {
      r = expectedTrajectory(r, { ...FIELD, cost: 0, spray }, 1)[1] ?? -1;
      expect(rs[g + 1], `${g + 1} 世代`).toBeCloseTo(r, 12);
    });
  });

  it("R が無ければ、殺虫剤をまいても、M の割合は変わらない", () => {
    const sprays = [true, true, false, false, true];
    for (const x of trajectory(gametesFrom(0, 0.3), sprays, FIELD)) {
      expect(shareM(x)).toBeCloseTo(0.3, 12);
    }
  });

  it("M が無いと、殺虫剤をやめたあと R は減る", () => {
    const rs = trajectory(gametesFrom(0.02, 0), SPRAY_THEN_STOP, FIELD).map(shareR);
    expect(rs[20] ?? 0).toBeGreaterThan(0.99);
    expect(rs[120] ?? 1).toBeLessThan(0.1);
  });

  it("M が 1% いると、殺虫剤をまく間に M が広がり、やめたあとも R が残る", () => {
    const xs = trajectory(gametesFrom(0.02, 0.01), SPRAY_THEN_STOP, FIELD);
    expect(shareM(xs[20] ?? xs[0] ?? LINKED)).toBeGreaterThan(0.1);
    expect(shareR(xs[120] ?? LINKED)).toBeGreaterThan(0.9);
  });
});
