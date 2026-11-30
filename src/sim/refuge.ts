import { nextR, survival } from "./flies";

export type GenotypeShares = readonly [ss: number, rs: number, rr: number];

export type RefugeParams = {
  /** 散布する区画で、SS が死ぬ割合 */
  kill: number;
  /** R の顕性の度合い。0 は潜性（RS は SS と同じく死ぬ）、1 は顕性（RS は RR と同じく生き残る） */
  dominance: number;
  /** RR が背負う代償。RS はその半分。どちらの区画でも同じ（第5章と同じ） */
  cost: number;
  /** 生まれた子のうち、殺虫剤をまかない区画（避難所）に入る割合 */
  refuge: number;
};

/** 生まれた子の遺伝子型の割合。任意交配なので、ハーディ・ワインベルグの比になる */
export function bornShares(r: number): GenotypeShares {
  return [(1 - r) * (1 - r), 2 * r * (1 - r), r * r];
}

/** 区画ごとの、遺伝子型ごとの生き残る割合 */
function areaSurvival(p: RefugeParams): { sprayed: GenotypeShares; refuge: GenotypeShares } {
  const base = { kill: p.kill, dominance: p.dominance, cost: p.cost };
  return {
    sprayed: survival({ ...base, spray: true }),
    refuge: survival({ ...base, spray: false }),
  };
}

/** 遺伝子型ごとの、生き残って親になる割合。子は遺伝子型によらず、広さの割合で 2 つの区画に分かれる */
export function refugeSurvival(p: RefugeParams): GenotypeShares {
  const { sprayed, refuge } = areaSurvival(p);
  const mix = (g: 0 | 1 | 2) => (1 - p.refuge) * sprayed[g] + p.refuge * refuge[g];
  return [mix(0), mix(1), mix(2)];
}

export type Parents = {
  /** 散布する区画で生き残った親。生まれた子全体に対する割合 */
  sprayed: GenotypeShares;
  /** 避難所で生き残った親。生まれた子全体に対する割合 */
  refuge: GenotypeShares;
};

/** R の割合が r の世代で、どちらの区画から、どの遺伝子型の親が出るか */
export function parents(r: number, p: RefugeParams): Parents {
  const born = bornShares(r);
  const w = areaSurvival(p);
  const from = (survive: GenotypeShares, area: number): GenotypeShares => [
    born[0] * survive[0] * area,
    born[1] * survive[1] * area,
    born[2] * survive[2] * area,
  ];
  return { sprayed: from(w.sprayed, 1 - p.refuge), refuge: from(w.refuge, p.refuge) };
}

/** 偶然のゆれが無いときの、世代 0 から generations までの R の割合 */
export function refugeTrajectory(initialR: number, p: RefugeParams, generations: number): number[] {
  const w = refugeSurvival(p);
  const out = [initialR];
  for (let g = 0; g < generations; g++) out.push(nextR(out[g] ?? initialR, w));
  return out;
}

/** R の割合が初めて share 以上になった世代。届かなければ null */
export function firstGenerationAtLeast(rs: readonly number[], share: number): number | null {
  const g = rs.findIndex((r) => r >= share);
  return g < 0 ? null : g;
}
