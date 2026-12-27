import { isDecent } from "./decency";
import { singular } from "./idea";
import type { Speaker } from "./speaker";

/** What the interviewer knows about one weapon. Everything here comes from the run's own log. */
export interface Exhibit {
  name: string;
  damage: number;
  verdict: string;
  final: boolean;
}

export const MAX_EXHIBITS = 5;

/** Things each speaker owns, so they may be mentioned without having been used as weapons. */
const PROPS: Record<Speaker["id"], string> = {
  rustalot: "sword shield armor armour helmet horse lance",
  soup: "bowl spoon noodle ladle pot crouton",
  champion: "belt trophy mirror glove tape",
  player: "chair table couch",
};

/** Nouns that would be a lie if the player never said them. */
const ARSENAL = new Set(
  ("sword axe hammer gun rifle pistol cannon bomb grenade nuke missile rocket laser bow arrow spear dagger knife whip mace club bat staff wand " +
    "trout fish bee bees duck piano magnet hose baguette battery spoon snowman truck chainsaw toaster banana pie anvil umbrella boomerang net " +
    "shark goose geese horse cow bear dragon dinosaur octopus squirrel cactus guitar trumpet kazoo bagpipes tank car train tractor boulder brick " +
    "sandwich pizza burger cheese cake cookie potato tomato egg sock shoe boot pillow chair table couch fridge vacuum mop broom frying pan shield lance").split(" "),
);

export type Checked = { ok: true; lines: string[]; mentioned: string[] } | { ok: false; why: string };

/**
 * The writer may only point at weapons by number, like {2}. This code puts the real names in, so an invented weapon
 * cannot slip through, then looks for stray weapon words that were never part of the fight or of the player's clothes.
 */
export function checkScript(raw: readonly string[], exhibits: readonly Exhibit[], boss: Speaker, clothes = ""): Checked {
  const mentioned = new Set<string>();
  let unknown = false;
  const lines = raw
    .map((line) =>
      line
        .replace(/\{(\d+)\}/g, (_m, n: string) => {
          const e = exhibits[Number(n) - 1];
          if (!e) {
            unknown = true;
            return "";
          }
          mentioned.add(e.name);
          return e.name;
        })
        .replace(/\s*[\u2013\u2014]\s*/g, ", ")
        .replace(/[{}[\]<>*_#"]/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean)
    .slice(0, 5);

  if (unknown) return { ok: false, why: "points at a weapon that does not exist" };
  if (lines.length < 2) return { ok: false, why: "too few lines" };
  const text = lines.join(" ");
  const words = text.split(" ").length;
  if (words < 14 || words > 75) return { ok: false, why: `${words} words` };
  const loud = text.split(" ").filter((w) => /[A-Z]{3}/.test(w) && w === w.toUpperCase()).length;
  if (loud > words * 0.4) return { ok: false, why: "shouts every word" };
  if (mentioned.size < Math.min(2, exhibits.length)) return { ok: false, why: "does not talk about the fight" };
  if (!lines.every(isDecent)) return { ok: false, why: "not decent" };

  const allowed = new Set([...exhibits.flatMap((e) => e.name.toLowerCase().split(/[^a-z]+/)), ...PROPS[boss.id].split(" "), ...clothes.toLowerCase().split(/[^a-z]+/)].map(singular));
  const stray = text.toLowerCase().split(/[^a-z]+/).find((w) => ARSENAL.has(singular(w)) && !allowed.has(singular(w)));
  if (stray) return { ok: false, why: `mentions ${stray}, which was never used` };
  return { ok: true, lines, mentioned: [...mentioned] };
}

/** The best few weapons to be angry about: the last word first, then whatever hurt most. */
export function pickExhibits(all: readonly Exhibit[]): Exhibit[] {
  return [...all].sort((a, b) => Number(b.final) - Number(a.final) || b.damage - a.damage).slice(0, MAX_EXHIBITS);
}

/** Hand-written rant, used when the writer is down or fails its check twice. */
export function templateScript(exhibits: readonly Exhibit[], boss: Speaker): string[] {
  const a = exhibits[0]?.name ?? "that last word";
  const b = exhibits[1]?.name;
  const rants: Record<Speaker["id"], string[]> = {
    rustalot: [
      `I trained for thirty years. THIRTY! And I lost to... ${a}.`,
      b ? `Before that? ${b}. In what tournament is ${b} legal?!` : "In what tournament is that legal?!",
      "I demand a rematch, an apology, and somebody to oil my knees!",
    ],
    soup: [
      `Three days I simmered. Three DAYS. And then somebody yells ${a}!`,
      b ? `Who brings ${b} to a dinner?! WHO?!` : "Who brings that to a dinner?!",
      "No further questions. I am getting a skin on top.",
    ],
    champion: [
      `Let me be clear. ${a} is NOT in the rulebook. I checked. I WROTE it.`,
      b ? `And ${b}? Okay. Fine. ${b} was kind of brilliant.` : "Okay. Fine. It was kind of brilliant.",
      "The champion has left the building! Somebody hold my belt!",
    ],
    player: [
      `${a}?! I had that match! I HAD it! And then... ${a}.`,
      b ? `Do not even talk to me about ${b}. ${b} is CHEATING.` : "That is CHEATING. Somebody check the rules!",
      "My internet was slow, the floor was wet, and I want a REMATCH!",
    ],
  };
  return rants[boss.id];
}

/** Subtitle timing: each line gets its share of the clip by length. */
export function cueTimes(lines: readonly string[], seconds: number): { line: string; at: number; until: number }[] {
  const total = lines.reduce((n, l) => n + l.length + 8, 0);
  let t = 0;
  return lines.map((line) => {
    const at = t;
    t += ((line.length + 8) / total) * seconds;
    return { line, at, until: t };
  });
}
