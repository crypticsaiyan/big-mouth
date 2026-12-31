import { cleanShout, ideaKey, titleOf } from "./idea";
import type { Element, Recipe } from "./recipe";

/**
 * Words that make the speaker stronger instead of hurting the rival: "energy drink", "jetpack", "iron armor".
 * Known phrases work at once. For everything else the AI picks one of these for the thing it was asked to build.
 */
export const BOOSTS = ["speed", "heal", "armor", "fly", "rage", "giant", "tiny", "ghost", "mirror", "vampire", "clones", "thorns", "slow", "jump", "blink"] as const;
export type Boost = (typeof BOOSTS)[number];

export interface BoostRules {
  /** What the player reads. */
  title: string;
  tells: string;
  /** For the AI: which ideas belong here. */
  like: string;
  el: Element;
  color: string;
  /** How long it lasts. Zero is over at once. */
  seconds: number;
  /** Health given back at once. */
  heals?: number;
  /** Multiplies what the speaker's words do. */
  deals?: number;
  /** Multiplies what hurts the speaker. */
  takes?: number;
  /** Part of the damage done that comes back as health. */
  drinks?: number;
  /** Part of the damage taken that also hurts whoever did it. */
  stings?: number;
  /** Multiplies running, jumping and the size of the body. */
  run?: number;
  spring?: number;
  size?: number;
}

export const BOOST: Record<Boost, BoostRules> = {
  speed: { title: "Speed", tells: "Run half again as fast.", like: "energy drink, sneakers, roller skates", el: "electric", color: "#ffe14a", seconds: 9, run: 1.5 },
  heal: { title: "Health", tells: "Health comes back.", like: "medicine, hot soup for me", el: "light", color: "#7df0a8", seconds: 0, heals: 28 },
  armor: { title: "Armor", tells: "Every hit does half.", like: "helmet, bulletproof vest, turtle shell", el: "light", color: "#cfe0ff", seconds: 10, takes: 0.5 },
  fly: { title: "Flying", tells: "Hold Space to climb, click to dive down.", like: "wings, hot air balloon, magic carpet, helicopter hat", el: "wind", color: "#bff3ff", seconds: 9 },
  rage: { title: "Rage", tells: "Your words hit half again as hard.", like: "protein shake, war paint, gym", el: "fire", color: "#ff5a2a", seconds: 9, deals: 1.5 },
  giant: { title: "Giant", tells: "Big, slow and hard to hurt.", like: "growth potion, giant me", el: "magic", color: "#c58bff", seconds: 9, deals: 1.3, takes: 0.75, run: 0.85, spring: 1.15, size: 1.65 },
  tiny: { title: "Tiny", tells: "Quick and hard to hit.", like: "shrink ray on me, ant suit", el: "magic", color: "#ff9be8", seconds: 9, deals: 0.85, run: 1.3, size: 0.5 },
  ghost: { title: "Invisible", tells: "Attacks lose track of you.", like: "invisibility cloak, camouflage", el: "dark", color: "#b9a7ff", seconds: 7 },
  mirror: { title: "Mirror", tells: "The next hit flies back.", like: "mirror, tennis racket that returns shots", el: "ice", color: "#a5ecff", seconds: 12 },
  vampire: { title: "Vampire", tells: "Damage you do heals you.", like: "vampire fangs, leech, mosquito suit", el: "dark", color: "#ff2f56", seconds: 11, drinks: 0.5 },
  clones: { title: "Clones", tells: "Four of you. Nobody can tell who is real.", like: "decoy, hologram, twins", el: "magic", color: "#8fd0ff", seconds: 13 },
  thorns: { title: "Thorns", tells: "Whoever hits you gets hurt too.", like: "cactus suit, hedgehog, spiky jacket", el: "poison", color: "#a6e22e", seconds: 11, stings: 0.4 },
  slow: { title: "Slow motion", tells: "The rival moves at half speed.", like: "slow motion, sleepy gas for the rival, snail curse", el: "magic", color: "#9d7bff", seconds: 6 },
  jump: { title: "High jump", tells: "Jump right over attacks.", like: "trampoline shoes, pogo stick, frog legs", el: "wind", color: "#9dff8a", seconds: 11, spring: 1.6, run: 1.1 },
  blink: { title: "Teleport", tells: "Behind them at once. Shift teleports too, and your next word hits harder.", like: "teleporter, warp shoes, wormhole pocket", el: "magic", color: "#4dffd0", seconds: 8 },
};

/** Phrases as people say them. Compared by their idea, so "super speed" is "speed" and "health potions" is "health potion". */
const SAID: Record<Boost, string> = {
  speed: "speed, super speed, speed boost, speed up, faster, run fast, run faster, sprint, haste, turbo, turbo boost, nitro, nitro boost, sonic speed, light speed, lightning speed, flash, energy drink, red bull, coffee, espresso, caffeine, sugar rush, roller skates, rollerblades, running shoes, sneakers, skateboard, quick feet, dash, speed potion, swiftness, agility, quicksilver",
  heal: "heal, heal me, healing, health, more health, full health, extra health, health boost, health potion, healing potion, health pack, healing spell, healing light, medkit, med kit, medicine, medic, first aid, first aid kit, bandage, band aid, doctor, nurse, vitamin, vaccine, potion, regenerate, regeneration, regen, recover, recovery, extra life, second wind, holy water, elixir, chicken soup, phoenix down, restore health, revive",
  armor: "armor, armour, body armor, iron armor, steel armor, diamond armor, knight armor, full armor, armor up, plate armor, chainmail, iron skin, steel skin, stone skin, diamond skin, hard skin, iron man suit, iron suit, power armor, bulletproof vest, helmet, tough skin, defense boost, defence boost, unbreakable, indestructible, invincible, invincibility, god mode, tank mode, turtle shell, resistance, protection, vibranium suit, exoskeleton, mech suit",
  fly: "fly, flying, flight, wing, angel wing, dragon wing, bat wing, demon wing, eagle wing, butterfly wing, fire wing, phoenix wing, grow wing, jetpack, jet pack, rocket boots, rocket shoes, hover, hover boots, hoverboard, levitate, levitation, magic carpet, flying carpet, broomstick, flying broom, hot air balloon, balloon, parachute, glider, hang glider, wingsuit, anti gravity, zero gravity, no gravity, superman, cape, superhero cape, helicopter hat, propeller hat, pegasus, soar",
  rage: "rage, rage mode, berserk, berserker, berserk mode, fury, strength, super strength, stronger, power up, power boost, attack boost, damage boost, double damage, triple damage, muscle, protein shake, steroid, adrenaline, adrenaline rush, super saiyan, ultra instinct, beast mode, hulk, hulk mode, war paint, battle rage, overdrive, kaioken, gear second, final form, strength potion, spinach, limit break, bankai mode, demon mode, monster mode",
  giant: "giant, giant me, grow, grow big, grow giant, become giant, get big, giant mode, giant form, growth potion, mega mushroom, super mushroom, enlarge, titan form, colossus, bigger me, embiggen",
  tiny: "tiny, shrink, shrink me, tiny me, get small, become small, mini me, ant man, tiny mode, mouse mode, shrink potion, miniature, shrinking potion",
  ghost: "invisible, invisibility, invisibility cloak, invisible cloak, cloak, stealth, stealth mode, vanish, disappear, camouflage, camo, ghost, ghost mode, ghost form, hide, hide me, ninja vanish, chameleon, shadow form, intangible, phase, smoke screen",
  mirror: "mirror, reflect, reflection, reflector, mirror shield, magic mirror, counter, counter attack, counterattack, deflect, reverse card, uno reverse, uno reverse card, reverse, return to sender, boomerang shield, karma, no you",
  vampire: "vampire, vampire mode, vampire fang, vampirism, life steal, lifesteal, steal health, steal life, drain life, life drain, leech, blood lust, bloodlust, dracula, soul drain, drink blood, health steal",
  clones: "decoy, hologram, clone, shadow clone, shadow clone jutsu, clone army, army of clones, clones attack, fake me, fake body, clone me, clone myself, copy me, copy myself, mirror image, twin, triplet, doppelganger, body double, duplicate, duplicate me, multiply me, split, multiply, illusion",
  thorns: "thorn, thorn armor, spike armor, spiked armor, spiky armor, cactus suit, cactus armor, porcupine, hedgehog, spiky suit, spiky skin, electric fence, barbed wire, spike suit, prickly, cover me in spike, cover myself in spike, spike on my body, spike all over me, grow spike",
  slow: "slow motion, slow mo, slowmo, slow down, slow time, slow down time, bullet time, matrix, matrix mode, slow him down, slow them down, slow her down, time slow, snail curse, slowness, slow rival, slow curse, slow the rival, slow everything",
  jump: "high jump, super jump, jump boost, moon jump, jump high, jump higher, spring, spring shoes, spring boots, moon boots, moon shoes, pogo stick, trampoline shoes, trampoline, kangaroo, kangaroo legs, frog legs, bunny hop, double jump, bouncy shoes, jump, leap, low gravity, moon gravity",
  blink: "teleport, teleportation, teleporter, teleport me, teleport behind you, teleport behind him, teleport behind them, teleport away, instant teleport, blink, flash step, shadow step, shunpo, sonido, warp, warp speed, warp drive, warp jump, instant transmission, flying raijin, flying thunder god, body flicker, apparate, nightcrawler, beam me up, quantum leap, ender pearl, behind you, nothing personal, step through space, portal jump, portal hop",
};
/** Words around it that change nothing: "give me", "activate", "for myself". */
const AROUND = new Set("me my myself i im make give let want turn into become activate use mode power up boost some more a the of get on to for with now please go be am can drink eat wear put full max maximum spell potion magic".split(" "));

/** As it was said, and by its idea. "Giant me" and "tiny me" are the same idea ("me"), so those only count as said. */
const exact = new Map<string, Boost>(), phrases = new Map<string, Boost>();
for (const b of BOOSTS)
  for (const raw of SAID[b].split(", ")) {
    const key = ideaKey(raw);
    exact.set(raw, b);
    if (key.split(" ").some((w) => !AROUND.has(w))) phrases.set(key, b);
  }

/** The boost somebody asked for in words the game knows, or null. */
export function boostSaid(raw: string): Boost | null {
  const said = cleanShout(raw), words = ideaKey(said).split(" ").filter(Boolean);
  const whole = exact.get(said) ?? phrases.get(words.join(" "));
  if (whole) return whole;
  // Otherwise the longest phrase in it counts, when the rest says nothing.
  for (let length = words.length - 1; length > 0; length--)
    for (let i = 0; i + length <= words.length; i++) {
      const hit = phrases.get(words.slice(i, i + length).join(" "));
      if (hit && [...words.slice(0, i), ...words.slice(i + length)].every((w) => AROUND.has(w))) return hit;
    }
  return null;
}

/**
 * New ideas still end in a thing people know how to wear, ride or drink: "cheetah legs", "bubble wrap suit". The small
 * AI likes to make weapons out of those, so here the noun decides what it does, and the AI only what it looks like.
 */
const GEAR: [Boost, RegExp][] = [
  ["ghost", /\binvisib\w+ \w+$|\b(cloak|disguise)$/],
  ["mirror", /\b(mirror|reflect\w+) (suit|armou?r|coat|skin|cape|jacket)$/],
  ["thorns", /\b(spik\w+|spiny|cactus|needle|thorny|hedgehog|porcupine|barbed wire) (suit|armou?r|coat|skin|jacket|dress|vest)$/],
  ["jump", /\b(bounc\w+|spring\w*|pogo|trampoline|frog|kangaroo|bunny|rabbit|grasshopper|flea|moon)( castle)? (shoes|boots|legs|feet|pants|socks|sneakers)$/],
  ["fly", /\b(rocket|jet|hover|flying|cloud|helicopter|propeller|balloon) (shoes|boots|skates|pants|hat|cape|backpack|shorts|suit)$|\b(wings|parachute|wingsuit|jetpack|air balloon|(balloon|carpet|dragon|eagle|broom|cloud|unicorn|pegasus) ride)$/],
  ["speed", /\b(fast|quick|speedy|cheetah|horse|robot|bionic|ostrich|gazelle|turbo|running|racing) (shoes|boots|legs|feet|pants|socks|sneakers)$|\b(skates|sneakers)$|\b(energy|caffeine|sugar) (bar|drink|gel|shake|smoothie|pill|pills|rush)$/],
  ["rage", /\b(protein|steroid|spinach|creatine|muscle|testosterone) \w+$/],
  ["armor", /\b(suit|armou?r|vest|helmet|turtle shell|underwear|chainmail|exoskeleton|force field)$/],
  ["clones", /\b(twins?( brothers?| sisters?)?|clones|holograms?|decoys?|body doubles?)$/],
  ["blink", /\b(teleport\w*|warp|blink) (\w+)$/],
  ["heal", /\b(blessing|bandages?|medicine|first aid \w+|healing \w+)$/],
];
/** Food, law and violence that only sound like gear. */
const NOT_GEAR = /\b(chicken|buffalo|hot wings|law|broken|bomb|nuke|nuclear|poison\w*|toxic|rotten|killer|deadly|death|acid|gun|cannon|laser|punch|kick|slap|attack|strike|smash|crush|slash|blast|storm|throw\w*)\b|explo/;

export function gearBoost(raw: string): Boost | null {
  // "Roller skates on fire" are still skates.
  const thing = cleanShout(raw).split(/ (?:on|with|made|from|for|that|which|and|in) /)[0]!;
  return NOT_GEAR.test(cleanShout(raw)) ? null : (GEAR.find(([, noun]) => noun.test(thing))?.[0] ?? null);
}

export function boostRecipe(raw: string, boost = boostSaid(raw)): Recipe | null {
  if (!boost) return null;
  const { el, tells } = BOOST[boost];
  return { name: titleOf(cleanShout(raw)), base: boost, atk: "guard", el, mat: "glass", size: 2, wt: 1, n: 1, ammo: "ball", tags: ["light"], line: tells, parts: [], side: "boost", boost };
}

/** What several boosts do together. */
export const product = (on: Iterable<Boost>, what: "deals" | "takes" | "run" | "spring" | "size"): number => {
  let all = 1;
  for (const b of on) all *= BOOST[b][what] ?? 1;
  return all;
};
/** What part of a blow thorns send back or vampire teeth drink. */
export const boostShare = (on: Iterable<Boost>, what: "drinks" | "stings"): number => {
  let all = 0;
  for (const b of on) all += BOOST[b][what] ?? 0;
  return all;
};

/** Gives health back. Against a boss nothing does. */
export const restores = (b: Boost | null | undefined): boolean => !!b && !!(BOOST[b].heals || BOOST[b].drinks);

/** What the crowd yells between two attacks. */
export const BOOST_WORDS = ["wings", "energy drink", "iron armor", "health potion", "super saiyan", "invisibility cloak", "uno reverse", "slow motion", "grow giant", "decoy", "vampire", "jetpack", "pogo stick", "cactus suit", "teleport"] as const;
