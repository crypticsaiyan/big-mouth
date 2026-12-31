import { BOOST, BOOST_WORDS, boostRecipe } from "./boosts";
import { manaCost } from "./mana";
import { FIGHT_WORDS, moveRecipe, type Move } from "./moves";
import { isBig } from "./power";
import { afterOf, COMBOS, comboOf, type Reason, reasonOf } from "./reasons";
import type { Element, Recipe } from "./recipe";

/**
 * Everything the game was built to know, for people who do not know what to say. Any other word works as well, so this
 * is a list of ideas and not a list of rules.
 */
export const CHAPTERS = ["Hands and feet", "Weapons", "Machines", "Creatures", "Elements", "Megas", "Boosts"] as const;
export type Chapter = (typeof CHAPTERS)[number];

export interface Page {
  /** What to say. */
  word: string;
  /** Tells pages apart, and marks the ones the player has said before. */
  id: string;
  chapter: Chapter;
  el: Element;
  cost: number;
  /** What it does besides damage. */
  after: string;
  tells: string;
  /** The combo it prepares: what to say next. */
  opens: string | null;
  /** The combo it finishes, by what has to stick to them. */
  ends: Reason | null;
}

const BODY = new Set<Move>(["uppercut", "kick", "slam", "flurry", "tackle", "punch", "claw", "portal", "grapple", "ninja"]);
const ALIVE = new Set<Move>(["golem", "reaper", "haunt", "zombies", "tentacles", "dragon", "phoenix", "swarm"]);
const GROUND = new Set<Move>(["quicksand", "vines"]);

function chapterOf(r: Recipe): Chapter {
  if (r.boost) return "Boosts";
  if (isBig(r)) return "Megas";
  if (r.move && BODY.has(r.move)) return "Hands and feet";
  if (r.tags.includes("animal") || (r.move && ALIVE.has(r.move))) return "Creatures";
  if (r.tags.includes("vehicle") || r.tags.includes("tech") || r.tags.includes("explosive")) return "Machines";
  if ((r.move && GROUND.has(r.move)) || (r.el !== "none" && !r.tags.includes("metal"))) return "Elements";
  return "Weapons";
}

/** Big scenes have no move of their own. */
export const SCENES: readonly { word: string; el: Element; after: string; tells: string }[] = [
  { word: "domain expansion", el: "dark", after: "Trapped", tells: "The arena becomes yours, and your words get stronger." },
  { word: "time stop", el: "magic", after: "Time stopped", tells: "Only you move for a while. Go and hit them." },
  { word: "black hole", el: "dark", after: "Swallowed", tells: "Eats their boosts, their weapon and 40 mana." },
  { word: "dimension slash", el: "dark", after: "Severed", tells: "Cuts through armor, and through bracing." },
  { word: "spirit bomb", el: "magic", after: "Overwhelmed", tells: "The less health you have, the harder it hits." },
  { word: "giant fist", el: "fire", after: "Crushed", tells: "Pins them to the floor." },
];

/** One name for a word, whichever way it was said. */
export const markOf = (r: Recipe): string => r.boost ?? r.move ?? (reasonOf(r) ?? r.base);

export function bookPages(): Page[] {
  const seen = new Set<string>();
  const known = [...FIGHT_WORDS, ...BOOST_WORDS].flatMap((word): Page[] => {
    const r = moveRecipe(word) ?? boostRecipe(word);
    if (!r) return [];
    const id = r.boost || !r.move ? markOf(r) : `${r.move} ${r.el}`;
    if (seen.has(id)) return [];
    seen.add(id);
    const after = afterOf(r), left = reasonOf(r);
    return [{
      word, id, chapter: chapterOf(r), el: r.el, cost: manaCost(r),
      after: r.boost ? BOOST[r.boost].title : (after?.title ?? "Shield"), tells: r.boost ? BOOST[r.boost].tells : (after?.tells ?? "Stops the next attack."),
      opens: (left && COMBOS.find((c) => c.on.includes(left))?.next) ?? null,
      ends: COMBOS.find((c) => comboOf(r, c.on))?.on[0] ?? null,
    }];
  });
  const big = SCENES.map(({ word, el, after, tells }): Page => ({ word, id: word, chapter: "Megas", el, cost: 45, after, tells, opens: null, ends: null }));
  return [...known, ...big].sort((a, b) => CHAPTERS.indexOf(a.chapter) - CHAPTERS.indexOf(b.chapter));
}

/** Which page of the book a word belongs to. */
export function pageIdOf(r: Recipe): string {
  if (r.atk === "power") return SCENES.find((s) => s.word === r.name.toLowerCase())?.word ?? markOf(r);
  return r.boost || !r.move ? markOf(r) : `${r.move} ${r.el}`;
}
