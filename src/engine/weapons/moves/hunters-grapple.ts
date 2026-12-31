import { Vector3 } from "three";
import { crater, type Play } from "./body";
import { ease } from "./gear-kit";
import { land } from "./hunters-kit";
import { PLAYS } from "./plays";
import { card, clamp01, type MoveStage } from "./stage";

type Hold = "throw" | "choke" | "drop";
const holdOf = (name: string): Hold => (/choke|sleeper|head ?lock|arm ?bar/i.test(name) ? "choke" : /rko|stunner/i.test(name) ? "drop" : "throw");

/** Close enough to take hold of: much closer than a punch. */
function close(s: MoveStage, arrive: number, hop = 0, aside = 0): void {
  const far = s.w.heroBase(new Vector3()).setY(0).distanceTo(s.foot()), k = ease(s.t / arrive);
  // A throw is done side by side, so the rival stays in the picture.
  s.w.heroOffset.copy(s.ahead()).multiplyScalar(Math.max(0, far - 0.55 - 1.45 * s.big) * k).addScaledVector(s.side(), -aside * k).setY(hop);
}

/** The arc the rival takes over the hip, drawn across them. */
function arc(s: MoveStage, from: number, tilt: number, size: number) {
  const { mesh, u } = s.draw("slash", card(), s.r.el === "none" ? "#ffffff" : s.tint, 9);
  s.every.push(() => {
    const k = (s.t - from) / 0.34;
    mesh.visible = k > 0 && k < 1;
    mesh.position.copy(s.mark()).setY(s.mark().y * 1.1);
    mesh.quaternion.copy(s.w.camera.quaternion);
    mesh.rotateZ(tilt);
    mesh.scale.setScalar(size * (0.6 + 0.5 * s.big));
    u.uK!.value = clamp01(k);
    u.uT!.value = s.t;
  });
}

/** Grab and throw over the hip into the floor. A choke squeezes three times, an RKO jumps and drives them down. */
export const grapple: Play = (s) => {
  const HIT = PLAYS.grapple.lands!, GRAB = 0.18, hold = holdOf(s.r.name), STAY = hold === "choke" ? HIT + 0.42 : HIT + 0.28;
  const squeezes = [HIT, HIT + 0.16, HIT + 0.32], share = [0.4, 0.3, 0.3];
  s.letGo();
  s.w.heroPose("tackle");
  s.w.sound.whoosh(1.1);
  s.dust(s.me().setY(0.12), 5, 5, 0.5);
  s.at(GRAB, () => {
    s.w.sound.hit("flesh", 0.7);
    s.w.sound.smack(0.5);
    s.w.cam.shake(0.12);
    s.w.heroPose(hold === "choke" ? "heave" : hold === "drop" ? "dive" : "chop");
  });
  if (hold === "throw") {
    arc(s, HIT - 0.2, 0.15, 3);
    s.at(HIT - 0.16, () => s.w.sound.whoosh(1.6));
  }
  if (hold === "drop") s.at(HIT - 0.12, () => (s.w.heroPose("ground"), s.w.sound.whoosh(1.4)));
  const slam = () => {
    const at = s.mark().setY(Math.min(0.5, s.mark().y));
    land(s, at, 2);
    crater(s, s.foot(), 1.5 + s.big * 1.4);
    s.w.sound.boom();
    s.hit(1, true, at);
  };
  if (hold === "choke") squeezes.forEach((t, i) => s.at(t, () => {
    const at = s.mark().setY(s.mark().y * 1.35);
    s.w.sound.smack(0.6 + i * 0.2);
    s.w.cam.shake(0.12 + i * 0.06);
    s.w.particles.burst({ at, bit: "star", count: 5 + i * 2, color: ["#ffe45a", "#ffffff"], speed: 4, size: 0.3, gravity: 0, drag: 2, life: 0.45 });
    if (i === 2) land(s, at, 1.4);
    s.hit(share[i]!, i === 2, at);
  }));
  else s.at(HIT, slam);
  if (hold === "choke") s.at(STAY - 0.08, () => (s.w.heroPose("shove"), s.w.sound.whoosh(1)));
  const lifted = new Vector3();
  return () => {
    const t = s.t;
    // Up over the hip, head over heels, and down flat on the back where they stood. Then the legs follow.
    if (hold === "throw" && t > GRAB && t < HIT + 0.2) {
      const k = clamp01((t - GRAB) / (HIT - GRAB)), up = Math.sin(Math.PI * Math.pow(k, 0.8));
      s.w.toss?.(lifted.copy(s.ahead()).multiplyScalar(-1.1 * up).setY(1.5 * up), Math.PI * (t < HIT ? 1.5 * ease(k) : 1.5 + 0.5 * ease((t - HIT) / 0.2)));
    }
    // Pulled up long and thin, then flat on the floor. A choke only wobbles.
    if (hold === "choke") s.w.squash(t > GRAB && t < STAY ? 0.12 + 0.1 * Math.sin(t * 38) : 0);
    else s.w.squash(t < HIT ? -0.32 * ease((t - GRAB) / (HIT - GRAB - 0.08)) : 0.75 * Math.exp(-(t - HIT) * 5));
    if (t < STAY) {
      const jump = hold === "drop" ? Math.sin(clamp01((t - GRAB) / (HIT - GRAB)) * Math.PI) * 1.1 : hold === "throw" ? Math.sin(clamp01((t - GRAB) / (HIT - GRAB)) * Math.PI) * 0.15 : 0;
      close(s, GRAB, jump, hold === "drop" ? 0 : 0.55 + 0.4 * s.big);
      return false;
    }
    return s.home(STAY, 0.26);
  };
};
