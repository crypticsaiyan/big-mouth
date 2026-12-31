import { moveRecipe } from "../shared/moves";
import { describe, expect, it } from "vitest";
import { STARTER, STARTER_BY_KEY } from "../shared/armoryStarter";
import { BOOSTS } from "../shared/boosts";
import { BOSSES } from "../shared/bosses";
import { FORGE_PROMPT } from "../shared/forgePrompt";
import { ideaKey } from "../shared/idea";
import { resolveHit, statsFor } from "../shared/power";
import { readRecipe } from "../shared/readRecipe";
import { ATTACKS, SHAPES, TAGS, type Recipe } from "../shared/recipe";
import { direct } from "../shared/scene";
import { sideOf } from "../shared/temper";
import { wordWeapon } from "../shared/wordWeapon";

const make = (over: Partial<Recipe>): Recipe => ({ ...wordWeapon("test"), tags: [], ...over });
const good = { ok: true, name: "Nuke", base: "nuke", atk: "bomb", el: "fire", mat: "metal", size: 9, wt: 5, n: 1, tags: ["explosive", "damage9999"], line: "Oops.", parts: ["ball center round 4 red", "cone top round 2 white"] };

describe("the power budget", () => {
  it("keeps every size and attack inside one band, so no word is a win button", () => {
    const all = ATTACKS.flatMap((atk) => [1, 3, 5].map((s) => statsFor(make({ atk, size: s, wt: s })))).filter((s) => s.shield === 0);
    const perSecond = all.map((s) => s.damage / (1.9 + s.windup));
    expect(Math.max(...perSecond) / Math.min(...perSecond)).toBeLessThan(2.6);
  });
  it("makes big bombs hurt their owner", () => expect(statsFor(make({ atk: "bomb", size: 5, wt: 5 })).recoil).toBeGreaterThan(10));
  it("rewards weak spots and punishes the same noun twice", () => {
    const magnet = STARTER_BY_KEY.get(ideaKey("fridge magnet"))!;
    const first = resolveHit(magnet, BOSSES.rustalot, []);
    expect(first.verdict).toBe("weak");
    const again = resolveHit({ ...magnet, name: "Horseshoe Magnet" }, BOSSES.rustalot, [{ key: "x", name: "y", recipe: magnet }]);
    expect(again.verdict).toBe("stale");
    expect(again.amount).toBeLessThan(first.amount);
  });
  it("suggests moves that need no AI, and the first ones hit a weak spot", () => {
    for (const b of Object.values(BOSSES)) {
      for (const h of b.hints) expect(moveRecipe(h), h).not.toBeNull();
      for (const h of b.hints.slice(0, 2)) expect(resolveHit(moveRecipe(h)!, b, []).verdict, h).toBe("weak");
    }
    expect(STARTER.every((r) => r.parts.length >= 1)).toBe(true);
  });
});

describe("powers", () => {
  const scene = (shout: string, beats: string[] = []) => direct(beats, shout, "dark").map((b) => b.fx);
  it("shows what the player said, even when the AI forgot it or was not there", () => {
    expect(scene("dimension slash")).toEqual(expect.arrayContaining(["slash", "rift"]));
    expect(scene("domain expansion", ["orb red 3"])[0]).toBe("domain");
    expect(wordWeapon("time stop")).toMatchObject({ atk: "power" });
    expect(wordWeapon("rubber duck").scene).toBeUndefined();
  });
  it("always sets the stage first, lands a hit and ends on the finish", () => {
    expect(scene("mystery move", ["shatter white 5", "beam blue 4", "aura gold 3", "nonsense"])).toEqual(["aura", "beam", "shatter"]);
    expect(scene("mystery move", ["dark purple 4"])).toEqual(["dark", "explosion"]);
  });
  it("turns an anime move into a power even when the AI calls it a sword", () => {
    const r = readRecipe(JSON.stringify({ ...good, atk: "swing", scene: ["slash red 5 7"] }), "dimension slash");
    expect(r.ok && r.recipe.atk).toBe("power");
    expect(r.ok && r.recipe.scene?.find((b) => b.fx === "slash")).toMatchObject({ n: 7, color: "#e5303b" });
  });
});

describe("reading AI recipes", () => {
  it("clamps numbers, drops unknown tags and ignores any claim about damage", () => {
    const r = readRecipe(`Sure! ${JSON.stringify({ ...good, damage: 99999 })}`, "nuke");
    expect(r.ok && r.recipe.size).toBe(5);
    expect(r.ok && r.recipe.tags).toEqual(["explosive", "metal", "fire"]);
    expect(r.ok && "damage" in r.recipe).toBe(false);
  });
  it.each([
    ["not json", "hello"], ["too few parts", JSON.stringify({ ...good, parts: ["ball"] })],
  ])("rejects %s", (_n, text) => expect(readRecipe(text, "nuke")).toMatchObject({ ok: false, reason: "invalid" }));
  it("rescues an answer that was cut off in the parts list", () => {
    const whole = JSON.stringify(good);
    const r = readRecipe(`${whole.slice(0, -2)},"rod left wi`, "nuke");
    expect(r.ok && r.recipe.parts.length).toBe(2);
  });
  it("keeps the player's words, whatever name the AI prefers", () => {
    const named = (name: string, shout: string) => { const r = readRecipe(JSON.stringify({ ...good, name }), shout); return r.ok && r.recipe.name; };
    expect(named("Mega Nuke 3000", "tiny nuke")).toBe("Tiny Nuke");
    expect(named("Ex's Playlist", "exs playlist")).toBe("Ex's Playlist");
  });
  it("ignores copied parts and puts a hat on top of the head, not inside it", () => {
    const parts = ["ball center round 4 white", "ball top round 4 white", "hat top round 3 black", "hat top round 3 black"];
    const r = readRecipe(JSON.stringify({ ...good, atk: "throw", parts }), "snowman");
    if (!r.ok) throw new Error(r.detail);
    expect(r.recipe.parts.map((p) => p.shape)).toEqual(["ball", "ball", "hat"]);
    expect(r.recipe.parts[2]!.at[1]).toBeGreaterThan(r.recipe.parts[1]!.at[1] + 0.3);
  });
  it("draws a duck as a bird even when the AI says ball", () => {
    const r = readRecipe(JSON.stringify(good), "angry ducks");
    expect(r.ok && r.recipe.parts[0]!.shape).toBe("bird");
  });
  it("throws anything whose attack the model made up, and understands loose part words", () => {
    const r = readRecipe(JSON.stringify({ ...good, atk: "slice", parts: ["face center round 4 blue", "tear-left long 2 sky"] }), "disappointment");
    if (!r.ok) throw new Error(r.detail);
    expect(r.recipe.atk).toBe("throw");
    expect(r.recipe.parts[1]).toMatchObject({ shape: "drop" });
    expect(r.recipe.parts[1]!.at[0]).toBeLessThan(0);
  });
  it("passes refusals through", () => expect(readRecipe('{"ok":false}', "nuke")).toMatchObject({ reason: "refused" }));
  it("teaches the model exactly the words the validator accepts", () => {
    for (const w of [...SHAPES, ...TAGS, ...ATTACKS, ...BOOSTS]) expect(FORGE_PROMPT).toContain(w);
  });
});

describe("words that are not attacks", () => {
  const harmless = { atk: "throw" as const, tags: [] };
  it("feeds the boss with kindness and hits the speaker with weakness", () => {
    for (const w of ["birthday cake", "hug", "love potion", "thank you", "I'm sorry"]) expect(sideOf(w, harmless), w).toBe("gift");
    for (const w of ["nap", "I give up", "homework", "no idea", "burn me", "slap my own face"]) expect(sideOf(w, harmless), w).toBe("self");
    for (const w of ["rubber duck", "grand piano", "exploding cake", "napalm", "tax audit", "kiss of death"]) expect(sideOf(w, harmless), w).toBe("foe");
  });
  it("listens to the AI only when the thing itself is harmless", () => {
    expect(sideOf("warm bath", harmless, "gift")).toBe("gift");
    expect(sideOf("meteor", { atk: "drop", tags: ["heavy"] }, "gift")).toBe("foe");
  });
  it("does no damage, and heals or stings instead", () => {
    const gift = resolveHit(wordWeapon("birthday cake"), BOSSES.rustalot, []);
    expect(gift).toMatchObject({ amount: 0, side: "gift", verdict: "gift", stings: 0 });
    expect(gift.feeds).toBeGreaterThan(100);
    const nap = resolveHit(wordWeapon("nap"), BOSSES.champion, []);
    expect(nap).toMatchObject({ amount: 0, side: "self", feeds: 0 });
    expect(nap.stings).toBeGreaterThan(10);
  });
  it("still works on a boss with a weakness for it", () => {
    const letter = STARTER_BY_KEY.get(ideaKey("love letter"))!;
    expect(resolveHit(letter, BOSSES.champion, []).verdict).toBe("weak");
    expect(resolveHit(letter, BOSSES.rustalot, []).side).toBe("gift");
  });
  it("has no hint that would backfire", () => {
    for (const b of Object.values(BOSSES)) for (const h of b.hints) expect(resolveHit(moveRecipe(h)!, b, []).side, h).toBe("foe");
  });
});
