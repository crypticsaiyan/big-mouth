import { Vector3 } from "three";
import { G, poly, type Sculpt } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, path, piece, pop, span, thud } from "./gear-kit";
import { RIDE } from "./gear-ride";
import { SKY } from "./gear-sky";
import { card, clamp01, rand, Y } from "./stage";

const STEEL = { color: "#c9d4e4", metal: 1, gloss: 1 }, DARK = { color: "#39414f", metal: 0.7, gloss: 0.7 };

/** Out in a wave, around the rival, tight, and the rival comes along. The pull itself is done by the ring. */
const whip: Play = (s) => {
  const { name, el } = s.r, LAND = 0.42, YANK = 0.66, BACK = 0.98, END = 1.34, LINE = 22, LOOP = 14;
  const lasso = /lasso|rope|cowboy/i.test(name), grapple = /grappl|grapple|hook ?shot/i.test(name);
  const chain = !lasso && !grapple && /chain|kusari|scorpion|over here|meat hook|hook/i.test(name);
  const fire = el === "fire" || /fire|flame|burn/i.test(name), glows = el !== "none" && !fire;
  s.letGo();
  s.w.heroPose("flick");
  s.w.sound.whoosh(1.3);
  if (chain || grapple) s.w.sound.power("chains");
  const thick = 0.21 + s.big * 0.1, look = { aura: glows ? 0.8 : 0.45, auraColor: glows ? s.tint : chain ? "#ffffff" : "#ffd9a0" };
  // Two links or two rope colors, turned against each other, read as a chain or a twisted rope.
  const link = (light: boolean) => (g: Sculpt) => {
    if (chain) g.add(G.ring(0.2), { ...(light ? STEEL : DARK), rot: [0, 90, 0], scale: [1.35, 0.85, 0.85] });
    else if (fire) g.add(G.rod(0.5, 0.5, 8), { color: light ? "#ffd04a" : "#ff6a14", glow: light ? 1 : 0.8, rot: [90, 0, 0], scale: [0.62, 1, 0.62] });
    else g.add(G.rod(0.5, 0.5, 8), { color: lasso ? (light ? "#d9a35c" : "#a8743a") : light ? "#7a4e2c" : "#4f321d", gloss: 0.3, wear: 1, rot: [90, 0, 0], scale: [0.6, 1, 0.6] });
  };
  const light = piece(s, link(true), look), dark = piece(s, link(false), look);
  const all = Array.from({ length: LINE + LOOP }, (_, i) => (i % 2 ? dark : light).clone());
  light.visible = dark.visible = false;
  for (const x of all) s.root.add(x);
  const tip = piece(s, (g) => {
    if (grapple) {
      g.add(G.rod(), { ...DARK, rot: [90, 0, 0], at: [0, 0, 0.2], scale: [0.12, 0.42, 0.12] });
      for (const a of [0, 120, 240]) {
        const r = (a * Math.PI) / 180;
        g.add(G.arc(0.1, Math.PI * 0.9), { ...STEEL, at: [Math.sin(r) * 0.16, Math.cos(r) * 0.16, 0.32], rot: [0, 90, 90 - a], scale: 0.42 });
      }
      g.add(G.cone(8), { ...STEEL, rot: [90, 0, 0], at: [0, 0, 0.5], scale: [0.16, 0.22, 0.16] });
    } else if (chain) {
      g.add(poly([[-0.16, 0], [0.16, 0], [0, 0.62]], 0.08, 0.025), { ...STEEL, rot: [90, 0, 0], at: [0, 0, 0.12] });
      g.add(G.ring(0.2), { color: "#ffc42e", metal: 1, gloss: 1, rot: [0, 90, 0], at: [0, 0, 0.06], scale: 0.3 });
      g.add(G.arc(0.12, Math.PI), { ...STEEL, at: [0, 0.12, 0.42], rot: [0, 90, 0], scale: 0.4 });
    } else if (!lasso) g.add(G.cone(8), { color: fire ? "#fff0a0" : "#2b1a10", glow: fire ? 1 : 0, rot: [90, 0, 0], at: [0, 0, 0.18], scale: [0.16, 0.42, 0.16] });
  }, look);
  tip.visible = !lasso;
  const a = new Vector3(), b = new Vector3(), end = new Vector3(), dots: Vector3[] = Array.from({ length: LINE + LOOP + 1 }, () => new Vector3());
  s.at(LAND, () => {
    const at = s.skin(0.05);
    // A small star, so the loop that closes around the waist stays in view.
    s.w.sound.power("crack");
    s.w.sound.smack(1);
    s.w.sound.hit(chain || grapple ? "metal" : "cloth", 1);
    s.w.cam.shake(0.35);
    s.w.cam.kick(3);
    s.w.particles.impact(at.addScaledVector(s.side(), 0.45).add(new Vector3(0, 0.4, 0)), 0.6 + s.big * 0.4, s.tint);
    s.sparks(s.mark(), 10, s.ahead().negate());
    s.w.particles.ring(s.mark(), 1.4 + s.big * 2, s.tint, 0.3);
    if (fire) s.w.particles.explode(s.mark(), 1 + s.big, s.tint, 0.5);
    s.hit(0.7, false, s.skin(0.05));
  });
  s.at(YANK, () => {
    s.w.heroPose("brace");
    s.w.sound.whoosh(1.5);
    s.w.sound.smack(0.6);
    s.w.cam.kick(4);
    s.w.cam.shake(0.3);
    s.rubble(s.foot().setY(0.15), 8, 6);
    s.hit(0.3, true);
  });
  return () => {
    const hand = s.hand("R"), mark = s.mark(), ahead = s.ahead(), side = s.side(), t = s.t;
    const fly = clamp01((t - 0.06) / (LAND - 0.06)), wrap = clamp01((t - LAND) / 0.1), back = ease((t - BACK) / (END - BACK - 0.06));
    const r = (0.36 + s.big * 0.75) * (1 + 1.3 * (1 - pop(wrap)) + back * 0.8), center = mark.clone().add(new Vector3(0, -0.05, 0));
    // The loop: spinning over the head of a lasso, then around the waist.
    for (let j = 0; j <= LOOP; j++) {
      const u = j / LOOP, p = dots[LINE + j]!;
      if (t < LAND && lasso) {
        const ang = u * Math.PI * 2 + t * 22, rr = 0.55 + s.big * 0.6;
        end.copy(hand).lerp(mark, ease(fly)).add(new Vector3(0, 0.5 + Math.sin(fly * Math.PI) * 1.1, 0));
        p.copy(end).addScaledVector(side, Math.cos(ang) * rr).addScaledVector(ahead, Math.sin(ang) * rr).add(new Vector3(0, Math.sin(ang) * 0.15, 0));
      } else if (t < LAND) p.copy(dots[LINE]!);
      else {
        const ang = u * Math.PI * 2.1 * (lasso ? 1 : wrap);
        p.copy(center).addScaledVector(ahead, -Math.cos(ang) * r).addScaledVector(side, Math.sin(ang) * r).add(new Vector3(0, u * 0.18 - 0.09, 0));
      }
    }
    // The line, a wave that runs out and is pulled straight once it has caught.
    const far = t < LAND ? end.copy(hand).lerp(mark, ease(fly)).add(new Vector3(0, Math.sin(fly * Math.PI) * 0.9, 0)).addScaledVector(side, Math.sin(fly * Math.PI) * 0.7) : end.copy(dots[LINE]!).lerp(hand, back * 0.9);
    if (lasso && t < LAND) far.copy(dots[LINE]!);
    const loose = t < LAND ? 1 - fly * 0.65 : clamp01(1 - (t - LAND) / 0.2) * 0.25;
    for (let i = 0; i <= LINE; i++) {
      const u = i / LINE, wave = Math.sin(u * Math.PI * 3 - t * 30) * Math.sin(u * Math.PI) * loose * 0.55;
      dots[i]!.copy(hand).lerp(far, u).addScaledVector(Y, wave - Math.sin(u * Math.PI) * 0.25 * loose).addScaledVector(side, wave * 0.5);
    }
    if (t >= LAND && back > 0) for (let j = 0; j <= LOOP; j++) dots[LINE + j]!.lerp(hand, back * 0.9);
    const shrink = 1 - back, show = t > 0.05 && t < END;
    for (const [i, x] of all.entries()) {
      x.visible = show && (i < LINE || lasso || t >= LAND);
      span(x, dots[i]!, dots[i + 1]!, thick * shrink * (chain ? 1.25 : 1) * (i >= LINE ? 1.35 : 1), chain ? 1.25 : 1.2);
      if (i % 2) x.rotateZ(Math.PI / 2);
    }
    const last = t < LAND ? dots[LINE]! : dots[LINE + LOOP]!, prev = t < LAND ? dots[LINE - 1]! : dots[LINE + LOOP - 1]!;
    tip.visible = !lasso && show;
    tip.position.copy(last);
    tip.lookAt(a.copy(last).add(b.subVectors(last, prev)));
    tip.scale.setScalar((0.9 + s.big * 0.6) * shrink + 0.001);
    if (fire && show && Math.random() < 0.8) s.w.particles.burst({ at: dots[Math.floor(Math.random() * (LINE + LOOP))]!.clone(), bit: "flame", count: 1, color: [s.tint, "#ffb52e"], speed: 1.2, size: 0.22, gravity: -4, drag: 2, grow: 1.3, life: 0.3 });
    if (t > LAND && t < YANK + 0.25 && Math.random() < 0.5) s.dust(s.foot().setY(0.1).addScaledVector(s.side(), rand(0.6)), 1, 3, 0.4);
    return t > END + 0.04;
  };
};

/** Spins out wide, hits, swings around behind the rival, hits again on the way home and is caught. */
const boomerang: Play = (s) => {
  const { name } = s.r, HIT = 0.45, AGAIN = 0.8, CATCH = 1.16;
  const kind = /shield|captain/i.test(name) ? "shield" : /bat/i.test(name) ? "bat" : /frisbee|disc|discus|tron/i.test(name) ? "disc" : /axe|guillotine|glaive|hammer/i.test(name) ? "glaive" : "wood";
  s.letGo();
  s.w.heroPose("throw");
  const gem = s.r.el === "none" ? "#ffc42e" : s.tint;
  const thing = piece(s, (g) => {
    if (kind === "shield") {
      // Rings of red and white around a blue middle, the plate dished like a real one.
      for (const [r, c] of [[1, "#d9262b"], [0.8, "#f4f4f6"], [0.6, "#d9262b"], [0.4, "#2a56c9"]] as const) g.add(G.rod(0.5, 0.5, 28), { color: c, metal: 0.5, gloss: 1, at: [0, (1 - r) * 0.06, 0], scale: [r, 0.07, r] });
      g.add(G.ball(16), { color: "#f4f4f6", metal: 0.4, gloss: 1, at: [0, 0.07, 0], scale: [0.22, 0.06, 0.22] });
      g.add(G.ring(0.08), { color: "#a9b4c6", metal: 1, gloss: 1, rot: [90, 0, 0], scale: 1.02 });
    } else if (kind === "disc") {
      g.add(G.rod(0.5, 0.45, 26), { color: s.r.el === "none" ? "#ffcf2a" : s.tint, gloss: 0.9, glow: s.r.el === "light" ? 0.8 : 0.1, scale: [0.95, 0.08, 0.95] });
      g.add(G.ring(0.12), { color: "#ffffff", gloss: 1, glow: 0.3, rot: [90, 0, 0], at: [0, 0.03, 0], scale: 0.98 });
      g.add(G.ring(0.2), { color: "#e8342c", gloss: 1, rot: [90, 0, 0], at: [0, 0.045, 0], scale: 0.42 });
    } else if (kind === "bat") {
      const wing: [number, number][] = [[0, 0.16], [0.18, 0.12], [0.3, 0.3], [0.5, 0.18], [0.78, 0.3], [0.66, 0.02], [0.5, -0.12], [0.36, -0.06], [0.2, -0.22], [0, -0.14]];
      for (const f of [1, -1]) g.add(poly(wing.map(([x, y]) => [x * f, y] as [number, number]), 0.07, 0.02), { color: "#1d2028", metal: 0.6, gloss: 0.9, rot: [90, 0, 0], scale: 1.25 });
      g.add(G.box(0.2), { color: gem, glow: 0.8, at: [0, 0.04, 0], scale: [0.14, 0.05, 0.14] });
    } else if (kind === "glaive") {
      g.add(G.ring(0.1), { color: "#c9d4e4", metal: 1, gloss: 1, rot: [90, 0, 0], scale: 0.7 });
      for (const a of [0, 120, 240]) g.add(poly([[0.3, -0.1], [0.75, 0.05], [0.3, 0.12]], 0.04, 0.012), { color: "#e4ecf6", metal: 1, gloss: 1, rot: [90, 0, a] });
      g.add(G.gem(1), { color: gem, glow: 0.9, scale: [0.24, 0.12, 0.24] });
    } else {
      // A bent wood boomerang with painted bands.
      const arm: [number, number][] = [[-0.08, -0.06], [0.08, -0.06], [0.82, 0.28], [0.86, 0.4], [0.74, 0.44], [0, 0.12], [-0.74, 0.44], [-0.86, 0.4], [-0.82, 0.28]];
      g.add(poly(arm, 0.1, 0.035), { color: "#b9773f", gloss: 0.5, rot: [90, 0, 0] });
      for (const f of [1, -1]) {
        g.add(G.box(0.2), { color: gem, glow: s.r.el === "none" ? 0.1 : 0.7, at: [f * 0.5, 0.055, -0.27], rot: [0, f * 24, 0], scale: [0.09, 0.03, 0.17] });
        g.add(G.box(0.2), { color: "#ffffff", at: [f * 0.66, 0.055, -0.35], rot: [0, f * 24, 0], scale: [0.05, 0.03, 0.15] });
      }
    }
  }, s.r.el === "none" ? {} : { aura: 0.7, auraColor: s.tint });
  const size = (kind === "shield" ? 0.8 : 1) * (1.3 + s.big * 0.9), round = kind !== "wood" && kind !== "bat";
  const pts = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()], at = new Vector3(), was = new Vector3();
  // Out on the open side of the picture, where the body of the thrower does not hide it.
  const times = [0.06, 0.26, HIT, 0.62, AGAIN, 0.98, CATCH], turn = s.side().dot(new Vector3(1, 0, 0).applyQuaternion(s.w.camera.quaternion)) > 0 ? 1 : -1;
  const lit = { a: false, b: false }, blur = s.draw("hoop", card(), "#ffffff", 7);
  s.at(0.06, () => (s.w.sound.whoosh(1.4), s.w.sound.blade()));
  s.at(HIT, () => {
    thud(s, s.skin(0.1), 1.2, kind === "wood" || kind === "disc" ? "wood" : "metal");
    s.hit(0.7, false);
  });
  s.at(AGAIN, () => {
    thud(s, s.skin(0.2), 0.7, kind === "wood" || kind === "disc" ? "wood" : "metal");
    s.hit(0.3, true);
  });
  s.at(CATCH, () => {
    s.w.sound.smack(0.4);
    s.w.particles.ring(s.hand("R"), 1.2, s.tint, 0.25, s.w.camera.quaternion);
    s.sparks(s.hand("R"), 6);
    s.w.heroPose("stance");
  });
  return () => {
    // The path is rebuilt every frame from where the two stand now, so it still finds a rival who runs.
    const hand = s.hand("R"), mark = s.mark(), side = s.side().multiplyScalar(turn), ahead = s.ahead(), far = hand.distanceTo(mark), w = 1.6 + far * 0.3;
    pts[0]!.copy(hand);
    pts[1]!.lerpVectors(hand, mark, 0.5).addScaledVector(side, w).add(new Vector3(0, 0.5, 0));
    pts[2]!.copy(mark);
    pts[3]!.copy(mark).addScaledVector(ahead, 1.6 + s.big).addScaledVector(side, -1.4 - s.big).add(new Vector3(0, 0.3, 0));
    pts[4]!.copy(mark).add(new Vector3(0, 0.2, 0));
    pts[5]!.lerpVectors(mark, hand, 0.5).addScaledVector(side, -w * 0.8).add(new Vector3(0, 0.4, 0));
    pts[6]!.copy(hand);
    was.copy(at);
    path(pts, times, s.t, at);
    if (s.t < times[0]!) at.copy(hand);
    const flying = s.t < CATCH;
    thing.visible = flying || s.t < CATCH + 0.12;
    thing.position.copy(flying ? at : s.hand("R"));
    // Half turned to the lens, so the flat face shows while it spins.
    thing.lookAt(s.w.camera.position);
    thing.rotateX(Math.PI * 0.3);
    thing.rotateZ(0.25 * turn);
    thing.rotateY(-s.t * (round ? 22 : 28) * turn);
    thing.scale.setScalar(size * (flying ? pop((s.t - 0.04) / 0.2) : clamp01((CATCH + 0.12 - s.t) / 0.12)));
    // A white ring of speed around it, so the spin reads from afar.
    blur.mesh.visible = flying && s.t > times[0]! + 0.04;
    blur.mesh.position.copy(at);
    blur.mesh.quaternion.copy(s.w.camera.quaternion);
    blur.mesh.rotateZ(-s.t * 14 * turn);
    blur.mesh.scale.setScalar(size * 0.62);
    blur.u.uK!.value = 0.45;
    blur.u.uT!.value = s.t;
    if (flying && s.t > times[0]!) {
      s.w.particles.burst({ at: at.clone(), bit: "star", count: 1, color: [s.tint, "#ffffff"], speed: 0.5, size: 0.3, gravity: 0, life: 0.18 });
      if (Math.random() < 0.5) s.w.particles.burst({ at: at.clone().lerp(was, 0.5), bit: "puff", count: 1, color: "#ffffff", speed: 0.4, size: 0.24, gravity: 0, drag: 3, grow: 1.4, life: 0.3 });
      if (s.r.el !== "none" && Math.random() < 0.5) s.w.particles.element(s.r.el, at, 1, 0.5);
      if (!lit.a && s.t > 0.3) {
        lit.a = true;
        s.w.sound.whoosh(0.9);
      }
      if (!lit.b && s.t > 0.9) {
        lit.b = true;
        s.w.sound.whoosh(0.9);
      }
    }
    return s.t > CATCH + 0.2;
  };
};

/** Things with ropes, engines and edges, and what falls from the sky. */
export const GEAR = { whip, boomerang, ...RIDE, ...SKY } satisfies Record<string, Play>;
