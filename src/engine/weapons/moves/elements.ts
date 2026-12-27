import { BackSide, Group, Vector3 } from "three";
import { shaft } from "../../fx/shaft";
import { matter } from "../../gfx/matter";
import { P } from "../../gfx/palette";
import { G, poly, Sculpt } from "../../gfx/sculpt";
import { bolts, crater, lick, type Play } from "./body";
import { model, own } from "./props";
import { card, clamp01, cone, dome, EARTH, flat, funnel, lane, out3, rand, upright, Y, type MoveStage } from "./stage";

const WET = (s: MoveStage) => s.r.el === "water";
/** Elements that burn and lick are drawn as fire, the rest as a ball of light. */
const licks = (s: MoveStage) => ["fire", "poison", "dark"].includes(s.r.el);

/** What an element does when it goes off. */
function burst(s: MoveStage, at: Vector3, size: number): void {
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

/** Fireball and all its cousins: two palms, a ball with a tail, a proper bang. */
const ball: Play = (s) => {
  const GO = 0.07, HIT = 0.5, { thing } = s, fire = licks(s);
  if (!thing) s.letGo();
  s.w.heroPose("push");
  const body = s.draw(fire ? "comet" : "orb", card(), s.tint, 8), tail = s.draw("comet", card(), s.tint, 7), from = s.palms();
  const size = 0.8 + s.big * 0.5;
  s.at(GO, () => {
    from.copy(s.palms()).addScaledVector(s.ahead(), 0.3);
    s.w.sound.flame(0.45);
    s.w.sound.whoosh(1.2);
    s.w.particles.impact(from, 1, s.tint);
    s.w.particles.ring(from, 2.2, s.tint, 0.3, s.w.camera.quaternion);
    s.dust(s.me().setY(0.12), 5, 6, 0.5);
    s.w.cam.shake(0.25);
  });
  s.at(HIT, () => {
    burst(s, s.skin(), 1.9 + s.big * 1.7);
    s.hit(1, true);
  });
  return () => {
    const k = clamp01((s.t - GO) / (HIT - GO)), flying = s.t < HIT, to = s.skin();
    const at = from.clone().lerp(to, k * 0.6 + k * k * 0.4).add(new Vector3(0, Math.sin(k * Math.PI) * 0.35, 0));
    if (s.t < GO) at.copy(s.palms());
    // The tail points away from where it is going, as far as the lens can see that.
    const lens = s.w.camera, ahead = to.clone().sub(from).normalize().applyQuaternion(lens.quaternion.clone().invert()), flat = Math.hypot(ahead.x, ahead.y);
    for (const x of [tail, body]) {
      x.mesh.visible = flying && (x === body || (!fire && k > 0));
      x.mesh.position.copy(at);
      x.mesh.quaternion.copy(lens.quaternion);
      x.u.uT!.value = s.t;
    }
    const turn = Math.atan2(ahead.y, ahead.x), long = clamp01(flat * 1.5) * clamp01(k * 6);
    tail.mesh.rotateZ(turn);
    tail.u.uMode!.value = long;
    tail.mesh.scale.setScalar(size * 1.35);
    if (fire) {
      body.mesh.rotateZ(turn);
      body.u.uMode!.value = long;
      body.mesh.scale.setScalar(size * 1.5);
    } else {
      body.u.uMode!.value = 1;
      body.mesh.scale.setScalar(size * 1.1);
    }
    if (thing) {
      thing.visible = flying;
      thing.position.copy(at);
      thing.scale.setScalar(size * 1.5);
      thing.rotation.set(s.t * 9, s.t * 7, 0);
    }
    if (flying && k > 0) {
      lick(s, at, 0.26, 2);
      if (Math.random() < 0.3) s.w.particles.burst({ at, bit: "puff", count: 1, color: fire ? P.soot : "#ffffff", speed: 1.4, size: 0.2, gravity: -1.5, grow: 1.7, life: 0.5 });
      s.dust(at.clone().setY(0.1), 1, 3, 0.35);
    }
    return s.t > HIT + 0.85;
  };
};

/** Flamethrower, dragon breath, water cannon, blizzard: pressed through a cone until the lungs or the tank are empty. */
const breath: Play = (s) => {
  const TIME = 1.05, TICKS = 6, { el } = s.r, mouth = /breath|breathe|spit|dragon|blow|vomit/i.test(s.r.name);
  s.letGo();
  s.w.heroPose(mouth ? "roar" : "push");
  if (el === "water" || el === "wind" || el === "ice") s.w.sound.beam("water");
  else s.w.sound.flame(1.1);
  if (/dragon/i.test(s.r.name)) s.w.sound.roar(1);
  const outer = s.draw("spray", cone(), s.tint, 6), inner = s.draw("spray", cone(), s.tint, 7);
  const jet = WET(s) ? shaft(s.tint) : null;
  if (jet) s.root.add(own(jet));
  const from = new Vector3(), to = new Vector3();
  const bit = { fire: "flame", water: "drop", ice: "snowflake", electric: "bolt" }[el as string] ?? "puff", colors = el === "fire" ? [s.tint, "#ffb52e", "#ff5a1f"] : el === "ice" ? ["#e8fbff", s.tint] : [s.tint, "#ffffff"];
  for (let i = 0; i < TICKS; i++) s.at(0.2 + i * 0.14, () => {
    s.w.particles.element(el, to, 2, el === "fire" ? 0.53 : 1);
    if (el === "fire" && i === TICKS - 1) s.w.particles.explode(to, 1.1 + s.big, s.tint, 0.5);
    if (i === 1 && el === "fire") s.scorch(s.foot(), 1.5 + s.big);
    s.hit(1 / TICKS, i === TICKS - 1, to.clone());
  });
  return () => {
    from.copy(mouth ? s.mouth() : s.palms().addScaledVector(s.ahead(), 0.2));
    to.copy(s.mark());
    const way = to.clone().sub(from), far = way.length() + 0.9;
    way.normalize();
    const open = clamp01((TIME - s.t) / 0.22);
    for (const [x, wide, long] of [[outer, WET(s) ? 0.55 : 1, 1], [inner, WET(s) ? 0.3 : 0.55, 0.82]] as const) {
      x.mesh.position.copy(from);
      x.mesh.lookAt(from.clone().add(way));
      const w = (0.8 + s.big * 0.8) * wide * (0.92 + 0.08 * Math.sin(s.t * 60));
      x.mesh.scale.set(w, w, far * long);
      x.mesh.visible = s.t < TIME;
      x.u.uK!.value = clamp01(s.t / 0.5);
      x.u.uT!.value = s.t + (x === inner ? 3.3 : 0);
      x.u.uOut!.value = open;
    }
    if (jet) {
      jet.position.copy(from);
      jet.lookAt(to);
      jet.scale.set(0.4, 0.4, far * clamp01(s.t * 6));
      jet.material.uniforms.uK!.value = open;
      jet.material.uniforms.uT!.value = s.t;
      jet.material.uniforms.uLong!.value = far;
    }
    if (s.t < TIME - 0.1) {
      s.w.particles.burst({ at: from.clone().addScaledVector(way, 0.6 + Math.random() * far * 0.5), bit: bit as "flame", count: el === "water" ? 4 : 2, color: colors, speed: 12, toward: way, spread: 0.24, size: el === "fire" ? 0.32 : 0.34, gravity: el === "fire" ? -4 : 3, drag: 1.4, grow: el === "fire" ? 1.5 : 0, life: 0.4 });
      if (el !== "water" && Math.random() < 0.2) s.w.particles.burst({ at: to.clone().add(new Vector3(rand(1), 0.3, rand(1))), bit: "puff", count: 1, color: el === "fire" ? [P.soot, "#ff9a4a"] : "#ffffff", speed: 3, toward: Y, size: 0.6, gravity: -3, drag: 2, grow: 1.6, life: 0.6 });
      s.w.cam.shake(0.05);
    }
    return s.t > TIME + 0.2;
  };
};

/** The sky takes a side: it darkens a ring on the floor first, then comes down three times. */
const bolt: Play = (s) => {
  const HIT = 0.55, tall = 15;
  s.letGo();
  s.w.heroPose("command");
  const holy = s.r.el === "light", hits = [HIT, HIT + 0.14, HIT + 0.3];
  const drawn = hits.map((at, i) => ({ ...s.draw("lightning", upright(), s.tint, 8), at, off: i ? new Vector3(rand(2.2), 0, rand(2.2)) : new Vector3() }));
  const seal = s.draw("circle", card(), s.tint, 2);
  s.w.sound.power("charge");
  hits.forEach((at, i) => s.at(at, () => {
    const foot = s.foot().add(drawn[i]!.off);
    s.w.sound.power("lightning");
    if (!i) {
      s.w.sound.blast(0.7);
      s.w.flash(0.22);
      s.w.cam.kick(5);
      s.scorch(foot, 1.9 + s.big);
      s.rubble(foot.clone().setY(0.2), 10, 11);
      s.w.particles.explode(foot.clone().setY(0.9), 1.5 + s.big, s.tint, 0.5);
    }
    s.w.cam.shake(i ? 0.25 : 0.55);
    s.w.particles.ring(foot.clone().setY(0.07), i ? 2.6 : 5, s.tint, 0.35);
    s.w.particles.element(s.r.el, foot.clone().setY(0.6), i ? 5 : 12, 1.2);
    if (i < 2) s.hit(i ? 0.25 : 0.75, i === 1);
  }));
  return () => {
    for (const x of drawn) {
      const k = (s.t - x.at) / 0.36;
      x.mesh.visible = k > 0 && k < 1;
      x.mesh.position.copy(s.foot()).add(x.off);
      x.mesh.rotation.y = Math.atan2(s.w.camera.position.x - x.mesh.position.x, s.w.camera.position.z - x.mesh.position.z);
      x.mesh.scale.set((holy ? 2 : 1.6) + s.big, tall, 1);
      x.u.uK!.value = clamp01(k);
      x.u.uT!.value = s.t + x.at * 7;
    }
    const near = clamp01(s.t / 0.3);
    seal.mesh.position.copy(s.foot()).setY(0.07);
    seal.mesh.rotation.x = -Math.PI / 2;
    seal.mesh.scale.setScalar(1.5 + s.big * 1.6);
    seal.u.uK!.value = near;
    seal.u.uT!.value = s.t;
    seal.u.uOut!.value = clamp01((HIT + 0.45 - s.t) / 0.2);
    if (s.t < HIT) lick(s, s.foot().add(new Vector3(rand(2), 0.2, rand(2))), 0.25);
    return s.t > HIT + 0.85;
  };
};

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

const ice: Play = (s) => {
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

const quake: Play = (s) => {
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
const boulder: Play = (s) => {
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

/** Starts small beside the hero, walks over, and nobody stands on their feet inside it. */
const tornado: Play = (s) => {
  const HIT = 0.85, END = 1.7, wet = WET(s), hot = s.r.el === "fire", tint = hot || wet || s.r.el !== "wind" ? s.tint : "#dff6ff";
  s.letGo();
  s.w.heroPose("command");
  s.w.sound.power("vortex");
  s.w.sound.beam("wind");
  const outer = s.draw("twister", funnel(), tint, 6), inner = s.draw("twister", funnel(), hot ? "#ffb52e" : tint, 5), from = s.me().addScaledVector(s.ahead(), 1.2);
  inner.material.side = BackSide;
  const at = new Vector3(), junk = Array.from({ length: 7 }, (_, i) => {
    const node = model("rock");
    s.root.add(node);
    return { node, y: 0.4 + i * 0.5, a: i * 2.1, r: 0.7 + i * 0.16 };
  });
  for (const [i, t] of [HIT, HIT + 0.2, HIT + 0.42].entries()) s.at(t, () => {
    s.w.particles.impact(s.skin(rand(0.6)), 1.4, tint);
    s.w.particles.element(s.r.el, s.mark(), 6, 1);
    if (hot) s.w.particles.explode(s.mark(), 1.4 + s.big, tint, 0.5);
    s.w.cam.shake(0.3);
    s.hit(i ? 0.2 : 0.6, i === 2);
  });
  return () => {
    const k = clamp01(s.t / HIT), out = clamp01((END - s.t) / 0.3), grow = 0.35 + 0.65 * out3(k), wide = (1.5 + s.big * 1.6) * grow, tall = (4.6 + s.big * 5) * grow;
    at.lerpVectors(from, s.foot(), k * k * (3 - 2 * k)).addScaledVector(s.side(), Math.sin(k * Math.PI * 2) * 0.8).setY(0.03);
    for (const [x, w, speed] of [[outer, 1, 1], [inner, 0.72, 1.4]] as const) {
      x.mesh.position.copy(at);
      x.mesh.scale.set(wide * w, tall * (w < 1 ? 0.94 : 1), wide * w);
      x.mesh.rotation.set(Math.sin(s.t * 5) * 0.06, -s.t * 9 * speed, Math.cos(s.t * 4) * 0.06);
      x.u.uK!.value = clamp01(s.t * 3);
      x.u.uT!.value = s.t * speed;
      x.u.uOut!.value = out;
    }
    for (const j of junk) {
      const a = j.a - s.t * 11, r = wide * (0.35 + (j.y / 4) * 0.8);
      j.node.visible = s.t < END - 0.1;
      j.node.position.set(at.x + Math.sin(a) * r, (j.y / 4) * tall * 0.9, at.z + Math.cos(a) * r);
      j.node.scale.setScalar(0.22 + (j.a % 0.2));
      j.node.rotation.set(a, a * 2, 0);
    }
    s.dust(at.clone().add(new Vector3(rand(wide), 0.15, rand(wide))), 1, 7, 0.6);
    if (s.r.el !== "wind" && Math.random() < 0.35) s.w.particles.element(s.r.el, at.clone().setY(Math.random() * tall * 0.7), 1, 0.8);
    s.w.cam.shake(0.05);
    return s.t > END;
  };
};

/** A can, a hiss, and a cloud that eats. */
const gas: Play = (s) => {
  const HIT = 0.6, END = 1.7, dark = s.r.el === "dark", colors = dark ? ["#5b4a78", "#3a2c52"] : s.r.el === "poison" ? ["#a6e22e", "#7fbf1f", "#c8f06a"] : [s.tint, "#ffffff"];
  s.letGo();
  s.w.heroPose("throw");
  const can = model("canister", s.r.el), from = new Vector3();
  const poison = s.r.el === "poison", tint = poison ? "#95f126" : s.tint;
  const cloud = s.draw("vapour", flat(), tint, 3);
  const skulls = poison ? [-1, 1].map((side) => ({ ...s.draw("skull", card(), tint, 7), side })) : [];
  let next = 0.46;
  can.visible = false;
  s.root.add(can);
  s.at(0.08, () => {
    from.copy(s.hand());
    can.visible = true;
    s.w.sound.whoosh();
  });
  s.at(0.46, () => {
    s.w.sound.tink();
    s.w.sound.beam("water");
  });
  for (let i = 0; i < 4; i++) s.at(HIT + i * 0.2, () => {
    s.w.particles.ring(s.foot(), 2.25 + s.big, tint, 0.28);
    s.w.particles.element(s.r.el, s.skin(rand(0.8)), 2, 0.55);
    s.hit(i ? 0.18 : 0.46, i === 3);
  });
  return () => {
    const goal = s.foot().addScaledVector(s.ahead(), -0.5), k = clamp01((s.t - 0.08) / 0.38);
    can.position.lerpVectors(from, goal.clone().setY(0.14), k).add(new Vector3(0, Math.sin(k * Math.PI) * 1.9, 0));
    can.rotation.set(k < 1 ? s.t * 15 : 0.4, 0.6, Math.PI / 2);
    can.scale.setScalar(1.3);
    const age = s.t - 0.46, spread = out3(age / 0.3), fade = clamp01((END - s.t) / 0.4);
    const center = s.foot(), radius = (1.92 + s.big) * spread;
    cloud.mesh.visible = age > 0;
    cloud.mesh.position.copy(center).setY(0.075);
    cloud.mesh.scale.setScalar(radius * 1.2);
    cloud.u.uT!.value = age;
    cloud.u.uOut!.value = fade;
    for (const x of skulls) {
      const rise = clamp01((age - (x.side < 0 ? 0.18 : 0)) / 1.05);
      x.mesh.visible = rise > 0 && rise < 1;
      x.mesh.position.copy(center).addScaledVector(s.side(), x.side * radius * (0.46 + rise * 0.21)).setY(0.28 + rise * 1.68);
      x.mesh.quaternion.copy(s.w.camera.quaternion);
      x.mesh.scale.setScalar(0.45 * out3(rise * 5));
      x.u.uOut!.value = clamp01((1 - rise) * 4);
    }
    // Vent around the ankles, with gaps between plumes even on fast displays.
    if (s.t >= next && s.t < END - 0.42) {
      const a = next * 71, r = radius * (0.48 + Math.random() * 0.36);
      next = s.t + 0.03;
      s.w.particles.burst({ at: center.add(new Vector3(Math.sin(a) * r, 0.2, Math.cos(a) * r)), bit: "puff", count: 1, color: colors, speed: 1.1, toward: Y, spread: 0.35, size: 0.46, gravity: -0.6, drag: 1.6, grow: 1.35, life: 0.62 });
    }
    return s.t > END;
  };
};

/** Hoops of pure noise from the mouth, or from two palms when it is the mind that shouts. */
const sonic: Play = (s) => {
  const TIME = 0.95, TICKS = 5, mind = s.r.el === "magic" || s.r.el === "wind";
  s.letGo();
  s.w.heroPose(mind ? "push" : "roar");
  if (mind) s.w.sound.power("rift");
  else s.w.sound.roar(1);
  const hoops = Array.from({ length: 9 }, (_, i) => ({ ...s.draw("hoop", card(), i % 2 ? "#ffffff" : s.tint, 7), at: i * 0.085 }));
  const from = () => (mind ? s.palms() : s.mouth());
  for (let i = 0; i < TICKS; i++) s.at(0.24 + i * 0.15, () => {
    const at = s.skin(rand(0.5));
    s.w.particles.impact(at, 1.2, s.tint);
    s.dust(s.foot().setY(0.1), 2, 6, 0.5);
    s.w.cam.shake(0.2);
    s.hit(i === TICKS - 1 ? 0.4 : 0.15, i === TICKS - 1, at);
  });
  s.w.rays(0.4);
  return () => {
    const a = from(), z = s.mark(), way = z.clone().sub(a), far = way.length() + 1.4;
    way.normalize();
    for (const x of hoops) {
      const k = (s.t - x.at) / 0.42;
      x.mesh.visible = k > 0 && k < 1;
      x.mesh.position.copy(a).addScaledVector(way, k * far);
      x.mesh.lookAt(a);
      x.mesh.scale.setScalar(0.25 + k * (1.25 + s.big * 1.5));
      x.u.uK!.value = clamp01(k * 0.75);
      x.u.uT!.value = s.t + x.at;
    }
    if (s.t < TIME) {
      s.w.cam.shake(0.07);
      s.w.rays(0.25);
      s.w.particles.burst({ at: a.clone().addScaledVector(way, 1 + Math.random() * far * 0.6).setY(0.1), bit: "puff", count: 1, color: P.tooth, speed: 5, toward: way, size: 0.45, gravity: 0, drag: 3, grow: 1.4, life: 0.35 });
    }
    return s.t > TIME + 0.15;
  };
};

/** No thing at all: the place where somebody stands goes off. */
const blast: Play = (s) => {
  const HIT = 0.7, tint = s.r.el === "fire" ? "#ff7a1f" : s.tint;
  s.letGo();
  s.w.heroPose("push");
  s.w.sound.power("charge");
  const seed = s.draw("orb", card(), tint, 7), pillar = s.draw("spray", cone(), tint, 6);
  s.at(HIT, () => {
    s.w.impact(0.07, true);
    s.explosion(s.foot().setY(1.1), 2.7 + s.big * 2.4, tint);
    s.rubble(s.foot().setY(0.3), 14, 15, 0.5);
    s.hit(1, true);
  });
  return () => {
    const k = clamp01(s.t / HIT), at = s.foot(), late = (s.t - HIT) / 0.55;
    seed.mesh.visible = s.t < HIT;
    seed.mesh.position.copy(at).setY(0.9);
    seed.mesh.quaternion.copy(s.w.camera.quaternion);
    // It draws everything in, shrinks to nothing, and then.
    seed.mesh.scale.setScalar((0.5 + s.big) * (k < 0.8 ? out3(k / 0.8) * 1.5 : 1.5 * (1 - (k - 0.8) / 0.2) + 0.05));
    seed.u.uT!.value = s.t * 1.6;
    if (s.t < HIT) {
      const a = Math.random() * 6.28, off = new Vector3(Math.sin(a) * 2.6, rand(1.6) + 0.9, Math.cos(a) * 2.6);
      s.w.particles.burst({ at: at.clone().add(off), bit: "star", count: 1, color: [tint, "#ffffff"], speed: 9, spread: 0, toward: off.clone().setY(off.y - 0.9).normalize().negate(), size: 0.3, gravity: 0, life: 0.28 });
      s.w.cam.shake(0.03 + k * 0.05);
    }
    pillar.mesh.visible = late > 0 && late < 1;
    pillar.mesh.position.copy(at).setY(0.05);
    pillar.mesh.rotation.x = -Math.PI / 2;
    pillar.mesh.scale.set(1.5 + s.big * 1.4, 1.5 + s.big * 1.4, 5 + s.big * 4);
    pillar.u.uK!.value = clamp01(late * 4);
    pillar.u.uT!.value = s.t;
    pillar.u.uOut!.value = clamp01((1 - late) * 1.6);
    return s.t > HIT + 0.95;
  };
};

const shield: Play = (s) => {
  const wall = /wall|armou?r|iron|block/i.test(s.r.name), HIT = 0.35, TIME = 1.15;
  s.letGo();
  s.w.heroPose("block");
  s.w.sound.power("aura");
  s.w.sound.heal();
  s.w.guard();
  const ball = s.draw("bubble", dome(), s.tint, 7);
  ball.material.depthTest = true;
  const plates = wall ? Array.from({ length: 5 }, (_, i) => {
    const g = new Sculpt();
    g.add(poly([[-0.3, -0.5], [0, -0.75], [0.3, -0.5], [0.34, 0.45], [-0.34, 0.45]], 0.09, 0.03), { color: "#c9d4e4", metal: 1, gloss: 1 });
    g.add(G.gem(0), { color: s.tint, glow: 0.9, at: [0, 0, 0.07], scale: [0.2, 0.3, 0.1] });
    const node = own(g.build(matter({ aura: 0.8, auraColor: s.tint })));
    s.root.add(node);
    return { node, a: (i - 2) * 0.6 };
  }) : [];
  s.at(HIT, () => {
    s.w.particles.ring(s.me().setY(0.07), 3.4, s.tint, 0.5);
    s.w.particles.element("light", s.me().setY(1.2), 8, 1);
    s.hit(1, true);
  });
  return () => {
    const at = s.me().add(new Vector3(0, 1.02, 0)), k = out3(s.t / 0.22), out = clamp01((TIME - s.t) / 0.25), yaw = Math.atan2(s.ahead().x, s.ahead().z);
    ball.mesh.position.copy(at);
    ball.mesh.scale.setScalar(1.5 * (0.6 + 0.4 * k));
    ball.u.uK!.value = clamp01(s.t / 1);
    ball.u.uT!.value = s.t;
    ball.u.uMode!.value = clamp01(1 - Math.abs(s.t - HIT) * 5) * 0.8;
    ball.u.uOut!.value = out;
    for (const p of plates) {
      const a = yaw + p.a;
      p.node.position.set(at.x + Math.sin(a) * 1.35, at.y - (1 - k) * 2, at.z + Math.cos(a) * 1.35);
      p.node.rotation.y = a;
      p.node.scale.setScalar(Math.max(0.001, 1.2 * out));
    }
    return s.t > TIME;
  };
};

export const ELEMENTS = { ball, breath, bolt, ice, quake, boulder, tornado, gas, sonic, blast, shield };
