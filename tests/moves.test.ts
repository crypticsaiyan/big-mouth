import { describe, expect, it } from "vitest";
import { FIGHT_WORDS, MOVES, moveRecipe } from "../shared/moves";
import { readRecipe } from "../shared/readRecipe";
import { LISTEN } from "../src/engine/duel/bot";
import { wordWeapon } from "../shared/wordWeapon";

describe("real moves", () => {
  it("knows every attack it suggests", () => {
    for (const w of FIGHT_WORDS) expect(moveRecipe(w), w).not.toBeNull();
    expect(new Set(FIGHT_WORDS.map((w) => moveRecipe(w)!.move)).size).toBeGreaterThan(MOVES.length * 0.8);
  });
  it.each([
    ["punch him", "punch", "none"], ["thunder punch", "punch", "electric"], ["flying kick", "kick", "none"], ["fireball", "ball", "fire"], ["shoot him in the face", "bullets", "none"],
    ["AK47", "bullets", "none"], ["throw a grenade", "grenade", "fire"], ["holy sword", "cut", "light"], ["poison arrow", "arrow", "poison"], ["shark attack", "bite", "none"], ["lightning strike", "bolt", "electric"],
  ])("hears %s", (said, move, el) => expect(moveRecipe(said)).toMatchObject({ move, el }));
  it("leaves things and big scenes to the forge", () => {
    for (const w of ["ice cream", "fire truck", "wall clock", "rock music", "wet sock", "kick me", "dimension slash", "domain expansion", "giant fist", "black hole"]) expect(moveRecipe(w), w).toBeNull();
  });
  it("turns a move with a twist into that move, with the thing the forge built", () => {
    const read = readRecipe('{"ok":true,"name":"Cheese Fireball","base":"cheese","atk":"throw","el":"fire","mat":"food","size":3,"wt":2,"n":1,"tags":["food"],"line":"Hot.","parts":["ball 0 0 0 1 1 1 0 0 0 ffc52e"]}', "cheese fireball");
    expect(read).toMatchObject({ ok: true, recipe: { move: "ball" } });
  });
  it("answers at once, without a model", () => expect(wordWeapon("uppercut")).toMatchObject({ move: "uppercut", atk: "swing" }));
  it("fits the listening list of the microphone", () => expect(LISTEN.length).toBeLessThanOrEqual(100));
});
