import type { BossId } from "../../shared/bosses";
import type { Chip } from "./actors/boosted";
import type { Grip } from "../../shared/items";
import type { Reason } from "../../shared/reasons";
import type { Recipe } from "../../shared/recipe";

/** "watch" is the time after your own knockout in a rumble, while the others fight on. */
export type Phase = "title" | "intro" | "fight" | "final" | "ko" | "watch" | "recap" | "lost";
/** How to get out of the attack that is coming. */
export type Escape = "jump" | "dodge" | "roll" | "parry" | "red" | "brace" | null;

export interface UsedEntry {
  key: string;
  name: string;
  recipe: Recipe;
  damage: number;
  /** Nickname of whoever invented it, "" for the starter armory. */
  inventor: string;
  worldFirst: boolean;
  bossId: BossId;
  final: boolean;
  /** Milliseconds from finished word to usable weapon. */
  forgeMs: number;
  source: ForgeSource;
}

/** Where a recipe came from. "word" means the forge was unavailable and the letters themselves were thrown. */
export type ForgeSource = "starter" | "armory" | "forged" | "word";

export interface Hud {
  phase: Phase;
  bossId: BossId;
  hp: number;
  bossHp: number;
  bossHpMax: number;
  breath: number;
  /** What words are paid with, 0 to 100. */
  mana: number;
  rivalMana: number;
  rivalBreath: number;
  /** How much the crowd wants a big attack, 0 to 1, and how many are gone. See shared/hype.ts. */
  hype: Fever;
  rivalHype: Fever;
  /** Counts big words that were said too early. */
  shut: number;
  /** Time stands still, for the player or for everybody else. */
  stopped: { mine: boolean; left: number } | null;
  /** Multiplies what words cost, inside a domain. */
  price: number;
  /** Counts words that were too expensive, so the bar can flash. */
  dry: number;
  /** A big attack that is counting down. */
  charge: { id: string; name: string; mine: boolean; left: number; /** 0 to 1: how close it is to breaking. */ strain: number; clash: boolean } | null;
  /** Two big attacks push against each other. `pos` is 0 to 1, 1 when the player has won. */
  struggle: { mine: string; theirs: string; pos: number; why: string; left: number; /** Counts pushes, so the picture can answer each one. */ pushes: number } | null;
  /** The domain that stands. `whole` is 1 until its owner gets hurt. */
  realm: { id: string; name: string; law: string; tells: string; mine: boolean; left: number; whole: number } | null;
  /** What sticks to the player, and to the rival. */
  ails: readonly Reason[];
  rivalAils: readonly Reason[];
  slow: boolean;
  shield: number;
  /** What makes the player stronger right now, and the rival. */
  boosts: readonly Chip[];
  rivalBoosts: readonly Chip[];
  /** The next word hits harder: the reward for a perfect dodge. */
  edge: boolean;
  busy: string | null;
  /** What the hands hold, and how much is left in it. */
  held: { name: string; left: number; uses: number; grip: Grip } | null;
  /** Something else to pick up, close enough to swap. */
  near: string | null;
  /** Counts hits of the hands, so the crosshair can answer each one. */
  hit: number;
  used: UsedEntry[];
  /** Seconds for the last word of a match. */
  timeLeft: number | null;
  banner: { id: number; top: string; text: string; tone: string; sub?: string; /** A new weapon's name goes to the corner, away from the fight. */ quiet?: boolean } | null;
  /** Film lettering over the picture while a power plays. */
  cut: { id: number; kind: "call" | "place"; big: string; small: string; tone: string; /** Whose eyes are in the strip, when it is not the player. */ face?: string | null } | null;
  bossLine: { id: number; text: string } | null;
  /** Which way out of the next attack to yell on screen. */
  escape: Escape;
  /** 0 to 4: how much stronger the boss has become. */
  anger: number;
  /** Favorite attacks of the player that this boss has trained for. */
  guards: string[];
  /** Is the camera locked onto the boss? */
  locked: boolean;
  /** A cut out picture of the shouting hero in the clothes of this fight. */
  face: string | null;
  /** Key of the spent idea that was just repeated, so its line in the list can light up. */
  caught: string | null;
  fps: number;
  /** Set while the opponent is another player. */
  duel: DuelHud | null;
}

export interface Fever {
  fill: number;
  ready: boolean;
  spent: boolean;
  used: number;
}

export interface DuelHud {
  bot: boolean;
  training: boolean;
  round: number;
  mine: number;
  rival: { name: string; kos: number; face: string | null };
  /** Seconds until the round starts, 0 while it runs. */
  count: number;
  /** Did the player win the match? Null while it is open. */
  won: boolean | null;
  walkover: boolean;
  disputed: boolean;
  rematch: boolean;
  lastWord: string | null;
  /** Six in one ring. Null in a match between two. `rival` above is then whoever the player goes for right now, or was last. */
  rumble: RumbleHud | null;
  /** Everything said in this match, by both. Newest last. */
  spent: { key: string; name: string; mine: boolean; hurt: number; final: boolean; worldFirst: boolean }[];
}

/** One of the six, in the order of their seats. */
export interface Contender {
  seat: number;
  name: string;
  face: string | null;
  hp: number;
  /** Knockouts in this rumble. */
  kos: number;
  me: boolean;
  bot: boolean;
  /** The player goes for this one right now. */
  focus: boolean;
  /** 1 for the winner, 6 for the first one out. Null while standing. */
  place: number | null;
}
export interface RumbleHud {
  all: readonly Contender[];
  /** How many still stand. */
  standing: number;
  /** Set once the player is out, or has won. */
  place: number | null;
  /** Who knocked the player out. Null for a fire, or for leaving. */
  by: string | null;
}

const NONE: readonly Reason[] = [];
export const COLD: Fever = { fill: 0, ready: false, spent: false, used: 0 };
export const freshHud = (): Hud => ({
  phase: "title", bossId: "rustalot", hp: 100, bossHp: 1, bossHpMax: 1, breath: 1, mana: 0, rivalMana: 0, rivalBreath: 1, hype: COLD, rivalHype: COLD, shut: 0, stopped: null, price: 1, dry: 0, charge: null, struggle: null, realm: null, ails: NONE, rivalAils: NONE, slow: false, shield: 0, boosts: [], rivalBoosts: [], edge: false,
  busy: null, held: null, near: null, hit: 0, used: [], timeLeft: null, banner: null, cut: null, bossLine: null, escape: null, anger: 0, guards: [], locked: true, face: null, caught: null, fps: 60, duel: null,
});

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  const left = a as Record<string, unknown>, right = b as Record<string, unknown>;
  for (const k in left) if (!(k in right) || left[k] !== right[k]) return false;
  for (const k in right) if (!(k in left)) return false;
  return true;
}

/** The engine reads every change immediately. React only needs the last picture. */
export class HudStore {
  private state = freshHud();
  private listeners = new Set<() => void>();
  private pending = false;
  private deferred = false;
  get = (): Hud => this.state;

  set(patch: Partial<Hud>): void {
    let next: Hud | undefined;
    for (const key in patch) {
      const k = key as keyof Hud;
      if (same(patch[k], this.state[k])) continue;
      next ??= { ...this.state };
      (next as Record<keyof Hud, unknown>)[k] = patch[k];
    }
    if (!next) return;
    this.state = next;
    this.pending = true;
    if (!this.deferred) this.flush();
  }

  defer(): void {
    this.deferred = true;
  }

  flush(draw = true): void {
    this.deferred = false;
    if (!draw || !this.pending) return;
    this.pending = false;
    for (const l of this.listeners) l();
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
}
