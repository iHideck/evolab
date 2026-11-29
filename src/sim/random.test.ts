import { describe, expect, it } from "vitest";
import { createRandom } from "./random";

describe("乱数", () => {
  it("同じ番号からは同じ並びが出て、どれも 0 以上 1 未満", () => {
    const a = createRandom(42);
    const b = createRandom(42);
    const xs = Array.from({ length: 1000 }, () => a());
    expect(Array.from({ length: 1000 }, () => b())).toEqual(xs);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it("ちがう番号からは、ちがう並びが出る", () => {
    expect(createRandom(1)()).not.toBe(createRandom(2)());
  });
});
