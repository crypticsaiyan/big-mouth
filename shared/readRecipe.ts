import { assemble } from "./blueprint";
import { BOOST, BOOSTS, gearBoost } from "./boosts";
import { direct, soundsLikePower } from "./scene";
import { titleOf } from "./idea";
import { twistOnMove } from "./moves";
import { iconFor, shapeOf } from "./shapeWords";
import { sideOf } from "./temper";
import { ATTACKS, clamp, ELEMENTS, includes, MATERIALS, TAGS, type Attack, type Element, type Material, type Recipe, type Tag } from "./recipe";

const MIN_PARTS = 2;

/** What a thing is made of and what it does say something about it, even when the AI forgets the tag. */
const IMPLIED: Partial<Record<Material | Element | Attack, Tag>> = {
  metal: "metal", gold: "metal", wood: "wooden", stone: "stone", glass: "glass", food: "food", plant: "plant", cloth: "cloth", paper: "paper", ice: "cold", slime: "gross",
  fire: "fire", water: "water", electric: "electric", poison: "poison", sticky: "sticky", wind: "wind", sound: "sound", light: "light", dark: "dark", bomb: "explosive", charge: "vehicle",
};

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/[\u2013\u2014]/g, ", ").replace(/[<>{}[\]\\]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "";

export type ParseResult =
  | { ok: true; recipe: Recipe }
  | { ok: false; reason: "refused" | "nonsense" | "invalid"; detail: string };

/** Reads the JSON object, even one cut off in the middle of the parts list, which is always last. */
function readObject(answer: string): Record<string, unknown> | null {
  const start = answer.indexOf("{");
  if (start < 0) return null;
  // The small model sometimes doubles a quote before a key.
  const body = answer.slice(start).replace(/,""(?=[a-z]+":)/g, ',"');
  const listed = body.lastIndexOf('",');
  for (const attempt of [body.slice(0, body.lastIndexOf("}") + 1), listed > 0 ? `${body.slice(0, listed + 1)}]}` : ""]) {
    try {
      const value: unknown = JSON.parse(attempt);
      if (value && typeof value === "object") return value as Record<string, unknown>;
    } catch {
      // Try the rescued version, then give up.
    }
  }
  return null;
}

const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Turns the AI's answer into a Recipe or rejects it. Small slips are repaired, too few usable parts is a rejection. The name stays what the player said: the AI may only fix capitals and apostrophes.
 * `sure` means that the words are an attack for certain, so the AI has no say in that.
 */
export function readRecipe(answer: string, shout: string, sure = false): ParseResult {
  const raw = readObject(answer);
  if (!raw) return { ok: false, reason: "invalid", detail: "no readable JSON" };
  if (raw.ok === false && raw.why === "nonsense") return { ok: false, reason: sure ? "invalid" : "nonsense", detail: "model sees no attack" };
  if (raw.ok === false) return { ok: false, reason: "refused", detail: "model refused the idea" };
  // Anything can at least be thrown.
  let atk: Attack = includes(ATTACKS, raw.atk) ? raw.atk : "throw";
  // The AI loves swarms. A cheese wheel is not one: only animals, things on the wind and plurals are.
  const herd = /[^s]s( |$)|swarm|flock|pack|army|horde/.test(shout) || ["fish", "bird", "bee", "paw"].includes(iconFor(shout) ?? "") || raw.el === "wind";
  if (atk === "swarm" && !herd) atk = Number(raw.size) >= 4 || /giant|huge|big/.test(shout) ? "drop" : "throw";
  // "Cheese fireball" is still a fireball: the AI adds the cheese, the move stays.
  const twist = twistOnMove(shout);
  if (twist) atk = twist.atk;
  else if (soundsLikePower(shout)) atk = "power";
  // Something for the player's own body, unless their words say otherwise: a love potion is still a present.
  const harmless = !twist && !soundsLikePower(shout) && sideOf(shout, { atk: "guard", tags: [] }) === "foe";
  const picked = includes(BOOSTS, raw.boost) && raw.side !== "gift" && raw.side !== "self" && atk !== "power" ? raw.boost : null;
  const boost = harmless ? (gearBoost(shout) ?? picked) : null;
  if (boost) atk = "guard";
  const parts = assemble(Array.isArray(raw.parts) ? raw.parts.slice(0, 12) : [], atk, shout);
  // A power can do without an object: then the words themselves hang in the air until it goes off.
  if (parts.length < MIN_PARTS && atk !== "power" && !twist) return { ok: false, reason: "invalid", detail: `only ${parts.length} usable parts` };

  const int = (key: string, lo: number, hi: number, fallback: number) => {
    const n = Number(raw[key]);
    return Number.isFinite(n) && raw[key] !== null ? clamp(Math.round(n), lo, hi) : fallback;
  };
  const el: Element = boost ? BOOST[boost].el : includes(ELEMENTS, raw.el) ? raw.el : "none";
  const mat: Material = includes(MATERIALS, raw.mat) ? raw.mat : "plastic";
  const listed = (Array.isArray(raw.tags) ? raw.tags : []).filter((t): t is Tag => includes(TAGS, t));
  const implied = [IMPLIED[mat], IMPLIED[el], IMPLIED[atk]].filter((t): t is Tag => t !== undefined);
  const said = text(raw.name, 44);
  const tags = [...new Set([...listed.slice(0, 5), ...implied])].slice(0, 6);
  const side = boost ? "boost" : sideOf(shout, { atk, tags }, sure ? undefined : raw.side);
  // Presents and mishaps are no attacks, unless the words around them were: "throw a cake".
  if (!sure && (side === "gift" || side === "self")) return { ok: false, reason: "nonsense", detail: `works as ${side}` };

  return {
    ok: true,
    recipe: {
      name: letters(said) === letters(shout) ? said : titleOf(shout),
      base: text(raw.base, 24).toLowerCase() || shout.split(" ").at(-1)!,
      atk,
      el,
      mat,
      size: int("size", 1, 5, 2),
      wt: int("wt", 1, 5, 2),
      n: int("n", 1, 12, 1),
      ammo: (typeof raw.ammo === "string" && shapeOf(raw.ammo.toLowerCase())) || "ball",
      tags,
      line: text(raw.line, 70),
      parts,
      ...(boost ? { side } : sideOf(shout, { atk, tags }) !== "foe" && { side: "foe" as const }),
      ...(boost && { boost }),
      ...(twist && !boost && { move: twist.move }),
      ...(atk === "power" && { scene: direct(Array.isArray(raw.scene) ? raw.scene : [], shout, el) }),
    },
  };
}
