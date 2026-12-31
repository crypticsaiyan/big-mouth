import { BackSide, Vector3 } from "three";
import { type Burst } from "../../fx/particles";
import { shaft } from "../../fx/shaft";
import { P } from "../../gfx/palette";
import { look } from "../../looks/look";
import type { Play } from "./body";
import { piece, pop } from "./gear-kit";
import { box, knobs, rod } from "./heavy-kit";
import { model, own } from "./props";
import { splitHits } from "./split-hits";
import { card, clamp01, cone, flat, funnel, out3, rand, Y, type MoveStage } from "./stage";

const WET = (s: MoveStage) => s.r.el === "water";

export const breath: Play = (s) => {
  const time = 1.05, ticks = 6, { el, name } = s.r, mouth = /breath|breathe|spit|dragon|blow|vomit/i.test(name);
  const wet = WET(s), hot = el === "fire";
  s.letGo();
  s.w.heroPose(mouth ? "roar" : "push");
  if (wet || el === "wind" || el === "ice") s.w.sound.beam("water");
  else s.w.sound.flame(1.1);
  if (/dragon/i.test(name)) s.w.sound.roar(1);
  const nozzle = wet && !mouth && /gun|cannon|washer|pump|hose|hydrant/i.test(name) ? piece(s, (g) => {
    // Bronze and iron where toys would look wrong.
    const old = look.id === "legend";
    box(g, old ? "#55483a" : "#137ad6", [0, 0, 0.18], [0.54, 0.42, 0.76]);
    if (!old) knobs(g, "#26ceff", [0, 0.21, 0.12], 2, 2, 0.21);
    rod(g, old ? "#a5783c" : "#ffb11f", [0, 0, 0.62], 0.25, 0.23, { rot: [90, 0, 0] });
    rod(g, old ? "#23211f" : "#172550", [0, 0, 0.76], 0.2, 0.13, { rot: [90, 0, 0] });
    rod(g, "#9cefff", [0, 0, 0.83], 0.14, 0.04, { rot: [90, 0, 0], glow: 0.7 });
  }) : null;
  const outer = s.draw("spray", cone(), hot ? "#ff7715" : s.tint, 6);
  const inner = s.draw("spray", cone(), hot ? "#ffce32" : wet ? "#95eaff" : s.tint, 7);
  const jet = wet ? shaft("#54caff") : null;
  if (jet) s.root.add(own(jet));
  const from = new Vector3(), to = s.mark(), way = s.ahead(), at = new Vector3(), other = new Vector3();
  const spray: Burst = {
    at, bit: wet ? "drop" : hot ? "flame" : el === "ice" ? "snowflake" : el === "electric" ? "bolt" : "puff",
    count: 2, color: hot ? [s.tint, "#ffb52e", "#ff5a1f"] : [s.tint, "#dcf5ff"], toward: way,
    speed: 10, spread: wet ? 0.16 : 0.28, size: hot ? 0.3 : 0.24, gravity: hot ? -3 : 4, drag: 1.4, grow: hot ? 1.35 : 0, life: 0.28,
  };
  const vapor: Burst = { at, bit: "puff", count: 1, color: hot ? [P.soot, "#ff9a4a"] : "#ffffff", speed: 3, toward: Y, size: 0.4, gravity: -3, drag: 2, grow: 1.4, life: 0.45 };
  const impact = splitHits(s, ticks);
  for (let i = 0; i < ticks; i++) s.at(0.2 + i * 0.14, () => {
    s.w.bossAim(to);
    s.w.particles.element(el, to, wet ? 5 : 2, hot ? 0.53 : 1);
    if (hot && i === ticks - 1) s.w.particles.explode(to, 1.1 + s.big, s.tint, 0.5);
    if (i === 1 && hot) s.scorch(s.foot(), 1.5 + s.big);
    impact(to);
  });
  const layers = [[outer, wet ? 0.36 : 0.56, 1], [inner, wet ? 0.2 : 0.34, 0.96]] as const;
  let next = 0;
  return () => {
    s.w.bossAim(to);
    s.w.facing(way).negate();
    if (mouth) s.w.joint("hood").getWorldPosition(from).addScaledVector(way, 0.35).addScaledVector(Y, 0.12);
    else {
      s.w.joint("handR").getWorldPosition(from).lerp(s.w.joint("handL").getWorldPosition(other), 0.5);
      if (nozzle) {
        nozzle.position.copy(from);
        nozzle.lookAt(to);
        const scale = pop(s.t / 0.12) * clamp01((time + 0.15 - s.t) / 0.16);
        nozzle.scale.setScalar(scale);
        from.addScaledVector(way.subVectors(to, from).normalize(), Math.min(0.82 * scale, from.distanceTo(to) * 0.86));
      } else from.addScaledVector(way, 0.2);
    }
    way.subVectors(to, from);
    const far = way.length(), open = clamp01((time - s.t) / 0.18), reach = clamp01(s.t / 0.19);
    way.normalize();
    for (const [x, wide, long] of layers) {
      x.mesh.position.copy(from);
      x.mesh.lookAt(to);
      const w = (0.75 + s.big * 0.76) * wide * (0.95 + 0.12 * Math.sin(s.t * 44));
      x.mesh.scale.set(w, w, far * long * reach);
      x.mesh.visible = s.t < time;
      x.u.uK!.value = 1;
      x.u.uT!.value = s.t + (x === inner ? 3.3 : 0);
      x.u.uOut!.value = open;
    }
    if (jet) {
      jet.position.copy(from);
      jet.lookAt(to);
      jet.scale.set(0.21, 0.21, far * reach);
      jet.material.uniforms.uK!.value = open;
      jet.material.uniforms.uT!.value = s.t;
      jet.material.uniforms.uLong!.value = far;
    }
    if (s.t < time - 0.1 && s.t >= next) {
      next = s.t + 0.02;
      at.copy(from).addScaledVector(way, reach * far * (0.15 + Math.random() * 0.52));
      s.w.particles.burst(spray);
      if (reach === 1 && Math.random() < 0.24) {
        at.copy(to).addScaledVector(Y, 0.18);
        s.w.particles.burst(vapor);
      }
      s.w.cam.shake(0.05);
    }
    return s.t > time + 0.2;
  };
};

/** Starts small beside the hero, walks over, and nobody stands on their feet inside it. */
export const tornado: Play = (s) => {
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
export const gas: Play = (s) => {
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
