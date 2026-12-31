import { Group, Mesh, PlaneGeometry, Quaternion, Vector3, type BufferGeometry, type Object3D } from "three";
import type { Element, Recipe } from "../../../../shared/recipe";
import type { Rig } from "../../actors/rig";
import { sheet, type Sheet } from "../../fx/sheets";
import { matter, type Matter } from "../../gfx/matter";
import { ELEMENT_COLOR, P } from "../../gfx/palette";
import { G, poly, Sculpt, type PieceOptions } from "../../gfx/sculpt";
import { look } from "../../looks/look";
import type { BuiltWeapon } from "../builder";
import { alongArm, armOf, armory, holdArm, tipOf, type Arm } from "../armory";
import { relicOf } from "../relics";
import { PLAYS } from "./plays";

/** Things for the hands, built in meters with the grip at the origin. Guns look along +Z, blades point along +Y with the edge to +Z. */
export type PropName =
  | "sword" | "katana" | "dagger" | "axe" | "hammer" | "scythe" | "spear" | "bow" | "arrow" | "shuriken"
  | "pistol" | "rifle" | "shotgun" | "minigun" | "launcher" | "blaster" | "rocket" | "grenade" | "flashbang" | "canister" | "bomb" | "plane" | "rock" | "wreckingBall";

const STEEL = { color: "#c9d4e4", metal: 1, gloss: 1 }, DARK = { color: "#39414f", metal: 0.7, gloss: 0.7 }, BLACK = { color: "#22262f", metal: 0.3, gloss: 0.6 };
const GOLD = { color: "#ffc42e", metal: 1, gloss: 1 }, RED = { color: "#e8342c", metal: 0, gloss: 0.8 }, GREEN = { color: "#5d7a3c", metal: 0, gloss: 0.4 };
type Look = Pick<PieceOptions, "color" | "metal" | "gloss" | "glow">;

/** `gem` is the color of the element, for the parts that shine. */
/** The props that are no weapon of the armory. */
const MAKE: Record<Exclude<PropName, keyof typeof ARMS>, (s: Sculpt, gem: Look) => void> = {
  grenade(s) {
    s.add(G.ball(16), { ...GREEN, at: [0, 0.02, 0], scale: [0.24, 0.29, 0.24] });
    for (const y of [-0.05, 0.02, 0.09]) s.add(G.ring(0.06), { ...BLACK, at: [0, y, 0], rot: [90, 0, 0], scale: [0.27, 0.27, 0.2] });
    s.add(G.rod(), { ...STEEL, at: [0, 0.18, 0], scale: [0.1, 0.07, 0.1] });
    s.add(G.box(0.2), { ...STEEL, at: [0.08, 0.13, 0], rot: [0, 0, 28], scale: [0.03, 0.2, 0.06] });
    s.add(G.ring(), { ...GOLD, at: [-0.09, 0.2, 0], scale: 0.11 });
  },
  flashbang(s) {
    // Dark caps frame a white charge, visible even as it tumbles.
    s.add(G.rod(0.5, 0.5, 8), { color: "#eaffff", glow: 0.65, scale: [0.3, 0.34, 0.3] });
    for (const y of [-0.17, 0.17]) {
      s.add(G.rod(0.5, 0.5, 8), { ...BLACK, at: [0, y, 0], scale: [0.35, 0.1, 0.35] });
      s.add(G.rod(0.5, 0.5, 8), { color: "#41dfff", glow: 0.7, at: [0, y * 0.59, 0], scale: [0.32, 0.04, 0.32] });
    }
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      s.add(G.rod(0.5, 0.5, 6), { ...DARK, at: [0.15 * Math.sin(a), 0, 0.15 * Math.cos(a)], scale: [0.044, 0.28, 0.044] });
    }
    s.add(G.box(), { ...STEEL, at: [0.04, 0.25, 0], scale: [0.3, 0.06, 0.09] });
    s.add(G.ring(), { ...BLACK, at: [-0.13, 0.29, 0], scale: 0.15 });
  },
  canister(s, gem) {
    s.add(G.rod(), { ...GREEN, scale: [0.18, 0.34, 0.18] });
    s.add(G.rod(), { ...gem, scale: [0.187, 0.09, 0.187] });
    for (const y of [-0.17, 0.17]) s.add(G.rod(), { ...STEEL, at: [0, y, 0], scale: [0.196, 0.035, 0.196] });
    s.add(G.rod(), { ...STEEL, at: [0, 0.21, 0], scale: [0.08, 0.06, 0.08] });
  },
  bomb(s) {
    s.add(G.pill(), { ...DARK, rot: [90, 0, 0], scale: [0.34, 0.86, 0.34] });
    s.add(G.rod(), { ...RED, at: [0, 0, 0.18], rot: [90, 0, 0], scale: [0.35, 0.08, 0.35] });
    for (const a of [45, 135, 225, 315]) s.add(G.box(0.2), { ...DARK, at: [Math.sin((a * Math.PI) / 180) * 0.15, Math.cos((a * Math.PI) / 180) * 0.15, -0.46], rot: [0, 0, -a], scale: [0.03, 0.24, 0.26] });
  },
  plane(s, gem) {
    const body = { color: "#8d9bb0", metal: 0.6, gloss: 0.8 };
    s.add(G.pill(), { ...body, rot: [90, 0, 0], scale: [0.62, 4.4, 0.56] });
    s.add(G.cone(), { ...body, at: [0, 0, 2.5], rot: [90, 0, 0], scale: [0.5, 1.1, 0.44] });
    s.add(G.ball(14), { ...gem, at: [0, 0.24, 1.25], scale: [0.4, 0.36, 1.1] });
    for (const f of [1, -1]) {
      s.add(poly([[0.1, 0.9], [2.3, -0.9], [2.3, -1.4], [0.1, -1.1]], 0.1, 0.03), { ...body, rot: [90, 0, 0], scale: [f, 1, 1] });
      s.add(poly([[0.1, 0.3], [0.95, -0.5], [0.95, -0.8], [0.1, -0.6]], 0.08, 0.03), { ...body, at: [0, 0, -1.6], rot: [90, 0, 0], scale: [f, 1, 1] });
      s.add(poly([[0, 0], [0, 0.9], [-0.35, 0.95], [-0.8, 0]], 0.07, 0.02), { ...RED, at: [f * 0.28, 0.16, -1.2], rot: [0, 90, 0], scale: [-1, 1, 1] });
      s.add(G.rod(), { ...DARK, at: [f * 0.24, 0, -2.15], rot: [90, 0, 0], scale: [0.36, 0.4, 0.36] });
      s.add(G.rod(), { color: "#ff9a2a", glow: 1, at: [f * 0.24, 0, -2.4], rot: [90, 0, 0], scale: [0.26, 0.12, 0.26] });
    }
  },
  wreckingBall(s) {
    // The ball and interlocking links swing as one mesh.
    s.add(G.gem(2), { ...DARK, color: "#364057", scale: 1.6 });
    s.add(G.rod(0.5, 0.5, 16), { ...BLACK, scale: [1.64, 0.29, 1.64] });
    for (const y of [-0.1, 0.1]) s.add(G.rod(0.5, 0.5, 16), { ...GOLD, at: [0, y, 0], scale: [1.66, 0.06, 1.66] });
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      s.add(G.gem(), { ...STEEL, at: [0.82 * Math.sin(a), 0, 0.82 * Math.cos(a)], scale: 0.1 });
    }
    s.add(G.rod(), { ...GOLD, at: [0, 0.78, 0], scale: [0.49, 0.16, 0.49] });
    for (let i = 0; i < 13; i++) s.add(G.ring(0.115), { ...(i % 2 ? DARK : BLACK), at: [0, 1 + i * 0.36, 0], rot: [0, i % 2 ? 65 : -25, 0], scale: [0.34, 0.55, 0.48] });
  },
  rock(s) {
    s.add(G.gem(0), { color: "#8f8578", metal: 0, gloss: 0, scale: [1.15, 0.98, 1.08] });
    s.add(G.gem(0), { color: "#84796c", metal: 0, gloss: 0, rot: [40, 35, 20], scale: [1.02, 1.05, 1.1] });
    s.add(G.gem(0), { color: "#a3988a", metal: 0, gloss: 0, at: [0.22, 0.16, 0.18], scale: 0.66 });
    s.add(G.gem(0), { color: "#7a7064", metal: 0, gloss: 0, at: [-0.26, -0.12, 0.12], scale: 0.62 });
  },
};

/** The attacks are painted like toys. Between old stones the same colors get dusty: less of them the stronger they are. What glows keeps its color. */
function dusty(shape: BufferGeometry): void {
  const paint = shape.getAttribute("color"), fx = shape.getAttribute("aFx");
  // Weapons cut from paintings already belong there.
  if (!paint || !fx || shape.getAttribute("aSheet") || shape.userData.dusty) return;
  shape.userData.dusty = true;
  for (let i = 0; i < paint.count; i++) {
    if (fx.getZ(i) > 0.3) continue;
    const r = paint.getX(i), g = paint.getY(i), b = paint.getZ(i), most = Math.max(r, g, b);
    if (most < 0.01) continue;
    const strong = (most - Math.min(r, g, b)) / most, gray = 0.21 * r + 0.72 * g + 0.07 * b, keep = 1 - 0.5 * strong, dim = 0.8 - 0.35 * strong;
    paint.setXYZ(i, (gray + (r - gray) * keep) * dim, (gray + (g - gray) * keep) * dim * 0.97, (gray + (b - gray) * keep) * dim * 0.9);
  }
}

/** Marks a model as ours, so the stage frees it. */
export const own = <T extends Object3D>(o: T): T => {
  o.traverse((x) => {
    x.userData.own = true;
    if (look.id === "legend" && x instanceof Mesh) dusty(x.geometry);
  });
  return o;
};

const gemOf = (el: Element): Look => ({ color: el === "none" ? P.amber : ELEMENT_COLOR[el]!, glow: el === "none" ? 0.25 : 0.9, gloss: 1 });

/** Everybody here has big hands. Things that look right in meters look like toothpicks in them. */
export const SIZE: Partial<Record<PropName, number>> = { grenade: 1.3, canister: 1.3 };

/** Props that are weapons of the armory, so a thrown spear or a fired arrow looks like the one in the hand. */
const ARMS = { sword: "sword", katana: "katana", dagger: "dagger", axe: "axe", hammer: "hammer", scythe: "scythe", spear: "spear", bow: "bow", arrow: "arrow", shuriken: "star", pistol: "pistol", rifle: "rifle", shotgun: "shotgun", minigun: "minigun", launcher: "launcher", blaster: "laser", rocket: "rocket" } as const satisfies Partial<Record<PropName, Arm>>;
const isArm = (name: PropName): name is keyof typeof ARMS => name in ARMS;

export function model(name: PropName, el: Element = "none", said = ""): Group {
  const outer = new Group();
  if (isArm(name)) return own(outer.add(armory(ARMS[name], el, said)));
  const sculpt = new Sculpt();
  MAKE[name](sculpt, gemOf(el));
  const inner = sculpt.build(matter({ aura: el === "none" ? 0.12 : 0.7, auraColor: ELEMENT_COLOR[el] }));
  inner.scale.setScalar(SIZE[name] ?? 1);
  return own(outer.add(inner));
}

const lean = new Quaternion(), FRONT = new Vector3(0, 0, 1);
/** A drawing that always turns to the lens. It lives in the scene like any other thing. */
export function glow(kind: Sheet, color: string, size: number, order = 7): Mesh<PlaneGeometry, ReturnType<typeof sheet>> {
  const mesh = new Mesh(new PlaneGeometry(2, 2), sheet(kind, color));
  const at = new Vector3(), scale = new Vector3(), turn = new Quaternion();
  const born = performance.now();
  mesh.scale.setScalar(size);
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  // `this`, because the copies of a player borrow this function for their own.
  mesh.onBeforeRender = function (this: Mesh, _r, _s, camera) {
    this.matrixWorld.decompose(at, turn, scale);
    turn.copy(camera.quaternion);
    if (mesh.userData.tilt) turn.multiply(lean.setFromAxisAngle(FRONT, mesh.userData.tilt as number));
    this.matrixWorld.compose(at, turn, scale);
    mesh.material.uniforms.uT!.value = (performance.now() - born) / 1000;
  };
  return own(mesh);
}

export const grenadeProp = (name: string): PropName => /flash ?bang/i.test(name) ? "flashbang" : /dynamite|tnt|c4|pipe/i.test(name) ? "canister" : "grenade";

export { alongArm };

/** The painted looks have their own swords and guns, under these names. */
const LEGACY: Partial<Record<Arm, PropName>> = {
  sword: "sword", greatsword: "sword", saber: "sword", machete: "dagger", katana: "katana", dagger: "dagger", knives: "dagger", axe: "axe", battleaxe: "axe", hammer: "hammer", warhammer: "hammer", mace: "hammer", bat: "hammer",
  scythe: "scythe", spear: "spear", trident: "spear", bow: "bow", crossbow: "bow", shuriken: "shuriken", pistol: "pistol", revolver: "pistol", deagle: "pistol", uzi: "rifle", ak47: "rifle", rifle: "rifle",
  shotgun: "shotgun", sniper: "rifle", minigun: "minigun", laser: "blaster", launcher: "launcher", bazooka: "launcher", grenades: "launcher",
};
const RELIC: Partial<Record<PropName, string>> = { rifle: "machine gun", launcher: "", blaster: "laser gun", minigun: "machine gun", shotgun: "machine gun", canister: "", grenade: "grenade", bow: "bow", spear: "spear" };

const at = new Vector3(), elbow = new Vector3(), other = new Vector3(), Y = new Vector3(), Z = new Vector3(), hold = new Group();

/** A weapon of the armory to hold, for a name the forge would otherwise build from parts: "chainsaw", "frying pan". */
export function held(arm: Arm, recipe: Recipe): BuiltWeapon {
  const root = new Group(), mesh = armory(arm, recipe.el, recipe.name), material = mesh.material as Matter;
  root.add(mesh);
  return {
    root, material, pieces: [], fuse() {}, tip: tipOf(arm),
    carry: (rig: Rig, toward: Vector3) => holdArm(arm, rig, root, toward),
    dispose() {
      root.removeFromParent();
      material.dispose();
    },
  };
}

/** What the hands hold for a move: a weapon of the armory, gathered power, or only a glow around the fist. */
export function armed(recipe: Recipe): BuiltWeapon {
  const play = PLAYS[recipe.move!], root = new Group(), { el, name } = recipe;
  const wanted = play.held !== "fist" && play.held !== "charge" && play.held !== "grenade" && play.held !== "canister";
  // A slam is a body move unless the name is a real weapon: "hammer smash" brings a hammer.
  const arm = recipe.move === "slam" ? armOf(name) : wanted ? armOf(name, recipe.move, recipe.n) : null;
  const usual = arm ? (LEGACY[arm] ?? null) : play.held === "grenade" ? grenadeProp(name) : play.held === "canister" ? "canister" : null;
  const relic = usual && relicOf({ ...recipe, name: RELIC[usual] ?? usual });
  let material: Matter | null = null, tip: Vector3 | undefined;
  if (relic) root.add(painted(relic, usual!, el));
  else if (arm) {
    root.add(armory(arm, el, name));
    tip = tipOf(arm);
  } else if (usual) root.add(model(usual, el));
  else if (play.held === "charge" || (play.held === "fist" && el !== "none")) {
    const flame = el === "fire" || el === "poison" || el === "dark";
    root.add(glow(flame ? "comet" : "orb", ELEMENT_COLOR[el]!, play.held === "charge" ? 0.4 : 0.26));
  }
  if (relic || arm || usual) root.traverse((o) => o instanceof Mesh && (material = o.material as Matter));
  const surface = material ?? matter();
  const blade = usual && ["sword", "katana", "dagger", "axe", "scythe", "hammer"].includes(usual);
  return {
    root, material: surface, pieces: [], fuse() {}, tip,
    carry(rig: Rig, toward: Vector3) {
      if (arm && !relic) return holdArm(arm, rig, root, toward);
      rig.get("handR").getWorldPosition(at);
      rig.get("foreR").getWorldPosition(elbow);
      rig.get("handL").getWorldPosition(other);
      if (blade) return alongArm(rig, root);
      if (usual === "bow") at.copy(other);
      else if (!usual && play.ready === "gather") at.lerp(other, 0.5);
      else if (!usual && play.ready === "invoke") at.y += 0.3;
      else if (usual) at.addScaledVector(Z.subVectors(at, elbow).normalize(), 0.09);
      root.position.copy(at);
      if (usual === "spear") root.quaternion.setFromUnitVectors(Y.set(0, 1, 0), Z.subVectors(toward, at).normalize());
      else if (usual) {
        hold.position.copy(at);
        hold.lookAt(toward);
        root.quaternion.copy(hold.quaternion);
      }
    },
    dispose() {
      root.removeFromParent();
      surface.dispose();
      root.traverse((o) => {
        if (!(o instanceof Mesh) || !o.userData.own) return;
        o.geometry.dispose();
        if (o.material !== surface) (o.material as Matter).dispose();
      });
    },
  };
}

/** Length in meters of the painted versions, and where the hand goes, in lengths from the middle. */
const PAINTED: Partial<Record<PropName, [long: number, x: number, y: number, z: number]>> = {
  sword: [1.4, 0, 0.36, 0], katana: [1.5, 0, 0.36, 0], dagger: [0.62, 0, 0.3, 0], axe: [1.2, 0, 0.26, 0], hammer: [1.25, 0, 0.26, 0], scythe: [1.7, 0, 0.1, 0], spear: [2.1, 0, 0, 0],
  bow: [1.5, 0, 0, 0], pistol: [0.6, 0, 0.12, 0.18], rifle: [1.4, 0, 0.06, 0.16], shotgun: [1.4, 0, 0.06, 0.16], minigun: [1.5, 0, 0.06, 0.16], blaster: [0.95, 0, 0.12, 0.16], shuriken: [0.56, 0, 0, 0], grenade: [0.4, 0, 0, 0],
};
function painted(relic: NonNullable<ReturnType<typeof relicOf>>, name: PropName, el: Element): Group {
  const [long, x, y, z] = PAINTED[name] ?? [1, 0, 0, 0];
  const mesh = new Mesh(relic.geometry, matter({ painted: relic.sheet, side: 2, aura: el === "none" ? 0.3 : 0.6, auraColor: ELEMENT_COLOR[el] }));
  mesh.castShadow = true;
  relic.geometry.computeBoundingBox();
  const box = relic.geometry.boundingBox!, size = box.getSize(new Vector3()), k = (long * 1.2) / Math.max(size.x, size.y, size.z);
  mesh.scale.setScalar(k);
  mesh.position.copy(box.getCenter(new Vector3())).multiplyScalar(-k).add(new Vector3(x, y, z).multiplyScalar(long));
  const group = new Group();
  group.add(mesh);
  return group;
}
