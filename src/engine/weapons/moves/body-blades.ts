import { Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from "three";
import { G } from "../../gfx/sculpt";
import type { Play } from "./body";
import { arc, bolts, rush, streak, wake } from "./body-fx";
import { ease, piece } from "./gear-kit";
import { box, shineOf } from "./heavy-kit";
import { model, own } from "./props";
import { splitHits } from "./split-hits";
import { card, clamp01, out3, rand, Y } from "./stage";

export const cut: Play = (s) => {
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

export const claw: Play = (s) => {
  s.letGo();
  s.w.heroPose("cut");
  s.w.sound.roar(0.35);
  wake(s, 0.28, 0.8);
  const talons = piece(s, (g) => {
    box(g, "#272039", [0, 0, 0], [0.5, 0.28, 0.32]);
    for (const i of [-1, 0, 1]) {
      g.add(G.cone(6), { color: s.r.el === "none" ? "#fff4cc" : s.tint, metal: 0.6, gloss: 1, at: [i * 0.22, 0.09, 0.45], rot: [82, i * 9, 0], scale: [0.16, i ? 0.85 : 1.1, 0.16] });
    }
  }, shineOf(s));
  const elbow = new Vector3(), approach = rush(s, 0.3, 0.3);
  s.weapon.carry = () => {
    s.w.joint("handR").getWorldPosition(talons.position);
    s.w.joint("foreR").getWorldPosition(elbow);
    talons.lookAt(elbow.negate().addScaledVector(talons.position, 2));
    talons.scale.setScalar(1 - ease((s.t - 0.68) / 0.19));
  };
  for (const [i, at] of [0.33, 0.56].entries()) {
    for (const off of [-0.38, 0, 0.38]) arc(s, at - 0.04 + Math.abs(off) * 0.05, (i ? 0.75 : -0.75) + (i ? Math.PI : 0), 1.85, off, "cut", 0.21);
    s.at(at - 0.04, () => s.w.sound.power("slash"));
    s.at(at, () => {
      s.sparks(s.skin(), 12);
      s.w.cam.shake(0.3);
      s.hit(0.5, i === 1);
    });
  }
  return () => {
    if (s.t < 0.76) {
      approach();
      return false;
    }
    return s.home(0.76);
  };
};

/** A blade of air that leaves the sword and flies. */
export const airslash: Play = (s) => {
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
export const knives: Play = (s) => {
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
  const impact = splitHits(s, COUNT);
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
      impact(x.to);
    });
    return landed === COUNT && s.t > live[COUNT - 1]!.at + 0.6;
  };
};
