import { isDecent } from "./decency";
import { cleanShout, ideaKey, singular } from "./idea";
import { senseOf } from "./sense";

/**
 * Hot words come from today's news. An attack with one of them in it hits harder, for everybody, until the next day. Each
 * pays once per fight, so in a match it is a race for who says it first. Server and browser both run this file.
 */
export interface HotWord {
  /** One word, as an idea key: see idea.ts. */
  word: string;
  /** An attack made of it, ready to say. */
  attack: string;
  headline: string;
  url: string;
}
export interface Headline {
  title: string;
  url: string;
}

/** How much harder. Less against people, who have less health and no weak spots. */
export const HOT = { boss: 1.5, duel: 1.3 };
export const HOT_COUNT = 5;
/** Who made the weapons for them. They are no inventions of a player. */
export const NEWSROOM = "the news";

const has = (key: string, word: string) => key.split(" ").includes(word);

/** The hot word in this attack, if it was the first one with it. `spent` is in the order in which words were claimed. */
export const hotIn = (key: string, hot: readonly string[], spent: readonly string[]): string | null =>
  hot.find((word) => has(key, word) && [...spent, key].find((k) => has(k, word)) === key) ?? null;

/** What is still up for grabs in this fight. */
export const hotLeft = (hot: readonly HotWord[], spent: readonly string[]): HotWord[] => hot.filter((h) => !spent.some((k) => has(k, h.word)));

/** This is a silly game. News about suffering stays out of it. */
const GRIM = /\b(dead|deadly|deaths?|dies|died|dying|kill(s|ed|ing|er)?|murder\w*|war|wars|wartime|troops|missiles?|airstrikes?|bomb\w*|attack(s|ed)?|shoot\w*|shot|gun\w*|terror\w*|hostages?|genocide|victims?|injur\w*|wounded|casualt\w*|suicide|rape\w*|assault\w*|abuse\w*|cancer|disease|outbreak|funeral|tragedy|tragic|missing|lost|cruelty|abandon\w*|bur(y|ies|ied)|wash(es|ed)? (ashore|up)|strand\w*|beached|carcass\w*|remains|corpse\w*|starv\w*|extinct\w*|endangered|euthan\w*|poach\w*|slaughter\w*|slain|fatal\w*|perish\w*|drown\w*|collaps\w*|rescue\w*|surviv\w*|mourn\w*|grie\w*|devastat\w*|evacuat\w*|flood\w*|wildfires?|earthquakes?|landslides?|crash(es|ed)?|trump|biden|election|president|israel\w*|gaza|ukrain\w*|russia\w*)\b/i;
export const cheerful = (h: Headline): boolean => !GRIM.test(h.title) && isDecent(h.title) && h.url.startsWith("https://");

export const HOT_PROMPT = `You choose words for a silly fighting game in which players shout attacks. You get numbered news headlines.
Pick 10 headlines that contain a word for a strong thing, animal, machine or force of nature. For each, write one line:
number | word | attack
The word is ONE word copied from that headline. The attack is 2 or 3 words, contains that word, and sounds like a move that hurts, for example "blizzard blast", "robot punch", "whale slam", "comet strike".
The word must be something one could draw, never an abstract one like "matter", "issue" or "station". Never use names of people, companies, countries or teams. Never pick anything sad: skip every headline about somebody or an animal that is dead, hurt, ill, stranded or in danger. Every word only once. Only the lines, no other text.`;

export const hotFacts = (headlines: readonly Headline[]): string => headlines.map((h, i) => `${i + 1}. ${h.title}`).join("\n");

/** Reads the answer. Whatever is not in the headline, not an attack or not decent is dropped, whoever wrote it. */
export function readHot(text: string, headlines: readonly Headline[]): HotWord[] {
  const found: HotWord[] = [];
  for (const line of text.split("\n")) {
    const [n = "", rawWord = "", rawAttack = ""] = line.split("|").map((part) => part.trim());
    const from = headlines[parseInt(n, 10) - 1], word = ideaKey(rawWord), attack = cleanShout(rawAttack).split(" ").map(singular).join(" ");
    if (!from || word.length < 3 || word.includes(" ") || found.some((f) => f.word === word)) continue;
    const inTitle = from.title.toLowerCase().split(/[^a-z]+/).some((w) => singular(w) === word);
    if (!inTitle || !has(ideaKey(attack), word) || !isDecent(attack) || senseOf(attack) === "nonsense") continue;
    found.push({ word, attack, headline: from.title.slice(0, 140), url: from.url });
  }
  return found;
}
