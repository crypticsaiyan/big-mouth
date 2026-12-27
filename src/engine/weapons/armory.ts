import { Group, Matrix4, Mesh, Quaternion, Vector3, type BufferGeometry } from "three";
import type { Element } from "../../../shared/recipe";
import type { Move } from "../../../shared/moves";
import type { Rig } from "../actors/rig";
import { ELEMENT_COLOR } from "../gfx/palette";
import { matter } from "../gfx/matter";
import { matrixOf, Sculpt, type V3 } from "../gfx/sculpt";
import { BLADES, under, type Make } from "./armory-blades";
import { GUNS } from "./armory-guns";
import type { Kit, Look } from "./armory-kit";
import { seen } from "./armory-photo";

/**
 * The weapons people really say, each with its own sculpted model. The name decides the model, the element decides the
 * glow: "ice axe" is an axe with a frozen edge. Every model is one mesh, built once per name and element and kept.
 */
export type Arm =
  | "sword" | "greatsword" | "katana" | "saber" | "dagger" | "machete" | "axe" | "battleaxe" | "hammer" | "warhammer" | "scythe" | "spear" | "trident"
  | "mace" | "bat" | "chainsaw" | "pan" | "knives" | "shuriken" | "star"
  | "pistol" | "revolver" | "deagle" | "uzi" | "ak47" | "rifle" | "shotgun" | "sniper" | "minigun" | "laser" | "crossbow" | "bow" | "launcher" | "bazooka" | "grenades"
  | "arrow" | "rocket";

/** How hands take it. `blade` follows the forearm, `pole` points at the target, `shoulder` rests on top of the shoulder. */
export type Hold = "blade" | "pole" | "gun" | "shoulder" | "bow" | "throw" | "none";

interface Spec {
  make: Make;
  hold: Hold;
  /** Point of the blade or end of the barrel, where shots start. */
  tip: V3;
  /** Where the other hand goes on long guns. */
  fore?: V3;
  /** Small things grow, or the big hands of the fighters swallow them. */
  big?: number;
}

const knife = (s: Parameters<Make>[0], k: Kit) => {
  // Three knives fanned in the plane that faces the one behind and the one in front.
  for (const i of [-1, 0, 1]) BLADES.dagger!(under(s, new Matrix4().makeRotationZ(i * 0.42).multiply(matrixOf([i * 0.02, 0, i * 0.01], [0, 90, 0], 0.85))), k);
};
const stars = (s: Parameters<Make>[0], k: Kit) => {
  for (const i of [-1, 0, 1]) BLADES.star!(under(s, matrixOf([i * 0.2, i * 0.012, Math.abs(i) * -0.05], [0, i * 25, 0], i ? 0.8 : 1)), k);
};

export const SPECS: Record<Arm, Spec> = {
  sword: { make: BLADES.sword!, hold: "blade", tip: [0, 1.25, 0] },
  greatsword: { make: BLADES.greatsword!, hold: "blade", tip: [0, 1.8, 0] },
  katana: { make: BLADES.katana!, hold: "blade", tip: [0, 1.33, -0.19] },
  saber: { make: BLADES.saber!, hold: "blade", tip: [0, 1.46, 0] },
  dagger: { make: BLADES.dagger!, hold: "blade", tip: [0, 0.56, 0], big: 1.5 },
  machete: { make: BLADES.machete!, hold: "blade", tip: [0, 1.0, 0.05] },
  axe: { make: BLADES.axe!, hold: "blade", tip: [0, 0.96, 0.3] },
  battleaxe: { make: BLADES.battleaxe!, hold: "blade", tip: [0, 1.28, 0] },
  hammer: { make: BLADES.hammer!, hold: "blade", tip: [0, 0.88, 0] },
  warhammer: { make: BLADES.warhammer!, hold: "blade", tip: [0, 1.42, 0] },
  scythe: { make: BLADES.scythe!, hold: "blade", tip: [0, 0.92, 1.04] },
  spear: { make: BLADES.spear!, hold: "pole", tip: [0, 2.14, 0] },
  trident: { make: BLADES.trident!, hold: "pole", tip: [0, 1.98, 0] },
  mace: { make: BLADES.mace!, hold: "blade", tip: [0, 0.8, 0] },
  bat: { make: BLADES.bat!, hold: "blade", tip: [0, 0.87, 0] },
  chainsaw: { make: BLADES.chainsaw!, hold: "blade", tip: [0, 1.14, 0] },
  pan: { make: BLADES.pan!, hold: "blade", tip: [0, 0.86, 0] },
  knives: { make: knife, hold: "throw", tip: [0, 0.48, 0], big: 1.2 },
  shuriken: { make: stars, hold: "throw", tip: [0, 0, 0], big: 1.2 },
  star: { make: BLADES.star!, hold: "throw", tip: [0, 0, 0] },
  pistol: { make: GUNS.pistol!, hold: "gun", tip: [0, 0.12, 0.345], big: 1.55 },
  revolver: { make: GUNS.revolver!, hold: "gun", tip: [0, 0.13, 0.505], big: 1.5 },
  deagle: { make: GUNS.deagle!, hold: "gun", tip: [0, 0.14, 0.39], big: 1.45 },
  uzi: { make: GUNS.uzi!, hold: "gun", tip: [0, 0.12, 0.355], big: 1.45 },
  ak47: { make: GUNS.ak47!, hold: "gun", tip: [0, 0.105, 0.935], fore: [0, 0.085, 0.4] },
  rifle: { make: GUNS.rifle!, hold: "gun", tip: [0, 0.11, 1.025], fore: [0, 0.11, 0.46] },
  shotgun: { make: GUNS.shotgun!, hold: "gun", tip: [0, 0.13, 0.975], fore: [0, 0.07, 0.52] },
  sniper: { make: GUNS.sniper!, hold: "gun", tip: [0, 0.12, 1.355], fore: [0, 0.1, 0.3] },
  minigun: { make: GUNS.minigun!, hold: "gun", tip: [0, 0.12, 1.1], fore: [0, -0.04, 0.36] },
  laser: { make: GUNS.laser!, hold: "gun", tip: [0, 0.12, 0.57], big: 1.35 },
  crossbow: { make: GUNS.crossbow!, hold: "gun", tip: [0, 0.165, 0.78], fore: [0, 0.1, 0.4] },
  bow: { make: GUNS.bow!, hold: "bow", tip: [0, 0.02, 0.72] },
  launcher: { make: GUNS.launcher!, hold: "shoulder", tip: [0, 0, 0.98], fore: [0, -0.1, 0.33] },
  bazooka: { make: GUNS.bazooka!, hold: "shoulder", tip: [0, 0, 0.78], fore: [0, -0.15, 0.33] },
  grenades: { make: GUNS.grenades!, hold: "gun", tip: [0, 0.19, 0.65], fore: [0, 0.06, 0.46] },
  arrow: { make: GUNS.arrow!, hold: "none", tip: [0, 0, 0.55] },
  rocket: { make: GUNS.rocket!, hold: "none", tip: [0, 0, 0.52] },
};

/** What people call it, most particular first. `generic` words only count for a move that already is a weapon. */
const NAMES: [RegExp, Arm, generic?: true][] = [
  [/light ?sab(er|re)s?|beam ?sword|laser ?sword|plasma ?sword/, "saber"],
  [/chain ?saws?/, "chainsaw"],
  [/frying ?pans?|\bskillets?|\bwoks?\b|\bpans?\b/, "pan"],
  [/baseball ?bats?|cricket ?bats?|\bbats?\b|\bclubs?\b|nail ?bat/, "bat"],
  [/\bmaces?\b|morning ?stars?|\bflails?\b|spiked ?club/, "mace"],
  [/great ?swords?|claymores?|zweihanders?|buster ?swords?|two ?handed ?sword/, "greatsword"],
  [/katanas?|samurai|iaido|quick ?draw|nodachi|odachi|\btachi\b|wakizashi/, "katana"],
  [/machetes?|cleavers?/, "machete"],
  [/war ?hammers?|sledge ?hammers?|mjolnir|thor/, "warhammer"],
  [/hammers?|mallets?/, "hammer"],
  [/battle ?axes?|great ?axes?|halberds?|double ?axe/, "battleaxe"],
  [/throwing ?axes?|\baxes?\b|hatchets?|tomahawks?|cleave/, "axe"],
  [/scythes?|sickles?|reaper/, "scythe"],
  [/tridents?|pitch ?forks?|neptune|poseidon/, "trident"],
  [/spears?|lances?|javelins?|harpoons?|\bpikes?\b|gungnir|glaive/, "spear"],
  [/throwing ?(knife|knives|daggers?)|kunais?|knife ?throw|knives|darts?|senbon|needles?/, "knives"],
  [/shurikens?|ninja ?stars?|throwing ?stars?|chakrams?|saw ?blades?|buzz ?saw/, "shuriken"],
  [/knife|daggers?|\bstab|bayonets?|backstab|shiv|dirk/, "dagger"],
  [/swords?|sab(er|re)s?|rapiers?|cutlass|excalibur|longsword|broadsword|scimitar/, "sword"],
  [/mini ?guns?|gatling|turrets?|chain ?guns?/, "minigun"],
  [/desert ?eagles?|deagles?|hand ?cannon|magnum/, "deagle"],
  [/revolvers?|six ?shooters?|\bcolt\b/, "revolver"],
  [/\buzis?\b|\bsmgs?\b|sub ?machine|mac ?10|tommy ?guns?|mp5/, "uzi"],
  [/snipers?|\bawp\b|rail ?guns?|long ?shot|barrett|marksman/, "sniper"],
  [/shot ?guns?|boom ?stick|blunderbuss/, "shotgun"],
  [/grenade ?launchers?|grenade ?guns?|\bm79\b|noob ?tube/, "grenades"],
  [/bazookas?|cannons?|artillery|\btank\b/, "bazooka"],
  [/rocket ?launchers?|missile ?launchers?|\brpgs?\b|launchers?/, "launcher"],
  [/lasers?|blasters?|ray ?guns?|plasma|phasers?|\brays?\b|death ?ray|photon|proton/, "laser"],
  [/cross ?bows?/, "crossbow"],
  [/\bbows?\b|long ?bows?|archery|arrows?/, "bow"],
  [/ak ?47s?|kalash|\bak\b/, "ak47"],
  [/assault|rifles?|machine ?guns?|\bm16\b|\bm4\b|\bar ?15\b|carbine|gunfire|open fire|rapid fire|bullet/, "rifle"],
  [/pistols?|hand ?guns?|glocks?|beretta|9 ?mm|headshot|head shot|\bguns?\b|gun ?shot|shoot/, "pistol", true],
  [/blades?|slash|\bcut\b|slice|sword ?combo/, "sword", true],
  [/rockets?|missiles?|torpedo/, "launcher", true],
];

/** The weapon a move plays with when its name says nothing: a slash is a sword. */
const USUAL: Partial<Record<Move, Arm>> = { cut: "sword", airslash: "sword", spear: "spear", arrow: "bow", knives: "shuriken", snipe: "sniper", rocket: "launcher", laser: "laser" };

/**
 * The model for a name. With a move it never fails: an unknown name gets the closest weapon of that move.
 * Without one only real weapon names count, so a forged "toaster gun" keeps its toaster.
 */
export function armOf(name: string, move?: Move, n = 1): Arm | null {
  const said = name.toLowerCase();
  for (const [re, arm, generic] of NAMES) if (re.test(said) && (move || !generic)) return fits(arm, move) ? arm : null;
  if (move === "bullets") return n <= 5 ? "pistol" : "rifle";
  return move ? (USUAL[move] ?? null) : null;
}
/** A spear move named "hammer" is no hammer in the hand: those moves need what they need. */
function fits(arm: Arm, move?: Move): boolean {
  if (!move) return true;
  const hold = SPECS[arm].hold;
  if (move === "spear") return hold === "pole";
  if (move === "cut" || move === "airslash" || move === "slam") return hold === "blade" || hold === "pole";
  if (move === "knives") return hold === "throw";
  if (move === "arrow") return arm === "bow" || arm === "crossbow";
  return hold === "gun" || hold === "shoulder" || hold === "bow";
}

/* ---------------- paint ---------------- */

const STEEL: Look = { color: "#8e9cb4", metal: 1, gloss: 0.95 };
const WORDS: [RegExp, string][] = [
  [/\bred\b|crimson|sith|blood/, "#ff2d2d"], [/\bblue\b|jedi/, "#2f9dff"], [/\bgreen\b|emerald|yoda/, "#3ee05a"], [/purple|violet|mace windu/, "#b04cff"],
  [/pink/, "#ff5fc8"], [/\bwhite\b/, "#ffffff"], [/orange/, "#ff8a1f"], [/yellow/, "#ffe036"], [/\bblack\b/, "#20222a"],
];

function kitFor(arm: Arm, el: Element, name: string): Kit {
  const said = name.toLowerCase(), word = WORDS.find(([re]) => re.test(said))?.[1];
  const saber = arm === "saber", glows = arm === "laser" || saber;
  let tint = el !== "none" && !(saber && el === "light") ? ELEMENT_COLOR[el]! : word ?? (saber ? "#3fb0ff" : glows ? "#41dfff" : "#e8342c");
  if (saber && word) tint = word;
  const lit = el !== "none" || !!word || glows;
  const kit: Kit = {
    steel: STEEL,
    edge: el === "none" || saber ? { color: "#f4f8ff", metal: 1, gloss: 1 } : { color: tint, glow: 0.9, gloss: 1 },
    dark: { color: "#3b4250", metal: 1, gloss: 0.75 },
    black: { color: "#23262d", metal: 0, gloss: 0.55 },
    grip: { color: "#6b3a22", gloss: 0.35, wear: 0.5 },
    wood: { color: "#9a5b32", gloss: 0.35 },
    gold: { color: "#ffc42e", metal: 1, gloss: 1 },
    trim: lit ? { color: tint, glow: 0.85, gloss: 1 } : { color: tint, glow: 0.15, gloss: 1 },
    tint, lit,
  };
  // A few words change what it is made of.
  if (/gold/.test(said)) kit.steel = kit.dark = { color: "#ffc42e", metal: 1, gloss: 1 };
  else if (/diamond|crystal|glass/.test(said)) kit.steel = { color: "#aef0ff", metal: 0, gloss: 1, glow: 0.25 };
  else if (/rust/.test(said)) kit.steel = { color: "#9a5a34", metal: 1, gloss: 0.3, wear: 1 };
  else if (/\bwood/.test(said)) kit.steel = kit.wood;
  else if (el === "ice") kit.steel = { color: "#a8dcf2", metal: 1, gloss: 1 };
  else if (el === "dark") kit.steel = { color: "#3d3552", metal: 1, gloss: 0.9 };
  else if (el === "fire") kit.steel = { color: "#9a8a90", metal: 1, gloss: 0.9 };
  return kit;
}
/** The part of a name that changes the paint, so "Ice Sword" and "Ice sword" share one model. */
const paintKey = (arm: Arm, el: Element, name: string) => {
  const said = name.toLowerCase();
  return `${arm}|${el}|${WORDS.findIndex(([re]) => re.test(said))}|${/gold/.test(said) ? "g" : /diamond|crystal|glass/.test(said) ? "d" : /rust/.test(said) ? "r" : /\bwood/.test(said) ? "w" : ""}`;
};

/* ---------------- build ---------------- */

const made = new Map<string, BufferGeometry>();
/** Milliseconds the last new model took to build, for the checks. */
export let builtIn = 0;

/** One mesh of `arm`, in meters, the hand at the origin. Geometry is shared: freeing it is harmless, it uploads again. */
export function armory(arm: Arm, el: Element = "none", name = ""): Mesh {
  const key = paintKey(arm, el, name);
  let geometry = made.get(key);
  if (!geometry) {
    const t0 = performance.now(), s = new Sculpt();
    const { make, big = 1 } = SPECS[arm];
    make(big === 1 ? s : under(s, matrixOf([0, 0, 0], [0, 0, 0], big)), kitFor(arm, el, name));
    geometry = s.geometry();
    geometry.computeBoundingBox();
    made.set(key, geometry);
    builtIn = performance.now() - t0;
  }
  const glowing = el !== "none" || arm === "saber" || arm === "laser";
  const mesh = new Mesh(geometry, matter({ aura: glowing ? 0.55 : 0.12, auraColor: kitFor(arm, el, name).tint }));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.arm = arm;
  mesh.onBeforeRender = seen;
  return mesh;
}

/** Where shots leave it, in the space of the model. */
export const tipOf = (arm: Arm): Vector3 => new Vector3(...SPECS[arm].tip).multiplyScalar(SPECS[arm].big ?? 1);

/* ---------------- hands ---------------- */

const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), at = new Vector3(), elbow = new Vector3(), other = new Vector3(), turn = new Quaternion(), look = new Group();
const UP = new Vector3(0, 1, 0);

/** The blade continues the right arm, tipped to the thumb, edge first. `up` is how far the hand sits below the origin of the model. */
export function alongArm(rig: Rig, root: Group, up = 0.02): void {
  rig.get("handR").getWorldPosition(at);
  rig.get("foreR").getWorldPosition(elbow);
  Z.subVectors(at, elbow).normalize();
  X.set(0, 0, 1).applyQuaternion(rig.get("handR").getWorldQuaternion(turn));
  Y.copy(Z).multiplyScalar(0.8).addScaledVector(X, 0.62).normalize();
  Z.addScaledVector(Y, -Z.dot(Y)).normalize();
  X.crossVectors(Y, Z);
  root.matrix.makeBasis(X, Y, Z);
  root.quaternion.setFromRotationMatrix(root.matrix);
  root.position.copy(at).addScaledVector(Y, up);
}

const ahead = new Vector3(), side = new Vector3(), want = new Quaternion(), basis = new Matrix4();

/**
 * Puts `root` where the hands of `rig` hold an `arm`, aimed at `goal`.
 * The rig's right arm is on the far side from the lens, which looks over the other shoulder. Swings need that arm, so
 * blades stay in it but stand up and lean out past the body between two swings. Guns have no swing and go to the near
 * hand, where the one behind can see them.
 */
export function holdArm(arm: Arm, rig: Rig, root: Group, goal: Vector3): void {
  const { hold } = SPECS[arm], swinging = rig.playing;
  rig.root.getWorldQuaternion(turn);
  ahead.set(0, 0, 1).applyQuaternion(turn);
  rig.get("armL").getWorldPosition(other);
  rig.get("armR").getWorldPosition(side).sub(other).setY(0).normalize();
  if (hold === "blade" || hold === "pole") {
    if (swinging && hold === "blade") alongArm(rig, root, 0.07);
    else {
      // Short things would hide behind the head, so they go further out.
      const short = SPECS[arm].tip[1] * (SPECS[arm].big ?? 1) < 1.05;
      if (!swinging) ready(rig, short);
      fist(rig, "R");
      root.position.copy(at);
      if (swinging) Y.subVectors(goal, at).normalize();
      // Between two blows: point up, a little forward and out to the side, edge to the front.
      else Y.copy(UP).addScaledVector(side, hold === "pole" ? 0.3 : short ? 0.85 : 0.6).addScaledVector(ahead, hold === "pole" ? 0.3 : -0.1).normalize();
      // At rest the flat of the blade faces the one behind and the one in front, which is its widest side.
      Z.copy(swinging ? ahead : side).addScaledVector(Y, -Z.dot(Y)).normalize();
      X.crossVectors(Y, Z);
      want.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
      // Into a swing and out of it the blade turns quickly but not at once.
      root.quaternion.slerp(want, root.userData.held ? 0.3 : 1);
    }
    root.userData.held = true;
    return;
  }
  if (hold !== "shoulder" && !swinging) raise(rig, hold === "gun" && !!SPECS[arm].fore, goal);
  fist(rig, hold === "throw" || hold === "gun" ? "L" : "R");
  if (hold === "bow") rig.get("handL").getWorldPosition(at);
  if (hold === "shoulder") rig.get("armL").getWorldPosition(at).addScaledVector(UP, 0.2).addScaledVector(side, 0.05);
  look.position.copy(at);
  look.lookAt(goal);
  root.position.copy(at);
  root.quaternion.copy(look.quaternion);
  // Stars and knives show their faces to the one behind and the one in front.
  if (arm === "shuriken" || arm === "star") root.rotateX(Math.PI / 2);
}

/**
 * Between two shots the near arm holds the gun up at the shoulder, out where it shows, and on a long gun the far hand
 * comes over to the front grip. The rig sets every joint anew each frame, so this lasts exactly one frame.
 */
function raise(rig: Rig, both: boolean, goal: Vector3): void {
  rig.get("armL").getWorldPosition(at);
  const pitch = Math.atan2(goal.y - at.y, Math.max(1, Math.hypot(goal.x - at.x, goal.z - at.z)));
  rig.get("armL").rotation.set(-1.45 - pitch * 0.8, 0.1, 0.12);
  rig.get("foreL").rotation.set(-0.12, 0, 0);
  if (both) {
    rig.get("armR").rotation.set(-1.25 - pitch * 0.8, 0, -0.75);
    rig.get("foreR").rotation.set(-0.55, 0, 0);
  }
  rig.get("body").updateMatrixWorld(true);
}

/** Between two blows the far hand is held out beside the body, so that the big head hides nothing. */
function ready(rig: Rig, short: boolean): void {
  rig.get("armR").rotation.set(-0.3, 0, short ? 0.85 : 0.75);
  rig.get("foreR").rotation.set(-1.15, 0, 0);
  rig.get("body").updateMatrixWorld(true);
}

/** The middle of a fist, a little past the wrist, into `at`. */
function fist(rig: Rig, s: "L" | "R"): void {
  rig.get(`hand${s}`).getWorldPosition(at);
  rig.get(`fore${s}`).getWorldPosition(elbow);
  at.addScaledVector(Z.subVectors(at, elbow).normalize(), 0.07);
}
