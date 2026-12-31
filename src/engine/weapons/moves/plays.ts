import type { Vector3 } from "three";
import { BOOST } from "../../../../shared/boosts";
import type { Attack, Recipe } from "../../../../shared/recipe";
import type { Move } from "../../../../shared/moves";
import type { HeroPose } from "../../actors/hero";
import { ELEMENT_BIT, type Particles } from "../../fx/particles";
import type { PropName } from "./props";

/** How a move behaves in the ring. Distances in meters, times in seconds after the wind-up. */
export interface Play {
  /** How the body gets ready. */
  ready: HeroPose;
  /** What is in the hands meanwhile. "charge" is gathered power, "fist" glows only with an element. */
  held: PropName | "charge" | "fist";
  /** When it lands, for the warning on the floor. Without it you see it coming. */
  lands?: number;
  /** Stays on the floor, so it can be jumped. */
  low?: boolean;
  /** How high it reaches. Somebody who jumps or flies higher than this is safe. Without it, everywhere. */
  high?: number;
  /** How fast the aim follows somebody who runs. Feet do 6.6 m/s. */
  chase: number;
  reach: number;
  /** The body is busy with it until the very end. */
  busy?: boolean;
  /** Throws the rival up in the air, in meters per second. */
  lift?: number;
  /** How far it sends the rival, 1 is normal. */
  push?: number;
}

export const PLAYS: Record<Move, Play> = {
  punch: { ready: "stance", held: "fist", lands: 0.33, chase: 4.4, reach: 1.3, busy: true, push: 1.5 },
  uppercut: { ready: "stance", held: "fist", lands: 0.37, chase: 4.2, reach: 1.25, busy: true, lift: 9.5, push: 0.5 },
  kick: { ready: "stance", held: "fist", lands: 0.36, chase: 4.4, reach: 1.35, busy: true, push: 1.9 },
  flurry: { ready: "stance", held: "fist", lands: 0.3, chase: 5, reach: 1.45, busy: true, push: 1.6 },
  slam: { ready: "stance", held: "fist", lands: 0.6, chase: 3.6, reach: 2.1, busy: true, push: 1.1, lift: 4 },
  spin: { ready: "stance", held: "fist", lands: 0.4, chase: 4.4, reach: 1.7, busy: true, push: 1.4 },
  tackle: { ready: "stance", held: "fist", lands: 0.38, chase: 3.8, reach: 1.45, busy: true, push: 2.1 },
  cut: { ready: "stance", held: "sword", lands: 0.33, chase: 4.4, reach: 1.6, busy: true },
  claw: { ready: "stance", held: "fist", lands: 0.33, chase: 4.6, reach: 1.45, busy: true },
  bite: { ready: "invoke", held: "charge", lands: 0.72, chase: 3, reach: 1.6 },
  airslash: { ready: "stance", held: "sword", lands: 0.46, chase: 3, reach: 1.35 },
  knives: { ready: "gather", held: "shuriken", chase: 4.2, reach: 0.95 },
  arrow: { ready: "draw", held: "bow", lands: 0.34, chase: 3.2, reach: 1 },
  spear: { ready: "windup", held: "spear", lands: 0.42, chase: 3, reach: 1.1 },
  bullets: { ready: "hip", held: "rifle", chase: 4.3, reach: 0.95, busy: true },
  snipe: { ready: "hip", held: "rifle", lands: 0.6, chase: 4.6, reach: 0.95, busy: true, push: 1.7 },
  rocket: { ready: "hip", held: "launcher", lands: 0.62, chase: 3, reach: 2.2, push: 1.5, lift: 5 },
  missiles: { ready: "invoke", held: "charge", lands: 0.95, chase: 4.6, reach: 1.7 },
  grenade: { ready: "windup", held: "grenade", lands: 0.95, chase: 2.6, reach: 2.5, push: 1.5, lift: 5 },
  airstrike: { ready: "invoke", held: "fist", lands: 1.25, chase: 3.4, reach: 2.4, push: 1.4, lift: 5 },
  blast: { ready: "gather", held: "charge", lands: 0.7, chase: 3, reach: 2.3, push: 1.5, lift: 6 },
  laser: { ready: "hip", held: "blaster", chase: 4.7, reach: 0.85, busy: true },
  ball: { ready: "gather", held: "charge", lands: 0.5, chase: 3.4, reach: 1.3 },
  breath: { ready: "gather", held: "charge", chase: 4.3, reach: 1.2, busy: true },
  bolt: { ready: "invoke", held: "charge", lands: 0.55, chase: 3.6, reach: 1.5 },
  ice: { ready: "invoke", held: "charge", lands: 0.52, low: true, chase: 2.6, reach: 1.6 },
  quake: { ready: "invoke", held: "fist", lands: 0.56, low: true, chase: 2.6, reach: 1.9, lift: 7 },
  boulder: { ready: "invoke", held: "fist", lands: 0.8, chase: 3.4, reach: 1.7, push: 1.4 },
  tornado: { ready: "invoke", held: "charge", lands: 0.85, chase: 3.8, reach: 1.7, lift: 10, push: 0.7 },
  gas: { ready: "windup", held: "canister", lands: 0.6, chase: 2.6, reach: 2.1 },
  sonic: { ready: "gather", held: "charge", chase: 4.4, reach: 1.1, busy: true, push: 1.3 },
  shield: { ready: "none", held: "charge", chase: 0, reach: 0, busy: true },
  dragon: { ready: "invoke", held: "charge", lands: 0.9, chase: 3.2, reach: 1.7, lift: 6, push: 1.3 },
  phoenix: { ready: "invoke", held: "charge", lands: 0.85, chase: 3.2, reach: 1.7, push: 1.3 },
  tentacles: { ready: "invoke", held: "charge", lands: 0.8, chase: 2.6, reach: 2 },
  vines: { ready: "invoke", held: "charge", lands: 0.6, low: true, chase: 2.6, reach: 1.7, push: 0.2 },
  geyser: { ready: "invoke", held: "charge", lands: 0.75, chase: 2.6, reach: 1.6, lift: 12, push: 0.4 },
  swarm: { ready: "invoke", held: "charge", lands: 0.8, chase: 3.8, reach: 1.6 },
  stampede: { ready: "invoke", held: "fist", lands: 0.95, high: 1.4, chase: 2.4, reach: 2.1, lift: 5, push: 1.4 },
  roller: { ready: "invoke", held: "charge", lands: 0.9, high: 1.6, chase: 2.4, reach: 1.8, push: 1.4 },
  // Pulls instead of pushing.
  whip: { ready: "stance", held: "fist", lands: 0.42, chase: 3.8, reach: 1.25, busy: true, push: -1.6 },
  boomerang: { ready: "windup", held: "fist", lands: 0.45, chase: 3, reach: 1.15 },
  drill: { ready: "stance", held: "fist", lands: 0.5, chase: 3.6, reach: 1.45, busy: true, push: 1.4 },
  train: { ready: "invoke", held: "fist", lands: 1, chase: 2.2, reach: 2.1, lift: 6, push: 1.3 },
  ufo: { ready: "invoke", held: "charge", lands: 0.95, chase: 3, reach: 1.7, lift: 13, push: 0.2 },
  swordrain: { ready: "invoke", held: "charge", lands: 0.8, chase: 2.6, reach: 2.1 },
  gravity: { ready: "invoke", held: "charge", lands: 0.75, chase: 2.6, reach: 2.2, push: 0.1 },
  web: { ready: "gather", held: "charge", lands: 0.5, chase: 3, reach: 1.4, push: 0.2 },
  snake: { ready: "invoke", held: "charge", lands: 0.75, chase: 3, reach: 1.6, push: 0.1 },
  golem: { ready: "invoke", held: "fist", lands: 0.7, chase: 2.6, reach: 1.8, lift: 10, push: 0.8 },
  shards: { ready: "invoke", held: "charge", lands: 0.7, chase: 3.4, reach: 1.5 },
  feathers: { ready: "invoke", held: "charge", lands: 0.65, chase: 4, reach: 1.4 },
  reaper: { ready: "invoke", held: "charge", lands: 0.85, chase: 3, reach: 1.8, push: 1.2 },
  haunt: { ready: "invoke", held: "charge", lands: 0.8, chase: 3.8, reach: 1.5, push: 0.6 },
  starfall: { ready: "invoke", held: "charge", lands: 0.85, chase: 2.8, reach: 2 },
  quicksand: { ready: "invoke", held: "fist", lands: 0.7, low: true, chase: 2.4, reach: 2.1, push: 0 },
  piano: { ready: "invoke", held: "fist", lands: 0.9, chase: 2.8, reach: 1.8, push: 0.6 },
  tank: { ready: "invoke", held: "fist", lands: 1, chase: 2.8, reach: 2.2, lift: 5, push: 1.5 },
  mech: { ready: "invoke", held: "fist", lands: 0.85, chase: 2.6, reach: 1.9, lift: 4, push: 1.9 },
  chopper: { ready: "invoke", held: "fist", lands: 0.8, chase: 4, reach: 1.3 },
  wrecker: { ready: "invoke", held: "fist", lands: 0.9, high: 2.6, chase: 2.4, reach: 1.9, lift: 5, push: 2.2 },
  cage: { ready: "invoke", held: "fist", lands: 0.75, chase: 2.8, reach: 1.6, push: 0 },
  lasergrid: { ready: "gather", held: "charge", lands: 0.7, high: 1.1, chase: 2.8, reach: 1.9 },
  skybeam: { ready: "invoke", held: "fist", lands: 0.85, chase: 3.8, reach: 1.4 },
  turret: { ready: "invoke", held: "fist", lands: 0.7, chase: 4, reach: 1.1 },
  minefield: { ready: "invoke", held: "fist", lands: 0.8, low: true, chase: 2.4, reach: 2.3, lift: 7, push: 1.3 },
  catapult: { ready: "invoke", held: "fist", lands: 1, chase: 2.8, reach: 1.8, push: 1.2 },
  guillotine: { ready: "invoke", held: "fist", lands: 0.85, chase: 2.8, reach: 1.4, push: 0.4 },
  sawblade: { ready: "invoke", held: "fist", lands: 0.85, high: 1.8, chase: 2.8, reach: 1.4, push: 1.3 },
  firewall: { ready: "invoke", held: "charge", lands: 0.65, high: 1.9, chase: 2.4, reach: 2.2, push: 0.6 },
  broadside: { ready: "invoke", held: "fist", lands: 1, chase: 2.6, reach: 2.2, push: 1.5, lift: 4 },
  biker: { ready: "invoke", held: "fist", lands: 0.85, high: 1.7, chase: 2.8, reach: 1.7, push: 1.7, lift: 4 },
  nunchucks: { ready: "stance", held: "fist", lands: 0.34, chase: 4.6, reach: 1.45, busy: true },
  ballgame: { ready: "gather", held: "charge", lands: 0.66, chase: 3.4, reach: 1.15, push: 1.4 },
  zombies: { ready: "invoke", held: "charge", lands: 0.9, chase: 3, reach: 1.7, push: 0.4 },
  sandworm: { ready: "invoke", held: "fist", lands: 0.8, chase: 2.6, reach: 1.9, lift: 11, push: 0.5 },
  trex: { ready: "invoke", held: "fist", lands: 0.9, chase: 2.8, reach: 1.9, push: 1.4 },
  whale: { ready: "invoke", held: "charge", lands: 1.05, chase: 2.6, reach: 2.6, push: 1.2, lift: 5 },
  wolves: { ready: "invoke", held: "charge", lands: 0.75, high: 1.9, chase: 3.8, reach: 1.5 },
  gorilla: { ready: "invoke", held: "fist", lands: 0.75, chase: 2.8, reach: 1.8, lift: 6, push: 1.7 },
  scorpion: { ready: "invoke", held: "charge", lands: 0.8, chase: 3, reach: 1.6, push: 0.4 },
  portal: { ready: "stance", held: "charge", lands: 0.6, chase: 4, reach: 1.4, busy: true, push: -1.2 },
  ninja: { ready: "invoke", held: "charge", lands: 0.7, chase: 3.8, reach: 1.5, push: 0.5 },
  grapple: { ready: "stance", held: "fist", lands: 0.62, chase: 3.8, reach: 1.35, busy: true, push: 1, lift: 5 },
};

/** What comes off the hands while a word gets ready. A rocket launcher does not burn before it is fired. */
export function simmer(particles: Particles, r: Recipe, at: Vector3): void {
  if (r.boost) return particles.burst({ at, bit: "star", color: [BOOST[r.boost].color, "#ffffff"], count: 1, speed: 3, size: 0.2, gravity: 0, life: 0.3 });
  if (!r.move) return particles.element(r.el, at, 1, 0.5);
  const { held } = PLAYS[r.move], { bit, color, gravity } = ELEMENT_BIT[r.el];
  if (r.el === "none" || (held !== "charge" && held !== "fist")) return;
  particles.burst({ at, bit, color, count: 1, speed: 1.8, size: 0.2, gravity: gravity * 0.4, drag: 2, life: 0.35 });
}

/** The body before it goes off. A pistol is held out, everything longer sits at the hip. */
export const readyOf = (r: Recipe): HeroPose => (r.move === "bullets" && r.n <= 5 ? "aim" : r.move ? PLAYS[r.move].ready : "windup");

/** How fast an attack turns after somebody who runs. */
const CHASE: Record<Attack, number> = { swing: 4, throw: 3, shoot: 4.4, drop: 3.2, beam: 4.8, swarm: 5, bomb: 2.5, trap: 2.5, charge: 3.4, guard: 0, power: 0 };
/** How far from the middle it still hurts, for a small thing. */
const REACH: Record<Attack, number> = { swing: 1.5, throw: 1.1, shoot: 0.95, drop: 1.6, beam: 0.85, swarm: 1.6, bomb: 2.7, trap: 1.4, charge: 1.6, guard: 0, power: 99 };
const LANDS: Partial<Record<Attack, number>> = { swing: 0.4, throw: 0.5, drop: 0.74, swarm: 0.75, bomb: 0.92, trap: 0.78, charge: 0.82 };

/** Things and moves in the same words, so the ring does not care which one it is. */
export function playOf(r: Recipe): Omit<Play, "ready" | "held"> {
  const { atk } = r;
  // What stays on the floor can be jumped. Fists and blades need real height, and shots find you anywhere.
  const high = atk === "swing" ? 1.7 : atk === "charge" ? 1.3 : undefined;
  if (r.move) return { high, ...PLAYS[r.move] };
  return { high, lands: LANDS[atk], low: atk === "trap" || atk === "charge", chase: CHASE[atk], reach: REACH[atk] + r.size * 0.09, busy: ["power", "swing", "guard", "shoot", "beam"].includes(atk) };
}
