import { describe, expect, it } from "vitest";
import { isDecent, safeNickname } from "../shared/decency";
import { cleanShout, findRepeat, ideaKey } from "../shared/idea";

describe("tidying a shout", () => {
  it.each([
    ["Um, give me a FROZEN trout!!", "frozen trout"],
    ["I throw the... toaster", "toaster"],
    ["okay how about a bunch of bees", "bees"],
    ["  crème brûlée ", "creme brulee"],
  ])("%s", (raw, tidy) => expect(cleanShout(raw)).toBe(tidy));

  it("never turns a real idea into nothing", () => expect(cleanShout("a thousand bees")).not.toBe(""));
});

describe("the no-repeat rule", () => {
  const used = (...ideas: string[]) => ideas.map(ideaKey);
  it.each([
    ["swords", "sword"], ["a giant red sword", "sword"], ["the biggest sword ever", "sword"], ["trout", "frozen trout"],
    ["trout frozen", "frozen trout"], ["chainsaaw", "chainsaw"], ["knives", "knife"], ["twelve angry geese", "angry goose"],
  ])("%s is spent after %s", (next, before) => {
    expect(findRepeat(ideaKey(next), used(before))).toBeTruthy();
  });
  it.each([
    ["electric trout", "trout"], ["bee cannon", "bees"], ["cat", "car"], ["bagpipes", "baguette"], ["fire hose", "fire truck"],
  ])("%s is still fresh after %s", (next, before) => expect(findRepeat(ideaKey(next), used(before))).toBeNull());
});

describe("what other players may see", () => {
  it.each(["wet sock", "Scunthorpe", "grandma's cooking", "fart cannon", "cocktail shaker", "class assassin", "bass guitar"])("allows %s", (w) => expect(isDecent(w)).toBe(true));
  it.each(["sh1t storm", "FUCKcannon", "f u c k", "hitler", "porn"])("blocks %s", (w) => expect(isDecent(w)).toBe(false));
  it("replaces bad nicknames", () => {
    expect(safeNickname("Priya")).toBe("Priya");
    expect(safeNickname("<b>Bo</b>")).toBe("bBob");
    expect(safeNickname("shithead shit")).toBe("Loudmouth");
  });
});
