import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { shaft } from "../../fx/shaft";
import { P } from "../../gfx/palette";
import type { Play } from "./body";
import { glow, grenadeProp, model, own, type PropName } from "./props";
import { card, clamp01, cone, out3, rand, Y, type MoveStage } from "./stage";

/** One bright line in flight, one meter long along +Z. */
const TRACER = new CylinderGeometry(0.5, 0.12, 1, 8, 1).rotateX(Math.PI / 2);
function tracer(s: MoveStage, color = "#fff0b0"): Mesh {
  const mesh = new Mesh(TRACER.clone(), new MeshBasicMaterial({ color, fog: false }));
  mesh.material.color.multiplyScalar(2.2);
  mesh.visible = false;
  s.root.add(own(mesh));
  return mesh;
}

/** The end of the barrel, a little in front of the hands. */
const muzzle = (s: MoveStage, ahead: number) => {
  const at = s.weapon.root.position.clone(), to = s.mark().sub(at).normalize();
  return at.addScaledVector(to, ahead * 1.5 * s.weapon.root.scale.x).add(new Vector3(0, 0.13, 0));
};

/** A star of fire at the barrel, redrawn with every shot. */
function flash(s: MoveStage, size: number) {
  const { mesh, u } = s.draw("impact", card(), "#ffb43a", 9);
  let left = 0;
  mesh.visible = false;
  mesh.renderOrder = 10;
  s.every.push((dt) => {
    mesh.visible = (left -= dt) > 0;
    mesh.quaternion.copy(s.w.camera.quaternion);
    u.uT!.value = s.t;
    u.uK!.value = 0.1;
  });
  return (at: Vector3) => {
    left = 0.055;
    mesh.position.copy(at);
    mesh.scale.setScalar(size * (0.8 + Math.random() * 0.5));
    u.uSeed!.value = Math.floor(Math.random() * 90);
  };
}

/** Pistols, rifles, miniguns and shotguns: the same idea, a different rhythm. */
const bullets: Play = (s) => {
  const { name, n } = s.r;
  const kind = /shot ?gun/i.test(name) ? "shotgun" : /mini ?gun|gatling|turret/i.test(name) ? "minigun" : n <= 5 ? "pistol" : "rifle";
  const count = kind === "shotgun" ? 2 : Math.max(3, Math.min(16, n)), pellets = kind === "shotgun" ? 7 : 1;
  const gap = { shotgun: 0.42, minigun: 0.06, pistol: 0.17, rifle: 0.085 }[kind], power = { shotgun: 1.6, minigun: 0.8, pistol: 0.7, rifle: 1 }[kind], long = { shotgun: 1, minigun: 1.1, pistol: 0.42, rifle: 1.05 }[kind];
  const tint = s.r.el === "none" ? "#fff0b0" : s.tint, fire = flash(s, { shotgun: 0.85, minigun: 0.6, pistol: 0.42, rifle: 0.55 }[kind]);
  const total = count * pellets, live: { mesh: Mesh; from: Vector3; to: Vector3; t: number; time: number }[] = [];
  const kick = own(new Group());
  let fired = 0, landed = 0;
  s.w.heroPose(kind === "pistol" ? "aim" : "hip");
  return (dt) => {
    while (fired < count && s.t >= 0.05 + fired * gap) {
      fired++;
      const from = muzzle(s, long), way = s.mark().sub(from).normalize();
      fire(from);
      s.w.sound.shot(power);
      s.w.cam.shake(0.07 + power * 0.09);
      // The empty case jumps out of the side.
      s.w.particles.burst({ at: from.clone().addScaledVector(way, -long * 0.7), bit: "shard", count: pellets > 1 ? 2 : 1, color: "#ffc42e", speed: 4, toward: s.side().add(Y), spread: 0.3, size: 0.13, gravity: 18, life: 0.6 });
      if (fired % 3 === 0) s.w.particles.burst({ at: from, bit: "puff", count: 1, color: P.tooth, speed: 1, toward: Y, size: 0.13 * power, gravity: -2, drag: 3, grow: 1.5, life: 0.35 });
      kick.position.z = 1;
      for (let i = 0; i < pellets; i++) {
        const spread = pellets > 1 ? 1.1 : 0.55, to = s.skin(rand(spread * 1.3)).addScaledVector(s.side(), rand(spread) * (0.7 + s.big));
        live.push({ mesh: tracer(s, tint), from: from.clone(), to, t: 0, time: from.distanceTo(to) / 62 });
      }
    }
    for (const x of live) {
      if (x.t > 1) continue;
      x.t += dt / x.time;
      const k = Math.min(1, x.t), reach = x.from.distanceTo(x.to), tail = Math.min(2.6, reach * 0.5);
      x.mesh.visible = x.t <= 1;
      x.mesh.position.lerpVectors(x.from, x.to, k).addScaledVector(x.to.clone().sub(x.from).normalize(), -tail / 2);
      x.mesh.lookAt(x.to);
      x.mesh.scale.set(0.1, 0.1, tail);
      if (x.t < 1) continue;
      landed++;
      x.mesh.visible = false;
      s.sparks(x.to, 3, s.ahead().negate(), ["#ffd27a", "#ffffff"]);
      s.hit(1 / total, landed === total, x.to);
    }
    // Every shot climbs, the arms bring it back.
    kick.position.z *= Math.exp(-dt * 16);
    s.weapon.root.position.addScaledVector(s.ahead(), -kick.position.z * 0.1 * power);
    s.weapon.root.rotateX(-kick.position.z * 0.13 * power);
    return landed === total && s.t > 0.05 + count * gap + 0.32;
  };
};

/** A red line that finds its target, a breath, one shot. */
const snipe: Play = (s) => {
  const SHOT = 0.56, big = /cannon|artillery|tank/i.test(s.r.name), rail = /rail/i.test(s.r.name), long = big ? 0.95 : 1.05;
  const dot = s.draw("glare", card(), "#ff2a1c", 8);
  const line = tracer(s, "#ff2a1c"), fire = flash(s, big ? 1.5 : 1.1), trail = shaft(rail ? s.tint : "#ffe9c0");
  trail.visible = false;
  s.root.add(own(trail));
  s.w.heroPose("hip");
  const from = new Vector3(), to = new Vector3();
  s.at(0.16, () => s.w.sound.tink());
  s.at(SHOT, () => {
    from.copy(muzzle(s, long));
    to.copy(s.skin(0.15));
    fire(from);
    s.w.sound.shot(1.8);
    if (rail) s.w.sound.power("lightning");
    s.w.flash(0.25);
    s.w.cam.shake(0.6);
    s.w.cam.kick(6);
    s.dust(s.me().setY(0.12), 8, 7, 0.6);
    s.w.particles.ring(from, 2.4, "#ffd9a0", 0.3, s.w.camera.quaternion);
  });
  s.at(SHOT + 0.04, () => {
    s.w.particles.impact(to, big ? 2.8 : 2.2, s.tint);
    if (big) s.explosion(to, 1.9);
    s.sparks(to, 18, s.ahead());
    s.hit(1, true, to);
  });
  return (dt) => {
    const aimed = s.t < SHOT, k = (s.t - SHOT) / 0.34;
    if (aimed) {
      from.copy(muzzle(s, long));
      to.copy(s.skin(0.15));
    }
    line.visible = dot.mesh.visible = aimed;
    dot.mesh.position.copy(to);
    dot.mesh.quaternion.copy(s.w.camera.quaternion);
    dot.mesh.scale.setScalar(0.36 + 0.33 * (1 - s.t / SHOT));
    dot.u.uK!.value = 0.46;
    line.position.lerpVectors(from, to, 0.5);
    line.lookAt(to);
    line.scale.set(0.048, 0.048, from.distanceTo(to));
    trail.visible = k > 0 && k < 1;
    trail.position.copy(from);
    trail.lookAt(to);
    const width = (rail ? 0.2 : 0.11) * (1 - clamp01(k));
    trail.scale.set(width, width, from.distanceTo(to));
    trail.material.uniforms.uK!.value = 1;
    trail.material.uniforms.uT!.value = s.t;
    trail.material.uniforms.uLong!.value = 12;
    if (k > 0 && k < 0.5) s.weapon.root.position.addScaledVector(s.ahead(), -0.22 * (1 - k * 2));
    if (k > 0 && Math.random() < dt * 40) s.w.particles.burst({ at: muzzle(s, long), bit: "puff", count: 1, color: P.tooth, speed: 1, toward: Y, size: 0.22, gravity: -2, grow: 1.6, life: 0.6 });
    return s.t > SHOT + 0.6;
  };
};

/** Something with a motor: smoke behind it, fire at its tail. */
function flyer(s: MoveStage, name: PropName, scale: number) {
  const node = model(name, s.r.el === "fire" ? "none" : s.r.el), jet = glow("comet", "#ff8a1f", 0.42);
  node.scale.setScalar(scale);
  jet.position.z = -0.6;
  node.add(jet);
  s.root.add(node);
  const last = new Vector3();
  return {
    node,
    to(at: Vector3, puffs = 1) {
      if (at.distanceToSquared(node.position) > 1e-6) node.lookAt(at.clone().multiplyScalar(2).sub(node.position));
      last.copy(node.position);
      node.position.copy(at);
      const back = new Vector3(0, 0, -0.6 * scale).applyQuaternion(node.quaternion);
      s.w.particles.burst({ at: at.clone().add(back), bit: "puff", count: puffs, color: ["#ffffff", "#d9d3cc"], speed: 1.2, size: 0.17 * scale, gravity: -0.4, drag: 3, grow: 1.6, life: 0.6 });
      s.w.particles.burst({ at: at.clone().add(back), bit: "flame", count: puffs, color: "#ff9a2e", speed: 2, toward: back.normalize(), size: 0.2 * scale, gravity: 0, life: 0.14 });
    },
  };
}

const rocket: Play = (s) => {
  const GO = 0.06, HIT = 0.62, fire = flash(s, 1.1), torpedo = s.r.el === "water";
  s.w.heroPose("hip");
  const fly = flyer(s, "rocket", 1.15), from = new Vector3(), curl = rand(2) > 0 ? 1 : -1;
  fly.node.visible = false;
  s.at(GO, () => {
    from.copy(muzzle(s, 0.95));
    fly.node.position.copy(from);
    fly.node.visible = true;
    fire(from);
    s.w.sound.shot(1.4);
    s.w.sound.rocket(0.7);
    s.w.cam.shake(0.35);
    const back = muzzle(s, -0.7);
    s.w.particles.burst({ at: back, bit: "puff", count: 3, color: ["#ffffff", P.dust], speed: 7, toward: s.ahead().negate(), spread: 0.35, size: 0.2, gravity: 0, drag: 4, grow: 1.7, life: 0.7 });
    s.w.particles.burst({ at: back, bit: "flame", count: 5, color: "#ffa02e", speed: 8, toward: s.ahead().negate(), spread: 0.25, size: 0.3, gravity: 0, life: 0.25 });
  });
  s.at(HIT, () => {
    fly.node.visible = false;
    const at = s.skin();
    s.explosion(at.setY(1), 2.3 + s.big * 2, torpedo ? s.tint : "#ff7a1f");
    s.hit(1, true);
  });
  return () => {
    const k = clamp01((s.t - GO) / (HIT - GO));
    if (k > 0 && k < 1) {
      const e = 0.35 * k + 0.65 * k * k, at = from.clone().lerp(s.skin(), e), turn = k * 9 * curl, r = Math.sin(k * Math.PI) * 0.45;
      fly.to(at.addScaledVector(s.side(), Math.cos(turn) * r).add(new Vector3(0, Math.sin(turn) * r + Math.sin(k * Math.PI) * 0.4, 0)));
    }
    return s.t > HIT + 0.85;
  };
};

/** They leave the back in all directions, look around, and all find the same person. */
const missiles: Play = (s) => {
  const COUNT = Math.max(5, Math.min(9, s.r.n)), party = /firework/i.test(s.r.name);
  s.letGo();
  s.w.heroPose("command");
  const colors = ["#ff5a4a", "#ffd23f", "#35d6e8", "#8a5cff", "#7df0a8"];
  const live = Array.from({ length: COUNT }, (_, i) => {
    const fly = flyer(s, "rocket", 0.72);
    fly.node.visible = false;
    const a = (i / (COUNT - 1) - 0.5) * 2;
    return { fly, a, at: 0.05 + i * 0.05, hit: 0.72 + i * 0.075, from: new Vector3(), up: new Vector3(), end: new Vector3(rand(1.2), rand(0.9), rand(0.6)), off: false, done: false };
  });
  let landed = 0;
  return () => {
    for (const [i, x] of live.entries()) {
      if (s.t < x.at || x.done) continue;
      if (!x.off) {
        x.off = true;
        x.from.copy(s.me()).add(new Vector3(0, 1.5, 0)).addScaledVector(s.ahead(), -0.3);
        x.up.copy(x.from).addScaledVector(s.side(), x.a * 4.2).addScaledVector(s.ahead(), -0.6).add(new Vector3(0, 4.6 - Math.abs(x.a) * 1.6, 0));
        x.fly.node.position.copy(x.from);
        x.fly.node.visible = true;
        s.w.sound.rocket(0.4);
      }
      const k = clamp01((s.t - x.at) / (x.hit - x.at)), e = k * k * (1.6 - 0.6 * k), goal = s.skin().addScaledVector(s.side(), x.end.x * (0.6 + s.big)).add(new Vector3(0, x.end.y * (0.6 + s.big), 0));
      const q = 1 - e;
      x.fly.to(x.from.clone().multiplyScalar(q * q).addScaledVector(x.up, 2 * q * e).addScaledVector(goal, e * e), +(Math.random() < 0.22));
      if (k < 1) continue;
      x.done = true;
      x.fly.node.visible = false;
      landed++;
      const last = landed === COUNT, tint = party ? colors[i % 5]! : s.r.el === "fire" ? "#ff7a1f" : s.tint;
      if (last) s.explosion(goal, 1.9 + s.big * 1.6, tint);
      else {
        s.w.sound.blast(0.35);
        s.w.particles.explode(goal, 1.1 + s.big, tint, 0.55);
        s.w.cam.shake(0.16);
      }
      if (party) s.w.particles.burst({ at: goal, bit: "star", count: 16, color: [tint, "#ffffff"], speed: 13, size: 0.4, gravity: 9, life: 0.8 });
      s.hit(last ? 0.4 : 0.6 / (COUNT - 1), last, goal);
    }
    return landed === COUNT && s.t > live[COUNT - 1]!.hit + 0.8;
  };
};

/** Pulls the pin, throws it, it bounces twice and gives everybody just enough time to think. */
const grenade: Play = (s) => {
  const HIT = 0.95, { name } = s.r, mine = /mine/i.test(name), bottle = /molotov|water balloon/i.test(name);
  s.letGo();
  s.w.heroPose("throw");
  const prop = grenadeProp(name), bright = prop === "flashbang", fuse = bright ? "#ecffff" : "#ffb02e";
  const node = model(prop, bright || s.r.el === "fire" ? "none" : s.r.el), spark = glow(bright ? "glare" : "comet", fuse, bright ? 0.3 : 0.16);
  spark.position.y = 0.26;
  node.add(spark);
  node.scale.setScalar(1.35);
  node.visible = false;
  s.root.add(node);
  const from = new Vector3();
  s.at(0.08, () => {
    from.copy(s.hand());
    node.visible = true;
    s.w.sound.whoosh();
    s.w.sound.tink();
  });
  for (const at of [0.5, 0.7]) s.at(at, () => !bottle && (s.w.sound.land(), s.dust(node.position.clone(), 2, 3, 0.35)));
  s.at(bottle ? 0.55 : HIT, () => {
    node.visible = false;
    const at = s.foot().setY(0.8);
    if (bright) {
      const { mesh, u, material } = s.draw("glare", card(), fuse, 11);
      material.depthTest = false;
      mesh.position.copy(at);
      s.every.push(() => {
        const k = clamp01((s.t - HIT) / 0.34);
        mesh.visible = k < 1;
        mesh.quaternion.copy(s.w.camera.quaternion);
        mesh.scale.setScalar((2.8 + s.big) * (0.7 + 0.3 * out3(k * 5)));
        u.uK!.value = k;
      });
      s.w.flash(0.46);
      s.w.sound.blast(0.85);
      s.w.cam.shake(0.4);
      s.w.cam.kick(3);
      s.w.particles.ring(s.foot(), 4.1 + s.big, fuse, 0.32);
      s.sparks(at, 26, undefined, [fuse, "#b9eaff"]);
      return;
    }
    s.explosion(at, 2.4 + s.big * 2.2, s.r.el === "fire" ? "#ff7a1f" : s.tint);
  });
  s.at(HIT, () => s.hit(1, true));
  return () => {
    const goal = s.foot().setY(0.2), k = s.t - 0.08;
    if (k > 0 && node.visible) {
      const hop = (from0: number, to0: number, high: number) => {
        const p = clamp01((s.t - from0) / (to0 - from0));
        return { p, y: Math.sin(p * Math.PI) * high };
      };
      const first = hop(0.08, 0.5, 2.2), then = hop(0.5, 0.7, 0.55), end = hop(0.7, 0.82, 0.16);
      const way = s.ahead(), short = goal.clone().addScaledVector(way, -1.1);
      if (first.p < 1) node.position.lerpVectors(from, short, first.p).add(new Vector3(0, first.y, 0));
      else node.position.lerpVectors(short, goal, 0.75 * then.p + 0.25 * end.p).add(new Vector3(0, then.y * +(then.p < 1) + end.y, 0));
      node.rotation.set(s.t * 13 * +(s.t < 0.8), 1, s.t * 7 * +(s.t < 0.8));
      const pulse = clamp01((s.t - 0.7) / 0.25);
      node.scale.setScalar(1.35 * (1 + pulse * 0.35 * (0.6 + 0.4 * Math.sin(s.t * 70))));
      if (mine) node.rotation.set(0, 0, 0);
      if (bright) spark.scale.setScalar(0.3 + pulse * pulse * 0.76);
      s.w.particles.burst({ at: node.position.clone().add(new Vector3(0, 0.3, 0)), bit: "star", count: 1, color: bright ? fuse : "#ffd27a", speed: 3, size: 0.2, gravity: 4, life: 0.25 });
    }
    return s.t > HIT + 0.85;
  };
};

/** A jet comes over the roofs. What it drops walks across the ring. */
const airstrike: Play = (s) => {
  const PASS = 0.95, COUNT = 5, HIT = 1.25, beam = /orbital|ion|cannon/i.test(s.r.name);
  s.letGo();
  s.w.heroPose("command");
  s.w.sound.warn();
  const f = s.ahead(), side = s.side().multiplyScalar(rand(1) > 0 ? 1 : -1), way = f.clone().multiplyScalar(0.55).addScaledVector(side, 0.85).normalize();
  if (beam) {
    const ray = shaft(s.r.el === "fire" ? "#ff8a3a" : s.tint), thin = shaft("#ff2a1c");
    s.root.add(own(ray), own(thin));
    s.at(0.95, () => (s.w.sound.power("pillar"), s.w.flash(0.3)));
    s.at(HIT, () => (s.explosion(s.foot().setY(1), 2.8 + s.big * 2, s.r.el === "fire" ? "#ff8a3a" : s.tint), s.hit(1, true)));
    return () => {
      const on = clamp01((s.t - 0.95) / 0.12) * clamp01((1.6 - s.t) / 0.2), at = s.foot();
      for (const [m, w] of [[ray, 1.15 + s.big], [thin, 0.05]] as const) {
        m.position.copy(at).setY(26);
        m.lookAt(at);
        m.scale.set(w, w, 26);
        m.material.uniforms.uK!.value = m === ray ? on : +(s.t < 0.95);
        m.material.uniforms.uT!.value = s.t;
        m.material.uniforms.uLong!.value = 26;
      }
      if (on > 0) s.w.cam.shake(0.08);
      return s.t > 2;
    };
  }
  const plane = model("plane", "none"), start = s.foot().addScaledVector(way, -34).addScaledVector(f, 3.5).setY(3.9), end = s.foot().addScaledVector(way, 40).addScaledVector(f, 3.5).setY(5.6);
  plane.scale.setScalar(1.25);
  s.root.add(plane);
  s.w.sound.rocket(1.6);
  const bombs = Array.from({ length: COUNT }, (_, i) => {
    const node = model("bomb");
    node.visible = false;
    s.root.add(node);
    return { node, off: (i - (COUNT - 1)) * 1.9, hit: HIT - (COUNT - 1 - i) * 0.09, from: new Vector3(), done: false };
  });
  return () => {
    const k = clamp01(s.t / 1.9);
    plane.position.lerpVectors(start, end, k);
    plane.lookAt(end);
    plane.rotateZ(Math.sin(k * 3) * 0.35);
    plane.visible = k < 1;
    if (Math.random() < 0.6) s.w.particles.burst({ at: plane.position.clone().addScaledVector(way, -3), bit: "puff", count: 1, color: "#ffffff", speed: 0.5, size: 0.8, gravity: 0, grow: 1.8, life: 0.9 });
    for (const [i, b] of bombs.entries()) {
      if (b.done || s.t < b.hit - 0.42) continue;
      const to = s.foot().addScaledVector(way, b.off).setY(0.3);
      if (!b.node.visible) {
        b.node.visible = true;
        b.from.copy(plane.position);
      }
      const p = clamp01((s.t - b.hit + 0.42) / 0.42);
      b.node.position.lerpVectors(b.from, to, p).setY(b.from.y + (to.y - b.from.y) * p * p);
      b.node.lookAt(to.clone().addScaledVector(way, 2 * (1 - p)));
      if (p < 1) continue;
      b.done = true;
      b.node.visible = false;
      const last = i === COUNT - 1;
      if (last) {
        s.w.impact(0.07, true);
        s.explosion(to.setY(1), 2.7 + s.big * 2.2);
        s.hit(1, true);
      } else {
        s.w.sound.blast(0.5);
        s.w.particles.explode(to.setY(0.9), 1.7, "#ff8a2a", 0.8);
        s.scorch(to, 1.2, "#ff8a2a");
        s.rubble(to, 4, 9);
        s.w.cam.shake(0.25);
      }
    }
    return s.t > PASS + 1.2;
  };
};

const arrow: Play = (s) => {
  const HIT = 0.34, COUNT = /triple|volley|barrage|rain|arrows|storm/i.test(s.r.name) ? 3 : 1;
  s.w.heroPose("draw");
  const from = s.hand("L");
  s.w.sound.blade();
  s.w.sound.whoosh(1.2);
  const live = Array.from({ length: COUNT }, (_, i) => {
    const node = model("arrow", s.r.el), trail = s.r.el === "none" ? glow("glare", "#fff5b3", 0.23) : glow("comet", s.tint, 0.34);
    trail.position.z = 0.4;
    node.add(trail);
    s.root.add(node);
    return { node, off: i - (COUNT - 1) / 2, line: tracer(s, s.tint) };
  });
  s.at(HIT, () => {
    const at = s.skin();
    s.w.sound.smack(0.8);
    s.w.particles.impact(at, 1.5, s.tint);
    s.sparks(at, 10, s.ahead());
    if (/explo/i.test(s.r.name)) s.explosion(at, 2);
    else if (s.r.el === "fire") s.w.particles.explode(at, 1.2, s.tint, 0.6);
    s.w.cam.shake(0.3);
    s.hit(1, true, at);
  });
  return () => {
    const k = clamp01(s.t / HIT);
    for (const x of live) {
      const to = s.skin().addScaledVector(s.side(), x.off * 0.4);
      x.node.visible = k < 1;
      x.node.position.lerpVectors(from, to, k).addScaledVector(Y, Math.sin(k * Math.PI) * 0.68).addScaledVector(s.side(), Math.sin(k * Math.PI) * x.off * 1.4);
      // Follow the tangent of the arc so the feathers trail the point.
      const slope = Math.cos(k * Math.PI) * Math.PI;
      x.node.lookAt(x.node.position.clone().add(to).sub(from).addScaledVector(Y, slope * 0.68).addScaledVector(s.side(), slope * x.off * 1.4));
      x.line.visible = k < 1 && k > 0.1;
      x.line.position.copy(x.node.position);
      x.line.quaternion.copy(x.node.quaternion);
      const length = Math.min(1.8, from.distanceTo(x.node.position) * 0.7);
      x.line.translateZ(-0.72 - length * 0.5);
      x.line.scale.set(0.09, 0.09, length);
      if (k < 1 && s.r.el !== "none") s.w.particles.element(s.r.el, x.node.position, 1, 0.45);
    }
    return s.t > 0.8;
  };
};

const spear: Play = (s) => {
  const HIT = 0.42;
  s.letGo();
  s.w.heroPose("throw");
  const node = new Group(), shape = model("spear", s.r.el), wave = s.draw("spray", cone(), s.tint, 5);
  shape.rotation.x = Math.PI / 2;
  node.add(shape);
  s.root.add(own(node));
  const from = s.hand();
  s.w.sound.whoosh(1.3);
  s.w.sound.blade();
  s.at(HIT, () => {
    const at = s.skin();
    s.w.sound.smack(1.2);
    s.w.particles.impact(at, 2, s.tint);
    s.w.particles.ring(at, 3.4, s.tint, 0.35, s.w.camera.quaternion);
    s.sparks(at, 16, s.ahead());
    if (s.r.el === "electric") s.w.sound.power("lightning");
    s.w.cam.shake(0.45);
    s.w.cam.kick(4);
    s.hit(1, true, at);
  });
  return () => {
    const k = clamp01((s.t - 0.06) / (HIT - 0.06)), to = s.skin(), stuck = clamp01((s.t - HIT) / 0.5);
    node.visible = stuck < 1;
    // A shallow arc shows the shaft from behind the thrower. The tip arrives first.
    const arc = Math.sin(k * Math.PI), f = s.ahead();
    node.position.lerpVectors(from, to, k * k * 0.5 + k * 0.5).addScaledVector(Y, arc * 0.82).addScaledVector(s.side(), arc * 0.48).addScaledVector(f, -k * 0.95);
    node.lookAt(to.clone().addScaledVector(f, 0.6));
    node.rotateZ(s.t * 20 * +(k < 1));
    if (k >= 1) node.position.y += Math.sin(stuck * 60) * 0.03 * (1 - stuck);
    wave.mesh.visible = k > 0.08 && k < 1;
    wave.mesh.position.copy(node.position).addScaledVector(s.ahead(), 1.15);
    wave.mesh.lookAt(from);
    const width = s.r.el === "none" ? 0.14 : 0.4;
    wave.mesh.scale.set(width, width, 2.6 * out3(k * 2));
    wave.u.uK!.value = 1;
    wave.u.uT!.value = s.t;
    if (k < 1 && s.r.el !== "none") s.w.particles.element(s.r.el, node.position, 1, 0.5);
    return s.t > HIT + 0.55;
  };
};

/** One straight line of light, from a gun or from the eyes, that burns its way over the floor first. */
const laser: Play = (s) => {
  const eyes = /eye|vision/i.test(s.r.name), TIME = 0.95, TICKS = 6;
  const color = s.r.el === "light" ? (/solar|light|holy|sun/i.test(s.r.name) ? s.tint : "#ff2f2a") : s.tint;
  if (eyes) s.letGo();
  s.w.heroPose(eyes ? "roar" : "hip");
  s.w.sound.power("charge");
  s.w.sound.beam("light");
  const rays = Array.from({ length: eyes ? 2 : 1 }, () => {
    const ray = shaft(color);
    s.root.add(own(ray));
    return ray;
  });
  const star = s.draw("impact", card(), color, 9), burn = s.draw("orb", card(), color, 8);
  const from = new Vector3(), to = new Vector3();
  for (let i = 0; i < TICKS; i++) s.at(0.2 + i * 0.125, () => {
    s.sparks(to, 5, s.ahead().negate());
    s.w.particles.element(s.r.el, to, 1, 0.6);
    s.hit(1 / TICKS, i === TICKS - 1, to.clone());
    if (i === TICKS - 1) s.w.particles.explode(to, 1.3 + s.big, color, 0.6);
  });
  return () => {
    const k = Math.min(1, s.t * 10) * clamp01((TIME - s.t) / 0.12);
    // The line comes up from the floor and settles on the body.
    const rise = out3(s.t / 0.2);
    to.copy(s.skin(-(1 - rise) * 1.1)).addScaledVector(s.ahead(), -(1 - rise) * 2.4).addScaledVector(s.side(), Math.sin(s.t * 9) * 0.12);
    if (eyes) from.copy(s.mouth()).add(new Vector3(0, 0.2, 0));
    else from.copy(muzzle(s, 0.86));
    for (const [i, ray] of rays.entries()) {
      const eye = from.clone().addScaledVector(s.side(), eyes ? (i ? 0.1 : -0.1) : 0), width = (eyes ? 0.16 : 0.24) * (0.85 + Math.random() * 0.3);
      ray.position.copy(eye);
      ray.lookAt(to);
      ray.scale.set(width, width, eye.distanceTo(to));
      ray.visible = k > 0;
      ray.material.uniforms.uK!.value = k;
      ray.material.uniforms.uT!.value = s.t;
      ray.material.uniforms.uLong!.value = 14;
    }
    for (const [x, size, at] of [[star, 0.75, to], [burn, eyes ? 0.2 : 0.36, from]] as const) {
      x.mesh.visible = k > 0;
      x.mesh.position.copy(at);
      x.mesh.quaternion.copy(s.w.camera.quaternion);
      x.mesh.scale.setScalar(size * (0.85 + Math.random() * 0.35));
      x.u.uT!.value = s.t;
      x.u.uK!.value = 0.15;
    }
    if (rise < 1) s.w.particles.burst({ at: to.clone().setY(0.1), bit: "flame", count: 1, color, speed: 2, toward: Y, size: 0.4, gravity: -2, life: 0.4 });
    s.w.cam.shake(0.04);
    return s.t > TIME + 0.15;
  };
};

export const ARMS = { bullets, snipe, rocket, missiles, grenade, airstrike, arrow, spear, laser };
