import { BoxGeometry, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from "three";
import { ELEMENT_BIT } from "../../fx/particles";
import { afterimage } from "../../fx/shade";
import { G, Sculpt } from "../../gfx/sculpt";
import { FINISH } from "../parts";
import { matter } from "../../gfx/matter";
import { model, own } from "./props";
import { card, clamp01, EARTH, flat, out3, rand, upright, Y, type MoveStage } from "./stage";

/** One frame of a move. True when it is over. */
export type Step = (dt: number) => boolean;
export type Play = (s: MoveStage) => Step;

/** Speed that can be seen: pictures of the body left behind, thin lines of torn air beside it. */
function wake(s: MoveStage, until: number, size = 1): void {
  for (let i = 0; i < 3; i++) s.at(0.1 + (i / 3) * (until - 0.1), () => {
    const skin = afterimage(s.tint), node = s.w.double(skin), born = s.t;
    s.root.add(node);
    node.position.copy(s.me());
    s.every.push(() => {
      const k = clamp01((s.t - born) / 0.24);
      node.visible = k < 1;
      skin.uniforms.uK!.value = 0.75 * (1 - k);
    });
  });
  const lines = Array.from({ length: 7 }, () => {
    const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: "#ffffff", fog: false }));
    s.root.add(own(mesh));
    return { mesh, a: Math.random() * 6.28, r: 0.45 + Math.random() * 0.4, lag: 0.2 + Math.random() * 1.1, long: 0.7 + Math.random() * 1.1 };
  });
  s.every.push(() => {
    const k = clamp01((s.t - 0.08) / (until - 0.08)), f = s.ahead(), at = s.me().add(new Vector3(0, 1.1, 0)), thin = 0.022 * Math.sin(k * Math.PI);
    for (const l of lines) {
      l.mesh.visible = k > 0 && k < 1;
      l.mesh.position.copy(at).addScaledVector(f, -l.lag).addScaledVector(s.side(), Math.cos(l.a) * l.r * size).add(new Vector3(0, Math.sin(l.a) * l.r * 1.3 * size, 0));
      l.mesh.lookAt(l.mesh.position.clone().add(f));
      l.mesh.scale.set(thin, thin, l.long * Math.sin(k * Math.PI));
    }
  });
}

/** The blow itself: a star, a hoop that flies out behind, dust from the floor. */
function blow(s: MoveStage, size: number, up = false): void {
  const at = s.skin(0.15), f = s.ahead(), { particles, cam } = s.w;
  s.w.sound.smack(0.8 + size * 0.25);
  cam.shake(0.2 + size * 0.14);
  cam.kick(2 + size * 2);
  const { mesh, u } = s.draw("hoop", card(), s.tint, 8);
  const born = s.t, from = at.clone(), way = up ? Y.clone() : f;
  s.every.push(() => {
    const k = clamp01((s.t - born) / 0.32);
    mesh.visible = k < 1;
    mesh.position.copy(from).addScaledVector(way, k * 1.9 * size);
    mesh.lookAt(mesh.position.clone().add(way));
    mesh.scale.setScalar(size * (0.35 + out3(k) * 1.5));
    u.uK!.value = k;
    u.uT!.value = s.t;
  });
  s.sparks(at, Math.round(8 * size), up ? Y : f);
  s.dust(s.foot().setY(0.15), Math.round(3 + 3 * size), 5 * size, 0.5);
  if (s.r.el !== "none") particles.element(s.r.el, at, Math.round(6 * size), 1.1);
  if (s.r.el === "electric") bolts(s, 3);
  if (s.r.el === "fire") particles.explode(at, 1.1 * size, s.tint, 0.6);
}

/** Small lightning that jumps out of the target to the floor. */
export function bolts(s: MoveStage, count: number): void {
  const born = s.t;
  for (let i = 0; i < count; i++) {
    const { mesh, u } = s.draw("lightning", upright(), s.tint, 8), foot = s.foot(), turn = (i / count) * 6.28 + Math.random();
    foot.add(new Vector3(Math.sin(turn) * 0.9, 0, Math.cos(turn) * 0.9));
    s.every.push(() => {
      const k = clamp01((s.t - born - i * 0.05) / 0.3);
      mesh.visible = k > 0 && k < 1;
      mesh.position.copy(foot);
      mesh.quaternion.copy(s.w.camera.quaternion);
      mesh.scale.set(0.7, 3.4, 1);
      mesh.rotateZ(rand(0.02) + (i - count / 2) * 0.25);
      u.uK!.value = k;
      u.uT!.value = s.t + i;
    });
  }
}

/** One small piece of the element, left behind in the air. */
export function lick(s: MoveStage, at: Vector3, size: number, count = 1): void {
  const { bit, color, gravity } = ELEMENT_BIT[s.r.el];
  s.w.particles.burst({ at, bit, color, count, speed: 1.6, size, gravity: gravity * 0.3, drag: 2, grow: bit === "flame" || bit === "puff" ? 1.1 : 0, life: 0.32 });
}

/** The trail of a hand or a foot: a crescent in front of the target, facing the lens. */
function arc(s: MoveStage, at: number, tilt: number, size: number, y = 0, kind: "slash" | "cut" = "slash"): void {
  const { mesh, u } = s.draw(kind, card(), s.tint, 9);
  // A person is a smaller canvas than a giant.
  size *= 0.5 + 0.5 * s.big;
  mesh.visible = false;
  s.every.push(() => {
    const k = (s.t - at) / 0.34;
    mesh.visible = k > 0 && k < 1;
    if (!mesh.visible) return;
    mesh.position.copy(s.skin(y));
    mesh.quaternion.copy(s.w.camera.quaternion);
    mesh.rotateZ(tilt);
    mesh.scale.set(size, size * (kind === "cut" ? 0.16 : 1), 1);
    u.uK!.value = k;
    u.uT!.value = s.t;
  });
}

/** Fire or frost that streams off a hand on its way. */
function streak(s: MoveStage, joint: string, until: number, size: number): void {
  if (s.r.el === "none") return;
  const { mesh, u } = s.draw("comet", card(), s.tint, 7);
  s.every.push(() => {
    mesh.visible = s.t < until;
    s.w.joint(joint).getWorldPosition(mesh.position);
    mesh.quaternion.copy(s.w.camera.quaternion);
    mesh.scale.setScalar(size);
    u.uMode!.value = 0;
    u.uT!.value = s.t;
    if (mesh.visible && Math.random() < 0.7) lick(s, mesh.position, 0.24);
  });
}

/** Every blow with the body: get ready, fly in, hit at `hit`, stand there for a moment, hop back. */
function strike(s: MoveStage, o: { pose: "punch" | "uppercut" | "kick" | "tackle" | "cut"; hit: number; stay: number; arc?: number; joint?: string; land: () => void }): Step {
  s.letGo();
  s.w.heroPose(o.pose);
  s.w.sound.whoosh(1.1);
  s.dust(s.me().setY(0.12), 5, 5, 0.5);
  wake(s, o.hit - 0.02, o.pose === "tackle" ? 1.35 : 0.9);
  if (o.joint) streak(s, o.joint, o.hit + 0.12, 0.62);
  s.at(o.hit, o.land);
  return () => {
    if (s.t < o.hit + o.stay) {
      s.dash(o.hit, o.arc);
      return false;
    }
    return s.home(o.hit + o.stay);
  };
}

const punch: Play = (s) => strike(s, {
  pose: "punch", hit: 0.33, stay: 0.2, arc: 0.12, joint: "handR",
  land() {
    blow(s, 1.15);
    s.hit(1, true);
  },
});

const uppercut: Play = (s) => {
  arc(s, 0.31, Math.PI / 2 - 0.25, 1.9, 0.5);
  const step = strike(s, {
    pose: "uppercut", hit: 0.37, stay: 0.26, arc: 0.05, joint: "handR",
    land() {
      blow(s, 1.25, true);
      s.hit(1, true, s.skin(0.5));
    },
  });
  return (dt) => {
    const done = step(dt);
    // The fist takes the body with it.
    if (s.t > 0.3 && s.t < 0.63) s.w.heroOffset.y = Math.sin(clamp01((s.t - 0.3) / 0.33) * Math.PI * 0.62) * 1.15;
    return done;
  };
};

const kick: Play = (s) => {
  arc(s, 0.3, -0.35, 2, 0.1);
  return strike(s, {
    pose: "kick", hit: 0.36, stay: 0.2, arc: 0.85, joint: "footR",
    land() {
      blow(s, 1.35);
      s.hit(1, true);
    },
  });
};

const tackle: Play = (s) => strike(s, {
  pose: "tackle", hit: 0.38, stay: 0.2, arc: 0, joint: "body",
  land() {
    blow(s, 1.6);
    s.w.particles.ring(s.foot().setY(0.07), 3.4, s.tint, 0.4);
    s.rubble(s.foot().setY(0.2), 5, 7);
    s.hit(1, true);
  },
});

const flurry: Play = (s) => {
  s.letGo();
  s.w.heroPose("flurry");
  s.w.sound.whoosh(1.1);
  wake(s, 0.24, 0.9);
  const COUNT = 9, LAST = 1.05;
  // Every punch leaves a fist in the air: the eye sees dozens.
  const glove = new Sculpt();
  glove.add(G.box(0.3), { ...FINISH.flesh, color: "#fff2dc", glow: 0.25, scale: [0.3, 0.3, 0.32] });
  for (const x of [-0.1, 0, 0.1]) glove.add(G.box(0.3), { ...FINISH.flesh, color: "#fff2dc", glow: 0.25, at: [x, 0.02, 0.15], scale: [0.09, 0.2, 0.12] });
  glove.add(G.rod(0.5, 0.2), { ...FINISH.cloth, color: s.tint, glow: 0.6, at: [0, 0, -0.42], rot: [90, 0, 0], scale: [0.26, 0.6, 0.26] });
  const first = own(glove.build(matter({ aura: 0.6, auraColor: s.tint }), false));
  const fists = Array.from({ length: 14 }, (_, i) => {
    const node = i ? first.clone() : first;
    node.visible = false;
    s.root.add(node);
    return { node, at: 0.26 + i * 0.054, x: rand(1.1), y: rand(0.9) + 0.2 };
  });
  for (let i = 0; i < COUNT; i++) {
    s.at(0.3 + i * 0.07, () => {
      const at = s.skin(rand(0.9)).addScaledVector(s.side(), rand(0.7));
      s.w.sound.smack(0.5);
      s.w.particles.impact(at, 0.75, s.tint);
      s.sparks(at, 2, s.ahead());
      s.w.cam.shake(0.08);
      s.hit(0.06, false, at);
    });
  }
  s.at(LAST, () => {
    blow(s, 1.7);
    s.hit(1 - COUNT * 0.06, true);
  });
  return () => {
    const f = s.ahead(), side = s.side();
    for (const x of fists) {
      const k = (s.t - x.at) / 0.13;
      x.node.visible = k > 0 && k < 1;
      x.node.position.copy(s.me()).addScaledVector(f, 0.55 + k * 1.05).addScaledVector(side, x.x * (0.5 + k * 0.5)).add(new Vector3(0, 1.25 + x.y, 0));
      x.node.lookAt(x.node.position.clone().add(f));
      x.node.scale.setScalar(0.85 + s.big * 1.2);
    }
    if (s.t < LAST + 0.22) {
      s.dash(0.26, 0.1);
      return false;
    }
    return s.home(LAST + 0.22);
  };
};

const slam: Play = (s) => {
  const HIT = 0.6;
  const hammer = s.weapon.carry !== undefined && s.weapon.root.children.length > 0;
  if (!hammer) s.letGo();
  s.w.heroPose("slam");
  s.w.sound.whoosh(1.2);
  s.dust(s.me().setY(0.12), 6, 6, 0.6);
  s.at(0.42, () => s.w.sound.whoosh(1.4));
  s.at(HIT, () => {
    s.w.sound.blast(0.7);
    blow(s, 1.7);
    crater(s, s.foot(), 1.9 + s.big * 1.6);
    s.hit(1, true, s.skin(-0.3));
  });
  return () => {
    if (s.t < HIT + 0.26) {
      const k = clamp01((s.t - 0.06) / (HIT - 0.06));
      s.dash(HIT, 0, 0.04);
      // Up fast, a breath at the top, down like a stone.
      s.w.heroOffset.y = k < 1 ? 3.1 * (k < 0.55 ? out3(k / 0.55) : 1 - Math.pow((k - 0.55) / 0.45, 2.6)) : 0;
      return false;
    }
    s.weapon.carry = undefined;
    s.weapon.root.scale.multiplyScalar(0.84);
    return s.home(HIT + 0.26);
  };
};

/** The floor gives way: cracks, stones that jump, a wall of dust. */
export function crater(s: MoveStage, at: Vector3, size: number): void {
  const { mesh, u, material } = s.draw("crack", flat(), s.tint, 1), born = s.t;
  material.depthTest = true;
  mesh.position.set(at.x, 0.06, at.z);
  mesh.rotation.y = Math.random() * 6;
  mesh.scale.setScalar(size * 1.25);
  s.every.push(() => {
    u.uK!.value = clamp01((s.t - born) / 0.12);
    u.uOut!.value = 1;
  });
  s.scorch(at, size * 0.62);
  s.w.cam.shake(0.45);
  s.w.particles.ring(at.clone().setY(0.07), size * 2.4, s.tint, 0.45);
  s.rubble(at.clone().setY(0.2), 14, 11, 0.42);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    s.w.particles.burst({ at: at.clone().add(new Vector3(Math.sin(a) * size * 0.5, 0.2, Math.cos(a) * size * 0.5)), bit: "puff", count: 1, color: EARTH, speed: 7, toward: new Vector3(Math.sin(a), 0.1, Math.cos(a)), spread: 0.2, size: 0.75, gravity: 0, drag: 3, grow: 1.6, life: 0.7 });
  }
}

const spin: Play = (s) => {
  s.letGo();
  s.w.heroPose("spin");
  // Blades of torn air around the body, at the height of the feet, the hips and the head.
  const blades = [0.35, 0.95, 1.5].map((y, i) => ({ ...s.draw("crescent", flat(), s.r.el === "none" ? "#d8f2ff" : s.tint, 6), y, wide: [1.15, 1.5, 1.05][i]!, turn: i * 2.1 }));
  for (const [i, at] of [0.4, 0.58, 0.78].entries()) {
    s.at(at - 0.08, () => s.w.sound.whoosh(1.2));
    s.at(at, () => {
      blow(s, i === 2 ? 1.4 : 0.8);
      arc(s, s.t - 0.03, i * 1.1, 1.7);
      s.hit(i === 2 ? 0.44 : 0.28, i === 2);
    });
  }
  return () => {
    const k = s.t / 0.94;
    for (const { mesh, u, y, wide, turn } of blades) {
      mesh.visible = k > 0.08 && k < 1;
      mesh.position.copy(s.me()).setY(s.me().y + y);
      mesh.scale.setScalar(wide * (0.6 + 0.4 * clamp01(k * 4)));
      mesh.rotation.set(Math.sin(s.t * 9 + turn) * 0.16, turn - s.t * 21, 0);
      u.uK!.value = 1;
      u.uT!.value = s.t + turn;
      u.uOut!.value = clamp01((1 - k) * 6);
    }
    if (Math.random() < 0.25) s.dust(s.me().setY(0.1), 1, 6, 0.4);
    if (s.t < 0.94) {
      s.dash(0.36, 0.25);
      return false;
    }
    return s.home(0.94);
  };
};

const cut: Play = (s) => {
  s.w.heroPose("cut");
  s.w.sound.blade();
  s.dust(s.me().setY(0.12), 4, 5, 0.45);
  wake(s, 0.28, 0.7);
  streak(s, "handR", 0.7, 0.5);
  const heavy = /axe|scythe|great|cleave/i.test(s.r.name), quick = /quick|iaido|flash|combo/i.test(s.r.name);
  const cuts = quick ? [0.33, 0.42, 0.51, 0.6] : [0.33, 0.56];
  cuts.forEach((at, i) => {
    const last = i === cuts.length - 1, tilt = [-0.75, 0.7, -0.2, 1.5][i]!;
    arc(s, at - 0.05, tilt + (i % 2 ? Math.PI : 0), heavy ? 2.6 : 2.2);
    s.at(at - 0.05, () => s.w.sound.power("slash"));
    s.at(at, () => {
      const c = s.skin(0.1);
      s.w.particles.impact(c, last ? 1.6 : 1.1, s.tint);
      s.sparks(c, last ? 14 : 8, s.side().multiplyScalar(i % 2 ? -1 : 1));
      s.w.cam.shake(last ? 0.35 : 0.22);
      s.w.cam.kick(last ? 3 : 1.5);
      if (s.r.el === "electric") bolts(s, 2);
      arc(s, s.t, tilt, 3, 0.1, "cut");
      s.hit(last ? 1 - 0.36 * (quick ? 0.7 : 1) * (cuts.length - 1) : 0.36 * (quick ? 0.7 : 1), last, c);
    });
  });
  return () => {
    if (s.t < 0.78) {
      s.dash(0.3, 0.12);
      return false;
    }
    return s.home(0.78);
  };
};

const claw: Play = (s) => {
  s.letGo();
  s.w.heroPose("cut");
  s.w.sound.roar(0.35);
  wake(s, 0.28, 0.8);
  for (const [i, at] of [0.33, 0.56].entries()) {
    for (const off of [-0.42, -0.14, 0.14, 0.42]) arc(s, at - 0.04 + Math.abs(off) * 0.05, (i ? 0.75 : -0.75) + (i ? Math.PI : 0), 1.9, off, "slash");
    s.at(at - 0.04, () => s.w.sound.power("slash"));
    s.at(at, () => {
      s.w.particles.impact(s.skin(), 1.3, s.tint);
      s.sparks(s.skin(), 12);
      s.w.cam.shake(0.3);
      s.hit(0.5, i === 1);
    });
  }
  return () => {
    if (s.t < 0.76) {
      s.dash(0.3, 0.3);
      return false;
    }
    return s.home(0.76);
  };
};

/** A blade of air that leaves the sword and flies. */
const airslash: Play = (s) => {
  const GO = 0.1, HIT = 0.46;
  s.w.heroPose("sweep");
  s.w.sound.power("slash");
  s.w.sound.blade();
  const from = s.me().add(new Vector3(0, 1.15, 0)).addScaledVector(s.ahead(), 0.9);
  const { mesh, u, material } = s.draw("crescent", card(), s.tint, 8);
  material.depthTest = false;
  s.at(HIT, () => {
    const at = s.skin();
    s.w.sound.power("slash");
    s.w.particles.impact(at, 2, s.tint);
    s.w.particles.ring(at, 4, s.tint, 0.35, s.w.camera.quaternion);
    s.sparks(at, 16, s.ahead());
    arc(s, s.t, 0.4, 3.2, 0, "cut");
    s.w.cam.shake(0.4);
    s.hit(1, true, at);
  });
  return () => {
    const k = clamp01((s.t - GO) / (HIT - GO)), f = s.ahead();
    mesh.visible = s.t > GO * 0.5 && s.t < HIT + 0.12;
    mesh.position.lerpVectors(from, s.mark().addScaledVector(f, -0.4), k);
    // Lies in the direction of flight, tipped up and rolled, so it reads from behind and from the side.
    const up = Y.clone().multiplyScalar(0.78).addScaledVector(f, 0.62).applyAxisAngle(f, 0.45);
    mesh.up.copy(up);
    mesh.lookAt(mesh.position.clone().add(f.clone().multiplyScalar(-0.78).addScaledVector(Y, 0.62)));
    mesh.scale.setScalar((1 + s.big) * (0.7 + 0.8 * out3(k * 3)));
    u.uT!.value = s.t;
    u.uOut!.value = clamp01((HIT + 0.12 - s.t) / 0.12);
    if (k > 0 && k < 1) {
      s.dust(mesh.position.clone().setY(0.1), 1, 4, 0.4);
      s.w.particles.element(s.r.el === "none" ? "wind" : s.r.el, mesh.position, 1, 0.45);
    }
    return s.t > 1;
  };
};

/** Six blades from the hand, one after the other, each with a hair-thin trail. */
const knives: Play = (s) => {
  const star = !/knife|knives|dagger|needle|senbon|dart|axe/i.test(s.r.name), COUNT = Math.max(4, Math.min(9, s.r.n));
  s.letGo();
  s.w.heroPose("throw");
  const proto = model(star ? "shuriken" : /axe/i.test(s.r.name) ? "axe" : "dagger", s.r.el);
  const trail = own(new Mesh(new SphereGeometry(0.5, 10, 6), new MeshBasicMaterial({ color: s.tint, fog: false })));
  const live = Array.from({ length: COUNT }, (_, i) => {
    const node = i ? proto.clone() : proto, line = i ? trail.clone() : trail;
    s.root.add(node, line);
    node.visible = line.visible = false;
    return { node, line, at: 0.06 + i * 0.075, from: new Vector3(), to: new Vector3(), flying: false, done: false };
  });
  let landed = 0;
  return () => {
    live.forEach((x, i) => {
      if (s.t < x.at || x.done) return;
      if (!x.flying) {
        x.flying = true;
        x.from.copy(s.hand());
        x.to.copy(s.skin(rand(0.9))).addScaledVector(s.side(), rand(0.7) * (0.6 + s.big));
        s.w.sound.blade();
        if (i % 3 === 0) s.w.heroPose("throw");
      }
      const k = clamp01((s.t - x.at) / 0.24), way = x.to.clone().sub(x.from);
      x.node.visible = x.line.visible = true;
      const fan = Math.sin(k * Math.PI);
      x.node.position.copy(x.from).addScaledVector(way, k).addScaledVector(s.side(), fan * (i % 2 ? 1.1 : -1.1)).addScaledVector(Y, fan * (i % 3) * 0.28);
      x.node.lookAt(x.to);
      if (star) x.node.rotateZ(0.5).rotateY(s.t * 34);
      else x.node.rotateX(Math.PI / 2 + s.t * (/axe/i.test(s.r.name) ? 22 : 0));
      x.node.scale.setScalar(1.75 + fan * 0.48);
      x.line.position.copy(x.node.position);
      // Leave the trail on the path the blade just took.
      const tail = Math.max(0, k - 0.31), bend = Math.sin(tail * Math.PI);
      const behind = x.from.clone().addScaledVector(way, tail).addScaledVector(s.side(), bend * (i % 2 ? 1.1 : -1.1)).addScaledVector(Y, bend * (i % 3) * 0.28);
      x.line.lookAt(behind);
      x.line.position.lerp(behind, 0.5);
      x.line.scale.set(0.095, 0.095, behind.distanceTo(x.node.position));
      if (k < 1) return;
      x.done = true;
      x.node.visible = x.line.visible = false;
      landed++;
      s.w.sound.tink();
      s.w.particles.impact(x.to, 0.8, s.tint);
      s.sparks(x.to, 5, s.ahead().negate());
      s.hit(1 / COUNT, landed === COUNT, x.to);
    });
    return landed === COUNT && s.t > live[COUNT - 1]!.at + 0.6;
  };
};

export const BODY = { punch, uppercut, kick, flurry, slam, spin, tackle, cut, claw, airslash, knives };
