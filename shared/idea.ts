import { wish } from "./wish";

/** Deciding whether two shouts are the same idea. This is the headline rule of the game, so it is plain code. */

const LEAD_IN =
  /^(please|um+|uh+|er+|erm|ok(ay)?|so|well|hey|now|and|then|like|maybe|i (want|choose|need|use|pick|summon|throw|shoot|cast|say|got|have)|i ?(wi)?ll (use|take|throw|have|go with)|give me|gimme|bring me|get me|let ?s (use|try|go with)|how about|what about|go with|use|throw|summon|cast|attack with|hit (him|it|them|her) with|try)\s+/;
const ARTICLE = /^(a|an|the|some|my|your|his|this|that|lots of|a lot of|loads of|a bunch of|bunch of|a pair of|pair of|a piece of|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+/;

/** Words that dress an idea up without changing it. "giant red sword" is still "sword". */
const LAZY = new Set(
  ("big bigger biggest large larger giant gigantic huge massive enormous colossal small smaller tiny little mini micro medium " +
    "very really super mega ultra extra hyper great awesome epic cool good better best new another other second third next same ever regular normal " +
    "old strong stronger powerful legendary deadly sharp evil long short fat thin " +
    "red blue green yellow orange purple pink black white brown grey gray gold golden silver shiny " +
    "of the a an and my your his some please").split(" "),
);

const NUMBER_WORDS = new Set("one two three four five six seven eight nine ten eleven twelve twenty fifty hundred thousand million".split(" "));

/** What the player said, tidied: "Um, give me a FROZEN trout!!" becomes "frozen trout". */
export function cleanShout(raw: string): string {
  let s = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  s = wish(s) ?? s;
  for (let previous = ""; previous !== s; ) {
    previous = s;
    s = s.replace(LEAD_IN, "");
    const bare = s.replace(ARTICLE, "");
    if (bare) s = bare;
  }
  return s.split(" ").slice(0, 6).join(" ").slice(0, 44).trim();
}

export const titleOf = (shout: string) => shout.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 44);

const IRREGULAR: Record<string, string> = {
  knives: "knife", wolves: "wolf", mice: "mouse", geese: "goose", teeth: "tooth", feet: "foot", men: "man",
  loaves: "loaf", leaves: "leaf", scarves: "scarf", people: "person", children: "child", cacti: "cactus", octopi: "octopus",
};
const KEEP_S = /(ss|us|is|as|os)$/;

export function singular(word: string): string {
  if (IRREGULAR[word]) return IRREGULAR[word];
  if (word.length < 4 || KEEP_S.test(word)) return word;
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (/(ches|shes|xes|sses|zes)$/.test(word)) return word.slice(0, -2);
  return word.endsWith("s") ? word.slice(0, -1) : word;
}

/** The identity of an idea. Two shouts with the same key are the same idea. */
export function ideaKey(raw: string): string {
  const words = cleanShout(raw).split(" ").filter(Boolean);
  const core = words.filter((w) => !LAZY.has(w) && !NUMBER_WORDS.has(w) && !/^\d+$/.test(w));
  return (core.length ? core : words).map(singular).join(" ");
}

/** One typo apart. Speech recognition wobbles, and "swrod" should not count as fresh. */
function nearly(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 6) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const restA = a.slice(i);
  const restB = b.slice(i);
  const swapped = restA.length > 1 && restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2);
  return swapped || restA.slice(1) === restB.slice(1) || restA.slice(1) === restB || restA === restB.slice(1);
}

/**
 * True when `next` is just `used` again: same words in any order, one typo apart, or a shortened version
 * ("trout" after "frozen trout"). Adding a real twist ("electric trout" after "trout") is allowed.
 */
export function isSameIdea(next: string, used: string): boolean {
  if (next === used || nearly(next, used)) return true;
  const before = new Set(used.split(" "));
  return next.split(" ").every((w) => before.has(w));
}

export function findRepeat(nextKey: string, usedKeys: readonly string[]): string | null {
  return usedKeys.find((used) => isSameIdea(nextKey, used)) ?? null;
}
