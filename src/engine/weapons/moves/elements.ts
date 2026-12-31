import { Vector3 } from "three";
import { matter } from "../../gfx/matter";
import { P } from "../../gfx/palette";
import { G, poly, Sculpt } from "../../gfx/sculpt";
import { lick, type Play } from "./body";
import { breath, gas, tornado } from "./elements-air";
import { boulder, burst, ice, quake } from "./elements-ground";
import { own } from "./props";
import { card, clamp01, cone, dome, out3, rand, upright, type MoveStage } from "./stage";

/** Elements that burn and lick are drawn as fire, the rest as a ball of light. */
const licks = (s: MoveStage) => ["fire", "poison", "dark"].includes(s.r.el);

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
