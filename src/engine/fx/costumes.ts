import { SkinnedMesh, BackSide, CylinderGeometry, Group, type Material, Mesh, type Object3D, PlaneGeometry, Quaternion, Vector3 } from "three";
import { clone as cloneBody } from "three/addons/utils/SkeletonUtils.js";
import type { Boost } from "../../../shared/boosts";
import type { Hero } from "../actors/hero";
import type { Runner } from "../actors/runner";
import { matter } from "../gfx/matter";
import { G, lathe, matrixOf, noodle, poly, Sculpt, type PieceOptions, type V3 } from "../gfx/sculpt";
import type { Particles } from "./particles";
import { afterimage } from "./shade";
import { Shades, type Place } from "./shades";
import { sheet, type Sheet } from "./sheets";

/** How a boost looks on the body. Everybody can see at a glance who is fast, armored or about to take off. */
export interface Costume {
  /** `k` is 0 to 1: how much of it is there. */
  update(dt: number, t: number, k: number): void;
  end(): void;
  /** Where the copies are. One that is gone lies far below the floor. */
  spots?: Vector3[];
  /** The body has put something on or taken it off. */
  refresh?(): void;
  /** A copy was hit and turns into smoke. */
  pop?(i: number): boolean;
  /** Sparks for everybody who looks like the real one. */
  fan?: Particles;
}
interface Wearer {
  hero: Hero;
  runner: Runner;
  name: string;
  color: string;
  root: Object3D;
  particles: Particles;
  /** What the real one points at, and what it carries and throws. */
  focus(): Vector3;
  things(): Object3D[];
  /** Does this browser move the real one? */
  moves(): boolean;
}

const STEEL = { color: "#cfd8ec", metal: 1, gloss: 1 } as const, GOLD = { color: "#ffc42e", metal: 1, gloss: 1 } as const, DARK = { color: "#33304a", metal: 1 } as const;
const UP = new Vector3(0, 1, 0);
const rand = (by: number) => (Math.random() - 0.5) * by;

/** Parts tied to joints. They come and go with the body. */
class Outfit {
  private worn: Group[] = [];
  private paint = matter({ aura: 0.35 });
  constructor(private w: Wearer, glow: string) {
    this.paint.matter.uAuraColor.value.set(glow);
  }
  /** `make` works in meters from the joint. Arms and legs hang down from theirs. */
  wear(joint: string, make: (add: (g: Parameters<Sculpt["add"]>[0], o: PieceOptions) => void) => void, at: V3 = [0, 0, 0]): Group {
    const s = new Sculpt();
    make((g, o) => void s.add(g, o));
    const node = s.build(this.paint);
    node.position.set(...at);
    this.w.hero.rig.get(joint).add(node);
    this.worn.push(node);
    return node;
  }
  scale(k: number): void {
    for (const n of this.worn) n.scale.setScalar(Math.max(0.001, k));
  }
  end(): void {
    for (const n of this.worn) {
      n.removeFromParent();
      n.traverse((o) => o instanceof Mesh && o.geometry.dispose());
    }
    this.paint.dispose();
  }
}

/** A drawing that stays with the body: an aura around it or a seal under it. */
function drawn(w: Wearer, kind: Sheet, geometry: CylinderGeometry | PlaneGeometry, color: string, order: number) {
  const material = sheet(kind, color), mesh = new Mesh(geometry, material), { u } = { u: material.uniforms };
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  w.root.add(mesh);
  let age = 0;
  return {
    mesh, material, u,
    update(dt: number, k: number) {
      age += dt;
      u.uK!.value = Math.min(1, age * 1.6);
      u.uT!.value = age;
      u.uOut!.value = Math.min(1, k);
      mesh.position.copy(w.runner.at);
    },
    end() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
/** Flames behind the body, so the body itself stays readable. */
const aura = (w: Wearer, color: string) => {
  const a = drawn(w, "aura", new CylinderGeometry(0.72, 0.95, 1, 40, 1, true).translate(0, 0.5, 0), color, 4);
  a.material.side = BackSide;
  return a;
};
const seal = (w: Wearer, color: string) => drawn(w, "circle", new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), color, 2);

/** A second body that can take the same pose. */
class Echo {
  readonly root: Group;
  private pairs: [Object3D, Object3D][] = [];
  constructor(w: Wearer, skin?: Material) {
    this.root = cloneBody(w.hero.root) as Group;
    if (skin) this.root.traverse((o) => o instanceof Mesh && (o.material = skin));
    const walk = (a: Object3D, b: Object3D) => {
      this.pairs.push([a, b]);
      b.children.forEach((c, i) => a.children[i] && walk(a.children[i]!, c));
    };
    walk(w.hero.root, this.root);
    this.root.visible = false;
    w.root.add(this.root);
  }
  match(): void {
    for (const [from, to] of this.pairs) {
      to.position.copy(from.position);
      to.quaternion.copy(from.quaternion);
      to.scale.copy(from.scale);
    }
    this.root.visible = true;
  }
  end(): void {
    this.root.removeFromParent();
    this.root.traverse((o) => {
      if (o instanceof SkinnedMesh) o.skeleton.dispose();
    });
  }
}

const speed = (w: Wearer): Costume => {
  const skins = Array.from({ length: 4 }, () => afterimage(w.color)), echoes = skins.map((s) => new Echo(w, s)), lives = skins.map(() => 0);
  let next = 0, wait = 0;
  return {
    update(dt, _t, k) {
      const { x, z } = w.runner.vel, fast = Math.hypot(x, z);
      if ((wait -= dt) <= 0 && fast > 3 && k > 0.5) {
        wait = 0.065;
        echoes[next]!.match();
        lives[next] = 1;
        next = (next + 1) % echoes.length;
      }
      lives.forEach((life, i) => {
        lives[i] = Math.max(0, life - dt * 4.2);
        skins[i]!.uniforms.uK!.value = lives[i]! * 0.75;
        echoes[i]!.root.visible = lives[i]! > 0.02;
      });
      if (Math.random() < dt * (fast > 3 ? 34 : 6)) w.particles.burst({ at: w.runner.at.clone().add(new Vector3(rand(0.7), 0.2 + Math.random() * 1.5, rand(0.7))), bit: "bolt", count: 1, color: [w.color, "#ffffff"], speed: 3, toward: new Vector3(-x, 0, -z).multiplyScalar(0.25), size: 0.3, gravity: 0, life: 0.22 });
    },
    end() {
      echoes.forEach((e) => e.end());
      skins.forEach((s) => s.dispose());
    },
  };
};

const armor = (w: Wearer): Costume => {
  const o = new Outfit(w, w.color);
  o.wear("body", (add) => {
    add(poly([[-0.2, 0.2], [0.2, 0.2], [0.24, 0.02], [0.13, -0.2], [0, -0.26], [-0.13, -0.2], [-0.24, 0.02]], 0.07, 0.03), { ...STEEL, at: [0, 0.27, 0.19], rot: [-6, 0, 0] });
    add(poly([[0, 0.12], [0.08, 0], [0, -0.12], [-0.08, 0]], 0.04, 0.012), { ...GOLD, at: [0, 0.28, 0.255], rot: [-6, 0, 0] });
    add(poly([[-0.2, 0.2], [0, 0.26], [0.2, 0.2], [0.23, 0.02], [0.11, -0.2], [0, -0.28], [-0.11, -0.2], [-0.23, 0.02]], 0.07, 0.03), { ...STEEL, at: [0, 0.26, -0.21], rot: [4, 0, 0] });
    add(poly([[-0.03, 0.22], [0.03, 0.22], [0.02, -0.2], [0, -0.25], [-0.02, -0.2]], 0.04, 0.012), { ...GOLD, at: [0, 0.26, -0.265], rot: [4, 0, 0] });
    for (const x of [1, -1]) add(poly([[0, 0], [0.15, 0.09], [0.15, 0.04], [0, -0.06]], 0.03, 0.01), { ...GOLD, at: [x * 0.02, 0.24, -0.265], rot: [4, x < 0 ? 180 : 0, 0] });
  });
  for (const [s, x] of [["L", 1], ["R", -1]] as const) {
    o.wear(`arm${s}`, (add) => {
      add(G.dome(), { ...STEEL, at: [x * 0.03, -0.05, 0], rot: [0, 0, x * -22], scale: [0.36, 0.3, 0.36] });
      add(G.ring(0.08), { ...GOLD, at: [x * 0.03, -0.05, 0], rot: [90, x * -22, 0], scale: 0.37 });
      add(G.cone(4), { ...GOLD, at: [x * 0.09, 0.13, 0], rot: [0, 45, x * -22], scale: [0.09, 0.13, 0.09] });
    });
    o.wear(`fore${s}`, (add) => {
      add(lathe([[0.085, -0.12], [0.1, -0.1], [0.125, 0.1], [0.11, 0.12]], 18), { ...STEEL, at: [0, -0.13, 0] });
      add(G.ring(0.08), { ...GOLD, at: [0, -0.03, 0], rot: [90, 0, 0], scale: 0.27 });
    });
    o.wear(`shin${s}`, (add) => {
      add(lathe([[0.09, -0.15], [0.105, -0.13], [0.135, 0.1], [0.115, 0.13]], 18), { ...STEEL, at: [0, -0.18, 0] });
      add(G.dome(), { ...GOLD, at: [0, -0.02, 0.09], rot: [80, 0, 0], scale: [0.16, 0.12, 0.18] });
    });
  }
  return {
    update(dt, _t, k) {
      o.scale(k);
      if (Math.random() < dt * 5) w.particles.burst({ at: w.runner.at.clone().add(new Vector3(rand(0.6), 0.4 + Math.random() * 1.2, rand(0.6))), bit: "snowflake", count: 1, color: "#ffffff", speed: 0.1, size: 0.28, gravity: 0, life: 0.25 });
    },
    end: () => o.end(),
  };
};

const fly = (w: Wearer): Costume => {
  const o = new Outfit(w, w.color), jet = /jet|rocket|iron|boots|shoes|thrust/i.test(w.name), bat = /bat|dragon|demon|devil|vampire|gargoyle/i.test(w.name), blaze = /fire|phoenix|flame/i.test(w.name);
  // A carpet or a balloon does the flying by itself.
  const other = /carpet|balloon|board|broom|cloud|saucer|ufo|parachute|umbrella|gravity|levitat|hover|cape|superman|kite/i.test(w.name) && !jet;
  const flaps: { node: Group; side: number }[] = [];
  if (jet)
    o.wear("body", (add) => {
      for (const x of [-0.13, 0.13]) {
        add(G.pill(), { color: "#f2303f", gloss: 1, at: [x, 0.24, -0.32], scale: [0.21, 0.52, 0.21] });
        add(G.rod(), { ...STEEL, at: [x, 0.3, -0.32], scale: [0.225, 0.09, 0.225] });
        add(lathe([[0.05, 0], [0.11, -0.14], [0.095, -0.14], [0.04, 0]], 18), { ...DARK, at: [x, 0, -0.32] });
        add(poly([[0, 0.1], [0.16, -0.08], [0, -0.1]], 0.03, 0.008), { ...GOLD, at: [x * 1.7, 0.12, -0.32], rot: [0, x < 0 ? 180 : 0, 0] });
      }
      add(G.box(0.1), { ...DARK, at: [0, 0.24, -0.24], scale: [0.18, 0.34, 0.12] });
    });
  else if (!other)
    for (const side of [1, -1]) {
      const node = o.wear("body", (add) => {
        if (bat) {
          const skin = { color: /demon|devil|vampire/i.test(w.name) ? "#8d1030" : "#3f8f5a", gloss: 0.4 };
          add(poly([[0, 0], [0.55, 0.55], [1.25, 0.42], [1.05, 0.12], [1.0, -0.22], [0.76, -0.06], [0.62, -0.42], [0.42, -0.14], [0.2, -0.44]], 0.025, 0.006), { ...skin, scale: [side, 1, 1] });
          for (const [tx, ty] of [[1.25, 0.42], [1.0, -0.22], [0.62, -0.42]] as const) add(noodle([[0.0, 0, 0], [0.55, 0.55, 0.03], [(0.55 + tx) / 2, (0.55 + ty) / 2 + 0.05, 0.03], [tx, ty, 0]], (k) => 0.045 * (1 - k) + 0.012, 18, 8), { color: "#2a1230", scale: [side, 1, 1] });
          return;
        }
        // Long feathers at the tip, short ones along the arm, in two rows.
        for (let row = 0; row < 2; row++)
          for (let i = 0; i < 8; i++) {
            const a = 62 - i * 15, long = (row ? 0.52 : 0.98) - Math.abs(i - 2) * 0.06, r = (a * Math.PI) / 180, root = 0.12 + i * 0.02;
            const cx = root + Math.cos(r) * (long / 2 + 0.1), cy = 0.12 + Math.sin(r) * (long / 2 + 0.1) - i * 0.02;
            add(G.pill(), { color: blaze ? (row ? "#ffd04a" : i % 2 ? "#ff5a1f" : "#ff8a2a") : row ? "#ffffff" : i % 2 ? "#dbe8ff" : "#f6f9ff", glow: blaze ? 0.5 : 0, at: [side * cx, cy, -0.03 * i * 0.3 + row * 0.03], rot: [0, 0, side * (a - 90)], scale: [0.17, long, 0.045] });
          }
        add(noodle([[0, 0, 0], [side * 0.2, 0.34, 0.02], [side * 0.46, 0.62, 0]], (k) => 0.09 * (1 - k * 0.6), 14, 10), { color: blaze ? "#ffb52e" : "#ffffff" });
      }, [side * 0.07, 0.26, -0.24]);
      flaps.push({ node, side });
    }
  let beat = 0;
  return {
    update(dt, t, k) {
      o.scale(k * (flaps.length ? 1.15 : 1));
      const { at, want } = w.runner, up = at.y > 0.4;
      beat += dt * (want.up ? 17 : 9.5);
      const swing = Math.sin(beat);
      for (const { node, side } of flaps) node.rotation.set(0, side * (0.35 + swing * 0.5), side * swing * 0.32);
      if (jet && up && Math.random() < dt * 90) {
        const s = Math.sin(w.runner.heading), c = Math.cos(w.runner.heading), x = Math.random() < 0.5 ? 0.14 : -0.14;
        w.particles.burst({ at: at.clone().add(new Vector3(-s * 0.36 + c * x, 0.85, -c * 0.36 - s * x)), bit: "flame", count: 1, color: ["#ffb03a", "#ff6a1f"], speed: 0.6, toward: new Vector3(0, -6, 0), size: 0.19, gravity: 0, drag: 2, life: 0.28 });
      } else if (flaps.length && Math.random() < dt * 5) w.particles.burst({ at: at.clone().add(new Vector3(rand(1.6), 1.3, rand(1.6))), bit: blaze ? "flame" : "leaf", count: 1, color: blaze ? "#ff8a2a" : "#ffffff", speed: 0.8, size: 0.16, gravity: 1.6, drag: 2, life: 0.9 });
      if (up && Math.random() < dt * 10) w.particles.burst({ at: at.clone().setY(0.08), bit: "puff", count: 1, color: "#fff6ea", speed: 3.4, size: 0.3, gravity: 0, drag: 4, grow: 1.5, life: 0.35 });
      void t;
    },
    end: () => o.end(),
  };
};

/** Fire of one color around somebody who should not be made angry. */
const flames = (bit: "flame" | "drop", height: number) => (w: Wearer): Costume => {
  const color = /saiyan|instinct|gold|sun|kaioken|god/i.test(w.name) ? "#ffc21f" : w.color, a = aura(w, color);
  return {
    update(dt, _t, k) {
      a.update(dt, k);
      const size = w.hero.root.scale.x / 1.12;
      a.mesh.scale.set(1.0 * size, height * size, 1.0 * size);
      if (Math.random() < dt * 20) w.particles.burst({ at: w.runner.at.clone().add(new Vector3(rand(1.1), 0.2 + Math.random() * 1.2, rand(1.1)).multiplyScalar(size)), bit, count: 1, color, speed: 0.8, size: 0.24, gravity: bit === "flame" ? -5 : 7, life: 0.5 });
    },
    end: () => a.end(),
  };
};

const sparkle = (w: Wearer): Costume => ({
  update(dt) {
    const size = w.hero.root.scale.x / 1.12;
    if (Math.random() < dt * 14) w.particles.burst({ at: w.runner.at.clone().add(new Vector3(rand(1.2), Math.random() * 1.8, rand(1.2)).multiplyScalar(size)), bit: "snowflake", count: 1, color: [w.color, "#ffffff"], speed: 0.5, size: 0.22 * Math.max(0.7, size), gravity: -1.5, life: 0.4 });
  },
  end() {},
});

const ghost = (w: Wearer): Costume => {
  const skin = afterimage(w.color), echo = new Echo(w, skin);
  return {
    update(dt, t, k) {
      echo.match();
      const mine = !w.hero.rival;
      // You see yourself as glass. The rival only gets a shimmer when you move fast or flinch.
      const seen = mine ? 0.5 : 0.05 + 0.1 * Math.max(0, Math.sin(t * 2.3)) + w.hero.skin[0]!.matter.uFlash.value * 0.6;
      skin.uniforms.uK!.value = seen + (1 - Math.min(1, k)) * 0.7;
      w.hero.root.visible = k < 0.45;
      if (Math.random() < dt * (mine ? 6 : 2)) w.particles.burst({ at: w.runner.at.clone().add(new Vector3(rand(0.8), Math.random() * 1.6, rand(0.8))), bit: "snowflake", count: 1, color: w.color, speed: 0.3, size: 0.18, gravity: -1, life: 0.4 });
    },
    end() {
      echo.end();
      skin.dispose();
      w.hero.root.visible = true;
    },
  };
};

const mirror = (w: Wearer): Costume => {
  const paint = matter({ aura: 0.9, auraColor: w.color }), panes = [0, 1, 2].map((i) => {
    const s = new Sculpt();
    s.add(poly([[0, 0.5], [0.24, 0.3], [0.24, -0.3], [0, -0.5], [-0.24, -0.3], [-0.24, 0.3]], 0.05, 0.02), { ...GOLD });
    s.add(poly([[0, 0.42], [0.19, 0.26], [0.19, -0.26], [0, -0.42], [-0.19, -0.26], [-0.19, 0.26]], 0.08, 0.01), { color: "#d8f4ff", metal: 1, gloss: 1, glow: 0.25 });
    s.add(poly([[-0.14, 0.05], [0.1, 0.28], [0.14, 0.2], [-0.14, -0.08]], 0.095, 0.004), { color: "#ffffff", glow: 0.8 });
    const node = s.build(paint);
    w.root.add(node);
    return { node, a: (i / 3) * Math.PI * 2 };
  });
  return {
    update(_dt, t, k) {
      for (const { node, a } of panes) {
        const turn = a + t * 2.2;
        node.position.set(w.runner.at.x + Math.sin(turn) * 0.95, w.runner.at.y + 1.05 + Math.sin(t * 3 + a) * 0.08, w.runner.at.z + Math.cos(turn) * 0.95);
        node.rotation.y = turn;
        node.scale.setScalar(Math.max(0.001, k * 0.9));
      }
    },
    end() {
      for (const { node } of panes) {
        node.removeFromParent();
        node.traverse((o) => o instanceof Mesh && o.geometry.dispose());
      }
      paint.dispose();
    },
  };
};

/** Corners of a small crowd. The real one stands in any of them. */
const CORNERS = [[1.25, 0.95], [-1.45, 0.75], [1.05, -1.15], [-0.85, -1.3]] as const;
/** Seconds between two clouds of smoke, and how long nobody can see through one. */
const SHUFFLE = 2.6, SMOKE = 0.26;
/** Whoever controls the real one waits this long at the start, so the other browser has heard of the clones too. */
const START = 0.4;
/** The other browser changes places when it sees the real one jump. Without a jump it waits no longer than this. */
const NEWS = 1.2;

/**
 * Three more of the same person. All four do the same thing at the same time, with the same things in their hands, and
 * every few seconds they change places in smoke. Nothing in the picture says who is real, not even to this browser's player.
 */
const clones = (w: Wearer): Costume => {
  let echoes = [0, 1, 2].map(() => new Echo(w)), mine = 0, turns = 0, clock = w.moves() ? START : 0, hidden = 0;
  const spots = echoes.map(() => new Vector3(0, -60, 0)), places: Place[] = echoes.map((_, i) => ({ at: spots[i]!, turn: 0 })), gone = [false, false, false];
  const shades = new Shades(w.root), away = new Vector3(0, -60, 0);
  const smoke = (at: Vector3, count = 5) => w.particles.burst({ at: at.clone().add(new Vector3(0, 0.95, 0)), bit: "puff", count, color: ["#ffffff", "#dfe6f5", w.color], speed: 2.6, size: 0.6, gravity: -0.6, drag: 3.4, grow: 1.4, life: 0.42 });
  /** The same order in both browsers, because it only depends on the word and on how often it happened. */
  const order = (turn: number) => {
    const seed = [...w.name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, turn * 377 + 5);
    return [0, 1, 2, 3].map((slot) => [Math.sin(seed * (slot + 1.7)) * 1e4 % 1, slot] as const).sort((a, b) => a[0] - b[0]).map(([, slot]) => slot);
  };
  let slots = [0, 1, 2, 3];
  /** Where the real one goes at that change of places. */
  const step = (turn: number) => {
    const [x, z] = CORNERS[order(turn)[3]!]!, [ox, oz] = turn === 1 ? [0, 0] : CORNERS[mine]!, size = w.hero.root.scale.x / 1.12;
    return new Vector3((x - ox) * size, 0, (z - oz) * size);
  };
  const was = w.runner.at.clone();
  /** Time to change? If the copies moved later than the real one, everybody could tell who is real. */
  const due = () => {
    if (w.moves()) return clock <= 0;
    const jump = step(turns + 1), far = jump.length();
    return far < 0.1 ? clock <= 0 : clock <= -NEWS || w.runner.at.clone().sub(was).setY(0).distanceTo(jump) < far * 0.4;
  };
  const change = () => {
    const jump = step(++turns);
    const { at } = w.runner;
    smoke(at);
    spots.forEach((s, i) => gone[i] || s.y < -9 || smoke(s));
    slots = order(turns);
    const next = slots[3]!;
    // Whoever controls the real one moves it. The other browser saw it move just now.
    if (w.moves()) at.add(jump);
    mine = next;
    hidden = SMOKE;
    clock = SHUFFLE;
  };
  return {
    spots,
    update(dt, t, k) {
      clock -= dt;
      if (due()) change();
      was.copy(w.runner.at);
      if (!turns) return;
      hidden = Math.max(0, hidden - dt);
      const { at, heading } = w.runner, size = w.hero.root.scale.x / 1.12, focus = w.focus(), from = Math.atan2(focus.x - at.x, focus.z - at.z), square = Math.max(0, Math.cos(heading - from)) ** 2;
      const [mx, mz] = CORNERS[mine]!;
      echoes.forEach((echo, i) => {
        const spot = spots[i]!, place = places[i]!;
        if (gone[i]) {
          spot.copy(away);
          echo.root.visible = false;
          return;
        }
        const [x, z] = CORNERS[slots[i]!]!;
        spot.set(at.x + (x - mx) * size, at.y, at.z + (z - mz) * size);
        // Each looks at the same point, not in the same direction.
        place.turn = Math.atan2(focus.x - spot.x, focus.z - spot.z) - from;
        echo.match();
        echo.root.position.x += spot.x - at.x;
        echo.root.position.z += spot.z - at.z;
        echo.root.quaternion.premultiply(new Quaternion().setFromAxisAngle(UP, Math.atan2(Math.sin(place.turn), Math.cos(place.turn)) * square));
        echo.root.visible = hidden === 0 && k > 0.02;
      });
      shades.sync(hidden > 0 ? [] : w.things(), at, places.filter((_, i) => !gone[i]));
      if (hidden > 0) w.hero.root.visible = false;
      if (Math.random() < dt * 3) smoke(spots[Math.floor(Math.random() * 3)]!, t % 2 < 1 ? 1 : 0);
    },
    refresh() {
      for (const e of echoes) e.end();
      echoes = echoes.map(() => new Echo(w));
    },
    pop(i) {
      if (gone[i]) return false;
      smoke(spots[i]!, 14);
      gone[i] = true;
      spots[i]!.copy(away);
      return true;
    },
    fan: shades.fan(w.particles),
    end() {
      spots.forEach((s, i) => gone[i] || smoke(s, 7));
      for (const e of echoes) e.end();
      shades.end();
    },
  };
};

const thorns = (w: Wearer): Costume => {
  const o = new Outfit(w, w.color), skin = { color: "#4fa83a", gloss: 0.4 }, tip = { color: "#f4ffd8", gloss: 1 };
  const spike = (add: (g: Parameters<Sculpt["add"]>[0], o: PieceOptions) => void, at: V3, rot: V3, long: number) => {
    const m = matrixOf(at, rot), base = new Vector3(0, long / 2, 0).applyMatrix4(m), end = new Vector3(0, long * 0.92, 0).applyMatrix4(m);
    add(G.cone(8), { ...skin, at: [base.x, base.y, base.z], rot, scale: [long * 0.38, long, long * 0.38] });
    add(G.cone(8), { ...tip, at: [end.x, end.y, end.z], rot, scale: [long * 0.15, long * 0.36, long * 0.15] });
  };
  o.wear("body", (add) => {
    for (const [x, y, r] of [[-0.12, 0.38, 0], [0.12, 0.38, 0], [0, 0.26, 0], [-0.13, 0.13, 0], [0.13, 0.13, 0]] as const) spike(add, [x, y, -0.16], [-80 + r, 0, x * -90], 0.34);
  });
  for (const [s, x] of [["L", 1], ["R", -1]] as const) {
    o.wear(`arm${s}`, (add) => {
      spike(add, [x * 0.05, 0.02, 0], [0, 0, x * -30], 0.36);
      spike(add, [x * 0.08, -0.05, 0.05], [30, 0, x * -75], 0.26);
      spike(add, [x * 0.08, -0.05, -0.05], [-40, 0, x * -70], 0.26);
    });
    o.wear(`fore${s}`, (add) => {
      for (const y of [-0.05, -0.16]) spike(add, [x * 0.05, y, 0], [0, 0, x * -95], 0.22);
    });
    o.wear(`shin${s}`, (add) => spike(add, [0, -0.05, 0.07], [75, 0, 0], 0.24));
  }
  return { update: (_dt, _t, k) => o.scale(k), end: () => o.end() };
};

const slow = (w: Wearer): Costume => {
  const s = seal(w, w.color);
  return {
    update(dt, _t, k) {
      s.update(dt, k);
      s.mesh.position.setY(0.06);
      s.mesh.scale.setScalar(1.7);
    },
    end: () => s.end(),
  };
};

/** Springs around the shins that stretch in the air. */
const jump = (w: Wearer): Costume => {
  const o = new Outfit(w, w.color), coils = ["L", "R"].map((s) =>
    o.wear(`shin${s}`, (add) => {
      const turns = 5, points = Array.from({ length: turns * 8 + 1 }, (_, i): V3 => [Math.sin((i / 8) * Math.PI * 2) * 0.15, -(i / (turns * 8)) * 0.36, Math.cos((i / 8) * Math.PI * 2) * 0.15]);
      add(noodle(points, 0.026, 90, 7), { ...GOLD });
      add(G.rod(), { color: "#f2303f", gloss: 1, at: [0, -0.38, 0], scale: [0.38, 0.05, 0.38] });
    }, [0, -0.06, 0]),
  );
  return {
    update(_dt, _t, k) {
      o.scale(k);
      const long = 1 + Math.min(0.9, w.runner.at.y * 0.7);
      for (const c of coils) c.scale.y = Math.max(0.001, k * long);
    },
    end: () => o.end(),
  };
};

/** Here, and then there: a cloud with a fading shape in it at one end, a cloud and sparks at the other. */
const blink = (w: Wearer): Costume => {
  const skins = [0, 1].map(() => afterimage(w.color)), left = skins.map((s) => new Echo(w, s)), lives = [0, 0], was = w.runner.at.clone();
  let next = 0;
  const cloud = (at: Vector3, count: number) => {
    const middle = at.clone().add(new Vector3(0, 0.95, 0));
    w.particles.burst({ at: middle, bit: "puff", count, color: ["#ffffff", w.color, "#1d3b4a"], speed: 3.6, size: 0.8, gravity: -0.5, drag: 3.4, grow: 1.7, life: 0.5 });
    w.particles.burst({ at: middle, bit: "bolt", count: 7, color: [w.color, "#ffffff"], speed: 7, size: 0.36, gravity: 0, drag: 4, life: 0.3 });
  };
  return {
    update(dt) {
      const { at } = w.runner;
      // Nobody runs two meters in a frame. It works the same for feet that another browser moves.
      if (Math.hypot(at.x - was.x, at.z - was.z) > 1.8) {
        const echo = left[next]!;
        echo.match();
        echo.root.position.add(was).sub(at);
        lives[next] = 1;
        next = 1 - next;
        cloud(was, 12);
        cloud(at, 9);
      }
      was.copy(at);
      lives.forEach((life, i) => {
        lives[i] = Math.max(0, life - dt * 1.9);
        skins[i]!.uniforms.uK!.value = lives[i]!;
        left[i]!.root.visible = lives[i]! > 0.02;
      });
      if (Math.random() < dt * 12) w.particles.burst({ at: at.clone().add(new Vector3(rand(1), Math.random() * 1.8, rand(1))), bit: "bolt", count: 1, color: [w.color, "#ffffff"], speed: 1.2, size: 0.22, gravity: 0, life: 0.25 });
    },
    end() {
      left.forEach((e) => e.end());
      skins.forEach((s) => s.dispose());
    },
  };
};

export const COSTUMES: Partial<Record<Boost, (w: Wearer) => Costume>> = {
  speed, armor, fly, rage: flames("flame", 3.4), giant: sparkle, tiny: sparkle, ghost, mirror, vampire: flames("drop", 2.6), clones, thorns, slow, jump, blink,
};
