import { describe, expect, it } from "vitest";
import { boostRecipe } from "../shared/boosts";
import { duelHit } from "../shared/duel";
import { itemHurt, itemOf } from "../shared/items";
import { FIGHT_WORDS, moveRecipe } from "../shared/moves";

const item = (word: string) => {
  const r = moveRecipe(word) ?? boostRecipe(word);
  return r && itemOf(r, duelHit(r, []).amount);
};

describe("things to pick up", () => {
  it.each([
    ["sword", "melee"], ["ice sword", "melee"], ["katana", "melee"], ["battle axe", "melee"], ["war hammer", "melee"], ["trident", "melee"], ["excalibur", "melee"],
    ["pistol", "gun"], ["machine gun", "gun"], ["shotgun", "gun"], ["ak 47", "gun"], ["sniper rifle", "gun"], ["bow and arrow", "gun"], ["throwing knives", "gun"], ["laser gun", "gun"],
    ["rocket launcher", "rocket"], ["bazooka", "rocket"], ["dragon wings", "wings"], ["jetpack", "wings"],
  ])("%s is a %s", (word, grip) => expect(item(word)?.grip).toBe(grip));
  it("leaves what a body or the sky does alone", () => {
    for (const w of ["uppercut", "sword slash", "fireball", "headshot", "laser beam", "homing missile", "grenade", "lightning strike", "shark attack", "iron armor", "body slam"]) expect(item(w), w).toBeNull();
  });
  it("is worth more than a sure hit, but only if most of it lands", () => {
    for (const w of FIGHT_WORDS) {
      const it = item(w), { amount } = duelHit(moveRecipe(w)!, []);
      if (!it) continue;
      const all = itemHurt(it, it.uses, 1);
      expect(all, w).toBeGreaterThan(amount * 1.4);
      expect(all, w).toBeLessThan(60);
      expect(itemHurt(it, Math.ceil(it.uses / 3), 1), w).toBeLessThan(amount * 1.4);
    }
  });
  it("builds things nobody has thought of", () => {
    const r = { ...moveRecipe("sword")!, name: "Frying Pan", move: undefined, atk: "swing" as const };
    expect(itemOf(r, 15)?.grip).toBe("melee");
    expect(itemOf({ ...r, name: "Toaster", atk: "shoot" }, 15)?.grip).toBe("gun");
    expect(itemOf({ ...r, name: "Bowling Ball", atk: "throw" }, 15)).toBeNull();
    expect(itemOf({ ...r, name: "Birthday Cake", side: "gift" }, 0)).toBeNull();
  });
});
