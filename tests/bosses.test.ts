import { describe, expect, it } from "vitest";
import { BOSSES } from "../shared/bosses";
import { FIGHT_WORDS, moveRecipe } from "../shared/moves";
import { resolveHit } from "../shared/power";

describe("three bosses against words people really shout", () => {
  // Health divided by what an ordinary word takes: about how many words a fight lasts.
  const words = Object.values(BOSSES).map((b) => {
    const all = FIGHT_WORDS.map((w) => moveRecipe(w)!).map((r) => resolveHit(r, b, []).amount).filter((n) => n > 0);
    return { id: b.id, lasts: b.hp / (all.reduce((a, n) => a + n, 0) / all.length) };
  });

  it("get harder from one to the next", () => {
    const [first, second, third] = words.map((w) => w.lasts);
    expect(second).toBeGreaterThan(first!);
    expect(third).toBeGreaterThan(second!);
  });
  it("never take more than twenty ordinary words", () => {
    for (const w of words) expect(w.lasts, w.id).toBeLessThan(20);
  });
});
