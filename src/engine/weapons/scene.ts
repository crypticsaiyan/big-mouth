import { Group, Vector3 } from "three";
import { beatsOf } from "../../../shared/scene";
import type { Recipe } from "../../../shared/recipe";
import type { ActWorld } from "./attacks";
import type { BuiltWeapon } from "./builder";
import { strikeSet } from "./live";
import { startEffect, type Fx, type Stagehand } from "./powers";

const CLOSE = 0.32;
/** Seconds a broken world needs to fall down. */
const GLASS = 1.05;
/** The hero shouts the name first. Everybody in a cartoon does. */
const CALL = 0.95;

/** Plays a power the way a drawn film would: the shout, the wide shot, each beat on its cue, then the world it opened breaks. */
export function playScene(w: ActWorld, weapon: BuiltWeapon, recipe: Recipe): (dt: number) => boolean {
  const beats = beatsOf(recipe);
  const root = new Group();
  w.root.add(root);
  const hand: Stagehand = { w: { ...w, clear: () => (closing ||= 0.001) }, weapon, recipe, root };
  const live: { fx: Fx; t: number; hit: number }[] = [];
  let next = 0;
  let wait = 0;
  let time = 0;
  /** Seconds since the world began to close, 0 while it is open. */
  let closing = 0;
  let struck = 0;
  let wide = false;
  const from = w.hold(new Vector3());
  const size = weapon.root.scale.x;
  w.pin(CALL + 0.4);
  w.heroPose("call");
  w.title("call", recipe.name, "", beats.find((b) => b.color !== "#ffffff")?.color ?? "#8a5cff");
  w.sound.power("charge");
  {
    // Low and close, looking up at the hero with the evening sky behind.
    const hero = w.heroBase(new Vector3()), f = w.facing(new Vector3()), side = new Vector3(f.z, 0, -f.x);
    const at = (ahead: number, out: number, y: number) => hero.clone().addScaledVector(f, -ahead).addScaledVector(side, out).setY(y);
    w.shoot({ from: at(3.4, 1.5, 0.75), to: at(2.7, 1.1, 0.95), look: hero.clone().setY(1.75), lookTo: hero.clone().setY(1.95), fov: 46, fovTo: 40, time: CALL, hold: true });
  }

  const land = (last: boolean) => {
    struck++;
    // The final hit carries half of the damage, so every scene ends on its biggest number.
    const others = total() - 1;
    w.strike(last ? (others ? 0.5 : 1) : 0.5 / others, w.bossAim(new Vector3()).addScaledVector(w.facing(new Vector3()), 0.8), last);
  };
  // Beats start one by one, so later hits are guessed until every beat is on stage.
  const total = () => Math.max(struck + 1, live.reduce((n, x) => n + x.fx.hits.length, 0) + (beats.length - next) * 2);
  const finished = () => next >= beats.length && live.every((x) => x.hit >= x.fx.hits.length);

  return (dt) => {
    time += dt;
    // The thing you said dissolves into the power.
    const k = Math.min(1, time / 0.3);
    weapon.root.position.copy(from).setY(from.y + k * 0.6);
    weapon.root.rotation.y += dt * 26;
    weapon.root.scale.setScalar(Math.max(0.001, size * (1 - k * k)));
    if (k >= 1) weapon.root.visible = false;
    if (time < CALL) {
      w.rays(0.3);
      return false;
    }
    if (!wide) {
      wide = true;
      // Behind the hero, low, both in the picture.
      const hero = w.heroBase(new Vector3()), f = w.facing(new Vector3()), side = new Vector3(f.z, 0, -f.x), boss = w.bossAim(new Vector3());
      const at = (back: number, out: number, y: number) => hero.clone().addScaledVector(f, back).addScaledVector(side, out).setY(y);
      const look = hero.clone().lerp(boss, 0.72).setY(boss.y * 0.82);
      w.shoot({ from: at(4.8, 2.6, 1.25), to: at(3.9, 2.2, 1.15), look, lookTo: look.clone(), fov: 52, fovTo: 49, time: 3.4, hold: true });
    }
    wait -= dt;
    if (wait <= 0 && next < beats.length) {
      const fx = startEffect(hand, beats[next++]!);
      live.push({ fx, t: 0, hit: 0 });
      wait = fx.lead;
    }
    const world = !w.stays && live.some((x) => x.fx.world);
    for (const x of live) {
      x.t += dt;
      // A world does not fade. It is gone at once, and its last picture falls down in pieces.
      const out = x.fx.stay && closing ? (x.fx.world ? (closing > 0.002 && !w.stays ? 0 : 1) : Math.max(0, 1 - closing / CLOSE)) : 1;
      x.fx.update(x.t, dt, out);
      while (x.hit < x.fx.hits.length && x.t >= x.fx.hits[x.hit]!) {
        x.hit++;
        land(finished());
      }
    }
    if (closing) {
      closing += dt;
      if (world) w.cinema.glass = closing > 0.002 ? closing : 0;
    } else if (finished() && wait <= 0 && live.every((x) => x.fx.stay || x.t >= x.fx.life)) {
      closing = 0.001;
    }
    if (closing === 0.001 && world) {
      w.keepFrame();
      w.sound.power("shatter");
      w.cam.shake(0.7);
    }
    if (!closing || closing < (world ? GLASS : CLOSE) || !live.every((x) => x.fx.stay || x.t >= x.fx.life)) return false;

    w.cinema.reset();
    w.squash(0);
    w.release();
    strikeSet(root);
    // A domain and a stopped clock hit nobody, but whoever waits for the end of the word has to hear about it.
    if (!struck) w.strike(1, w.bossAim(new Vector3()), true);
    return true;
  };
}
