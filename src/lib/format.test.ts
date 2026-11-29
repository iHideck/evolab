import { describe, expect, it } from "vitest";
import { downsample, formatShare } from "./format";

describe("割合の書き方", () => {
  it("10% 未満は小数 1 桁、それ以上は整数", () => {
    expect(formatShare(0)).toBe("0%");
    expect(formatShare(0.0423)).toBe("4.2%");
    expect(formatShare(0.4249)).toBe("42%");
    expect(formatShare(1)).toBe("100%");
  });
});

describe("間引き", () => {
  it("max 個以下はそのまま、超えたら間引いて最後を残す", () => {
    expect(downsample([1, 2, 3], 5)).toEqual([1, 2, 3]);
    const thinned = downsample(
      Array.from({ length: 1000 }, (_, i) => i),
      100,
    );
    expect(thinned.length).toBeLessThanOrEqual(101);
    expect(thinned.at(-1)).toBe(999);
    expect(thinned[0]).toBe(0);
  });
});
