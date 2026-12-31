import { Group, Vector3 } from "three";
import { matter } from "../../gfx/matter";
import { P } from "../../gfx/palette";
import { G, Sculpt } from "../../gfx/sculpt";
import { bolts, crater, type Play } from "./body";
import { model, own } from "./props";
import { card, clamp01, EARTH, lane, out3, rand, Y, type MoveStage } from "./stage";

/** What an element does when it goes off. */
export function burst(s: MoveStage, at: Vector3, size: number): void {
  const { el } = s.r, { particles, cam, sound } = s.w;
  cam.shake(0.3 + size * 0.08);
  cam.kick(3);
  if (el === "fire" || el === "none") return s.explosion(at, size);
  particles.ring(at.clone().setY(0.07), size * 2, s.tint, 0.45);
  particles.ring(at, size * 1.5, s.tint, 0.35, s.w.camera.quaternion);
  s.sparks(at, 14);
  if (el === "ice") {
    sound.power("shatter");
    particles.impact(at, size * 1.3, s.tint);
    particles.burst({ at, bit: "shard", count: 22, color: ["#e8fbff", "#9fe6ff", "#5fc6f5"], speed: 12, size: 0.42, gravity: 20, life: 0.9 });
    particles.element("ice", at, 14, 1.2);
  } else if (el === "water") {
    sound.hit("slime", 1.3);
    sound.power("wave");
    particles.impact(at, size * 1.2, "#bfe8ff");
    particles.burst({ at, bit: "drop", count: 34, color: ["#5fc0ff", "#bfe8ff", "#2f9dff"], speed: 12, toward: Y, spread: 1, size: 0.4, gravity: 20, life: 0.9 });
    particles.burst({ at, bit: "puff", count: 4, color: "#a9e0ff", speed: 7, size: 0.5, gravity: 3, drag: 2, grow: 1.4, life: 0.5 });
  } else {
    sound.blast(size / 4);
    if (el === "electric") {
      sound.power("lightning");
      bolts(s, 4);
    }
    particles.explode(at, size, s.tint, 0.8);
    particles.element(el, at, 10, 1.3);
    s.scorch(at, size * 0.8);
  }
}

/** Crystal or stone out of the floor, a row that runs to the target and ends in a crown. */
function row(s: MoveStage, o: { hit: number; make: () => Group; color: string }) {
  const proto = own(o.make()), steps = 6, crown = 7, all = Array.from({ length: steps + crown }, (_, i) => {
    const node = i ? proto.clone() : proto, last = i >= steps, a = ((i - steps) / crown) * Math.PI * 2;
    node.visible = false;
    s.root.add(node);
    return { node, i, last, a, at: last ? o.hit - 0.04 + (i - steps) * 0.012 : 0.1 + (i / steps) * (o.hit - 0.12), x: rand(0.7), turn: Math.random() * 6, tall: last ? 1.5 + Math.random() * 0.8 + s.big * 2 : 0.75 + (i / steps) * 0.9 + Math.random() * 0.3, put: false };
  });
  const from = s.me().setY(0).addScaledVector(s.ahead(), 1);
  s.every.push(() => {
    const sink = clamp01((s.t - o.hit - 0.55) / 0.25);
    for (const x of all) {
      const k = clamp01((s.t - x.at) / 0.1);
      x.node.visible = k > 0 && sink < 1;
      if (k <= 0) continue;
      if (!x.put) {
        x.put = true;
        const foot = s.foot(), r = 0.75 + s.big * 1.4;
        if (x.last) {
          x.node.position.set(foot.x + Math.sin(x.a) * r, 0, foot.z + Math.cos(x.a) * r);
          // A low front row lets the fighter show between the tall points.
          const near = s.w.camera.position.clone().sub(foot).setY(0).normalize();
          x.tall *= 1 - 0.73 * clamp01((Math.sin(x.a) * near.x + Math.cos(x.a) * near.z) * 1.6);
        } else {
          x.node.position.lerpVectors(from, foot, x.i / steps).addScaledVector(s.side(), x.x);
          x.tall *= 0.69;
        }
        // Fan out so the tips frame the target.
        x.node.rotation.set(x.last ? Math.cos(x.a) * 0.31 : rand(0.4), x.turn, x.last ? -Math.sin(x.a) * 0.31 : rand(0.5), "ZXY");
        s.w.particles.burst({ at: x.node.position.clone().setY(0.2), bit: "shard", count: 3, color: [o.color, P.floorDark], speed: 7, toward: Y, size: 0.24, gravity: 20, life: 0.6 });
        s.dust(x.node.position.clone().setY(0.1), 1, 3, 0.45);
        s.w.cam.shake(0.05);
        if (!x.last) s.w.sound.piece(x.i);
      }
      const wide = x.last ? 0.62 + s.big * 0.5 : 0.5;
      x.node.scale.set(wide, x.tall * (k + Math.sin(k * Math.PI) * 0.3) * (1 - sink), wide);
    }
  });
}

export const ice: Play = (s) => {
  const HIT = 0.52;
  s.letGo();
  s.w.heroPose("ground");
  s.w.sound.power("spikes");
  row(s, {
    hit: HIT, color: "#c8f4ff",
    make() {
      const g = new Sculpt();
      g.add(G.rod(0.36, 0.5, 6), { color: "#8fdcff", metal: 0.4, gloss: 1, glow: 0.25, at: [0, 0.32, 0], scale: [1, 0.66, 1] });
      g.add(G.cone(6), { color: "#e4faff", metal: 0.3, gloss: 1, glow: 0.35, at: [0, 0.82, 0], scale: [0.73, 0.38, 0.73] });
      g.add(G.cone(5), { color: "#b5ecff", metal: 0.3, gloss: 1, glow: 0.3, at: [0.42, 0.24, 0.1], rot: [0, 30, -28], scale: [0.42, 0.62, 0.42] });
      return g.build(matter({ aura: 1, auraColor: "#a5ecff" }));
    },
  });
  s.at(HIT, () => {
    s.w.sound.power("freeze");
    s.w.particles.impact(s.skin(), 2.1, s.tint);
    s.w.particles.ring(s.foot().setY(0.07), 4.5, s.tint, 0.45);
    s.w.particles.element("ice", s.mark(), 8, 1.2);
    s.w.cam.shake(0.45);
    s.hit(1, true);
  });
  s.at(HIT + 0.55, () => {
    s.w.sound.power("shatter");
    s.w.particles.burst({ at: s.mark(), bit: "shard", count: 26, color: ["#e8fbff", "#9fe6ff"], speed: 10, size: 0.38, gravity: 20, life: 0.8 });
  });
  return () => {
    if (s.t < HIT + 0.5 && Math.random() < 0.2) s.w.particles.burst({ at: s.foot().add(new Vector3(rand(2), 0.2, rand(2))), bit: "puff", count: 1, color: "#e8fbff", speed: 1.5, size: 0.5, gravity: -0.5, drag: 2, grow: 1.6, life: 0.6 });
    return s.t > HIT + 0.85;
  };
};

export const quake: Play = (s) => {
  const HIT = 0.56, hot = s.r.el === "fire", tint = hot ? "#ff6a14" : "#ffb35a";
  s.letGo();
  s.w.heroPose("ground");
  const crack = s.draw("fissure", lane(), tint, 1), from = s.me().setY(0.055).addScaledVector(s.ahead(), 0.7), spikes = /spike|wall|stalagmite|slide/i.test(s.r.name);
  s.at(0.1, () => {
    s.w.sound.blast(0.9);
    s.w.cam.shake(0.4);
    s.dust(s.me().setY(0.12), 8, 8, 0.6);
    s.w.particles.ring(s.me().setY(0.07), 3, "#ffffff", 0.35);
  });
  row(s, {
    hit: HIT, color: "#a3988a",
    make() {
      const g = new Sculpt();
      g.add(G.rod(0.3, 0.5, 5), { color: "#8b8176", at: [0, 0.36, 0], scale: [1.05, 0.74, 0.9] });
      g.add(G.cone(5), { color: "#a89c8c", at: [0.02, 0.86, 0], scale: [0.64, 0.36, 0.55] });
      g.add(G.gem(0), { color: "#6f665c", at: [0.34, 0.16, 0.2], scale: 0.6 });
      return g.build(matter());
    },
  });
  s.at(HIT, () => {
    s.w.sound.blast(1.1);
    crater(s, s.foot(), 1.9 + s.big * 1.8);
    s.w.particles.impact(s.skin(), 2, tint);
    s.w.cam.kick(4);
    s.hit(1, true);
  });
  return () => {
    const to = s.foot().setY(0.055), far = from.distanceTo(to) + 0.6;
    crack.mesh.position.copy(from);
    crack.mesh.lookAt(to);
    crack.mesh.scale.set(spikes ? 0.7 : 1, 1, far);
    crack.u.uMode!.value = far;
    crack.u.uK!.value = clamp01((s.t - 0.08) / (HIT - 0.1));
    crack.u.uOut!.value = clamp01((HIT + 0.9 - s.t) / 0.3);
    s.w.cam.shake(s.t < HIT + 0.2 ? 0.07 : 0);
    return s.t > HIT + 0.95;
  };
};

/** Torn out of the ground with bare will and thrown. Meteors come from above and burn. */
export const boulder: Play = (s) => {
  const HIT = 0.8, sky = s.r.el !== "none" || /fall|asteroid|anvil|wreck/i.test(s.r.name), big = 0.75 + s.r.size * 0.12 + s.big * 0.9;
  s.letGo();
  s.w.heroPose(sky ? "command" : "raise");
  const wreck = /wrecking ball/i.test(s.r.name), axis = s.side().cross(Y), contact = new Vector3();
  const rock = model(wreck ? "wreckingBall" : "rock", s.r.el === "fire" ? "fire" : "none"), fire = s.r.el !== "none" ? s.draw("comet", card(), s.tint, 5) : null;
  s.root.add(rock);
  const out = s.me().addScaledVector(s.side(), 0.2).addScaledVector(s.ahead(), 0.4).setY(0), high = s.foot().addScaledVector(s.side(), 8).addScaledVector(s.ahead(), 7).setY(11);
  s.at(0.04, () => {
    if (sky) return s.w.sound.rocket(0.8);
    s.w.sound.blast(0.6);
    s.rubble(out.clone().setY(0.2), 12, 9);
    s.dust(out.clone().setY(0.2), 8, 6, 0.7);
    s.w.cam.shake(0.3);
  });
  if (!sky) s.at(0.42, () => (s.w.heroPose("heave"), s.w.sound.whoosh(1.4)));
  s.at(HIT, () => {
    if (wreck) {
      contact.copy(s.mark());
      s.w.sound.tink();
      s.sparks(contact, 14, s.side().negate());
    } else rock.visible = false;
    if (s.r.el === "fire") s.explosion(s.foot().setY(1), 2.6 + s.big * 2);
    else s.w.sound.blast(0.8);
    if (s.r.el === "ice") burst(s, s.foot().setY(1), 2.2 + s.big);
    crater(s, s.foot(), 1.8 + s.big * 1.6);
    s.w.particles.impact(s.skin(), 2.2, s.tint);
    s.w.particles.burst({ at: s.mark(), bit: "shard", count: 22, color: ["#8f8578", "#a3988a", "#6f665c"], speed: 11, size: 0.6, gravity: 22, life: 1.1 });
    s.w.cam.kick(5);
    s.hit(1, true);
  });
  return () => {
    const to = s.mark(), k = clamp01((s.t - 0.42) / (HIT - 0.42));
    if (wreck) {
      // At contact the chain hangs straight down. Follow through past the target.
      const scale = 0.9 + s.big * 0.55, angle = 0.99 * Math.cos(Math.min(2, s.t / HIT) * Math.PI / 2);
      rock.quaternion.setFromAxisAngle(axis, angle);
      rock.position.copy(s.t < HIT ? to : contact).addScaledVector(Y, 5.4 * scale)
        .addScaledVector(Y.clone().applyQuaternion(rock.quaternion), -5.4 * scale);
      rock.scale.setScalar(scale * clamp01((HIT + 0.74 - s.t) / 0.2));
      rock.visible = s.t < HIT + 0.74;
    } else if (s.t < HIT) {
      if (sky) rock.position.lerpVectors(high, to, Math.pow(clamp01(s.t / HIT), 2.1));
      else {
        const up = out.clone().add(new Vector3(0, 3.1 + big * 0.4, 0));
        rock.position.lerpVectors(out.clone().setY(-big * 0.6), up, out3(s.t / 0.36));
        if (k > 0) rock.position.lerpVectors(up, to, k * k * 0.4 + k * 0.6).add(new Vector3(0, Math.sin(k * Math.PI) * 0.7, 0));
      }
      rock.scale.setScalar(big * (sky ? 1.25 : 0.4 + 0.6 * out3(s.t / 0.3)) * 1.25);
      rock.rotation.set(s.t * (k > 0 || sky ? 9 : 2), s.t * 3, 0);
      if (k > 0 || sky) s.w.particles.burst({ at: rock.position.clone(), bit: "puff", count: 1, color: s.r.el === "fire" ? [P.soot, "#ff9a4a"] : EARTH, speed: 2, size: s.r.el === "fire" ? 0.6 : 0.3, gravity: 0, grow: 1.5, life: 0.5 });
      else s.w.particles.burst({ at: rock.position.clone().add(new Vector3(rand(1), -0.5, rand(1))), bit: "shard", count: 1, color: "#8f8578", speed: 1, size: 0.2, gravity: 18, life: 0.5 });
    }
    if (fire) {
      const lens = s.w.camera, way = to.clone().sub(high).normalize().applyQuaternion(lens.quaternion.clone().invert());
      fire.mesh.visible = s.t < HIT;
      fire.mesh.position.copy(rock.position).addScaledVector(to.clone().sub(high).normalize(), -big * 1.1);
      fire.mesh.quaternion.copy(lens.quaternion);
      fire.mesh.rotateZ(Math.atan2(way.y, way.x));
      fire.mesh.scale.setScalar(big * 1.9);
      fire.u.uMode!.value = clamp01(Math.hypot(way.x, way.y) * 1.3);
      fire.u.uT!.value = s.t;
    }
    return s.t > HIT + 0.85;
  };
};
