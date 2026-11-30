/** 5 つの変異。並びは論文の図 2 の記号の順で、型の番号の位（ビット）の順でもある */
export const MUTATIONS = ["g4205a", "A42G", "E104K", "M182T", "G238S"] as const;

type Sign = "+" | "-";

type Table1Row = {
  /** A42G・E104K・M182T・G238S の有無。論文の表の列の順 */
  missense: `${Sign}${Sign}${Sign}${Sign}`;
  /** g4205a が無いときの MIC（µg/mL）と、論文の表の順位（MIC の高い順） */
  without: readonly [mic: number, rank: number];
  /** g4205a があるときの MIC（µg/mL）と順位 */
  with: readonly [mic: number, rank: number];
};

/**
 * Weinreich ら（2006, Science 312: 111–114）の表 1 を、行の順のまま写したもの。
 * セフォタキシムの MIC で、3 回の測定の中央値。https://doi.org/10.1126/science.1123539
 */
export const TABLE_1: readonly Table1Row[] = [
  { missense: "----", without: [0.088, 13], with: [0.088, 13] },
  { missense: "---+", without: [1.4, 9], with: [1.4, 9] },
  { missense: "--+-", without: [0.063, 14], with: [0.088, 13] },
  { missense: "--++", without: [32, 6], with: [360, 5] },
  { missense: "-+--", without: [0.13, 12], with: [0.18, 11] },
  { missense: "-+-+", without: [360, 5], with: [360, 5] },
  { missense: "-++-", without: [0.18, 11], with: [0.18, 11] },
  { missense: "-+++", without: [360, 5], with: [2100, 3] },
  { missense: "+---", without: [0.088, 13], with: [0.088, 13] },
  { missense: "+--+", without: [23, 7], with: [360, 5] },
  { missense: "+-+-", without: [1.4, 9], with: [0.088, 13] },
  { missense: "+-++", without: [360, 5], with: [360, 5] },
  { missense: "++--", without: [1.4, 9], with: [2.0, 8] },
  { missense: "++-+", without: [2100, 3], with: [1500, 4] },
  { missense: "+++-", without: [0.8, 10], with: [1.4, 9] },
  { missense: "++++", without: [2900, 2], with: [4100, 1] },
];

/** 表の行の型の番号。g4205a が 1 の位なので、アミノ酸の変異は 2 の位から */
function rowGenotype(row: Table1Row): number {
  return [...row.missense].reduce((g, sign, i) => (sign === "+" ? g | (2 << i) : g), 0);
}

/** 型の番号ごとの MIC（µg/mL）。32 通り */
export const TEM_MIC: readonly number[] = (() => {
  const mic = new Array<number>(2 ** MUTATIONS.length).fill(Number.NaN);
  for (const row of TABLE_1) {
    const g = rowGenotype(row);
    mic[g] = row.without[0];
    mic[g | 1] = row.with[0];
  }
  return mic;
})();
