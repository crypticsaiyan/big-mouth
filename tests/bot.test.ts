import { describe, expect, it } from "vitest";
import { leadOf, LEVELS, temperOf } from "../src/engine/duel/level";

describe("the practice bot", () => {
  it("gets better at everything with every level", () => {
    const [easy, normal, hard] = LEVELS.map((l) => temperOf(l, 0));
    for (const [a, b] of [[easy!, normal!], [normal!, hard!]] as const) {
      for (const k of ["reads", "parries", "marks", "goes", "dares", "minds", "pushes"] as const) expect(b[k], k).toBeGreaterThan(a[k]);
      expect(b.sloppy).toBeLessThan(a.sloppy);
      expect(b.rests).toBeLessThan(a.rests);
      expect(b.talks[0]).toBeLessThan(a.talks[0]);
    }
  });
  it("gets careless when it wins and wakes up when it loses", () => {
    for (const l of LEVELS) {
      const ahead = temperOf(l, leadOf(1, 60)), behind = temperOf(l, leadOf(-1, -60)), even = temperOf(l, 0);
      expect(ahead.talks[0]).toBeGreaterThan(even.talks[0]);
      expect(behind.talks[0]).toBeLessThan(even.talks[0]);
      expect(ahead.reads).toBeLessThan(behind.reads);
      expect(ahead.sloppy).toBeGreaterThan(even.sloppy);
    }
  });
});
