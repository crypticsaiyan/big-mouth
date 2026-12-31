import { Group, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { G, lathe, noodle, poly, type Sculpt, type V3 } from "../../gfx/sculpt";
import type { Play } from "./body";
import { copies, ease, piece, pop, studs, thud } from "./gear-kit";
import { VOLLEY } from "./myth-volley";
import { PLAYS } from "./plays";
import type { MoveStage } from "./stage";

const ink = "#181029", bone = "#fff1cc", gold = "#ffb014", tau = 2 * Math.PI;
const brick = new RoundedBoxGeometry(1, 1, 1, 1, 0.13);
function block(g: Sculpt, color: string, at: V3, scale: V3, roll = 0, glow = 0) {
  g.add(brick, { color, at, scale, rot: [0, 0, roll], glow, gloss: 0.45 });
}

// Local +Z faces the caster. Lock the floor position on contact, even during knockback.
function summon(s: MoveStage, hit: number, mat: string, weight: number) {
  s.letGo();
  const root = new Group(), f = s.ahead(), size = 0.68 + 0.78 * s.big;
  root.rotation.y = Math.atan2(-f.x, -f.z);
  root.scale.setScalar(size);
  s.root.add(root);
  const follow = () => s.w.foot(root.position).setY(0);
  follow();
  s.every.push(() => { if (s.t < hit) follow(); });
  s.at(hit, () => {
    follow();
    const at = s.mark();
    thud(s, at, weight, mat);
    s.w.particles.ring(s.foot().setY(0.08), size * 3.5, s.tint, 0.36);
    s.hit(1, true, at);
  });
  return root;
}

const snake: Play = s => {
  const hit = PLAYS.snake.lands!, root = summon(s, hit, "flesh", 1.2);
  const boa = /python|anaconda|constrict|wrap/i.test(s.r.name);
  const skin = s.r.el === "fire" ? "#cf2011" : s.r.el === "dark" ? "#441477" : boa ? "#966020" : "#00865c";
  const belly = boa ? "#ffdb77" : "#abed37";
  s.w.heroPose("call");
  s.w.sound.roar(0.65);
  const coil = piece(s, g => {
    const points: V3[] = [];
    for (let i = 0; i <= 40; i++) {
      const u = i / 40, a = (u - 1) * tau * 1.85;
      points.push([Math.cos(a) * (1.85 - 0.63 * u), 0.11 + u * 0.86, Math.sin(a) * (1.58 - 0.6 * u)]);
    }
    g.add(noodle(points, t => Math.min(0.32, 0.03 + t), 72, 10), { color: skin });
    for (let i = 6; i < 40; i += 3) g.add(G.ball(8), { color: i % 2 ? ink : belly, at: points[i], scale: 0.68 });
  });
  const head = piece(s, g => {
    if (!boa) {
      g.add(G.ball(14), { color: skin, at: [0, -0.28, -0.35], scale: [2, 2.1, 0.53] });
      g.add(G.ball(12), { color: belly, at: [0, -0.28, -0.22], scale: [1.67, 1.93, 0.46] });
    }
    block(g, skin, [0, 0.15, 0.23], [1.3, 0.64, 1.27]);
    block(g, "#6d1035", [0, -0.17, 0.28], [1.08, 0.13, 1.11]);
    block(g, belly, [0, -0.57, 0.36], [1.02, 0.19, 1.05]);
    for (const d of [-1, 1]) {
      block(g, gold, [d * 0.47, 0.24, 0.83], [0.35, 0.23, 0.1], d * 22, 0.55);
      block(g, ink, [d * 0.47, 0.24, 0.89], [0.065, 0.2, 0.06]);
      g.add(G.cone(8), { color: bone, at: [d * 0.38, -0.35, 0.79], rot: [180, 0, 0], scale: [0.19, 0.5, 0.19] });
      g.add(noodle([[0, -0.45, 0.65], [0, -0.41, 1], [d * 0.16, -0.49, 1.32]], 0.046, 6, 6), { color: "#ff194d" });
    }
  });
  const neck = copies(s, piece(s, g => {
    g.add(G.ball(10), { color: skin, scale: 0.84 });
    g.add(G.ball(8), { color: belly, scale: [0.62, 0.59, 0.38], at: [0, 0, 0.24] });
  }), 10);
  root.add(coil, head, ...neck);
  s.at(hit - 0.19, () => (s.w.heroPose("push"), s.w.sound.whoosh(1)));
  return () => {
    const age = s.t - hit, rise = pop(s.t / 0.47), bite = ease(1 + age / 0.18) - ease((age - 0.04) / 0.26);
    const fade = 1 - ease((age - 0.26) / 0.31), squeeze = 1 - (boa ? 0.36 : 0.23) * ease(1 + age / 0.24);
    coil.scale.set(squeeze, rise * fade, squeeze);
    coil.rotation.y = (1 - rise) * 3;
    head.position.set(1.67 - bite * 1.26 + Math.max(0, s.big - 0.35) * (1 - bite), (3.48 - bite * 1.91) * rise * fade, -0.52 + bite * 0.42);
    head.rotation.set(0.18 + bite * 0.58, -0.55 - bite * 0.53, -0.13, "YXZ");
    head.scale.setScalar(rise * fade);
    for (let i = 0; i < neck.length; i++) {
      const u = i / neck.length, n = neck[i]!;
      n.position.copy(head.position).multiplyScalar(u);
      n.position.x += 1.22 * squeeze * (1 - u) + 0.55 * Math.sin(u * Math.PI);
      n.position.y += (1 - u) * rise * fade;
      n.position.z -= Math.sin(u * Math.PI) * 0.54;
      n.scale.setScalar(rise * fade);
    }
    coil.position.y = fade - 1;
    return age > 0.58;
  };
};

const golem: Play = s => {
  const hit = PLAYS.golem.lands!, root = summon(s, hit, "stone", 2.1);
  const ice = s.r.el === "ice", lava = s.r.el === "fire";
  const rock = ice ? "#219ad6" : lava ? "#42273b" : "#865344", edge = ice ? "#9cffff" : lava ? "#fa3c0a" : "#c28a5a";
  const rune = ice ? "#e9ffff" : lava ? "#ffba0a" : "#27ffdf";
  s.w.heroPose("ground");
  s.w.sound.boom();
  const giant = piece(s, g => {
    block(g, rock, [0, 1.16, 0], [2.45, 2.35, 1.5]);
    block(g, ink, [0, 2.84, 0], [1.69, 1.41, 1.38]);
    block(g, edge, [0, 3.42, 0], [2.06, 0.48, 1.68]);
    studs(g, edge, [0, 3.66, 0], 4, 3, 0.46);
    block(g, rock, [0, 2.54, 0.68], [1.63, 0.56, 0.49]);
    for (const d of [-1, 1]) {
      block(g, rune, [d * 0.41, 3.01, 0.74], [0.57, 0.21, 0.18], d * 16, 0.72);
      block(g, edge, [d * 1.31, 1.98, 0], [1.04, 1.14, 1.61], d * 12);
      block(g, rock, [d * 0.88, 2.89, 0.34], [0.34, 0.87, 0.92]);
      if (ice) g.add(G.cone(5), { color: edge, at: [d * 1.5, 2.86, 0], scale: [0.64, 1.53, 0.73], rot: [0, 0, -d * 24] });
    }
    block(g, ink, [0, 1.46, 0.78], [0.93, 0.93, 0.25], 45);
    block(g, rune, [0, 1.46, 0.93], [0.59, 0.59, 0.2], 45, 0.5);
  });
  const fist = piece(s, g => {
    block(g, rock, [0, -1.24, 0], [1.26, 2.28, 1.29]);
    block(g, rune, [0, -0.89, 0], [1.41, 0.17, 1.44], 0, 0.52);
    block(g, ink, [0, 0, 0], [1.76, 1.39, 1.39]);
    for (let i = 0; i < 4; i++) {
      const x = i * 0.47 - 0.7;
      block(g, edge, [x, 0.39, 0.12], [0.46, 0.93, 1.47]);
      block(g, rock, [x, -0.22, 0.62], [0.45, 0.47, 0.47]);
      studs(g, rock, [x, 0.85, 0.12], 1, 2, 0.42);
    }
    block(g, edge, [-0.74, -0.25, 0.86], [0.86, 0.6, 0.56], 23);
  });
  root.add(giant, fist);
  s.at(0.13, () => s.rubble(s.foot(), 13));
  s.at(hit - 0.18, () => (s.w.heroPose("heave"), s.w.sound.whoosh(1.6)));
  s.at(hit, () => (s.rubble(s.foot(), 17, 13), s.w.sound.boom()));
  return () => {
    const age = s.t - hit, rise = pop(s.t / 0.49), fall = ease((age - 0.23) / 0.38);
    const punch = ease((age + 0.2) / 0.31);
    giant.position.set(-2.32, 3.95 * (rise - 1 - fall) - 0.36 * punch, -1.29);
    giant.rotation.y = 0.3 + punch * 0.29;
    fist.position.set(0.32 - 0.44 * punch, -1.38 + rise * 1.46 + punch * 2.26 - fall * 3.54, -0.28 + 0.53 * punch);
    fist.rotation.set(0.17, -0.4 * punch, 0.38 - punch * 0.47);
    return age > 0.62;
  };
};

const reaper: Play = s => {
  const hit = PLAYS.reaper.lands!, root = summon(s, hit, "metal", 1.4);
  const soul = /soul/i.test(s.r.name), trim = soul ? "#23ffda" : "#ef2452", cloak = soul ? "#103557" : "#42147a";
  s.w.heroPose("windup");
  s.w.sound.power("rift");
  const death = piece(s, g => {
    g.add(lathe([[0.97, 0], [0.54, 1.25], [0.86, 1.89], [0.34, 2.12]], 12, true), { color: ink });
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.68;
      g.add(G.cone(5), { color: i % 2 ? cloak : ink, at: [0.7 * Math.sin(a), 0.44, -0.7 * Math.cos(a)], scale: [0.63, 1.71, 0.65], rot: [180, 0, 0] });
    }
    g.add(G.ball(14), { color: cloak, at: [0, 2.6, 0], scale: [2.04, 2.27, 1.77] });
    g.add(G.ball(14), { color: ink, at: [0, 2.53, 0.36], scale: [1.84, 1.92, 1.39] });
    block(g, bone, [0, 2.64, 0.94], [1.31, 1.06, 0.49]);
    for (let i = -1; i <= 1; i++) block(g, bone, [i * 0.27, 2.08, 1.05], [0.21, 0.34, 0.22]);
    for (const d of [-1, 1]) {
      block(g, ink, [d * 0.34, 2.68, 1.19], [0.49, 0.44, 0.13], d * 19);
      block(g, trim, [d * 0.34, 2.65, 1.27], [0.21, 0.16, 0.07], d * 19, 0.86);
      g.add(G.rod(0.31, 0.46, 8), { color: cloak, at: [d * 0.77, 1.55, 0.46], scale: [1, 1.13, 1], rot: [-42, 0, d * 26] });
    }
    block(g, gold, [0, 1.68, 0.82], [0.41, 0.41, 0.19], 45);
    block(g, trim, [0, 1.68, 0.94], [0.24, 0.24, 0.1], 45, 0.6);
  });
  const scythe = piece(s, g => {
    g.add(G.rod(0.102, 0.112, 9), { color: ink, scale: [1, 4.16, 1] });
    const blade = poly([[0, 1.56], [-0.74, 1.65], [-1.54, 1.46], [-2.22, 1.07], [-3, 0.34], [-2.61, 1.27], [-1.98, 1.98], [-1.18, 2.35], [0, 2.29]], 0.19, 0.04);
    g.add(blade, { color: trim, glow: 0.28 });
    g.add(blade, { color: "#bacaf0", scale: [0.93, 0.83, 1.35], at: [0, 0.35, 0], metal: 0.56 });
    for (const y of [-1.98, 1.6, 2.18]) g.add(G.rod(0.18, 0.18, 9), { color: gold, at: [0, y, 0], scale: [1, 0.25, 1] });
    for (let i = -1; i <= 1; i++) block(g, bone, [0, i * 0.16, 0.07], [0.45, 0.15, 0.32]);
  });
  root.add(death, scythe);
  s.at(hit - 0.21, () => (s.w.heroPose("swing"), s.w.sound.whoosh(1.5)));
  return () => {
    const age = s.t - hit, slash = ease((age + 0.23) / 0.33);
    const k = pop(s.t / 0.42) * (1 - ease((age - 0.19) / 0.38));
    death.position.set(1.97 - 0.33 * slash + Math.max(0, s.big - 0.35) * 0.72, k * 0.62 + 0.13 * Math.sin(s.t * 8), -1.24);
    death.rotation.y = -0.22 - 0.56 * slash;
    death.scale.setScalar(k);
    scythe.position.set(1.58 - 0.43 * slash, death.position.y + 1.51, 0.24);
    scythe.rotation.set(0, -0.27 + 0.62 * slash, -0.55 + 2.42 * slash, "YXZ");
    scythe.scale.setScalar(k);
    return age > 0.58;
  };
};

const quicksand: Play = s => {
  const hit = PLAYS.quicksand.lands!, root = summon(s, hit, "stone", 1.35);
  const lava = s.r.el === "fire", swamp = s.r.el === "poison", pit = /sink|bottomless|trap ?door/i.test(s.r.name);
  const deep = lava ? "#8f1606" : swamp ? "#153a27" : pit ? ink : "#8a5a2b";
  const sand = lava ? "#ff4206" : swamp ? "#71bd18" : pit ? "#614486" : "#d8a85a";
  const light = lava ? "#ffdf26" : swamp ? "#ccff34" : pit ? "#a37ede" : "#f3d798";
  s.w.heroPose("raise");
  s.w.sound.boom();
  const pool = piece(s, g => {
    g.add(G.rod(0.5, 0.5, 36), { color: deep, scale: [5.1, 0.09, 5.1] });
    for (let j = 0; j < 3; j++) {
      const line: V3[] = [];
      for (let i = 0; i <= 30; i++) {
        const a = j * tau / 3 + i * 0.19, r = 0.56 + 0.059 * i;
        line.push([Math.sin(a) * r, 0.08 + i * 0.004, Math.cos(a) * r]);
      }
      g.add(noodle(line, u => 0.04 + u * 0.21, 45, 8), { color: j ? sand : light });
    }
    for (let i = 0; i < 24; i++) {
      const a = tau * i / 24;
      g.add(G.ball(8), { color: i % 3 ? sand : light, at: [2.38 * Math.sin(a), 0.06, 2.38 * Math.cos(a)], scale: [0.95, 0.4 + 0.12 * Math.sin(i * 2.3), 0.7], rot: [0, i * 15, 0] });
    }
  });
  const breakers = copies(s, piece(s, g => {
    g.add(noodle([[0, -0.43, 0], [0, 0.39, 0], [0.22, 0.98, -0.22], [0.61, 1.29, -0.71]], u => 0.51 * (1 - u) + 0.025, 14, 7), { color: sand });
    g.add(G.gem(), { color: light, at: [0.51, 1.34, -0.45], scale: 0.31 });
    g.add(G.gem(), { color: deep, at: [-0.34, 0.84, 0], scale: 0.23 });
  }), 5);
  const under = new Vector3();
  root.add(pool, ...breakers);
  s.at(0.31, () => (s.w.heroPose("ground"), s.dust(s.foot(), 8)));
  s.at(hit, () => s.rubble(s.foot(), 13, 7, 0.24));
  return () => {
    const age = s.t - hit, pull = ease((age + 0.34) / 0.36), sink = ease((age - 0.3) / 0.28);
    const k = pop(s.t / 0.44) * (1 - sink);
    // The rival goes down to the chest and is spat out at the end.
    if (age > -0.34) s.w.toss?.(under.set(0, -0.95 * pull * (1 - ease((age - 0.3) / 0.25)), 0), 0);
    pool.rotation.y = s.t * 2.9 + pull;
    pool.position.y = 0.066;
    pool.scale.set(k, k, k);
    for (let i = 0; i < breakers.length; i++) {
      const wave = breakers[i]!, a = tau * i / breakers.length + s.t * 2.9 + pull, r = 2.24 - pull * 1.11;
      wave.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      wave.rotation.y = a;
      wave.scale.set(k, k * (0.12 + 0.42 * pull + 0.1 * Math.sin(a * 3)) * (1 - ease(age / 0.33)), k);
    }
    return age > 0.59;
  };
};

export const MYTH = { snake, golem, ...VOLLEY, reaper, quicksand } satisfies Record<string, Play>;
