import { Group, Vector3 } from "three";
import { ELEMENT_BIT } from "../../fx/particles";
import { G } from "../../gfx/sculpt";
import { armOf, armory, tipOf } from "../armory";
import type { Play } from "./body";
import { ease, piece } from "./gear-kit";
import { follow, rod, strands } from "./heavy-kit";
import { PLAYS } from "./plays";
import { glow, grenadeProp, model, own } from "./props";
import { card, clamp01, out3, Y, type MoveStage } from "./stage";

/** Animate the point, with the rest of the shaft trailing behind it. */
function launch(s: MoveStage, pole: boolean) {
  const hit = pole ? PLAYS.spear.lands! : PLAYS.arrow.lands!, go = pole ? 0.105 : 0.025;
  const { el, name } = s.r, fork = pole && armOf(name, "spear") === "trident";
  const count = !pole && /triple|volley|barrage|rain|arrows|storm/i.test(name) ? 3 : 1;
  const spot = follow(s, hit - 0.04), front = s.ahead(), side = s.side(), from = new Vector3(), goal = new Vector3();
  const aim = () => goal.copy(spot.mark).addScaledVector(front, -0.14 - s.big * 0.58);
  const arm = pole ? fork ? "trident" : "spear" : "arrow", point = tipOf(arm);
  const length = pole ? point.y : point.z, wide = pole ? 1.55 : 2.45, size = pole ? 0.92 : 1.64;
  const tint = el === "none" ? "#ffab23" : s.tint;
  const trails = strands(s, (g) => g.add(G.rod(0.5, 0.24, 6), { color: tint, glow: 0.92, rot: [90, 0, 0] }), count * 6, {}, false);
  // Stage cleanup owns the projectile, but the armory keeps its original geometry.
  const projectile = own(armory(arm, el, name));
  projectile.geometry = projectile.geometry.clone();
  const live = Array.from({ length: count }, (_, i) => {
    const node = new Group(), shape = i ? projectile.clone() : projectile;
    shape.rotation.x = pole ? Math.PI / 2 : 0;
    shape.position.z = -length;
    node.add(shape);
    if (!pole && count === 1) node.add(glow("glare", tint, el === "none" ? 0.15 : 0.21));
    s.root.add(node);
    node.visible = false;
    const off = i - (count - 1) / 2;
    return { node, off, bend: count === 1 ? (pole ? 0.95 : 1.3) : off * 1.65 };
  });
  s.w.heroPose(pole ? "throw" : "draw");
  s.at(go, () => {
    if (pole) {
      s.letGo();
      from.copy(s.hand());
      from.addScaledVector(front, Math.min(1.55, from.distanceTo(aim()) * 0.42)).addScaledVector(Y, 0.25);
    } else from.copy(s.hand("L")).addScaledVector(front, 0.6);
    s.w.sound.blade();
    s.w.sound.whoosh(1.25);
  });
  s.at(hit, () => {
    const at = aim();
    s.w.sound.smack(pole ? 1.2 : 0.8);
    if (pole) {
      s.w.particles.ring(at, 2.8, s.tint, 0.35, s.w.camera.quaternion);
      s.w.cam.kick(4);
      if (el === "electric") s.w.sound.power("lightning");
    }
    s.sparks(at, pole ? 14 : 8, front);
    if (/explo/i.test(name)) s.explosion(at, 2);
    else if (el === "fire") s.w.particles.explode(at, 1.2, s.tint, 0.6);
    else if (el !== "none") s.w.particles.element(el, at, 10, 1.1);
    s.w.cam.shake(pole ? 0.45 : 0.3);
    s.hit(1, true, at);
  });
  const a = new Vector3(), b = new Vector3(), end = new Vector3(), curve = new Vector3();
  const path = (out: Vector3, k: number) => out.lerpVectors(from, end, k).addScaledVector(curve, Math.sin(Math.PI * k));
  const { bit, color, gravity } = ELEMENT_BIT[el];
  const fleck = { bit, color, gravity, count: 1, at: a, speed: 1.5, size: 0.19, life: 0.28 };
  return () => {
    const k = clamp01((s.t - go) / (hit - go)), age = s.t - hit;
    trails.mesh.count = 0;
    if (s.t < go) return false;
    const keep = 1 - ease((age - 0.09) / 0.17);
    for (const x of live) {
      const { node, off } = x;
      end.copy(aim()).addScaledVector(side, off * 0.4);
      curve.copy(side).multiplyScalar(x.bend).addScaledVector(Y, pole ? 0.65 : 0.8);
      path(node.position, k);
      b.subVectors(end, from).addScaledVector(curve, Math.PI * Math.cos(k * Math.PI));
      if (pole) b.y *= 0.5;
      b.normalize();
      node.lookAt(a.copy(node.position).add(b));
      node.rotateZ((pole ? 1.35 : 0.52) + (age > 0 ? Math.sin(age * 55) * 0.09 : 0));
      node.scale.set(wide * keep, wide * keep, size * keep);
      node.visible = keep > 0;
      if (age >= 0) continue;
      if (el !== "none") {
        a.copy(node.position);
        s.w.particles.burst(fleck);
      }
      a.copy(node.position);
      for (let j = 0; j < 6; j++) {
        const t = k - 0.065 * (j + 1);
        path(b, Math.max(0, t));
        trails.set(trails.mesh.count++, b, a, (0.17 - j * 0.025) * (pole ? 0.5 : 1));
        a.copy(b);
        if (t <= 0) break;
      }
    }
    return age > 0.4;
  };
}

export const arrow: Play = (s) => launch(s, false);
export const spear: Play = (s) => launch(s, true);

const hop = (t: number, start: number, end: number) => clamp01((t - start) / (end - start));

export const grenade: Play = (s) => {
  const hit = PLAYS.grenade.lands!, { name, el } = s.r, mine = /mine/i.test(name), water = /water balloon/i.test(name), bottle = /molotov/i.test(name);
  const prop = grenadeProp(name), bright = prop === "flashbang", fuse = bright ? "#ecffff" : water ? s.tint : "#ffb02e";
  const node = water || bottle ? piece(s, (g) => {
    if (water) {
      g.add(G.ball(12), { color: "#229bff", gloss: 1, scale: [0.37, 0.41, 0.37] });
      rod(g, "#94eeff", [0, 0.21, 0], 0.046, 0.06);
    } else {
      rod(g, "#217246", [0, 0, 0], 0.125, 0.38);
      rod(g, "#ffe3a4", [0, 0, 0], 0.13, 0.14);
      rod(g, "#155537", [0, 0.24, 0], 0.06, 0.16);
    }
  }) : model(prop, bright || el === "fire" ? "none" : el);
  const spark = glow(bright ? "glare" : "comet", fuse, bright ? 0.3 : 0.2);
  spark.position.y = 0.26;
  node.add(spark);
  node.visible = false;
  s.root.add(node);
  s.w.heroPose("throw");
  const from = new Vector3(), side = s.side(), goal = follow(s, hit - 0.065).foot;
  const contact = new Vector3(), at = new Vector3(), start = 0.1;
  s.at(start, () => {
    from.copy(s.hand());
    s.letGo();
    node.visible = true;
    s.w.sound.whoosh();
    s.w.sound.tink();
  });
  if (!bottle && !water) for (const t of [0.51, 0.73]) s.at(t, () => {
    s.w.sound.land();
    s.dust(node.position, 2, 3, 0.35);
  });
  s.at(hit, () => {
    node.visible = false;
    contact.copy(goal).setY(0.68);
    if (bright) {
      const { mesh, u, material } = s.draw("glare", card(), fuse, 11);
      material.depthTest = false;
      mesh.position.copy(contact);
      s.every.push(() => {
        const k = clamp01((s.t - hit) / 0.34);
        mesh.visible = k < 1;
        mesh.quaternion.copy(s.w.camera.quaternion);
        mesh.scale.setScalar((2.8 + s.big) * (0.7 + 0.3 * out3(k * 5)));
        u.uK!.value = k;
      });
      s.w.flash(0.46);
      s.w.sound.blast(0.85);
      s.w.cam.shake(0.4);
      s.w.cam.kick(3);
      s.w.particles.ring(goal, 4.1 + s.big, fuse, 0.32);
      s.sparks(contact, 26, undefined, [fuse, "#b9eaff"]);
    } else if (water) {
      s.w.sound.hit("slime", 1.4);
      s.w.particles.burst({ at: contact, bit: "drop", count: 30, color: ["#59bcff", "#efffff"], speed: 9, toward: Y, size: 0.48, gravity: 18, life: 0.72 });
      s.w.particles.ring(goal, 4, s.tint, 0.36);
    } else s.explosion(contact, 2.4 + s.big * 2.2, el === "fire" ? "#ff7a1f" : s.tint);
    s.hit(1, true, contact);
  });
  const sparks = { at, bit: water ? "drop" as const : "star" as const, count: 1, color: fuse, speed: 2, size: 0.21, gravity: 4, life: 0.24 };
  return () => {
    if (!node.visible) return s.t > hit + 0.8;
    const lob = bottle || water, first = hop(s.t, start, lob ? hit : 0.51);
    const then = lob ? 0 : hop(s.t, 0.51, 0.73), end = lob ? 0 : hop(s.t, 0.73, 0.88);
    const pulse = ease((s.t - 0.7) / 0.25), scale = 1.66 + 0.19 * pulse;
    const k = lob ? first : first * 0.7 + 0.22 * then + 0.08 * end;
    node.position.lerpVectors(from, goal, k).addScaledVector(side, 1.36 * Math.sin(Math.PI * k));
    node.position.y = from.y * (1 - first) + scale * 0.19 * first + 1.36 * Math.sin(first * Math.PI) + 0.57 * Math.sin(then * Math.PI) + 0.19 * Math.sin(end * Math.PI);
    if (!mine) node.rotation.set(k * 4 * Math.PI, 1, k * 2 * Math.PI);
    node.scale.setScalar(scale);
    spark.scale.setScalar((bright ? 0.3 : 0.2) + pulse * (0.22 + Math.sin(s.t * 70) * 0.08));
    spark.getWorldPosition(at);
    s.w.particles.burst(sparks);
    return false;
  };
};
