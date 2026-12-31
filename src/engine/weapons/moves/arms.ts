import { CylinderGeometry, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { shaft } from "../../fx/shaft";
import { P } from "../../gfx/palette";
import { G } from "../../gfx/sculpt";
import { airstrike, missiles } from "./air-support";
import type { Play } from "./body";
import { strands } from "./heavy-kit";
import { arrow, grenade, spear } from "./projectiles";
import { glow, model, own, type PropName } from "./props";
import { splitHits } from "./split-hits";
import { card, clamp01, out3, rand, Y, type MoveStage } from "./stage";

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
    mesh.visible = true;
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
  const total = count * pellets, live = Array.from({ length: total }, () => ({ from: new Vector3(), to: new Vector3(), start: 0, time: 0, done: false }));
  const impact = splitHits(s, total);
  const rounds = strands(s, (g) => {
    g.add(G.rod(0.5, 0.035, 6), { color: s.r.el === "none" ? "#ff981a" : tint, glow: 0.88, rot: [90, 0, 0] });
    g.add(G.ball(8), { color: "#fff9cf", glow: 1, at: [0, 0, 0.44], scale: [1.14, 1.14, 0.13] });
  }, total, {}, false);
  const from = new Vector3(), side = new Vector3(), front = new Vector3(), head = new Vector3(), tail = new Vector3();
  const { root, tip, carry } = s.weapon;
  let fired = 0, landed = 0, kick = 0;
  s.w.heroPose(kind === "pistol" ? "aim" : "hip");
  if (carry) s.weapon.carry = (rig, toward) => {
    carry(rig, toward);
    root.translateZ(-kick * 0.1 * power);
    root.rotateX(-kick * 0.1 * power);
  };
  return (dt) => {
    kick *= Math.exp(-dt * 19);
    while (fired < count && s.t >= 0.05 + fired * gap) {
      s.w.facing(front).negate();
      side.set(-front.z, 0, front.x);
      if (tip) root.localToWorld(from.copy(tip));
      else from.copy(muzzle(s, long));
      fire(from);
      s.w.sound.shot(power);
      s.w.cam.shake(0.07 + power * 0.09);
      s.w.particles.burst({ at: tail.copy(from).addScaledVector(front, -long * 0.7), bit: "shard", count: pellets > 1 ? 2 : 1, color: "#ffc42e", speed: 4, toward: head.copy(side).add(Y), spread: 0.3, size: 0.13, gravity: 18, life: 0.6 });
      kick = 1;
      for (let i = 0; i < pellets; i++) {
        const x = live[fired * pellets + i]!, spread = pellets > 1 ? 1.1 : 0.55;
        x.from.copy(from);
        s.w.bossAim(x.to).addScaledVector(front, -0.25 - s.big * 0.45).addScaledVector(side, rand(spread) * (0.7 + s.big));
        x.to.y += rand(spread * 1.3);
        x.start = s.t;
        x.time = Math.max(0.075, from.distanceTo(x.to) / 62);
      }
      fired++;
    }
    rounds.mesh.count = 0;
    for (let i = 0; i < fired * pellets; i++) {
      const x = live[i]!;
      if (x.done) continue;
      const k = (s.t - x.start) / x.time;
      if (k < 1) {
        head.lerpVectors(x.from, x.to, k);
        tail.lerpVectors(x.from, x.to, Math.max(0, k - Math.min(0.55, 2.6 / x.from.distanceTo(x.to))));
        rounds.set(rounds.mesh.count++, tail, head, pellets > 1 ? 0.075 : 0.14);
        continue;
      }
      x.done = true;
      landed++;
      s.sparks(x.to, 3, s.w.facing(front), ["#ffd27a", "#ffffff"]);
      impact(x.to);
    }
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
  const impact = splitHits(s, TICKS);
  for (let i = 0; i < TICKS; i++) s.at(0.2 + i * 0.125, () => {
    s.sparks(to, 5, s.ahead().negate());
    s.w.particles.element(s.r.el, to, 1, 0.6);
    impact(to);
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
