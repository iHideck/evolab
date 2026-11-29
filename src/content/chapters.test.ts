import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { chapters } from "./chapters";

describe("章立て", () => {
  it("章の番号は 1 から順に並ぶ", () => {
    expect(chapters.map((c) => c.number)).toEqual(chapters.map((_, i) => i + 1));
  });

  it("公開した章は、slug が重ならず、画面のファイルがある", () => {
    const published = chapters.flatMap((c) => (c.status === "published" ? [c.slug] : []));
    expect(new Set(published).size).toBe(published.length);
    for (const slug of published) {
      const page = fileURLToPath(new URL(`../app/${slug}/page.tsx`, import.meta.url));
      expect(existsSync(page), `${slug} の画面`).toBe(true);
    }
  });
});
