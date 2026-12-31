import { Vector3 } from "three";
import { G, type Sculpt } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, piece } from "./gear-kit";
import { block, land, mix } from "./hunters-kit";
import { PLAYS } from "./plays";
import { card, clamp01, Y } from "./stage";

/** A fist as big as a person, knuckles along +Z, the sleeve going back into the ring. */
function fist(g: Sculpt, skin: string, sleeve: string): void {
  block(g, skin, [0, 0, 0], [0.95, 0.85, 0.8]);
  for (let i = 0; i < 4; i++) {
    block(g, skin, [-0.33 + i * 0.22, 0.12, 0.42], [0.2, 0.46, 0.3]);
    block(g, mix(skin, "#000000", 0.18), [-0.33 + i * 0.22, 0.3, 0.55], [0.16, 0.1, 0.06]);
  }
  block(g, skin, [-0.52, -0.18, 0.28], [0.22, 0.32, 0.5], [0, 18, 0]);
  block(g, skin, [0, 0, -0.65], [0.7, 0.62, 0.7]);
  g.add(G.rod(0.5, 0.5, 16), { color: sleeve, gloss: 0.6, at: [0, 0, -1.6], rot: [90, 0, 0], scale: [0.95, 1.4, 0.95] });
  g.add(G.ring(0.12), { color: "#ffffff", glow: 0.8, at: [0, 0, -0.95], scale: [1.0, 1.0, 1.2] });
}

/** The hero punches into a ring of light, a second one opens behind the rival, and a giant fist comes out of it. */
export const portal: Play = (s) => {
  const HIT = PLAYS.portal.lands!, PUNCH = 0.42, BACK = HIT + 0.14, END = HIT + 0.62, tint = s.r.el === "none" ? "#9a5cff" : s.tint, size = 0.8 + 1.0 * s.big;
  s.letGo();
  s.w.heroPose("stance");
  s.w.sound.power("rift");
  const near = s.draw("portal", card(), tint, 4), far = s.draw("portal", card(), tint, 4);
  const hand = piece(s, (g) => fist(g, "#ffcf9e", tint));
  const rims = [0, 1].map(() => piece(s, (g) => {
    g.add(G.ring(0.07), { color: tint, glow: 1, scale: [1.6, 1.6, 2] });
    g.add(G.ring(0.03), { color: "#ffffff", glow: 1, scale: [1.42, 1.42, 1] });
  }, {}));
  const a = s.me().addScaledVector(s.ahead(), 0.95).addScaledVector(s.side(), 0.18).addScaledVector(Y, 1.25);
  const b = new Vector3(), aim = new Vector3(), dir = new Vector3(), from = new Vector3(), look = new Vector3();
  const place = () => {
    // Above and behind the rival, a little to the right, so the fist comes down where the lens sees it.
    b.copy(s.mark()).addScaledVector(s.ahead(), 1.1 + 1.3 * s.big).addScaledVector(s.side(), 0.55 * size).addScaledVector(Y, 0.75 * size);
    aim.copy(s.mark()).addScaledVector(s.ahead(), 0.25 + s.big * 0.6);
    dir.subVectors(aim, b).normalize();
  };
  place();
  s.at(PUNCH - 0.33, () => (s.w.heroPose("punch"), s.w.sound.whoosh(1.2)));
  s.at(PUNCH, () => {
    s.w.sound.power("slash");
    s.sparks(a, 10, s.ahead(), [tint, "#ffffff"]);
    s.w.cam.shake(0.15);
  });
  s.at(HIT, () => {
    land(s, aim.clone(), 2);
    s.w.sound.blast(0.5);
    s.hit(1, true, aim.clone());
  });
  s.at(BACK + 0.25, () => s.w.sound.power("rift"));
  return () => {
    const t = s.t;
    if (t < HIT - 0.05) place();
    const close = 1 - ease((t - END + 0.22) / 0.22);
    near.mesh.position.copy(a);
    near.mesh.lookAt(look.copy(a).sub(s.ahead()));
    near.mesh.scale.setScalar(0.85);
    near.u.uK!.value = clamp01(t / 0.3);
    near.u.uOut!.value = 1 - ease((t - PUNCH - 0.25) / 0.2);
    near.u.uT!.value = t;
    far.mesh.visible = t > PUNCH - 0.15;
    far.mesh.position.copy(b);
    far.mesh.lookAt(look.copy(b).add(dir));
    far.mesh.scale.setScalar(1.35 * size);
    far.u.uK!.value = clamp01((t - PUNCH + 0.15) / 0.3);
    far.u.uOut!.value = close;
    far.u.uT!.value = t;
    rims.forEach((rim, i) => {
      const d = i ? far : near, k = i ? clamp01((t - PUNCH + 0.15) / 0.2) : clamp01(t / 0.2);
      rim.visible = d.mesh.visible;
      rim.position.copy(d.mesh.position);
      rim.quaternion.copy(d.mesh.quaternion);
      rim.rotateZ(t * 4);
      rim.scale.setScalar(d.mesh.scale.x * (1 - Math.pow(1 - k, 3)) * (i ? close : 1 - ease((t - PUNCH - 0.25) / 0.2)) + 0.001);
    });
    // Out of the ring at the speed of the punch, a moment on the rival, and back in.
    const out = Math.pow(clamp01((t - PUNCH) / (HIT - PUNCH)), 1.4) * (1 - ease((t - BACK) / 0.2));
    hand.visible = t > PUNCH && t < BACK + 0.22;
    from.copy(b).addScaledVector(dir, -1.4 * size);
    hand.position.lerpVectors(from, aim, out).addScaledVector(dir, -0.45 * size);
    hand.lookAt(look.copy(hand.position).add(dir));
    hand.rotateZ(0.3);
    hand.scale.setScalar(size * (1.1 + 0.3 * out));
    if (t > PUNCH && t < PUNCH + 0.25 && Math.random() < 0.5) s.sparks(a, 1, undefined, [tint, "#ffffff"]);
    s.w.squash(t > HIT && t < BACK ? 0.3 : 0);
    return t > END;
  };
};
