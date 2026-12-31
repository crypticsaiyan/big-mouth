import { Vector3 } from "three";
import type { Play } from "./body";
import { ease, piece, pop, span } from "./gear-kit";
import { box, dye, follow, GOLD, INK, link, rod, shineOf, strands, wham } from "./heavy-kit";
import { PLAYS } from "./plays";
import { card, clamp01, Y } from "./stage";

export const nunchucks: Play = s => {
  const hit = PLAYS.nunchucks.lands!, last = 1.07, spot = follow(s, hit - 0.035);
  const staff = /staff/i.test(s.r.name), tonfa = /tonfa|escrima|stick|baton/i.test(s.r.name), chain = !staff && !tonfa;
  const color = dye(s, staff ? "#c42614" : "#fc9b0b"), look = shineOf(s), size = 1.09 + s.big * 0.27;
  const { sound, heroOffset } = s.w;
  s.letGo();
  s.w.heroPose("flurry");
  sound.whoosh(1);
  if (chain) sound.power("chains");
  const stick = (long: number) => piece(s, g => {
    const length = (z: number) => z / long;
    const axis = { rot: [90, 0, 0] as [number, number, number] };
    rod(g, color, [0, 0, 0], 0.12, 1, axis, 10);
    for (const f of [-1, 1]) {
      rod(g, INK.color, [0, 0, f * (0.5 - length(0.102))], 0.136, length(0.21), axis, 10);
      rod(g, GOLD.color, [0, 0, f * (0.5 - length(0.05))], 0.15, length(0.091), axis, 10);
    }
    if (tonfa) box(g, INK.color, [0, -0.18, -0.18], [0.18, 0.46, length(0.19)]);
    if (staff) rod(g, INK.color, [0, 0, 0], 0.105, 0.24, axis);
  }, look);
  const long = staff ? 3.54 : tonfa ? 1.68 : 0.94;
  const grip = stick(long), end = chain ? stick(0.94) : null, links = chain ? strands(s, link("#b4ccdc"), 4) : null;
  const f = s.ahead(), side = s.side(), base = new Vector3(), hand = new Vector3(), target = new Vector3();
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3(), aim = new Vector3(), tangent = new Vector3();
  const { mesh, u } = s.draw("slash", card(), s.r.el === "none" ? "#ffd244" : s.tint, 8);
  let flash = -1, swing = 0;
  const blows = [hit, hit + 0.17, hit + 0.34, hit + 0.51, last];
  for (const [i, at] of blows.entries()) {
    s.at(at - 0.068, () => sound.whoosh(i === 4 ? 1.7 : 0.74));
    s.at(at, () => {
      flash = at;
      swing = i;
      if (i === 4) {
        wham(s, spot.mark, 1.5, "wood");
        s.w.impact(0.04, true);
        s.w.particles.ring(spot.foot, 2.53 * size, s.tint, 0.31);
      } else {
        s.sparks(spot.mark, 5, side);
        sound.hit("wood", 0.77);
      }
      s.hit(i === 0 || i === 4 ? 0.3125 : 0.125, i === 4, spot.mark);
    });
  }
  // Run after the skeleton is posed so the grip never lags behind the fist.
  s.weapon.carry = () => {
    s.w.joint("handR").getWorldPosition(hand);
    const t = s.t, finish = ease((t - 0.87) / 0.16), power = ease((t - 0.91) / 0.14) * (1 - ease((t - last) / 0.23));
    const wind = 1 - ease((t - 0.16) / 0.17);
    const phase = (t - hit) * Math.PI / 0.17, whip = wind * 1.48 + 1.85 * Math.sin(phase) * (1 - finish) * (1 - wind) + finish * (1.45 - 1.97 * ease((t - 0.99) / 0.12));
    const k = size * pop(t / 0.14) * (1 - ease((t - 1.22) / 0.2)) * (1 + power * 0.19);
    target.copy(spot.mark).addScaledVector(f, -s.big * 0.54);
    aim.subVectors(target, hand).normalize();
    tangent.copy(side).addScaledVector(Y, Math.cos(phase) * 0.51).lerp(Y, finish).normalize();
    const angle = chain ? whip * 0.66 : whip;
    if (wind > 0) {
      aim.lerp(Y, wind).normalize();
      tangent.lerp(side, wind).normalize();
    }
    tangent.addScaledVector(aim, -aim.dot(tangent)).normalize();
    a.copy(hand).addScaledVector(Y, tonfa ? k * 0.28 : 0);
    b.copy(a).addScaledVector(aim, k * long * Math.cos(angle)).addScaledVector(tangent, k * long * Math.sin(angle));
    c.lerpVectors(a, b, staff ? -0.5 : -0.32);
    d.subVectors(b, a).add(c);
    span(grip, c, d, k, 1);
    if (!end || !links) return;
    const bend = whip - 0.51 * Math.cos(phase) * (1 - finish) + 0.53 * wind;
    c.copy(d).addScaledVector(aim, 0.64 * k * Math.cos(bend)).addScaledVector(tangent, 0.64 * k * Math.sin(bend));
    for (let j = 0; j < 4; j++) {
      a.lerpVectors(d, c, j / 4);
      b.lerpVectors(d, c, (j + 1) / 4);
      links.set(j, a, b, 0.23 * k, j % 2 ? 1.2 : 0);
    }
    const tipAngle = whip + wind * 1.24;
    a.copy(c).addScaledVector(aim, 0.94 * k * Math.cos(tipAngle)).addScaledVector(tangent, 0.94 * k * Math.sin(tipAngle));
    span(end, c, a, k, 1);
  };
  return () => {
    const t = s.t, dash = ease((t - 0.055) / 0.245);
    if (t < hit) {
      s.w.facing(f).negate();
      side.set(-f.z, 0, f.x);
      const far = s.w.heroBase(base).setY(0).distanceTo(spot.foot);
      heroOffset.copy(f).multiplyScalar(Math.max(0, far - 1.62 - 1.17 * s.big) * dash);
      heroOffset.addScaledVector(side, -1.13 * dash).setY(Math.sin(dash * Math.PI) * 0.31);
    }
    const p = clamp01((t - flash) / 0.15);
    mesh.visible = p < 1;
    mesh.position.copy(spot.mark).addScaledVector(f, -0.36);
    mesh.quaternion.copy(s.w.camera.quaternion);
    mesh.rotateZ(swing === 4 ? 1.59 : swing % 2 ? 2.76 : 0.42);
    mesh.scale.setScalar(size * (swing === 4 ? 1.55 : 0.91));
    u.uK!.value = p;
    u.uT!.value = t;
    return t >= 1.19 && s.home(1.19, 0.26);
  };
};
