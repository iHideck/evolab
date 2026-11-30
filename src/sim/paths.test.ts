import { describe, expect, it } from "vitest";
import {
  climb,
  climbOutcomes,
  higherNeighbors,
  mutationOrder,
  topOf,
  type Genotype,
  type Landscape,
} from "./paths";
import { createRandom } from "./random";
import { MUTATIONS, TABLE_1, TEM_MIC } from "./tem-landscape";

const index = (name: (typeof MUTATIONS)[number]) => MUTATIONS.indexOf(name);
const order = (...names: (typeof MUTATIONS)[number][]) => names.map(index);

/** 5 つの変異が入る順番、120 通り */
function allOrders(items: readonly number[] = [0, 1, 2, 3, 4]): number[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((first, i) =>
    allOrders([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [first, ...rest]),
  );
}

function risesEveryStep(landscape: Landscape, mutations: readonly number[]): boolean {
  let g: Genotype = 0;
  for (const m of mutations) {
    const next = g | (1 << m);
    if (!((landscape[next] ?? 0) > (landscape[g] ?? 0))) return false;
    g = next;
  }
  return true;
}

describe("論文の表 1 の写し", () => {
  it("表の順位の列が、写した MIC の高い順と合う", () => {
    const values = TABLE_1.flatMap((row) => [row.without[0], row.with[0]]);
    const distinct = [...new Set(values)].sort((a, b) => b - a);
    for (const row of TABLE_1) {
      for (const [mic, rank] of [row.without, row.with]) {
        expect(distinct.indexOf(mic) + 1, `${row.missense} の MIC ${mic}`).toBe(rank);
      }
    }
  });

  it("型の番号の位が、変異の有無と合う", () => {
    expect(TEM_MIC).toHaveLength(32);
    expect(TEM_MIC[0]).toBe(0.088);
    expect(TEM_MIC[1 << index("G238S")]).toBe(1.4);
    expect(TEM_MIC[1 << index("M182T")]).toBe(0.063);
    expect(TEM_MIC[(1 << index("M182T")) | (1 << index("G238S"))]).toBe(32);
    expect(TEM_MIC[(1 << index("g4205a")) | (1 << index("A42G")) | (1 << index("M182T"))]).toBe(
      0.088,
    );
    expect(TEM_MIC[31]).toBe(4100);
  });
});

describe("通れる道", () => {
  it("120 通りの順番のうち、どの一歩でも MIC が上がるのは 18 通り（論文と同じ）", () => {
    const rising = allOrders().filter((o) => risesEveryStep(TEM_MIC, o));
    expect(rising).toHaveLength(18);
    const reached = climbOutcomes(TEM_MIC).filter((o) => o.genotypes.at(-1) === 31);
    expect(reached.map((o) => mutationOrder(o.genotypes).join()).sort()).toEqual(
      rising.map((o) => o.join()).sort(),
    );
  });

  it("MIC が同じ隣へは進まない", () => {
    expect(higherNeighbors([1, 1, 2, 2], 0)).toEqual([2]);
  });

  it("確率の合計は 1 で、TEM の地形には行き止まりが無い（どの型にも MIC を上げる変異がある）", () => {
    const outcomes = climbOutcomes(TEM_MIC);
    expect(outcomes.reduce((s, o) => s + o.probability, 0)).toBeCloseTo(1, 12);
    expect(outcomes.every((o) => o.genotypes.at(-1) === topOf(TEM_MIC))).toBe(true);
  });

  it("行き止まりがある地形では、止まった歩みも確率に数える", () => {
    const outcomes = climbOutcomes([1, 2, 3, 2.5]);
    expect(outcomes.reduce((s, o) => s + o.probability, 0)).toBeCloseTo(1, 12);
    expect(outcomes).toEqual(
      expect.arrayContaining([
        { genotypes: [0, 1, 3], probability: 0.5 },
        { genotypes: [0, 2], probability: 0.5 },
      ]),
    );
  });

  it("いちばん通りやすい道は G238S・E104K・A42G・M182T・g4205a の順で、2 番目と 3 番目を入れ替えると 1/3 になる（論文の本文と同じ）", () => {
    const outcomes = climbOutcomes(TEM_MIC);
    const probability = (o: number[]) =>
      outcomes.find((x) => mutationOrder(x.genotypes).join() === o.join())?.probability ?? 0;
    const best = order("G238S", "E104K", "A42G", "M182T", "g4205a");
    expect(mutationOrder(outcomes[0]?.genotypes ?? [])).toEqual(best);
    expect(probability(order("G238S", "A42G", "E104K", "M182T", "g4205a"))).toBeCloseTo(
      probability(best) / 3,
      12,
    );
  });
});

describe("のぼる", () => {
  it("たくさんのぼった道の割合は、計算した確率に近い", () => {
    const runs = 20000;
    const random = createRandom(5);
    const counts = new Map<string, number>();
    for (let i = 0; i < runs; i++) {
      const key = climb(TEM_MIC, random).join();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const outcomes = climbOutcomes(TEM_MIC);
    expect(counts.size).toBe(outcomes.length);
    for (const o of outcomes) {
      const share = (counts.get(o.genotypes.join()) ?? 0) / runs;
      const sd = Math.sqrt((o.probability * (1 - o.probability)) / runs);
      expect(Math.abs(share - o.probability), o.genotypes.join()).toBeLessThan(4 * sd);
    }
  });

  it("同じ種なら、同じ歩みになる", () => {
    const a = createRandom(9);
    const b = createRandom(9);
    const climbsA = Array.from({ length: 50 }, () => climb(TEM_MIC, a));
    expect(Array.from({ length: 50 }, () => climb(TEM_MIC, b))).toEqual(climbsA);
  });
});
