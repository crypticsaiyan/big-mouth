import { Group, MathUtils, Mesh, SkinnedMesh, Vector3, type Material } from "three";
import type { Recipe } from "../../../shared/recipe";
import { beatsOf, type Beat, type Effect } from "../../../shared/scene";
import type { ActWorld } from "./attacks";
import { layered } from "./moves/stage";
import type { BuiltWeapon } from "./builder";
import { startEffect, type Fx, type Stagehand } from "./powers";

/** A place on the floor where something lands: a circle, or a strip that starts here and runs along `way`. */
export interface Zone {
  x: number;
  z: number;
  /** Radius, or half the width of the strip. */
  r: number;
  way?: number;
  long?: number;
  /** Runs along the floor, so whoever jumps is safe. */
  low?: boolean;
}
export function inZone(zone: Zone, at: Vector3, wide = 0): boolean {
  const x = at.x - zone.x, z = at.z - zone.z;
  if (zone.way === undefined) return Math.hypot(x, z) < zone.r + wide;
  const s = Math.sin(zone.way), c = Math.cos(zone.way), ahead = x * s + z * c;
  return ahead > -wide && ahead < zone.long! + wide && Math.abs(x * c - z * s) < zone.r + wide;
}

/** The fight around a big attack goes on while it happens. This is how it asks for its target and tells where it lands. */
export interface Field {
  /** 0 to 1, the same in both browsers for the same number. */
  chance(n: number): number;
  /** Where the target will be in a moment, on the floor. */
  aim(out: Vector3): Vector3;
  /** Where it really is. */
  prey(): Vector3;
  /** Paints the place on the floor. It lands there after `seconds`, wherever everybody is by then. */
  warn(zone: Zone, seconds: number): void;
  land(share: number, zone: Zone, at: Vector3, last: boolean): void;
  /** The speaker has to stand still for it. */
  plant(seconds: number): void;
  /** Drags the target toward a point, in meters per second. */
  pull(to: Vector3, speed: number, dt: number): void;
}

/** From the red paint until it lands. Feet need half of it to get out of the middle, eyes need the rest. */
export const WARN = 0.95;
/** Between two parts of one attack. */
const BREATH = 0.35;
const CLOSE = 0.32;
const AIM = 1.15;

interface Form {
  /** Seconds from the start of the effect to its first hit. */
  first: number;
  r: number;
  /** A strip from the speaker through the target, instead of a circle around the target. */
  strip?: boolean;
  low?: boolean;
  /** Every hit has a place of its own. Some of them follow the target, some fall anywhere. */
  many?: { every: number; wild: number };
  /** Rolls across the ring, and hits when it gets there. */
  sweeps?: boolean;
  pulls?: number;
  plant?: number;
}
const FORMS: Partial<Record<Effect, Form>> = {
  giant: { first: 0.85, r: 3.2 },
  orb: { first: 1.29, r: 3.5, plant: 1.3 },
  explosion: { first: 0.06, r: 3.8 },
  pillar: { first: 0.15, r: 2.9 },
  vortex: { first: 0.45, r: 3, pulls: 4.6 },
  spikes: { first: 0.16, r: 4.4, low: true },
  slash: { first: 0.09, r: 2.8 },
  clones: { first: 0.48, r: 2.2 },
  beam: { first: 0.18, r: 1.05, strip: true, plant: 2 },
  rift: { first: 0.9, r: 1.5, strip: true, plant: 0.9 },
  wave: { first: 0.2, r: 7, strip: true, low: true, sweeps: true },
  lightning: { first: 0.05, r: 1.8, many: { every: 0.16, wild: 0.34 } },
  rain: { first: 0.3, r: 1.9, many: { every: 0.085, wild: 0.5 } },
};
/** Meters the wave rolls, and how fast. The effect in powers.ts moves with the same numbers. */
export const WAVE = { from: -9, to: 13, time: 1.35 };

interface Part {
  beat: Beat;
  form: Form;
  time: number;
  /** Where it goes. It follows the target until the paint is on the floor. */
  at: Vector3;
  home: Vector3;
  /** From the target to the speaker. */
  facing: Vector3;
  spots: Vector3[];
  zones: Zone[];
  starts: number;
  fx: Fx | null;
  /** Everything it put on the stage. */
  set: Group;
  over: boolean;
  hit: number;
}

/**
 * A big attack in the middle of a running fight. It is loud and it is everywhere, but every part of it says on the floor
 * where it will land, and then it lands there and nowhere else. Whoever reads it walks away without a scratch.
 */
export function playLive(around: ActWorld, field: Field, weapon: BuiltWeapon, recipe: Recipe): (dt: number) => boolean {
  const w = layered(around, weapon), all = beatsOf(recipe), hits = all.filter((b) => FORMS[b.fx]), queue = (hits.length ? hits : [{ ...all[0]!, fx: "explosion" as const }]).slice(0, 3);
  const parts: Part[] = [], count = queue.length, from = w.hold(new Vector3()), size = weapon.root.scale.x;
  let wait = 0, time = 0;
  w.sound.power("charge");
  w.heroPose("call");

  const begin = (beat: Beat) => {
    const form = FORMS[beat.fx]!, home = w.heroBase(new Vector3()).setY(0);
    const set = stageSet(w.root);
    parts.push({ set, over: false, beat, form, time: 0, at: field.aim(new Vector3()), home, facing: new Vector3(), spots: [], zones: [], starts: Math.max(0, WARN - form.first), fx: null, hit: 0 });
    if (form.plant) field.plant(form.plant);
  };
  const paint = (p: Part) => {
    const { form, home } = p, seconds = Math.max(WARN, form.first), { many } = form;
    if (many) {
      const far = p.spots.length, a = far * 2.4, spot = field.aim(new Vector3());
      // Some fall where the target is going, the others close the ways out.
      if (far % 3 === 1 || field.chance(far) < many.wild) spot.add(new Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(2.2 + (far % 4)));
      p.spots.push(spot);
      p.zones.push({ x: spot.x, z: spot.z, r: form.r });
    } else if (form.strip) {
      const way = Math.atan2(p.at.x - home.x, p.at.z - home.z);
      p.zones.push(form.sweeps ? { x: p.at.x + Math.sin(way) * WAVE.from, z: p.at.z + Math.cos(way) * WAVE.from, r: form.r, way, long: WAVE.to - WAVE.from, low: true } : { x: home.x, z: home.z, r: form.r, way, long: 34 });
    } else p.zones.push({ x: p.at.x, z: p.at.z, r: form.r, ...(form.low && { low: true }) });
    field.warn(p.zones.at(-1)!, seconds);
  };
  const start = (p: Part) => {
    const { at, home, facing, spots } = p, flat = () => undefined;
    const world: ActWorld = {
      ...w, foot: (out) => out.copy(at), bossAim: (out) => out.copy(at).setY(AIM), facing: (out) => out.copy(facing), heroBase: p.form.strip ? (out) => out.copy(home) : w.heroBase,
      pin: flat, shoot: flat, squash: flat, release: flat, title: flat, clear: flat, rays: flat,
    };
    const hand: Stagehand = { w: world, weapon, recipe, root: p.set, live: spots };
    p.fx = startEffect(hand, p.beat);
  };

  return (dt) => {
    time += dt;
    // The thing you said dissolves into the power.
    const k = Math.min(1, time / 0.3);
    weapon.root.position.copy(from).setY(from.y + k * 0.6);
    weapon.root.rotation.y += dt * 26;
    weapon.root.scale.setScalar(Math.max(0.001, size * (1 - k * k)));
    if (k >= 1) weapon.root.visible = false;
    if ((wait -= dt) <= 0 && parts.length < count) {
      begin(queue[parts.length]!);
      wait = 99;
    }
    let busy = parts.length < count;
    for (const p of parts) {
      const { form, at, home } = p, { many } = form;
      p.time += dt;
      const locks = Math.max(0, form.first - WARN), total = p.fx?.hits.length ?? 0;
      if (!p.zones.length && p.time < locks) field.aim(at);
      p.facing.subVectors(home, at).setY(0);
      if (p.facing.lengthSq() < 0.01) p.facing.set(0, 0, 1);
      p.facing.normalize();
      const wanted = many ? Math.min(p.fx ? total : 99, Math.floor((p.time - locks) / many.every) + 1) : p.time >= locks ? 1 : 0;
      while (p.zones.length < wanted) paint(p);
      if (!p.fx && p.time >= p.starts) start(p);
      const { fx } = p;
      if (!fx) {
        busy = true;
        continue;
      }
      const t = p.time - p.starts, out = fx.stay ? 1 - MathUtils.clamp((t - fx.lead) / CLOSE, 0, 1) : 1;
      if (fx.stay ? out > 0 : t < fx.life) {
        busy = true;
        fx.update(t, dt, out);
      } else if (!p.over) {
        p.over = true;
        strikeSet(p.set);
      }
      if (form.pulls && t < fx.hits.at(-1)!) field.pull(at, form.pulls, dt);
      const last = parts.length === count && p === parts[count - 1];
      if (form.sweeps) {
        // It arrives when the wave does, not when the clock says so.
        const front = MathUtils.lerp(WAVE.from, WAVE.to, t / WAVE.time), prey = field.prey(), ahead = -((prey.x - at.x) * p.facing.x + (prey.z - at.z) * p.facing.z);
        if (p.hit < total && (front >= ahead || t >= WAVE.time)) {
          p.hit = total;
          field.land(1 / count, p.zones[0]!, prey.clone().setY(AIM), last);
        }
      } else while (p.hit < total && t >= fx.hits[p.hit]!) {
        const zone = p.zones[Math.min(p.hit, p.zones.length - 1)]!, spot = many ? p.spots[p.hit]! : at;
        p.hit++;
        field.land(1 / count / total, zone, new Vector3(spot.x, AIM, spot.z), last && p.hit === total);
      }
      // The next part is painted while this one is still falling, so feet never rest for long.
      if (p === parts.at(-1) && wait > 50) wait = p.starts + (form.sweeps ? WAVE.time * 0.6 : fx.hits.at(-1)!) + BREATH - WARN * 0.5 - p.time;
    }
    if (busy) return false;
    return true;
  };
}

/** An interrupted attack never reaches its last step. */
export function stageSet(layer: Group): Group {
  const root = new Group();
  layer.add(root);
  layer.addEventListener("removed", () => {
    if (root.parent) strikeSet(root);
  });
  return root;
}

/** Takes the stage apart. */
export function strikeSet(root: Group): void {
  root.removeFromParent();
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    if (o instanceof SkinnedMesh) o.skeleton.dispose();
    // Copies share geometry with the hero and the weapon, which outlive the scene.
    if (o.userData.own || (o.material as Material).type === "ShaderMaterial") {
      if (!o.userData.borrowed) o.geometry.dispose();
      (o.material as Material).dispose();
    }
  });
}
