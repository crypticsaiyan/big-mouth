import { describe, expect, it } from "vitest";
import { BOOST_WORDS, BOOSTS, boostRecipe, boostSaid, gearBoost } from "../shared/boosts";
import { BOSSES } from "../shared/bosses";
import { duelHit } from "../shared/duel";
import { ideaKey } from "../shared/idea";
import { FIGHT_WORDS, moveRecipe } from "../shared/moves";
import { resolveHit } from "../shared/power";
import { readRecipe } from "../shared/readRecipe";
import { senseOf } from "../shared/sense";

describe("words that make you stronger", () => {
  it.each([
    ["energy drink", "speed"], ["super speed", "speed"], ["heal me", "heal"], ["give me a health potion", "heal"], ["iron armor", "armor"], ["wings", "fly"], ["make me fly", "fly"], ["I can fly", "fly"], ["jetpack", "fly"], ["dragon wings", "fly"],
    ["super saiyan", "rage"], ["giant me", "giant"], ["shrink", "tiny"], ["invisibility cloak", "ghost"], ["uno reverse card", "mirror"], ["life steal", "vampire"], ["decoys", "clones"], ["cactus suit", "thorns"], ["slow motion", "slow"], ["pogo stick", "jump"],
    ["teleport", "blink"], ["teleport behind you", "blink"], ["make me big", "giant"], ["Make me really, really big!", "giant"], ["I want to be a giant", "giant"], ["turn me into a giant", "giant"], ["make me 10 times bigger", "giant"], ["huge", "giant"],
    ["make me small", "tiny"], ["become small", "tiny"], ["make me fast", "speed"], ["I am super fast", "speed"], ["make me super strong", "rage"], ["make me tough", "armor"], ["let me fly", "fly"], ["give me wings", "fly"], ["make me invisible", "ghost"],
    ["heal myself", "heal"], ["clone myself", "clones"], ["cover me in spikes", "thorns"], ["make him slow", "slow"], ["slow him down", "slow"], ["make me bouncy", "jump"], ["instant transmission", "blink"], ["shadow clone jutsu", "clones"],
  ])("hears %s", (said, boost) => expect(boostSaid(said)).toBe(boost));
  it("takes a wish for the same idea however it is put", () => {
    expect(new Set(["make me big", "I want to be huge", "grow giant"].map(ideaKey)).size).toBe(1);
    expect(ideaKey("make me small")).not.toBe(ideaKey("make me big"));
    expect(boostRecipe("make me big")).toMatchObject({ name: "Grow Giant", boost: "giant" });
    for (const w of ["make me big", "huge", "make me fast", "make me strong"]) expect(senseOf(w), w).toBe("valid");
    for (const w of ["short", "large", "make me", "make him big"]) expect(senseOf(w), w).not.toBe("valid");
  });
  it("leaves attacks, scenes and things alone", () => {
    for (const w of [...FIGHT_WORDS, "giant fist", "flying kick", "iron fist", "speed bump", "ghost train", "vampire bite", "mirror ball", "time stop", "dimension slash", "big bang", "big punch", "fast punch", "wing slash", "make him small", "shrink him", "huge rock", "strong kick", "chicken wing cannon"]) expect(boostSaid(w), w).toBeNull();
  });
  it.each([
    ["cheetah legs", "speed"], ["roller skates on fire", "speed"], ["bubble wrap suit", "armor"], ["titanium underwear", "armor"], ["bouncy castle shoes", "jump"], ["hot air balloon ride", "fly"], ["golden wings", "fly"],
    ["protein pancake", "rage"], ["evil twin brothers", "clones"], ["my grandma's blessing", "heal"], ["needle jacket", "thorns"],
  ])("knows gear nobody has thought of: %s", (said, boost) => expect(gearBoost(said)).toBe(boost));
  it("does not wear food, lawyers or bombs", () => {
    for (const w of ["chicken wings", "lawsuit", "law suit", "exploding vest", "energy ball", "twin blades", "laser helmet", "old shoe", "artillery shell"]) expect(gearBoost(w), w).toBeNull();
  });
  it("suggests one for every kind, and never something that is also an attack", () => {
    expect(new Set(BOOST_WORDS.map((w) => boostSaid(w))).size).toBeGreaterThan(BOOSTS.length - 3);
    for (const w of BOOST_WORDS) expect(moveRecipe(w), w).toBeNull();
  });
  it("hurts nobody, and the same trick again is worth half", () => {
    const wings = boostRecipe("wings")!, jet = boostRecipe("jetpack")!;
    const first = duelHit(wings, []);
    expect(first).toMatchObject({ side: "boost", amount: 0, feeds: 0, stings: 0 });
    expect(duelHit(jet, [{ key: "wing", name: "Wings", recipe: wings }]).seconds).toBe(first.seconds! / 2);
    expect(resolveHit(wings, BOSSES.soup, [])).toMatchObject({ side: "boost", amount: 0 });
  });
  it("lets the AI decide for new ideas, but not turn a present or an attack into one", () => {
    const answer = (boost: string, side = "boost") => JSON.stringify({ ok: true, name: "x", base: "x", atk: "guard", el: "none", mat: "cloth", size: 3, wt: 1, n: 1, side, boost, tags: ["cloth"], line: "Up.", parts: ["ball top round 5 red", "box bottom round 2 brown"] });
    expect(readRecipe(answer("fly"), "bouncy castle ride")).toMatchObject({ ok: true, recipe: { side: "boost", boost: "fly", atk: "guard" } });
    for (const w of ["birthday cake", "nap", "cheese fireball"]) expect(readRecipe(answer("heal"), w)).not.toMatchObject({ recipe: { side: "boost" } });
    expect(readRecipe(answer("laser"), "lamp")).not.toMatchObject({ recipe: { side: "boost" } });
  });
});
