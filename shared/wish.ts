/**
 * People do not say "growth potion", they say "make me big" or "I want to be really fast". Such a wish is turned into the
 * phrase the game knows before anything else reads the words, so it is also the same idea however it is put.
 */
const WISHES: [string, string][] = [
  ["grow giant", "big bigger huge huger giant gigantic massive enormous large larger tall taller titanic colossal humongous grow"],
  ["shrink", "small smaller tiny little mini miniature short shorter shrink"],
  ["super speed", "fast faster quick quicker speedy swift"],
  ["super strength", "strong stronger powerful mighty"],
  ["fly", "fly flying"],
  ["invisible", "invisible unseen"],
  ["iron armor", "tough tougher"],
  ["super jump", "bouncy"],
];
const OF = new Map(WISHES.flatMap(([phrase, words]) => words.split(" ").map((w) => [w, phrase] as const)));
const FILLER = new Set(
  ("me my myself i im id am wanna want to make turn into become get be feel let give please now just really very super so much many even way extra more " +
    "ten hundred thousand million times x the a an as can you up mode again need oh hey ok okay um uh pls").split(" "),
);
/** On their own these say too little: "short", "large". */
const VAGUE = new Set("little short shorter large tall mini".split(" "));
const RIVAL = new Set("him her them it he she they rival enemy opponent bot boss guy that this".split(" "));

/** The known phrase for a wish about oneself, or null. "Big punch" and "make him small" are none. */
export function wish(said: string): string | null {
  const words = said.split(" ").filter(Boolean), core = words.filter((w) => !FILLER.has(w) && !/^\d+x?$/.test(w));
  if (!core.length || (words.length === 1 && VAGUE.has(words[0]!))) return null;
  const about = core.filter((w) => !RIVAL.has(w));
  if (about.length < core.length) return about.length && about.every((w) => /^(slow|slower|down)$/.test(w)) ? "slow motion" : null;
  const phrase = OF.get(core[0]!);
  return phrase && core.every((w) => OF.get(w) === phrase) ? phrase : null;
}
