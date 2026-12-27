import { COLORS } from "./blueprint";
import type { Element } from "./recipe";

/**
 * Powers are ideas that are not objects: "dimension slash", "domain expansion", "stop time". The AI directs them as a
 * short scene made of these effects, and the engine plays the scene. Words the player really said always show up.
 */
export const EFFECTS = [
  "dark", "domain", "freeze", "portal", "aura", "circle", "chains",
  "orb", "slash", "rift", "vortex", "beam", "lightning", "rain", "pillar", "wave", "spikes", "clones", "giant",
  "explosion", "shatter",
] as const;
export type Effect = (typeof EFFECTS)[number];

export interface Beat {
  fx: Effect;
  color: string;
  /** 1 to 5 */
  size: number;
  /** How many cuts, bolts, copies or cones. 1 to 9 */
  n: number;
}

/** Names that promise a place, and names that promise a stopped clock. */
const PLACE = /\b(domain|expansion|realm|shrine)\b/i;
const CLOCK = /\b(stop\w*|freez\w*|froz\w+|paus\w*|halt\w*)\b.*\btime\b|\btime\b.*\b(stop\w*|freez\w*|froz\w+|paus\w*|halt\w*)\b|\b(the world|za warudo|time ?stop|slow mo\w*|bullet time)\b/i;

const SETUP = new Set<Effect>(["dark", "domain", "freeze", "portal", "aura", "circle", "chains"]);
const ENDING = new Set<Effect>(["explosion", "shatter"]);
export const MAX_BEATS = 6;

/** Spoken words that promise something to see. `sure` ones make the idea a power even if the AI calls it an object. */
const CUES: [RegExp, Effect, "sure" | "maybe"][] = [
  [/\b(slash|slashes|slashing|cleave|sever|thousand cuts|dismantle)\b/, "slash", "sure"],
  [/\b(cut|cuts|slice|blade|katana)\b/, "slash", "maybe"],
  [/\b(domain|expansion|infinity|infinite|limitless|unlimited|realm|void|universe|multiverse|heavenly|nightmare|dream)\b/, "domain", "sure"],
  [/\b(dimension|dimensional|reality|spacetime|rift|tear)\b/, "rift", "sure"],
  [/\b(time stop|stop time|freeze time|time freeze|pause|the world|slow motion|slow mo)\b/, "freeze", "sure"],
  [/\b(freeze|time|stop|absolute zero)\b/, "freeze", "maybe"],
  [/\b(clone|clones|doppelganger|multiply|copy myself)\b/, "clones", "sure"],
  [/\b(black hole|gravity|singularity|hollow purple|wormhole|vortex)\b/, "vortex", "sure"],
  [/\b(lightning|thunder|thunderbolt|zeus|chidori)\b/, "lightning", "sure"],
  [/\b(tsunami|tidal wave|flood|shockwave|shock wave)\b/, "wave", "sure"],
  [/\b(meteor|meteors|asteroid|asteroids|barrage|storm of|rain of|shower of|gate of babylon)\b/, "rain", "sure"],
  [/\b(kamehameha|laser beam|death ray|energy beam|hyper beam|breath attack)\b/, "beam", "sure"],
  [/\b(spirit bomb|genki dama|rasengan|energy ball|fireball|power ball|spirit ball)\b/, "orb", "sure"],
  [/\b(earthquake|quake|ice age|stalagmite)\b/, "spikes", "sure"],
  [/\b(chains|bind|seal|imprison|prison)\b/, "chains", "maybe"],
  [/\b(punch|fist|titan|god hand|slap)\b/, "giant", "sure"],
  [/\b(portal|teleport|teleportation|summon|summoning)\b/, "portal", "sure"],
  [/\b(explosion|nuclear|atomic|supernova|nova|big bang|apocalypse|armageddon|end of the world)\b/, "explosion", "sure"],
  [/\b(eruption|geyser|hellfire|holy light|judgement|judgment|smite|divine)\b/, "pillar", "sure"],
  [/\b(curse|cursed|darkness|eternal night|shadow realm|eclipse)\b/, "dark", "sure"],
  [/\b(ultra instinct|super saiyan|final form|awakening|rage mode|god mode|power up|bankai)\b/, "aura", "sure"],
  [/\b(spell|ritual|magic|hex|incantation|jutsu)\b/, "circle", "maybe"],
  [/\b(shatter|break reality|glass)\b/, "shatter", "maybe"],
];

const GLOW: Record<Element, keyof typeof COLORS> = {
  none: "yellow", fire: "orange", ice: "sky", water: "blue", electric: "yellow", poison: "lime", sticky: "orange", wind: "cream", sound: "pink", light: "white", dark: "purple", magic: "pink",
};

/** The color a power has when nobody picked one. */
export function elementOf(shout: string): Element {
  if (/tsunami|flood|tidal|ocean|water/.test(shout)) return "water";
  if (/holy|heaven|light\b|divine|smite|angel|judge?ment|infinit|limitless/.test(shout)) return "light";
  if (/thunder|lightning|zeus|electric/.test(shout)) return "electric";
  if (/meteor|asteroid|fire|hell|lava|erupt|nova|bang|apocalypse|punch|fist/.test(shout)) return "fire";
  if (/ice|frozen|freeze|zero|snow/.test(shout)) return "ice";
  if (/wind|storm|hurricane|tornado/.test(shout)) return "wind";
  return /time|spirit|clone|saiyan|instinct/.test(shout) ? "magic" : "dark";
}

interface Idea {
  name: string;
  el: Element;
  scene?: Beat[] | undefined;
}
/**
 * What a scene is for. A domain is a place and helps its owner, a stopped clock gives time, and neither of them hurts
 * anybody. Everything else is an attack that somebody can see coming and dodge.
 */
export function meaningOf({ name, el, scene = [] }: Idea): "domain" | "stop" | "attack" {
  const said = name.toLowerCase(), hits = CUES.some(([word, fx, how]) => how === "sure" && !SETUP.has(fx) && !ENDING.has(fx) && word.test(said));
  const shows = (fx: Effect) => scene.some((b) => b.fx === fx);
  if (shows("freeze") && CLOCK.test(name)) return "stop";
  if (shows("domain") && (PLACE.test(name) || !hits)) return "domain";
  return shows("freeze") && !hits && el !== "ice" ? "stop" : "attack";
}
/** The beats that are really played. Older scenes in the armory still have blades in their domains. */
export function beatsOf(idea: Idea): Beat[] {
  const { scene = [], el } = idea, meaning = meaningOf(idea);
  if (meaning === "domain") return scene.filter((b) => SETUP.has(b.fx) && b.fx !== "freeze" && b.fx !== "chains");
  if (meaning === "stop") return scene.filter((b) => b.fx === "freeze");
  const beats = scene.filter((b) => b.fx !== "domain" && b.fx !== "freeze");
  if (beats.some((b) => !SETUP.has(b.fx))) return beats;
  return [...beats, { fx: el === "ice" ? "spikes" : "explosion", color: scene[0]?.color ?? COLORS[GLOW[el]], size: 5, n: 3 }];
}

/** Is this idea a power, judging only by the player's words? */
export const soundsLikePower = (shout: string) => CUES.some(([word, , how]) => how === "sure" && word.test(shout));

function readBeat(raw: unknown, fallback: string): Beat | null {
  if (typeof raw !== "string") return null;
  const words = raw.toLowerCase().split(/[\s,]+/);
  const fx = words.flatMap((w) => [w, w.replace(/(es|s)$/, "")]).find((w): w is Effect => (EFFECTS as readonly string[]).includes(w));
  if (!fx) return null;
  const color = words.find((w) => w in COLORS) as keyof typeof COLORS | undefined;
  const numbers = words.filter((w) => /^x?\d$/.test(w)).map((w) => Number(w.replace("x", "")));
  return { fx, color: color ? COLORS[color] : fallback, size: Math.min(5, Math.max(1, numbers[0] ?? 4)), n: Math.max(1, numbers[1] ?? 3) };
}

/** Puts a scene together: what the AI asked for plus what the player said, in an order that builds up and pays off. */
export function direct(raw: readonly unknown[], shout: string, el: Element): Beat[] {
  const main = COLORS[GLOW[el]];
  const wanted = raw.map((r) => readBeat(r, main)).filter((b): b is Beat => b !== null);
  const color = wanted.find((b) => b.color !== COLORS.black && b.color !== COLORS.white)?.color ?? main;
  const said: Beat[] = [];
  for (const [word, fx] of CUES) if (word.test(shout) && !said.some((b) => b.fx === fx)) said.push(wanted.find((b) => b.fx === fx) ?? { fx, color, size: 5, n: 3 });

  const take = (list: Beat[], most: number) => list.filter((b, i) => list.findIndex((o) => o.fx === b.fx) === i).slice(0, most);
  const all = [...said, ...wanted];
  const setup = take(all.filter((b) => SETUP.has(b.fx)), 2).sort((a, b) => EFFECTS.indexOf(a.fx) - EFFECTS.indexOf(b.fx));
  const hits = take(all.filter((b) => !SETUP.has(b.fx) && !ENDING.has(b.fx)), 3);
  const ending = take(all.filter((b) => ENDING.has(b.fx)), 1);
  if (!hits.length && !ending.length) ending.push({ fx: setup.some((b) => b.fx === "domain" || b.fx === "freeze") ? "shatter" : "explosion", color, size: 5, n: 3 });
  return [...setup, ...hits, ...ending].slice(0, MAX_BEATS);
}
