import { BackSide, CircleGeometry, CylinderGeometry, Group, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, Vector2, Vector3, type BufferGeometry, type ShaderMaterial } from "three";
import { worldOf } from "../../../shared/realm";
import type { Recipe, Shape } from "../../../shared/recipe";
import type { Beat, Effect } from "../../../shared/scene";
import { matter } from "../gfx/matter";
import { G, matrixOf, Sculpt } from "../gfx/sculpt";
import { ELEMENT_COLOR, P } from "../gfx/palette";
import { shade } from "../fx/shade";
import { shaft } from "../fx/shaft";
import { sheet, WORLDS, worldPicture, type Sheet } from "../fx/sheets";
import { NO_REFLECTION } from "../world/mirror";
import type { ActWorld } from "./attacks";
import type { BuiltWeapon } from "./builder";
import { WAVE } from "./live";
import { addPart, FINISH } from "./parts";

/** One effect on stage. `t` is seconds since it began, `out` goes 1 to 0 while the scene closes. */
export interface Fx {
  /** Seconds before the next beat may start. */
  lead: number;
  /** Seconds until it is over. Setup effects stay until the scene closes. */
  life: number;
  hits: number[];
  stay?: boolean;
  /** It is a whole other place, so it ends by breaking like glass. */
  world?: boolean;
  update(t: number, dt: number, out: number): void;
}

export interface Stagehand {
  w: ActWorld;
  weapon: BuiltWeapon;
  recipe: Recipe;
  /** Everything added here is removed and freed when the scene ends. */
  root: Group;
  /** The fight goes on around it, see live.ts: smaller pictures, no stopped time. Effects with many hits land on these places, which may still be added while it runs. */
  live?: readonly Vector3[];
}

export const BIG = 44;
const Y = new Vector3(0, 1, 0);
const ease = (k: number) => 1 - Math.pow(1 - MathUtils.clamp(k, 0, 1), 3);
const boss = (s: Stagehand) => s.w.bossAim(new Vector3());
/** A point on the floor, seen from where the boss stands. */
const near = (s: Stagehand, x = 0, y = 0.06, z = 0) => s.w.foot(new Vector3()).add(new Vector3(x, y, z));
/** One step from a point toward the lens. */
const toLensLine = (s: Stagehand, at: Vector3) => s.w.camera.position.clone().sub(at).normalize();
/** Turns an upright picture to the lens. */
const toLens = (s: Stagehand, at: Vector3) => Math.atan2(s.w.camera.position.x - at.x, s.w.camera.position.z - at.z);

function light(s: Stagehand, kind: Sheet, color: string, geometry: BufferGeometry, order = 6): { mesh: Mesh; u: ShaderMaterial["uniforms"] } {
  const material = sheet(kind, color);
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  s.root.add(mesh);
  return { mesh, u: material.uniforms };
}

/** Marks models made for this scene, so the director frees them. Copies of the hero or the weapon are not ours to free. */
const own = (group: Group) => {
  group.traverse((o) => (o.userData.own = true));
  return group;
};

/** A solid prop from the weapon kit, old and cracked with light like everything the forge makes. */
function prop(shape: Shape, color: string, glow = 0.25): Group {
  const sculpt = new Sculpt();
  addPart(sculpt, shape, color, { ...FINISH.plastic, glow }, matrixOf());
  return own(sculpt.build(matter({ relic: true, aura: 0.9, auraColor: color })));
}

/** A closed fist on a long arm, knuckles down, fingers toward the lens. One unit is the width of the hand. */
function fistModel(color: string): Group {
  const sculpt = new Sculpt();
  const skin = { ...FINISH.flesh, glow: 0.12, color };
  const cloth = { ...FINISH.cloth, color: P.tooth };
  sculpt.add(G.box(0.3), { ...skin, at: [0, 0.12, -0.08], scale: [1.02, 0.86, 0.66] });
  for (const [i, x] of [-0.38, -0.13, 0.13, 0.38].entries()) {
    const drop = i === 0 || i === 3 ? 0.05 : 0;
    sculpt.add(G.box(0.3), { ...skin, at: [x, -0.3 + drop, 0.02], scale: [0.245, 0.36, 0.86] });
    sculpt.add(G.box(0.3), { ...skin, at: [x, -0.1 + drop, 0.34], scale: [0.235, 0.52, 0.3] });
  }
  sculpt.add(G.pill(), { ...skin, at: [0.1, 0.2, 0.46], rot: [0, 0, 66], scale: [0.27, 0.74, 0.27] });
  sculpt.add(G.pill(), { ...skin, at: [0.46, 0.2, 0.2], rot: [38, 0, 10], scale: [0.3, 0.7, 0.3] });
  sculpt.add(G.rod(), { ...skin, at: [0, 0.78, -0.05], scale: [0.66, 0.6, 0.56] });
  sculpt.add(G.rod(), { ...cloth, at: [0, 1.04, -0.05], scale: [0.98, 0.2, 0.86] });
  sculpt.add(G.rod(), { ...cloth, color: P.lip, at: [0, 1.2, -0.05], scale: [0.88, 0.14, 0.77] });
  sculpt.add(G.rod(), { ...cloth, at: [0, 2.5, -0.05], scale: [0.94, 2.6, 0.82] });
  return own(sculpt.build(matter({ aura: 0.5, auraColor: color })));
}

/** A burning rock, for everything that falls out of space. */
const boulder = (s: Stagehand) => {
  const node = new Group();
  const stone = new Sculpt();
  stone.add(G.gem(1), { scale: [1.15, 1, 1.05], color: "#4a2d4f" });
  stone.add(G.gem(0), { at: [0.2, 0.15, 0.25], scale: 0.62, color: "#ff7d14", glow: 0.9 });
  stone.add(G.gem(0), { at: [-0.3, -0.2, 0.15], scale: 0.5, color: "#ffb01f", glow: 1 });
  node.add(own(stone.build(matter())));
  s.root.add(own(node));
  return node;
};

const copy = (s: Stagehand) => {
  // Letters make poor meteors. Without a model, a boulder does the job.
  const node = s.recipe.parts.length ? s.weapon.root.clone() : prop("ball", s.recipe.el === "none" ? P.rust : ELEMENT_COLOR[s.recipe.el]!, 0.3);
  node.visible = true;
  s.root.add(node);
  return node;
};

/** Another place, all the way around. A black ball grows out of the hero, swallows the lens, and inside it the painting appears. */
function elsewhere(s: Stagehand, mode: number, lead: number, title: string): Fx {
  const { cinema } = s.w;
  const place = WORLDS[mode]!;
  const ball = new Mesh(new SphereGeometry(1, 48, 32), new MeshBasicMaterial({ color: "#04020c", fog: false }));
  const skin = new Mesh(new SphereGeometry(1, 48, 32), new MeshBasicMaterial({ color: "#ffffff", side: BackSide, fog: false }));
  ball.userData.own = skin.userData.own = true;
  s.root.add(ball, skin);
  const dome = light(s, "domain", "#ffffff", new SphereGeometry(1, 48, 32), -5);
  const floor = light(s, "floor", place.water, new CircleGeometry(BIG, 64).rotateX(-Math.PI / 2), 1);
  floor.mesh.position.y = 0.045;
  floor.mesh.layers.set(NO_REFLECTION);
  dome.u.uWorld!.value = worldPicture(mode);
  s.w.facing(dome.u.uAxis!.value as Vector3).multiplyScalar(-1).setY(0).normalize();
  const GROW = 0.42;
  let named = false;
  return {
    lead, life: 9, hits: [], stay: true, world: true,
    update(t, _dt, out) {
      const inside = t > GROW;
      const reach = s.w.camera.position.distanceTo(s.w.heroBase(ball.position)) + 1.5;
      const size = reach * Math.pow(Math.min(1, t / GROW), 2.4);
      ball.visible = skin.visible = !inside && out > 0;
      ball.scale.setScalar(size);
      skin.position.copy(ball.position);
      skin.scale.setScalar(size * 1.012 + 0.05);
      dome.mesh.visible = floor.mesh.visible = inside && out > 0;
      if (inside && out > 0) s.w.veil();
      dome.mesh.position.copy(s.w.camera.position);
      dome.mesh.scale.setScalar(BIG * 3);
      const k = MathUtils.clamp((t - GROW) / 0.7, 0, 1);
      dome.u.uK!.value = k;
      floor.u.uK!.value = 1;
      dome.u.uT!.value = floor.u.uT!.value = t;
      if (inside && !named) {
        named = true;
        s.w.flash(0.7);
        s.w.sound.boom();
        s.w.title("place", place.name, title, "#ffffff");
      }
      if (out === 0) cinema.still = 0;
    },
  };
}

/** The dimension cut in a running fight: a hair of light along the whole strip, and then the world opens there. */
function strip(s: Stagehand, b: Beat): Fx {
  const { cinema } = s.w, OPENS = 0.9, HALF = 17;
  const f = s.w.facing(new Vector3()).negate(), home = s.w.heroBase(new Vector3()), yaw = Math.atan2(-f.z, f.x), middle = new Vector2();
  const upright = (kind: Sheet, color: string, order: number) => {
    const x = light(s, kind, color, new PlaneGeometry(2, 2), order);
    x.mesh.position.copy(home).addScaledVector(f, HALF + 0.8).setY(1.25);
    x.mesh.rotation.y = yaw;
    return x;
  };
  const hair = [upright("cut", "#ffffff", 8), upright("cut", b.color, 7)], wounds = [upright("rift", b.color, 6), upright("rift", b.color, 5)];
  hair[1]!.mesh.position.y = 1.6;
  s.w.sound.power("rift");
  let open = false;
  return {
    lead: 1.1, life: OPENS + 0.8, hits: [OPENS + 0.02, OPENS + 0.12],
    update(t) {
      const drawn = MathUtils.clamp(t / OPENS, 0, 1), k = (t - OPENS) / 0.8;
      for (const [i, h] of hair.entries()) {
        h.mesh.visible = t < OPENS;
        h.mesh.scale.set(HALF, 0.05 + drawn * 0.06, 1);
        h.u.uK!.value = 0.12 + drawn * 0.3;
        h.u.uT!.value = t + i;
      }
      if (t >= OPENS && !open) {
        open = true;
        s.w.stageAt(boss(s), middle);
        cinema.cutColor = b.color;
        for (let i = 0; i < 3; i++) cinema.cut(i, middle.x + (i - 1) * 0.12, middle.y, i === 0 ? 0.42 : i === 1 ? -0.62 : 1.3);
        s.w.impact(0.1, true);
        s.w.sound.power("slash");
        s.w.sound.power("shatter");
        s.w.cam.shake(0.7);
        for (let i = 1; i < 9; i++) s.w.particles.burst({ at: home.clone().addScaledVector(f, i * 3).setY(1 + Math.random()), bit: "shard", count: 6, color: [b.color, "#1a1033", P.tooth], speed: 11, size: 0.4, gravity: 16, life: 0.9 });
      }
      // The picture itself is cut for a quarter of a second, not longer: somebody has to see where to run.
      const cut = MathUtils.clamp((t - OPENS) / 0.26, 0, 1);
      if (open && cut < 1) for (let i = 0; i < 3; i++) cinema.setCut(i, 1, 0.03 * cut * (i % 2 ? -1 : 1), cut * 0.002, 1 - cut * 0.6);
      else if (open && cut === 1) cinema.clearCuts();
      for (const [i, x] of wounds.entries()) {
        x.mesh.visible = k > 0 && k < 1;
        x.mesh.rotation.z = i ? 0.012 : 0;
        x.mesh.scale.set(HALF, (i ? 1.3 : 2.2) + b.size * 0.12, 1);
        x.u.uK!.value = MathUtils.clamp(k, 0, 1);
        x.u.uT!.value = t + i * 3;
      }
    },
  };
}

const KIT: Record<Effect, (s: Stagehand, b: Beat) => Fx> = {
  dark: (s) => {
    s.w.sound.power("dark");
    return elsewhere(s, worldOf(s.recipe) || 5, 1.25, s.recipe.name);
  },

  domain: (s) => {
    s.w.sound.power("domain");
    s.w.cam.shake(0.3);
    return elsewhere(s, worldOf(s.recipe), 1.5, s.recipe.name);
  },

  freeze: (s, b) => {
    s.w.sound.power("freeze");
    s.w.sound.silence(1.4);
    s.w.pin(2.4);
    s.w.impact(0.12, true);
    s.w.particles.ring(boss(s), 15, b.color, 0.5, s.w.camera.quaternion);
    s.w.particles.ring(boss(s), 9, P.tooth, 0.7, s.w.camera.quaternion);
    return { lead: 0.7, life: 9, hits: [], stay: true, update: (t, _dt, out) => (s.w.cinema.still = Math.min(1, t * 8) * out) };
  },

  portal: (s, b) => {
    const { mesh, u } = light(s, "portal", b.color, new PlaneGeometry(2, 2), 2);
    s.w.sound.power("dark");
    const at = near(s, 0, 4.2).addScaledVector(s.w.facing(new Vector3()), -2.4);
    return {
      lead: 0.4, life: 9, hits: [], stay: true,
      update(t, _dt, out) {
        mesh.position.copy(at);
        mesh.quaternion.copy(s.w.camera.quaternion);
        mesh.scale.setScalar(2.8 + b.size * 0.55);
        u.uK!.value = Math.min(1, t);
        u.uT!.value = t;
        u.uOut!.value = out;
      },
    };
  },

  aura: (s, b) => {
    const { mesh, u } = light(s, "aura", b.color, new CylinderGeometry(0.8, 1.15, 1, 40, 1, true).translate(0, 0.5, 0), 4);
    // Only the far half, so the flames stand behind the hero.
    (mesh.material as ShaderMaterial).side = BackSide;
    s.w.sound.power("aura");
    s.w.cam.shake(0.3);
    return {
      lead: 0.45, life: 9, hits: [], stay: true,
      update(t, dt, out) {
        s.w.heroBase(mesh.position);
        mesh.scale.set(2, 4.6 + b.size * 0.5, 2);
        u.uK!.value = Math.min(1, t * 1.4);
        u.uT!.value = t;
        u.uOut!.value = out;
        if (Math.random() < dt * 22) s.w.particles.burst({ at: s.w.heroBase(new Vector3()).add(new Vector3((Math.random() - 0.5) * 3, 0.2, (Math.random() - 0.5) * 3)), bit: "shard", count: 1, color: b.color, speed: 2, toward: Y, size: 0.3, gravity: -9, life: 0.6 });
      },
    };
  },

  circle: (s, b) => {
    const { mesh, u } = light(s, "circle", b.color, new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), 2);
    s.w.sound.power("aura");
    return {
      lead: 0.45, life: 9, hits: [], stay: true,
      update(t, _dt, out) {
        mesh.position.copy(near(s, 0, 0.07));
        mesh.scale.setScalar(4 + b.size * 0.55);
        u.uK!.value = Math.min(1, t * 1.2);
        u.uT!.value = t;
        u.uOut!.value = out;
      },
    };
  },

  chains: (s, b) => {
    const to = boss(s);
    s.w.sound.power("chains");
    s.w.pin(1.8);
    const lines = Array.from({ length: 4 }, (_, i) => {
      const a = (i / 4) * Math.PI * 2 + 0.6;
      const from = near(s, Math.sin(a) * 9, i % 2 ? 8 : 0.4, Math.cos(a) * 9);
      const line = new Group();
      const sculpt = new Sculpt();
      const long = from.distanceTo(to);
      for (let n = 0; n * 0.62 < long; n++) addPart(sculpt, "ring", b.color, { ...FINISH.metal, glow: 0.3 }, matrixOf([0, 0, n * 0.62], [n % 2 ? 90 : 0, 90, 0], [0.9, 0.55, 0.6]));
      line.add(own(sculpt.build(matter())));
      line.position.copy(from);
      line.lookAt(to);
      s.root.add(line);
      return line;
    });
    return { lead: 0.5, life: 9, hits: [], stay: true, update: (t, _dt, out) => lines.forEach((l, i) => l.scale.set(out, out, Math.max(0.001, ease((t - i * 0.05) / 0.22) * out))) };
  },

  orb: (s, b) => {
    // Everybody knows what color a spirit bomb is.
    const tint = /spirit|rasengan|energy|chakra/i.test(s.recipe.name) ? "#38b6ff" : b.color;
    const { mesh, u } = light(s, "orb", tint, new PlaneGeometry(2, 2), 7);
    const size = 2.1 + b.size * 0.32, CHARGE = 0.95, FLY = 0.34, PUSH = 0.4;
    const f = s.w.facing(new Vector3()), side = new Vector3(f.z, 0, -f.x);
    const above = () => s.w.heroBase(new Vector3()).add(new Vector3(0, 2.7 + size * 0.86, 0));
    {
      const a = s.w.heroBase(new Vector3()), z = boss(s), gap = a.distanceTo(z);
      const from = a.clone().lerp(z, 0.12).addScaledVector(side, 6.4 + gap * 0.5).setY(0.9);
      s.w.shoot({ from, to: from.clone().addScaledVector(side, 0.9), look: a.clone().lerp(z, 0.34).setY(4.1), lookTo: a.clone().lerp(z, 0.55).setY(3.7), fov: 60, fovTo: 56, time: 1.5, hold: true });
    }
    s.w.sound.power("charge");
    s.w.heroPose("raise");
    let thrown = false, struck = false, blown = false;
    return {
      lead: 1.85, life: 2.3, hits: [CHARGE + FLY, CHARGE + FLY + PUSH],
      update(t) {
        const from = above(), to = boss(s);
        const fly = MathUtils.clamp((t - CHARGE) / FLY, 0, 1), push = MathUtils.clamp((t - CHARGE - FLY) / PUSH, 0, 1);
        if (t < CHARGE) {
          s.w.cam.shake(0.05 + t * 0.08);
          if (Math.random() < 0.6) {
            const at = s.w.heroBase(new Vector3()).add(new Vector3((Math.random() - 0.5) * 9, 0.2, (Math.random() - 0.5) * 9));
            s.w.particles.burst({ at, bit: "shard", count: 1, color: [tint, P.tooth], speed: 9, spread: 0.1, toward: from.clone().sub(at).normalize(), size: 0.22, gravity: 0, life: 0.5 });
          }
        }
        if (t >= CHARGE && !thrown) {
          thrown = true;
          s.w.heroPose("heave");
          s.w.sound.whoosh(0.7);
        }
        if (fly >= 1 && !struck) {
          struck = true;
          s.w.impact(0.08);
          s.w.particles.ring(near(s), 9, tint, 0.45);
        }
        if (fly >= 1 && !blown) {
          s.w.cam.shake(0.14);
          s.w.particles.burst({ at: near(s, 0, 0.3), bit: "shard", count: 2, color: [P.soot, P.tooth], speed: 13, size: 0.42, gravity: 16, life: 0.6 });
        }
        if (push >= 1 && !blown) {
          blown = true;
          s.w.impact(0.1, true);
          s.w.sound.boom();
          s.w.particles.explode(to, size * 1.9, tint, 1.05);
          s.w.particles.ring(near(s), 14, tint, 0.6);
        }
        s.w.rays(blown ? 0 : 0.35);
        mesh.visible = !blown;
        mesh.position.lerpVectors(from, to, Math.pow(fly, 1.5)).addScaledVector(toLensLine(s, to), 1.6 * fly);
        mesh.quaternion.copy(s.w.camera.quaternion);
        // The drawing leaves half its width for the light around the ball.
        mesh.scale.setScalar(Math.max(0.01, size * 1.5 * ease(t / CHARGE) * (1 + push * 0.45)));
        u.uT!.value = t;
        u.uMode!.value = t < CHARGE ? 0 : 1;
      },
    };
  },

  slash: (s, b) => {
    // The first cuts come as arcs, then the air fills with straight ones, faster and faster.
    const arcs = 3, count = arcs + MathUtils.clamp(b.n * 3, 6, 18);
    let at = 0;
    const cuts = Array.from({ length: count }, (_, i) => {
      const arc = i < arcs, last = i === count - 1;
      const start = at;
      at += arc ? 0.13 : Math.max(0.035, 0.085 - i * 0.004);
      const cut = light(s, arc || last ? "slash" : "cut", arc || last ? b.color : i % 3 ? "#ffffff" : b.color, new PlaneGeometry(2, 2), 8 + i);
      const size = (last ? 9 : arc ? 4.6 + b.size * 0.35 : 5 + Math.random() * 3.5) * (s.live ? 0.55 : 1);
      return { ...cut, start, arc: arc || last, tilt: last ? 0.5 : i === 0 ? -0.5 : i === 1 ? 2.6 : Math.random() * Math.PI, size, off: arc || last ? new Vector3() : new Vector3((Math.random() - 0.5) * 3.4, (Math.random() - 0.5) * (s.live ? 1.8 : 3.6), 0), sung: false };
    });
    const hits = [0, 1, 2, Math.floor(count * 0.55), Math.floor(count * 0.78), count - 1].map((i) => cuts[i]!.start + 0.09);
    s.w.pin(at + 0.6);
    return {
      lead: at + 0.25, life: at + 0.5, hits,
      update(t) {
        for (const c of cuts) {
          const k = (t - c.start) / (c.arc ? 0.42 : 0.3);
          c.mesh.visible = k > 0 && k < 1;
          if (!c.mesh.visible) continue;
          if (!c.sung) {
            c.sung = true;
            s.w.sound.power("slash");
            if (!c.arc) s.w.cam.shake(0.06);
          }
          c.u.uK!.value = MathUtils.clamp(k, 0, 1);
          c.u.uT!.value = t;
          c.mesh.quaternion.copy(s.w.camera.quaternion);
          c.mesh.position.copy(boss(s)).add(c.off.clone().applyQuaternion(s.w.camera.quaternion));
          c.mesh.rotateZ(c.tilt);
          c.mesh.scale.set(c.size, c.arc ? c.size * 0.5 : 0.13 + b.size * 0.012, 1);
        }
      },
    };
  },

  /** The dimension cut. Time stops, thin lines cross the whole picture, one breath of silence, and then the picture itself falls apart. */
  rift: (s, b) => {
    if (s.live) return strip(s, b);
    const { cinema } = s.w;
    const count = MathUtils.clamp(5 + b.n, 7, 11);
    const DRAW = 0.055, STILL = 0.16 + count * DRAW + 0.34, SLIDE = STILL + 0.16, BURST = SLIDE + 0.62;
    const tear = light(s, "rift", b.color, new PlaneGeometry(2, 2), 3);
    const middle = new Vector2();
    let drawn = 0;
    let stage = 0;
    s.w.sound.power("rift");
    s.w.sound.silence(BURST);
    s.w.pin(BURST + 0.6);
    cinema.cutColor = b.color;
    return {
      lead: BURST + 0.3, life: BURST + 0.75, hits: [BURST + 0.02, BURST + 0.1],
      update(t) {
        if (!stage) {
          stage = 1;
          s.w.stageAt(boss(s), middle);
          for (let i = 0; i < count; i++) {
            const wild = i === 0 ? 0.42 : i === 1 ? -0.62 : (i * 2.39996 + Math.random() * 0.5) % Math.PI;
            const far = i < 2 ? 0 : 0.05 + (i / count) * 0.3;
            cinema.cut(i, middle.x + Math.cos(i * 2.4) * far, middle.y + Math.sin(i * 2.4) * far, wild);
          }
        }
        cinema.still = t < BURST ? Math.min(1, t * 9) : 0;
        if (t < BURST) {
          const out = MathUtils.clamp((t - SLIDE) / (BURST - SLIDE), 0, 1);
          for (let i = 0; i < count; i++) {
            const k = MathUtils.clamp((t - 0.16 - i * DRAW) / 0.09, 0, 1);
            if (k > 0 && drawn <= i) {
              drawn = i + 1;
              s.w.sound.power("slash");
            }
            // The two halves slide along the cut, slowly at first, like a sliced screen of paper.
            const slide = (i < 2 ? 0.06 : 0.022) * (1 - Math.pow(1 - out, 3)) * (i % 2 ? -1 : 1);
            cinema.setCut(i, k, slide, out * 0.0035, t > SLIDE ? 0.55 : 1);
          }
        }
        if (stage === 1 && t >= STILL) {
          stage = 2;
          s.w.impact(0.17, true);
        }
        if (stage === 2 && t >= BURST) {
          stage = 3;
          cinema.clearCuts();
          s.w.flash(1);
          s.w.sound.power("shatter");
          s.w.cam.shake(1);
          s.w.cam.kick(6);
          s.w.particles.explode(boss(s), 5 + b.size * 0.5, b.color, 0.8);
          s.w.particles.burst({ at: boss(s), bit: "shard", count: 24, color: [b.color, "#1a1033", P.tooth], speed: 15, size: 0.5, gravity: 18, life: 1.2 });
          s.w.particles.ring(near(s), 13, b.color, 0.6);
        }
        // The wound in the air stays open a moment longer.
        const k = (t - BURST) / 0.75;
        tear.mesh.visible = k > 0 && k < 1;
        tear.mesh.quaternion.copy(s.w.camera.quaternion);
        tear.mesh.position.copy(boss(s)).add(new Vector3(0, 0.4, -2.6).applyQuaternion(s.w.camera.quaternion));
        tear.mesh.rotateZ(0.42);
        tear.mesh.scale.set(8.5 + b.size * 0.6, 2.6 + b.size * 0.3, 1);
        tear.u.uK!.value = MathUtils.clamp(k, 0, 1);
        tear.u.uT!.value = t;
      },
    };
  },

  vortex: (s, b) => {
    const { mesh, u } = light(s, "vortex", b.color, new PlaneGeometry(2, 2), 5);
    s.w.sound.power("vortex");
    s.w.pin(1.6);
    let gone = false;
    return {
      lead: 1.3, life: 1.5, hits: [0.45, 0.75, 1.32],
      update(t) {
        if (t > 1.28 && !gone) {
          gone = true;
          s.w.impact(0.12, true);
          s.w.sound.boom();
          s.w.particles.explode(boss(s), 5 + b.size * 0.5, b.color);
          s.w.particles.ring(near(s), 13, b.color, 0.6);
        }
        s.w.rays(0.5);
        const at = boss(s).addScaledVector(s.w.facing(new Vector3()), s.live ? 0 : 2.6);
        mesh.position.copy(at);
        mesh.quaternion.copy(s.w.camera.quaternion);
        mesh.scale.setScalar((3.6 + b.size * 0.55) * (s.live ? 0.62 : 1));
        u.uK!.value = t / 1.5;
        u.uT!.value = t;
        s.w.squash(Math.sin(MathUtils.clamp(t / 1.2, 0, 1) * Math.PI) * 0.35);
        s.w.cam.shake(0.05);
        const a = Math.random() * 6.3;
        const off = new Vector3(Math.cos(a) * 6, Math.sin(a) * 4, 0).applyQuaternion(s.w.camera.quaternion);
        s.w.particles.burst({ at: at.clone().add(off), bit: "shard", count: 1, color: [b.color, P.tooth, P.floorDark], speed: 15, spread: 0, toward: off.normalize().negate(), size: 0.4, gravity: 0, life: 0.4 });
      },
    };
  },

  beam: (s, b) => {
    // A laser nobody gave a color is red.
    const tint = /laser/i.test(s.recipe.name) ? "#ff3a22" : /kamehameha|energy|hyper/i.test(s.recipe.name) ? "#38b6ff" : b.color;
    const wide = shaft(tint), thin = shaft(tint);
    wide.userData.borrowed = thin.userData.borrowed = true;
    s.root.add(wide, thin);
    s.w.sound.beam("light");
    s.w.heroPose("brace");
    const f = s.w.facing(new Vector3()), side = new Vector3(f.z, 0, -f.x);
    const hands = () => s.w.heroBase(new Vector3()).addScaledVector(f, 1).setY(1.45);
    {
      // Seen from the side: hero on one end of the picture, boss on the other, the beam all the way across.
      const a = hands(), z = boss(s), gap = a.distanceTo(z);
      const mid = a.clone().lerp(z, 0.46).setY(2.3);
      const from = a.clone().lerp(z, 0.3).addScaledVector(side, 4.5 + gap * 0.62).setY(1.1);
      s.w.shoot({ from, to: from.clone().addScaledVector(side, -0.8), look: mid, lookTo: mid.clone(), fov: 56, fovTo: 50, time: 1.2, hold: true });
    }
    s.w.particles.impact(hands(), 3, tint);
    let blown = false;
    return {
      lead: 0.95, life: 1.1, hits: [0.18, 0.36, 0.54, 0.72, 0.9],
      update(t) {
        const from = hands();
        const to = boss(s);
        const k = Math.min(1, t * 8) * MathUtils.clamp((1.1 - t) / 0.14, 0, 1);
        // Against a person it is thinner, or it hides them.
        const width = (0.5 + b.size * 0.1) * (s.w.big < 1 ? 0.6 : 1);
        const long = from.distanceTo(to) + 14;
        s.w.rays(0.4);
        if (t > 0.86 && !blown) {
          blown = true;
          s.w.particles.explode(to, 3.6 + b.size * 0.4, tint);
        }
        for (const [ray, w] of [[wide, width * 1.5], [thin, width * 0.7]] as const) {
          ray.position.copy(from);
          ray.lookAt(to);
          ray.scale.set(w, w, long * Math.min(1, t * 6));
          ray.material.uniforms.uK!.value = k;
          ray.material.uniforms.uT!.value = t;
          ray.material.uniforms.uLong!.value = long;
        }
        if (Math.random() < 0.6) s.w.particles.burst({ at: to, bit: "star", count: 2, color: [b.color, P.tooth], speed: 9, size: 0.4, gravity: 6, life: 0.4 });
        s.w.cam.shake(0.07);
      },
    };
  },

  lightning: (s, b) => {
    const count = s.live ? 5 : MathUtils.clamp(b.n, 2, 6);
    const bolts = Array.from({ length: count }, (_, i) => ({ ...light(s, "lightning", b.color, new PlaneGeometry(2, 1).translate(0, 0.5, 0), 8), at: i * 0.15, x: i === count - 1 ? 0 : (Math.random() - 0.5) * 7, z: i === count - 1 ? 0 : (Math.random() - 0.5) * 5, struck: false }));
    // In a running fight each bolt has its own mark on the floor.
    const spot = (i: number) => s.live?.[i]?.clone() ?? near(s, bolts[i]!.x, 0, bolts[i]!.z);
    return {
      lead: count * 0.15 + 0.2, life: count * 0.15 + 0.45, hits: bolts.map((x) => x.at + 0.05),
      update(t) {
        for (const [i, x] of bolts.entries()) {
          const k = (t - x.at) / 0.34;
          x.mesh.visible = k > 0 && k < 1;
          if (k > 0 && !x.struck) {
            x.struck = true;
            s.w.sound.power("lightning");
            s.w.particles.ring(spot(i).setY(0.06), s.live ? 2.4 : 3.5, b.color, 0.3);
            s.w.cam.shake(s.live ? 0.2 : 0.35);
            s.w.particles.impact(spot(i).setY(x.x === 0 && !s.live ? 3.6 : 0.6), x.x === 0 && !s.live ? 4.5 : 2.4, b.color);
            if (x.x === 0) s.w.impact(0.1, true);
          }
          x.mesh.position.copy(spot(i)).setY(0);
          x.mesh.rotation.y = toLens(s, x.mesh.position);
          x.mesh.scale.set(2.6 + b.size * 0.25, 17, 1);
          x.u.uK!.value = MathUtils.clamp(k, 0, 1);
          x.u.uT!.value = t + x.at;
        }
      },
    };
  },

  rain: (s, b) => {
    const count = s.live ? 8 : Math.max(6, b.n + 3);
    const size = (1.3 + b.size * 0.22) * (s.live ? 0.75 : 1);
    const rock = /meteor|asteroid|comet|sky/i.test(s.recipe.name);
    const drops = Array.from({ length: count }, (_, i) => {
      const spot = new Vector3((Math.random() - 0.5) * 5, 0.8 + Math.random() * 3, (Math.random() - 0.5) * 4);
      return { node: rock ? boulder(s) : copy(s), at: i * 0.085, to: spot, from: spot.clone().add(new Vector3(7 + Math.random() * 3, 11, -3)), done: false };
    });
    s.w.sound.whoosh(0.6);
    return {
      lead: count * 0.085 + 0.3, life: count * 0.085 + 0.45, hits: drops.map((d) => d.at + 0.3),
      update(t) {
        for (const [i, d] of drops.entries()) {
          const k = (t - d.at) / 0.3, own = s.live?.[i];
          if (own && k > 0 && !d.done) {
            d.to.copy(own).setY(0.5);
            d.from.copy(own).add(new Vector3(5, 13, -2));
          }
          d.node.visible = k > 0 && k < 1;
          d.node.scale.setScalar(size);
          d.node.position.lerpVectors(d.from, d.to, MathUtils.clamp(k, 0, 1));
          d.node.rotation.set(t * 6, d.at * 9, 0.6);
          if (k > 0 && k < 1) s.w.particles.burst({ at: d.node.position, bit: "flame", count: rock ? 3 : 1, color: [b.color, P.bulb], speed: 1.4, size: rock ? 1.5 : 0.7, gravity: -2, life: 0.35 });
          if (k >= 1 && !d.done) {
            d.done = true;
            if (rock) s.w.particles.explode(d.to.clone(), 1.9, b.color, 0.7);
            s.w.cam.shake(0.25);
            s.w.particles.burst({ at: d.to, bit: "puff", count: 3, color: [b.color, P.tooth], speed: 7, size: 0.8, gravity: 0, drag: 4, grow: 1.5, life: 0.4 });
          }
        }
      },
    };
  },

  pillar: (s, b) => {
    const outer = light(s, "pillar", b.color, new CylinderGeometry(1, 1.15, 1, 40, 1, true).translate(0, 0.5, 0), 5);
    const inner = light(s, "pillar", "#ffffff", new CylinderGeometry(0.62, 0.7, 1, 32, 1, true).translate(0, 0.5, 0), 4);
    s.w.sound.power("pillar");
    s.w.particles.ring(near(s), 7, b.color, 0.5);
    return {
      lead: 0.75, life: 1.05, hits: [0.15, 0.4, 0.65],
      update(t) {
        for (const x of [outer, inner]) {
          x.mesh.position.copy(near(s, 0, 0));
          x.mesh.scale.set(1.9 + b.size * 0.25, 15, 1.9 + b.size * 0.25);
          x.u.uK!.value = t / 1.05;
          x.u.uT!.value = t;
        }
        s.w.cam.shake(0.08);
        s.w.particles.burst({ at: near(s, (Math.random() - 0.5) * 3, 0.3, (Math.random() - 0.5) * 3), bit: "shard", count: 1, color: b.color, speed: 4, toward: Y, size: 0.4, gravity: -14, life: 0.6 });
      },
    };
  },

  wave: (s, b) => {
    const { mesh, u } = light(s, "wave", b.color, new PlaneGeometry(27, 6.6, 80, 20).translate(0, 3.2, 0), 5);
    const dir = s.w.facing(new Vector3()), life = s.live ? WAVE.time : 1.25, tall = s.live ? 0.34 : 1;
    if (s.live) dir.negate();
    s.w.sound.power("wave");
    return {
      lead: 0.85, life, hits: [0.62],
      update(t) {
        const k = t / life;
        // Rises behind the boss and rolls over him, so it never hides the player. Between two people it comes from the speaker, low enough to jump.
        mesh.position.copy(near(s, 0, 0)).addScaledVector(dir, s.live ? MathUtils.lerp(WAVE.from, WAVE.to, k) : MathUtils.lerp(-10, 4.5, k));
        mesh.rotation.y = Math.atan2(dir.x, dir.z);
        mesh.scale.set(s.live ? 0.56 : 1, (0.6 + b.size * 0.12) * tall * ease(t / 0.3), 1);
        u.uK!.value = k;
        u.uT!.value = t;
        s.w.cam.shake(0.05);
        s.w.particles.burst({ at: mesh.position.clone().add(new Vector3((Math.random() - 0.5) * 12, 4.5 * tall, 0)), bit: "drop", count: 1, color: [b.color, P.tooth], speed: 5, size: 0.5, gravity: 14, life: 0.7 });
      },
    };
  },

  spikes: (s, b) => {
    const count = Math.max(7, b.n + 4);
    // The street itself comes up in an earthquake; anything else grows crystal.
    const model = prop("crystal", /quake/i.test(s.recipe.name) ? "#75639c" : b.color, 0.2);
    const spikes = Array.from({ length: count }, (_, i) => {
      const node = model.clone();
      const a = (i / count) * Math.PI * 2;
      const r = i % 2 ? 2.1 : 3.3;
      node.position.copy(near(s, Math.sin(a) * r, 0, Math.cos(a) * r));
      node.rotation.set(Math.cos(a) * 0.4, a, -Math.sin(a) * 0.4);
      s.root.add(node);
      return { node, at: i * 0.028, tall: 2.6 + Math.random() * 1.8 + b.size * 0.3 };
    });
    s.w.sound.power("spikes");
    s.w.cam.shake(0.5);
    return {
      lead: 0.8, life: 9, hits: [0.16, 0.66], stay: true,
      update(t, _dt, out) {
        for (const x of spikes) {
          const k = MathUtils.clamp((t - x.at) / 0.12, 0, 1);
          x.node.scale.set(1.9 * out + 0.001, Math.max(0.001, x.tall * 1.9 * (k + Math.sin(k * Math.PI) * 0.25) * out), 1.9 * out + 0.001);
        }
      },
    };
  },

  clones: (s, b) => {
    const count = MathUtils.clamp(b.n + 1, 3, 6);
    const flat = shade(b.color);
    const middle = near(s, 0, 0);
    const clones = Array.from({ length: count }, (_, i) => {
      const node = s.w.double(flat);
      node.traverse((o) => (o.userData.borrowed = true));
      const a = Math.atan2(s.w.facing(new Vector3()).x, s.w.facing(new Vector3()).z) + ((i + 0.5) / count - 0.5) * 3.6;
      s.root.add(node);
      return { node, from: new Vector3(Math.sin(a) * 6.5, 0, Math.cos(a) * 6.5), at: 0.32 + i * 0.09, popped: false };
    });
    s.w.sound.power("clones");
    return {
      lead: 0.45 + count * 0.09, life: 0.8 + count * 0.09, hits: clones.map((c) => c.at + 0.16),
      update(t) {
        flat.uniforms.uT!.value = t;
        for (const c of clones) {
          if (!c.popped) {
            c.popped = true;
            s.w.particles.burst({ at: c.from.clone().add(middle).setY(1.2), bit: "puff", count: 4, color: P.tooth, speed: 4, size: 0.7, gravity: 0, drag: 4, grow: 1.4, life: 0.4 });
          }
          const k = MathUtils.clamp((t - c.at) / 0.32, 0, 1);
          // Straight through the boss and out the other side.
          c.node.position.copy(c.from).multiplyScalar(1 - k * 2).add(middle);
          c.node.position.y = Math.sin(k * Math.PI) * 2.4;
          c.node.rotation.y = Math.atan2(-c.from.x, -c.from.z);
          c.node.scale.setScalar(1.12 * Math.min(1, t * 8) * (k > 0.85 ? Math.max(0.001, (1 - k) / 0.15) : 1));
        }
      },
    };
  },

  giant: (s, b) => {
    const palm = /palm|slap|hand/i.test(s.recipe.name), fist = !palm && /punch|fist/i.test(s.recipe.name);
    const node = fist ? fistModel(b.color) : palm ? prop("hand", b.color, 0.1) : copy(s);
    if (fist || palm) s.root.add(node);
    const size = ((fist ? 3.6 : 5) + b.size * 0.45) * (s.live && !fist ? 0.8 : 1);
    // In a running fight it hangs in the sky first, so the shadow under it means something.
    const LAND = s.live ? 0.85 : 0.5, LIFT = LAND + (s.live ? 0.22 : 0.55);
    {
      // From the ground and far enough back to see it come down.
      const f = s.w.facing(new Vector3()), side = new Vector3(f.z, 0, -f.x), z = boss(s);
      const from = z.clone().addScaledVector(f, -10.5).addScaledVector(side, 5).setY(0.8);
      s.w.shoot({ from, to: from.clone().addScaledVector(f, -0.7), look: z.clone().setY(6.4), lookTo: z.clone().setY(4.2), fov: 62, fovTo: 58, time: 0.7, hold: true });
    }
    s.w.sound.power("domain");
    let down = false;
    return {
      lead: LAND + 0.65, life: LIFT + 0.35, hits: [LAND],
      update(t) {
        const k = MathUtils.clamp((t - 0.16) / (LAND - 0.16), 0, 1), up = MathUtils.clamp((t - LIFT) / 0.35, 0, 1);
        const at = boss(s);
        node.position.set(at.x, MathUtils.lerp(20, at.y - 0.6 + size * 0.42, Math.pow(k, 1.6)) + up * up * 24, at.z);
        node.rotation.set(palm ? Math.PI : 0, toLens(s, node.position), 0);
        node.scale.setScalar(size);
        s.w.squash(k >= 1 && t < LIFT ? 0.62 : 0);
        s.w.rays(k < 1 ? 0.6 : 0);
        if (k >= 1 && !down) {
          down = true;
          s.w.sound.boom();
          s.w.cam.shake(1.1);
          s.w.impact(0.1);
          s.w.particles.ring(near(s), 13, P.tooth, 0.6);
          s.w.particles.ring(near(s), 8, b.color, 0.45);
          s.w.particles.burst({ at: near(s, 0, 0.4), bit: "puff", count: 18, color: [P.tooth, P.dust], speed: 15, size: 1, gravity: 0, drag: 3.4, grow: 1.5, life: 0.75 });
          s.w.particles.burst({ at: near(s, 0, 0.4), bit: "shard", count: 22, color: [P.soot, "#2c2148"], speed: 17, size: 0.7, gravity: 24, life: 1 });
        }
      },
    };
  },

  explosion: (s, b) => {
    const big = (3.4 + b.size * 0.75) * (s.live ? 0.6 : 1);
    const blasts = [0, 0.09, 0.2].map((at, i) => ({ at, off: i ? new Vector3(i === 1 ? -2.4 : 2.6, i === 1 ? 1.4 : -0.6, 0) : new Vector3(), size: i ? big * 0.6 : big, done: false }));
    s.w.impact(0.14, true);
    return {
      lead: 0.7, life: 1, hits: [0.06],
      update(t) {
        for (const x of blasts) {
          if (x.done || t < x.at) continue;
          x.done = true;
          s.w.sound.boom();
          s.w.cam.shake(0.8);
          s.w.particles.explode(boss(s).add(x.off.clone().applyQuaternion(s.w.camera.quaternion)), x.size, b.color, 1.05);
          s.w.particles.ring(near(s), 8 + x.size * 1.4, x.at ? P.tooth : b.color, 0.55);
          s.w.particles.burst({ at: boss(s), bit: "star", count: 14, color: [b.color, P.tooth], speed: 20, size: 0.6, gravity: 8, life: 0.8 });
          s.w.particles.burst({ at: near(s, 0, 0.4), bit: "puff", count: 8, color: [P.dust, P.soot], speed: 13, size: 1.1, gravity: 0, drag: 3, grow: 1.4, life: 0.9 });
        }
        s.w.rays(t < 0.3 ? 0.8 : 0);
      },
    };
  },

  shatter: (s, b) => {
    const crack = light(s, "crack", b.color, new PlaneGeometry(2, 2), 20);
    const pane = prop("wedge", b.color, 0.45);
    const HOLD = 0.34;
    const shards = Array.from({ length: 18 }, () => {
      const node = pane.clone();
      const off = new Vector3((Math.random() - 0.5) * 13, (Math.random() - 0.3) * 8, 0);
      s.root.add(node);
      return { node, off, spin: Math.random() * 8 - 4, tall: 0.8 + Math.random() * 1.5 };
    });
    s.w.sound.power("crack");
    let broken = false;
    return {
      lead: 0.6, life: 1.1, hits: [HOLD],
      update(t) {
        crack.u.uK!.value = Math.min(1, t / (HOLD + 0.1));
        crack.mesh.quaternion.copy(s.w.camera.quaternion);
        crack.mesh.position.copy(boss(s));
        crack.mesh.scale.set(10, 10, 1);
        crack.mesh.visible = t < HOLD + 0.09;
        if (t >= HOLD && !broken) {
          broken = true;
          s.w.flash(0.6);
          s.w.sound.power("shatter");
          s.w.cam.shake(0.7);
          s.w.clear();
        }
        const k = Math.max(0, t - HOLD);
        for (const x of shards) {
          x.node.visible = k > 0;
          const p = x.off.clone().multiplyScalar(1 + k * 1.3).applyQuaternion(s.w.camera.quaternion);
          x.node.position.copy(boss(s)).add(p).addScaledVector(s.w.facing(new Vector3()), 1 + k * 5);
          x.node.position.y -= k * k * 11;
          x.node.rotation.set(k * x.spin, k * x.spin * 1.4, x.off.x + k * x.spin);
          x.node.scale.set(x.tall, x.tall * 1.3, 0.12).multiplyScalar(Math.max(0.001, 1 - k / 0.75));
        }
      },
    };
  },
};

export const startEffect = (s: Stagehand, beat: Beat): Fx => KIT[beat.fx](s, beat);
