import type { Attack, Recipe, Tag } from "./recipe";

/**
 * Who a word works for:
 *   foe   it hurts the rival
 *   boost it makes the speaker stronger, see boosts.ts
 *   gift  it is kind, tasty or healing
 *   self  it is about being weak, tired or beaten
 * The last two are no attacks: sense.ts turns them away before anything appears. They stay in the list because old
 * matches and armory entries still carry them.
 */
export const SIDES = ["foe", "gift", "self", "boost"] as const;
export type Side = (typeof SIDES)[number];

/** One violent word turns a present back into a weapon: "cake" feeds the boss, "exploding cake" does not. */
const ARMED = /bomb|explo|dynamite|grenade|nuclear|nuke|poison|toxic|rotten|killer|deadly|death|doom|evil|angry|cursed|burning|flaming|acid|gun|cannon|laser|sword|blade|knife|spiked?|razor|chainsaw|punch|kick|slap|attack|strike|smash|crush|slash|blast|storm|frozen|giant|flying|zombie|vampire/;

const GIFT = new RegExp(
  "\\b(" +
    "hugs?|cuddles?|kiss(es)?|massage|spa( day)?|blanket|teddy bear|lullaby|compliments?|praise|apolog(y|ies|ize)|sorry|thank you|thanks|please|forgiveness|friend(s|ship)?|best friends?|true love|love|i love you|peace|world peace|truce|" +
    "therapy|therapist|love potion|" +
    "cakes?|birthday( cake| party)?|cookies?|ice cream|chocolates?|candy|dessert|cupcakes?|snacks?|breakfast|dinner|lunch|tea|milkshake|" +
    "presents?|gifts?|gift card|bouquet|flowers|roses?|rainbows?|sunshine|trophy|medal|pay rise|raise|promotion|holiday|vacation|good luck|happy birthday" +
    ")\\b",
);

const SELF = new RegExp(
  "\\b(" +
    "surrender|white flag|i give up|give up|i quit|quitting|i lose|losing|defeat|mercy|run away|running away|sleep(ing|y)?|nap|bedtime|yawn|tired|lazy|laziness|boredom|bored|" +
    "homework|monday( morning)?|silence|nothing|mistakes?|headache|hiccups|stage fright|fear|panic|cowardice|blindfold|broken leg|bad luck|excuses?|procrastination|writers block|forgetting|no idea|i dont know|idk|umm+|uh+|hello|hi|hey" +
    ")\\b",
);

/** Violence pointed the wrong way. */
const AT_ME = /\b(my ?self|(hit|punch|slap|bite|burn|freeze|hurt|poison|stab|shoot|kick|smash|crush|kill|destroy|attack) me|my own (head|face|foot|feet|leg|hand|toe|nose))\b/;

/** "Punch myself". */
export const atMe = (said: string): boolean => AT_ME.test(said);
/** Kind words and weak ones. Expects small letters without apostrophes. */
export const misfires = (said: string): boolean => GIFT.test(said) || SELF.test(said);

/** For words that passed sense.ts. "Throw a cake" leaves only "Cake" as the name, and that must not turn it back into a present. */
export const asAttack = (recipe: Recipe): Recipe =>
  recipe.boost || (recipe.side ?? sideOf(recipe.name, recipe)) === "foe" ? recipe : { ...recipe, side: "foe" };

const VIOLENT_MOVES = new Set<Attack>(["shoot", "bomb", "charge", "swarm", "drop", "power"]);
const VIOLENT_TAGS = new Set<Tag>(["blade", "blunt", "pierce", "bullet", "explosive", "acid", "poison", "fire", "electric", "heavy", "vehicle", "magnetic"]);

/** The player's words decide first. The AI's opinion only counts when the thing itself is harmless. */
export function sideOf(shout: string, recipe: Pick<Recipe, "atk" | "tags">, opinion?: unknown): Side {
  const said = shout.toLowerCase().replace(/['’]/g, "");
  if (AT_ME.test(said)) return "self";
  if (ARMED.test(said)) return "foe";
  if (GIFT.test(said)) return "gift";
  if (SELF.test(said)) return "self";
  if (opinion !== "gift" && opinion !== "self") return "foe";
  return VIOLENT_MOVES.has(recipe.atk) || recipe.tags.some((t) => VIOLENT_TAGS.has(t)) ? "foe" : opinion;
}
