/** ミュラー図の型。parent は、その型が生まれたもとの型の id。もとの型が無ければ null */
export type MullerType = { id: string; parent: string | null };

/** 時刻ごとの、型の帯の下の端と上の端。全体を 1 とした高さで、子孫の帯も含む */
export type MullerBand = { id: string; lower: number[]; upper: number[] };

/**
 * 時刻ごとの型の数から、ミュラー図の帯を決める。
 * 子の帯は親の帯の中に入れ、親だけの分を、子の帯の下・間・上に等しく分ける。
 * そのため、生まれたばかりの型は、親の帯の中から生えてくる。
 * types は、親を子より前に並べる。values[時刻][型] は、子孫を含まない、その型だけの数か割合。
 * 数がすべて 0 の時刻は、どの帯も高さ 0 になる。
 */
export function mullerLayout(
  types: readonly MullerType[],
  values: readonly (readonly number[])[],
): MullerBand[] {
  const index = new Map<string, number>();
  const children: number[][] = types.map(() => []);
  const roots: number[] = [];
  types.forEach((type, i) => {
    if (index.has(type.id)) throw new Error(`ミュラー図の型 ${type.id} が 2 つある`);
    if (type.parent === null) {
      roots.push(i);
    } else {
      const parent = index.get(type.parent);
      if (parent === undefined) {
        throw new Error(`ミュラー図の型 ${type.id} の親 ${type.parent} が、前に並んでいない`);
      }
      children[parent]?.push(i);
    }
    index.set(type.id, i);
  });

  const bands: MullerBand[] = types.map((type) => ({ id: type.id, lower: [], upper: [] }));
  const own = new Array<number>(types.length).fill(0);
  const subtree = new Array<number>(types.length).fill(0);

  const place = (i: number, bottom: number) => {
    bands[i]?.lower.push(bottom);
    bands[i]?.upper.push(bottom + (subtree[i] ?? 0));
    const kids = children[i] ?? [];
    const gap = (own[i] ?? 0) / (kids.length + 1);
    let y = bottom + gap;
    for (const kid of kids) {
      place(kid, y);
      y += (subtree[kid] ?? 0) + gap;
    }
  };

  for (const row of values) {
    let total = 0;
    for (let i = 0; i < types.length; i++) total += Math.max(0, row[i] ?? 0);
    for (let i = 0; i < types.length; i++) {
      own[i] = total > 0 ? Math.max(0, row[i] ?? 0) / total : 0;
    }
    for (let i = types.length - 1; i >= 0; i--) {
      subtree[i] = (children[i] ?? []).reduce((sum, kid) => sum + (subtree[kid] ?? 0), own[i] ?? 0);
    }
    let y = 0;
    for (const root of roots) {
      place(root, y);
      y += subtree[root] ?? 0;
    }
  }
  return bands;
}
