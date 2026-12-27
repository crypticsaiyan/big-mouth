import { describe as group, expect, it } from "vitest";
import { describe, FIRST_OUTFIT, jab, randomOutfit, wearable } from "../shared/outfit";

group("clothes", () => {
  it("turns anything into something wearable", () => {
    for (const junk of [null, "hat", 7, [], { hat: "bomb", tone: 99, topDye: -1, head: {} }]) {
      const o = wearable(junk);
      expect(wearable(o)).toEqual(o);
      expect(o.hat).toBe("none");
    }
  });
  it("keeps every random outfit as it is", () => {
    for (let i = 0; i < 200; i++) {
      const o = randomOutfit();
      expect(wearable(o)).toEqual(o);
    }
  });
  it("gives the boss something to say only when there is something to laugh at", () => {
    expect(describe(FIRST_OUTFIT)).toBe("");
    expect(jab(FIRST_OUTFIT)).toBeNull();
    const o = { ...FIRST_OUTFIT, top: "shark" as const, hat: "duck" as const, back: "wings" as const };
    expect(describe(o)).toBe("shark kid clothes, a rubber duck as a hat and wings on the back");
    expect(jab(o)).toBeTruthy();
  });
});
