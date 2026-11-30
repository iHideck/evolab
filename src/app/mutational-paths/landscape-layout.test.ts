import { describe, expect, it } from "vitest";
import { EDGES, TIERS, layoutLandscape } from "./landscape-layout";

describe("図の並べ方", () => {
  it("変異の数ごとの段に、1・5・10・10・5・1 個の型が並び、一歩は 80 本", () => {
    expect(TIERS.map((t) => t.length)).toEqual([1, 5, 10, 10, 5, 1]);
    expect(EDGES).toHaveLength(80);
  });

  it.each([300, 324, 360, 390, 480, 640, 800, 1040])(
    "幅 %ipx でも、型の四角の並びが重ならず、図からはみ出さない",
    (width) => {
      const { positions, chip, height } = layoutLandscape(width);
      const boxes = positions.map((p) => ({
        left: p.x - chip.width / 2,
        right: p.x + chip.width / 2,
        top: p.y - chip.height / 2,
        bottom: p.y + chip.height / 2,
      }));
      boxes.forEach((a, i) => {
        expect(a.left, `型 ${i}`).toBeGreaterThanOrEqual(0);
        expect(a.right, `型 ${i}`).toBeLessThanOrEqual(width);
        expect(a.top, `型 ${i}`).toBeGreaterThanOrEqual(0);
        expect(a.bottom, `型 ${i}`).toBeLessThanOrEqual(height);
        boxes.slice(i + 1).forEach((b, j) => {
          const apart =
            a.right + 2 <= b.left ||
            b.right + 2 <= a.left ||
            a.bottom + 2 <= b.top ||
            b.bottom + 2 <= a.top;
          expect(apart, `型 ${i} と型 ${i + j + 1}`).toBe(true);
        });
      });
    },
  );
});
