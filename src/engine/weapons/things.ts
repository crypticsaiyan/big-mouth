import { Box3, Group, Mesh, MeshBasicMaterial, RingGeometry, Sprite, SpriteMaterial, Vector3 } from "three";
import { GRAB, LIES, type Item } from "../../../shared/items";
import type { Recipe } from "../../../shared/recipe";
import type { Hero } from "../actors/hero";
import type { Runner } from "../actors/runner";
import type { Sound } from "../audio/sound";
import { label } from "../duel/ring";
import type { Particles } from "../fx/particles";
import { ELEMENT_COLOR, P } from "../gfx/palette";
import type { BuiltWeapon } from "./builder";
import { photograph, seen } from "./armory-photo";
import { alongArm } from "./moves/props";

/** Somebody with hands. */
export interface Holder {
  hero: Hero;
  runner: Runner;
  /** What the hands point at. */
  toward(out: Vector3): Vector3;
  /** Busy with a spoken attack: what was held is out of the way for a moment. */
  readonly occupied: boolean;
}

/** One word that became something to pick up. */
export interface Thing {
  id: string;
  recipe: Recipe;
  item: Item;
  model: BuiltWeapon;
  /** Swings and shots gone. */
  used: number;
  holder: Holder | null;
  /** On the floor, or on the way there. */
  at: Vector3;
  from: Vector3;
  age: number;
  /** Seconds in which nobody can grab it, after it was knocked out of a hand. */
  hot: number;
  /** 1 right after a shot. The arms bring it back. */
  kick: number;
  /** The far end of a barrel or a blade, in the space of the model. */
  tip: Vector3;
  /** The middle of the model, which is what floats over the floor. */
  mid: Vector3;
  /** Long things lie down on the floor, flat ones stand up, so each shows its whole shape. */
  tilt: number;
  size: number;
}

const FLIGHT = 0.42;
const world = new Vector3();

/** Everything that was said and can be picked up: in the air, on the floor, and in somebody's hands. */
export class Things {
  readonly all = new Map<string, Thing>();
  /** Picked up, but not yet photographed for the HUD. */
  private unseen = new Set<Thing>();
  private signs = new Map<string, { root: Group; tag: Sprite; ring: Mesh<RingGeometry, MeshBasicMaterial> }>();

  constructor(private stage: { root: Group; particles: Particles; sound: Sound }) {}

  /** The finished word leaves the speaker and falls to `to`, where the first pair of hands may have it. */
  drop(id: string, recipe: Recipe, item: Item, model: BuiltWeapon, to: Vector3): Thing {
    const { root } = model, from = root.position.clone(), size = root.scale.x;
    root.position.set(0, 0, 0);
    root.quaternion.identity();
    const box = new Box3().setFromObject(root), mid = box.getCenter(new Vector3()), tip = mid.clone(), long = box.getSize(new Vector3());
    if (item.grip === "melee") tip.y = box.max.y;
    else tip.set(tip.x, tip.y, box.max.z);
    root.position.copy(from);
    const tilt = long.y > long.z && long.y > long.x ? 1.15 : long.y < Math.max(long.x, long.z) * 0.3 ? 1.3 : 0.12;
    const thing: Thing = { id, recipe, item, model, used: 0, holder: null, at: to.clone().setY(0), from, age: 0, hot: 0, kick: 0, tip: model.tip?.clone() ?? tip.divideScalar(size), mid: mid.divideScalar(size), tilt, size };
    this.all.set(id, thing);
    this.sign(thing);
    this.stage.sound.whoosh(0.7);
    return thing;
  }

  private sign(thing: Thing): void {
    const tint = thing.recipe.el === "none" ? P.bulb : ELEMENT_COLOR[thing.recipe.el]!, root = new Group();
    const ring = new Mesh(new RingGeometry(0.62, 0.76, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.9, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    const tag = new Sprite(new SpriteMaterial({ map: label(thing.recipe.name, "#1f7a68"), transparent: true, depthTest: false, depthWrite: false, fog: false }));
    ring.position.y = 0.04;
    // The renderer is only met while drawing: the picture for the HUD is taken later, outside of it.
    ring.onBeforeRender = (renderer) => seen(renderer);
    tag.center.set(0.5, 0);
    tag.renderOrder = 29;
    root.add(ring, tag);
    root.visible = false;
    this.stage.root.add(root);
    this.signs.set(thing.id, { root, tag, ring });
  }

  held = (by: Holder): Thing | null => [...this.all.values()].find((t) => t.holder === by) ?? null;

  /** The closest one on the floor. */
  near(at: Vector3, within = GRAB): Thing | null {
    let best: Thing | null = null, least = within;
    for (const t of this.all.values()) {
      const far = Math.hypot(t.at.x - at.x, t.at.z - at.z);
      if (t.holder || t.hot > 0 || t.age < FLIGHT || far > least) continue;
      least = far;
      best = t;
    }
    return best;
  }

  give(thing: Thing, to: Holder): void {
    if (thing.holder === to) return;
    this.release(thing);
    const old = this.held(to);
    if (old) this.remove(old);
    thing.holder = to;
    this.unseen.add(thing);
    thing.from.copy(thing.model.root.position);
    thing.age = 0;
    this.stage.sound.ready();
    this.stage.particles.ring(thing.at.clone().setY(0.08), 1.6, P.bulb, 0.3);
  }

  private release(thing: Thing): void {
    if (thing.holder) thing.holder.hero.wield = null;
    thing.holder = null;
  }

  /** Out of the hand and through the air to a new place on the floor. */
  knock(thing: Thing, to: Vector3): void {
    this.release(thing);
    thing.from.copy(thing.model.root.position);
    thing.at.copy(to).setY(0);
    thing.age = 0;
    thing.hot = 0.9;
    thing.model.root.visible = true;
    this.stage.sound.whoosh(1);
  }

  /** The end of it: broken, empty or not wanted. */
  remove(thing: Thing, how: "break" | "fade" = "fade"): void {
    const at = thing.model.root.getWorldPosition(new Vector3());
    if (how === "break") {
      const colors = thing.recipe.parts.length ? thing.recipe.parts.map((p) => p.color) : ["#c9d4e4", "#8a5230"];
      this.stage.particles.burst({ at, bit: "shard", count: 12, color: colors, speed: 7, size: 0.26, gravity: 20, life: 0.8 });
      this.stage.sound.hit(thing.recipe.mat, 0.5);
    }
    this.stage.particles.burst({ at, bit: "puff", count: 3, color: "#fff6ea", speed: 2, size: 0.35, gravity: 0, drag: 4, grow: 1.4, life: 0.35 });
    this.release(thing);
    this.unseen.delete(thing);
    thing.model.dispose();
    this.all.delete(thing.id);
    const sign = this.signs.get(thing.id);
    if (!sign) return;
    sign.root.removeFromParent();
    sign.ring.geometry.dispose();
    sign.ring.material.dispose();
    sign.tag.material.map?.dispose();
    sign.tag.material.dispose();
    this.signs.delete(thing.id);
  }

  clear(): void {
    for (const t of this.all.values()) this.remove(t);
  }

  /** The end of the barrel or the blade, in the world. */
  tip(thing: Thing, out: Vector3): Vector3 {
    thing.model.root.updateWorldMatrix(true, false);
    return thing.model.root.localToWorld(out.copy(thing.tip));
  }

  /** Comes after the bodies have moved, because hands lead. */
  update(dt: number, t: number, eye: Vector3): void {
    for (const thing of this.unseen) if (photograph(thing.recipe.name, thing.model.root)) this.unseen.delete(thing);
    for (const thing of this.all.values()) {
      const { root } = thing.model, sign = this.signs.get(thing.id)!;
      thing.age += dt;
      thing.hot = Math.max(0, thing.hot - dt);
      if (thing.holder) {
        sign.root.visible = false;
        this.carry(thing, thing.holder, dt);
        continue;
      }
      if (thing.age > LIES) {
        this.remove(thing);
        continue;
      }
      const k = Math.min(1, thing.age / FLIGHT), up = 0.85 + Math.sin(t * 2.6 + thing.at.x) * 0.07;
      root.visible = true;
      // It turns slowly on the spot, lying on its side, so the whole shape passes by: blade, guard and grip.
      root.rotation.set(0, t * 1.1 + (1 - k) * 9, thing.tilt);
      // The last seconds blink.
      const fading = thing.age > LIES - 4 && Math.floor(thing.age * 6) % 2 === 0, size = thing.size * (fading ? 0.82 : 1);
      root.scale.setScalar(size);
      root.position.lerpVectors(thing.from, world.copy(thing.at).setY(up), k * k * 0.4 + k * 0.6);
      root.position.y += Math.sin(k * Math.PI) * 1.1;
      root.position.sub(world.copy(thing.mid).multiplyScalar(size).applyQuaternion(root.quaternion));
      if (k < 1) continue;
      if (thing.age - dt < FLIGHT) {
        this.stage.sound.land();
        this.stage.sound.tink();
        this.stage.particles.ring(thing.at.clone().setY(0.07), 2.2, P.bulb, 0.4);
        this.stage.particles.burst({ at: thing.at.clone().setY(0.15), bit: "puff", count: 5, color: "#fff6ea", speed: 4, size: 0.35, gravity: 0, drag: 4, grow: 1.4, life: 0.35 });
      }
      sign.root.visible = true;
      sign.root.position.copy(thing.at);
      sign.ring.scale.setScalar(1 + Math.sin(t * 5) * 0.08);
      const far = eye.distanceTo(thing.at), h = 0.34 + far * 0.03;
      sign.tag.position.set(0, 1.45, 0);
      sign.tag.scale.set(h * 4, h, 1);
      if (Math.random() < dt * 5) this.stage.particles.burst({ at: thing.at.clone().add(new Vector3((Math.random() - 0.5) * 0.9, 0.2, (Math.random() - 0.5) * 0.9)), bit: "star", count: 1, color: P.bulb, speed: 0.4, size: 0.16, gravity: -2, life: 0.6 });
    }
  }

  private carry(thing: Thing, by: Holder, dt: number): void {
    const { root } = thing.model, { rig } = by.hero, { grip } = thing.item, blade = grip === "melee" || thing.recipe.move === "knives";
    by.hero.wield = by.occupied ? null : blade ? "melee" : "gun";
    root.visible = !by.occupied;
    root.scale.setScalar(thing.size);
    const goal = by.toward(new Vector3());
    if (thing.model.carry) thing.model.carry(rig, goal);
    // Something the forge has built: held like a club, or looked along like a gun.
    else if (grip === "melee") alongArm(rig, root, thing.size * 0.36);
    else {
      rig.get("handR").getWorldPosition(root.position);
      root.lookAt(goal);
      root.translateZ(thing.size * 0.22);
    }
    if (thing.kick > 0.01) {
      root.translateZ(-thing.kick * 0.13);
      if (!blade) root.rotateX(-thing.kick * 0.2);
      thing.kick *= Math.exp(-dt * 14);
    }
    // On its way from the floor into the hand.
    const k = Math.min(1, thing.age / 0.14);
    if (k < 1) root.position.lerpVectors(thing.from, world.copy(root.position), k);
  }
}
