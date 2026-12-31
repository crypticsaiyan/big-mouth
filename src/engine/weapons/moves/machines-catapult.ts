import { Group, Vector3 } from "three";
import type { Play } from "./body";
import { ease, piece, pop } from "./gear-kit";
import { box, dye, follow, GOLD, INK, inView, IRON, knobs, lens, rod, shade, strut, wham } from "./heavy-kit";
import { model } from "./props";
import { PLAYS } from "./plays";
import { clamp01, out3 } from "./stage";

export const catapult: Play = s => {
  const hit = PLAYS.catapult.lands!, fire = hit - 0.47, size = 0.72 + s.big * 0.47;
  const view = lens(s), spot = follow(s, hit - 0.06), wood = "#a5521c", pale = "#e79339", bands = dye(s, "#b42211");
  const { sound, particles } = s.w;
  s.letGo();
  s.w.heroPose("raise");
  sound.hit("wood", 0.9);
  const engine = new Group();
  s.root.add(engine);
  const base = piece(s, g => {
    for (const f of [-1, 1]) {
      const x = f * 0.63;
      box(g, wood, [x, 0.6, -0.24], [0.31, 0.32, 3.33]);
      box(g, pale, [x, 1.18, 0.18], [0.29, 1.58, 0.32]);
      box(g, bands, [x, 1.88, 0.18], [0.36, 0.32, 0.39]);
      for (const z of [-1.43, 1.04]) {
        const axis = { rot: [0, 0, 90] as [number, number, number] };
        rod(g, INK.color, [f * 0.9, 0.52, z], 0.51, 0.29, axis, 16);
        rod(g, pale, [f * 1.06, 0.52, z], 0.43, 0.07, axis, 16);
        rod(g, wood, [f * 1.1, 0.52, z], 0.32, 0.07, axis, 16);
        for (let i = 0; i < 3; i++) box(g, pale, [f * 1.14, 0.52, z], [0.08, 0.72, 0.09], { rot: [60 * i, 0, 0] });
        rod(g, GOLD.color, [f * 1.22, 0.52, z], 0.14, 0.18, axis, 8);
        strut(g, wood, [x, 0.61, z], [x, 1.63, 0.18], 0.14, {}, 6);
      }
      knobs(g, wood, [x, 0.76, -0.76], 1, 3, 0.25);
    }
    for (const z of [-1.67, 0.98]) box(g, pale, [0, 0.53, z], [1.51, 0.27, 0.24]);
    rod(g, IRON.color, [0, 1.64, 0.18], 0.19, 1.91, { rot: [0, 0, 90] });
  });
  const arm = piece(s, g => {
    box(g, pale, [0, 0.61, 0], [0.34, 2.77, 0.31]);
    for (const y of [-0.5, 0.25, 1.34]) box(g, bands, [0, y, 0], [0.4, 0.19, 0.38]);
    box(g, wood, [0, -0.59, 0], [0.82, 0.58, 0.62]);
    box(g, wood, [0, 1.98, 0], [1.46, 1.16, 0.22]);
    for (const x of [-0.66, 0.66]) box(g, pale, [x, 1.98, 0.14], [0.19, 1.21, 0.44]);
    box(g, bands, [0, 2.5, 0.12], [1.5, 0.21, 0.37]);
  });
  const crank = piece(s, g => {
    for (const f of [-1, 1]) {
      rod(g, GOLD.color, [f, 0, 0], 0.33, 0.18, { rot: [0, 0, 90] }, 10);
      box(g, INK.color, [f * 1.12, 0.26, 0], [0.15, 0.74, 0.19]);
      rod(g, bands, [f * 1.31, 0.61, 0], 0.13, 0.44, { rot: [0, 0, 90] });
    }
  });
  engine.add(base, arm, crank);
  arm.position.set(0, 1.64, 0.18);
  crank.position.copy(arm.position);
  const park = s.me().setY(0).addScaledVector(view.right, 2.88 + s.big).addScaledVector(s.ahead(), -0.14);
  const rock = model("rock"), shadow = shade(s);
  s.root.add(rock);
  const from = new Vector3(), to = new Vector3(), pivot = new Vector3();
  const angle = -0.31;
  for (const time of [0.11, 0.21, 0.29, 0.36]) s.at(time, () => sound.piece(2));
  s.at(fire - 0.105, () => { sound.whoosh(1.8); s.w.heroPose("heave"); });
  s.at(fire, () => {
    arm.rotation.x = angle;
    arm.localToWorld(from.set(0, 1.95, 0.65));
    sound.hit("wood", 1.4);
    s.dust(park, 7);
    s.w.cam.shake(0.29);
  });
  s.at(hit, () => {
    s.w.impact(0.07, true);
    wham(s, spot.mark, 2, "stone");
    sound.boom();
    s.rubble(spot.foot, 14, 12);
    particles.ring(spot.foot, 3.5 * size, s.tint);
    particles.burst({ at: spot.mark, bit: "shard", color: ["#82736a", "#5b5149", "#c5ab91"], count: 12, size: 0.41, gravity: 24, speed: 9 });
    s.hit(1, true, spot.mark);
  });
  const trail = { at: rock.position, bit: "flame" as const, count: 4, color: ["#ff490b", "#ffb12b"], speed: 2, size: 0.59, gravity: -2, life: 0.29 };
  return () => {
    const t = s.t, age = t - hit, since = Math.max(0, t - fire), load = ease((t - 0.07) / 0.34);
    const recoil = Math.sin(since * 24) * Math.exp(-since * 8), leave = ease((t - 0.98) / 0.36);
    engine.position.copy(park).setY(-4.6 * size * leave);
    pivot.subVectors(spot.foot, park);
    if (t < fire) engine.rotation.y = Math.atan2(pivot.x, pivot.z) + 0.5;
    engine.scale.setScalar(size * pop(t / 0.24));
    engine.rotation.x = 0.09 * recoil;
    crank.rotation.x = -load * 10 + recoil;
    arm.rotation.x = -0.82 - load * 0.99 + (1.81 + angle) * ease((t - fire + 0.12) / 0.12) + 0.39 * recoil;
    const p = clamp01(since / (hit - fire)), smash = ease(age / 0.09);
    const width = size * (1.27 + 0.78 * out3(p)) * (1 - ease((age - 0.15) / 0.19)) * pop(t / 0.24);
    rock.scale.set(width, width * (1 - 0.32 * smash), width);
    if (t < fire) arm.localToWorld(rock.position.set(0, 1.95, 0.65));
    else {
      to.copy(spot.foot).setY(0.96 * size);
      rock.position.lerpVectors(from, to, p);
      rock.position.y += 4 * p * (1 - p) * 1.35 - 0.31 * smash * size;
      inView(s, rock.position, 0.81);
      rock.rotation.set(5 * p, p * 3, -p * 4);
    }
    if (s.r.el === "fire" && age < 0.04) particles.burst(trail);
    shadow.visible = t > fire && age < 0;
    shadow.position.copy(rock.position).setY(0.065);
    shadow.scale.setScalar(width * 0.49);
    s.w.squash(age < 0 ? 0 : 0.92 * (1 - ease((age - 0.11) / 0.2)));
    return age > 0.35;
  };
};
