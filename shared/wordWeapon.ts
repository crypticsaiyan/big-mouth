import { boostRecipe, gearBoost } from "./boosts";
import { titleOf } from "./idea";
import { moveRecipe } from "./moves";
import { direct, elementOf, soundsLikePower } from "./scene";
import type { Recipe, Tag } from "./recipe";
import { sideOf } from "./temper";

/**
 * When the forge is down, slow or offline, the word itself is the weapon: the engine throws your giant 3D letters.
 * Keywords still pick an attack and tags, so boss weaknesses keep working.
 */
const HINTS: [RegExp, Partial<Recipe>, Tag[]][] = [
  [/water|hose|rain|ocean|sea|river|wave|shower|wet/, { el: "water" }, ["water"]],
  [/ice|frozen|snow|cold|freez|frost/, { el: "ice", mat: "ice" }, ["cold"]],
  [/fire|lava|flame|burn|volcano|hot\b/, { el: "fire" }, ["fire"]],
  [/electr|battery|lightning|thunder|taser|shock/, { el: "electric" }, ["electric"]],
  [/magnet/, { mat: "metal" }, ["magnetic"]],
  [/bread|bagu|toast|bun|croissant|bagel/, { mat: "food", atk: "swing" }, ["bread", "food"]],
  [/spoon|fork|knife|ladle|spatula/, { mat: "metal", atk: "swing" }, ["cutlery"]],
  [/glue|honey|syrup|gum|tape|slime|jam/, { el: "sticky" }, ["sticky"]],
  [/soap|mop|bleach|sponge|dishwasher|vacuum|toothbrush/, {}, ["cleaning"]],
  [/acid|vinegar|lemon/, { el: "poison" }, ["acid"]],
  [/\b(bees?|wasps?|hornets?|ants?|birds?|rats?|cats?|dogs?|goose|geese|squirrels?|swarm)\b/, { atk: "swarm", n: 8 }, ["animal"]],
  [/sword|blade|axe|saber|katana|knife/, { atk: "swing", mat: "metal" }, ["blade"]],
  [/\b(bat|club|mace|staff|crowbar|hammer|chair|frying pan)\b/, { atk: "swing", mat: "wood" }, ["blunt"]],
  [/gun|rifle|pistol|cannon|shooter/, { atk: "shoot", n: 7, mat: "metal" }, ["bullet"]],
  [/bomb|nuke|grenade|dynamite|explo/, { atk: "bomb", el: "fire" }, ["explosive"]],
  [/car|truck|train|bus|tank|horse|bull|tractor/, { atk: "charge", size: 5, wt: 5 }, ["vehicle", "heavy"]],
  [/song|music|guitar|drum|scream|opera|kazoo/, { atk: "beam", el: "sound" }, ["music", "sound"]],
  [/love|hug|kiss|therapy|sandwich|blanket/, { atk: "guard", el: "light" }, ["love"]],
];

export function wordWeapon(shout: string): Recipe {
  const known = moveRecipe(shout) ?? boostRecipe(shout);
  if (known) return known;
  const base = shout.split(" ").at(-1) ?? shout;
  const recipe: Recipe = {
    name: titleOf(shout),
    base,
    atk: shout.length % 3 === 0 ? "drop" : "throw",
    el: "none",
    mat: "stone",
    size: 3,
    wt: 3,
    n: 1,
    ammo: "ball",
    tags: [],
    line: "No blueprint. The word itself will do.",
    parts: [],
  };
  const tags = new Set<Tag>(["heavy"]);
  for (const [pattern, patch, more] of HINTS) {
    if (!pattern.test(shout)) continue;
    Object.assign(recipe, patch);
    more.forEach((t) => tags.add(t));
  }
  recipe.tags = [...tags].slice(0, 6);
  // Powers do not need the AI: the words say enough to put on a scene.
  if (soundsLikePower(shout)) {
    const el = elementOf(shout);
    Object.assign(recipe, { atk: "power", el, line: "Some words need no blueprint.", scene: direct([], shout, el) });
  }
  const side = sideOf(shout, recipe);
  const gear = side === "foe" && recipe.atk !== "power" ? gearBoost(shout) : null;
  if (gear) return boostRecipe(shout, gear)!;
  if (side !== "foe") recipe.side = side;
  return recipe;
}
