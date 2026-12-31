import { Group, Vector3 } from "three";
import { bevel, poly, type Sculpt } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, piece, pop } from "./gear-kit";
import { box, dye, GOLD, hazard, INK, IRON, knobs, rod, shineOf, STEEL, strut, wham } from "./heavy-kit";
import { PLAYS } from "./plays";
import { runUp } from "./machines-kit";
import { clamp01 } from "./stage";

const rubber = "#161526", glass = "#133049", chrome = "#c2d6e4", lamp = "#fffcaf";

function bike(g: Sculpt, color: string) {
  box(g, INK.color, [0, 0.69, -0.06], [0.63, 0.54, 1.05]);
  box(g, color, [0, 1.11, 0.27], [0.76, 0.54, 0.83], { rot: [-15, 0, 0] }, 0.13);
  box(g, rubber, [0, 1.07, -0.48], [0.63, 0.17, 1.08]);
  box(g, color, [0, 1.09, -1.01], [0.62, 0.26, 0.67], { rot: [17, 0, 0] });
  box(g, "#ff1e09", [0, 1.15, -1.34], [0.4, 0.17, 0.07], { glow: 0.8 });
  box(g, color, [0, 1.07, 1.03], [0.51, 0.13, 0.73], { rot: [10, 0, 0] });
  rod(g, INK.color, [0, 1.41, 0.83], 0.28, 0.42, { rot: [85, 0, 0] });
  rod(g, lamp, [0, 1.42, 1.06], 0.22, 0.08, { rot: [85, 0, 0], glow: 0.92 });
  strut(g, chrome, [-0.59, 1.59, 0.66], [0.59, 1.59, 0.66], 0.064);
  for (const f of [-1, 1]) {
    strut(g, chrome, [f * 0.22, 0.47, 1.04], [f * 0.22, 1.6, 0.66], 0.079, STEEL);
    strut(g, IRON.color, [f * 0.21, 0.47, -1.04], [f * 0.21, 0.66, 0.28], 0.11);
    strut(g, chrome, [f * 0.37, 0.52, -0.2], [f * 0.37, 0.87, -1.49], 0.097, STEEL);
    rod(g, chrome, [f * 0.33, 0.71, 0.24], 0.21, 0.09, { rot: [0, 0, 90] }, 10);
    strut(g, "#315997", [f * 0.29, 1.22, -0.41], [f * 0.42, 0.98, 0.02], 0.16);
    box(g, rubber, [f * 0.43, 0.76, 0], [0.26, 0.5, 0.34], { rot: [-19, 0, 0] });
    strut(g, color, [f * 0.31, 1.71, -0.13], [f * 0.52, 1.39, 0.19], 0.156);
    strut(g, rubber, [f * 0.52, 1.39, 0.19], [f * 0.47, 1.59, 0.66], 0.124);
    box(g, GOLD.color, [f * 0.47, 1.59, 0.66], [0.25, 0.24, 0.23]);
  }
  box(g, color, [0, 1.51, -0.28], [0.7, 0.73, 0.45], { rot: [26, 0, 0] });
  box(g, "#f9f5ee", [0, 1.57, -0.51], [0.27, 0.5, 0.07], { rot: [26, 0, 0] });
  rod(g, GOLD.color, [0, 1.88, -0.08], 0.23, 0.3);
  box(g, rubber, [0, 2.16, 0.02], [0.75, 0.74, 0.77], {}, 0.18);
  box(g, color, [0, 2.36, 0.02], [0.81, 0.44, 0.87], {}, 0.19);
  box(g, "#83eaff", [0, 2.13, 0.19], [0.79, 0.25, 0.61], { gloss: 1 });
  box(g, color, [0, 1.92, 0.27], [0.75, 0.19, 0.59]);
  box(g, "#ffdd36", [0, 2.55, 0.03], [0.16, 0.08, 0.64]);
  box(g, "#ffde13", [0, 1.91, -0.73], [0.26, 0.11, 1.29], { rot: [14, 0, 0] });
}

function car(g: Sculpt, color: string, race: boolean, truck: boolean) {
  const y = truck ? 1.04 : 0.43, roof = race ? 0.43 : 0.66;
  box(g, color, [0, y + 0.22, 0], [1.65, 0.55, 3.22], {}, 0.11);
  box(g, INK.color, [0, y - 0.09, 0], [1.62, 0.19, 3.29]);
  g.add(poly([[-1.13, 0], [0.94, 0], [truck ? 0.56 : 0.16, roof], [-0.91, roof]], 1.39, 0.05), { color: glass, rot: [0, -90, 0], at: [0, y + 0.49, 0] });
  box(g, color, [0, y + 0.52 + roof, -0.3], [1.47, 0.13, truck ? 1.73 : 1.25]);
  knobs(g, color, [0, y + 0.58 + roof, -0.32], 4, 3, 0.32);
  box(g, INK.color, [0, y + 0.19, 1.61], [0.83, 0.29, 0.08]);
  for (const f of [-1, 1]) {
    box(g, "#ff200e", [f * 0.57, y + 0.21, -1.62], [0.39, 0.21, 0.09], { glow: 0.6 });
    box(g, lamp, [f * 0.62, y + 0.24, 1.62], [0.32, 0.22, 0.11], { glow: 0.8 });
    box(g, color, [f * 0.71, y + 0.69, -0.41], [0.08, 0.58, 0.12]);
    if (race) {
      box(g, "#fff8d9", [f * 0.21, y + 0.501, 1.29], [0.18, 0.04, 0.59]);
      box(g, "#fff8d9", [f * 0.84, y + 0.28, 0], [0.04, 0.16, 3.05]);
      box(g, INK.color, [f * 0.56, y + 0.68, -1.42], [0.1, 0.49, 0.17]);
    }
    if (truck) {
      for (const z of [-1, 1]) strut(g, GOLD.color, [f * 0.92, 0.65, z], [f * 0.55, 1.12, z * 0.4], 0.13);
      rod(g, chrome, [f * 0.53, 1.95, -1.33], 0.125, 1.17);
    }
  }
  if (race) box(g, rubber, [0, y + 0.93, -1.41], [1.93, 0.12, 0.52], { rot: [11, 0, 0] });
  else box(g, "#fff5ad", [0, y + 0.16, -1.63], [0.49, 0.21, 0.08]);
}

function work(g: Sculpt, color: string, dozer: boolean) {
  box(g, INK.color, [0, 0.59, 0], [1.37, 0.41, 2.89]);
  box(g, color, [0, 1, -0.07], [1.4, 0.62, 2.7]);
  box(g, glass, [0, 1.8, -0.62], [1.22, 1.12, 1.17]);
  for (const f of [-1, 1]) {
    for (const z of [-1.16, -0.1]) box(g, color, [f * 0.61, 1.8, z], [0.14, 1.17, 0.14]);
    box(g, color, [f * 0.88, 1.54, -0.87], [0.64, 0.15, 1.39]);
    box(g, lamp, [f * 0.5, 1.13, 1.29], [0.25, 0.24, 0.09], { glow: 0.6 });
    if (dozer) {
      box(g, rubber, [f * 0.87, 0.45, 0], [0.58, 0.89, 2.91], {}, 0.23);
      strut(g, chrome, [f * 0.68, 1.23, 0.21], [f * 0.81, 0.53, 1.71], 0.12);
    }
  }
  box(g, color, [0, 2.38, -0.62], [1.57, 0.19, 1.54]);
  knobs(g, color, [0, 2.48, -0.62], 4, 4, 0.35);
  rod(g, "#ff6006", [0, 2.63, -0.47], 0.16, 0.23, { glow: 0.62 });
  rod(g, INK.color, [0.46, 1.78, 0.84], 0.097, 1.05);
  box(g, INK.color, [0, 1, 1.31], [0.65, 0.56, 0.12]);
  if (dozer) {
    box(g, color, [0, 0.65, 1.69], [2.94, 1.16, 0.22], { rot: [8, 0, 0] });
    hazard(g, [0, 1.18, 1.75], [2.99, 0.22, 0.28], 13, 0);
    box(g, chrome, [0, 0.14, 1.85], [3.03, 0.16, 0.62]);
  }
}

export const biker: Play = s => {
  const { name, el } = s.r, hit = PLAYS.biker.lands!, truck = /truck/i.test(name), dozer = /dozer/i.test(name), tractor = /tractor/i.test(name);
  const race = /rac|sport|drift/i.test(name) && !tractor, motor = !truck && !dozer && !tractor && !/car|drift|run/i.test(name);
  const color = dye(s, truck ? "#b526ed" : tractor ? "#4ca521" : dozer ? "#ffb500" : race ? "#ff2617" : motor ? "#ef3021" : "#1697ec");
  const size = (truck || dozer || tractor ? 0.77 : 0.91) + 0.37 * s.big, road = runUp(s, hit, size * (dozer ? 2.2 : 1.58));
  const { particles, sound } = s.w;
  s.letGo();
  s.w.heroPose("call");
  sound.buzz();
  const body = new Group();
  s.root.add(body);
  body.add(piece(s, g => {
    if (motor) bike(g, color);
    else if (dozer || tractor) work(g, color, dozer);
    else car(g, color, race, truck);
  }, shineOf(s)));
  const axles = (dozer ? [-1, 0, 1] : [-1.04, 1.04]).map(z => {
    const r = motor ? 0.47 : truck ? 0.78 : tractor && z < 0 ? 0.71 : dozer ? 0.4 : 0.45;
    const wheel = piece(s, g => {
      for (const x of motor ? [0] : [-1, 1]) {
        const offset = x * (truck ? 1.05 : dozer ? 1.16 : 0.86), w = motor ? 0.32 : truck ? 0.69 : dozer ? 0.13 : 0.45;
        const disc = (tint: string, radius: number, depth: number) => rod(g, tint, [offset, 0, 0], radius, depth, { rot: [0, 0, 90] }, 16);
        disc(rubber, r, w);
        disc(truck || tractor || dozer ? GOLD.color : chrome, r * 0.68, w + 0.04);
        disc(INK.color, r * 0.49, w + 0.06);
        for (let i = 0; i < 3; i++) box(g, motor ? color : chrome, [offset, 0, 0], [w + 0.086, r, 0.084], { rot: [60 * i, 0, 0] });
        if (truck || tractor) for (let i = 0; i < 14; i++) {
          const a = Math.PI * i / 7;
          g.add(bevel(0.03, w + 0.05, 0.09, 0.18), { color: "#302e38", at: [offset, r * Math.cos(a), r * Math.sin(a)], rot: [i * 180 / 7, 0, 0] });
        }
      }
    });
    wheel.position.set(0, r, z);
    body.add(wheel);
    return { wheel, r };
  });
  const exhaust = { bit: el === "fire" ? "flame" as const : "puff" as const, color: el === "fire" ? ["#ff7920", "#ff4611"] : ["#e3ddd3", "#89858a"],
    at: new Vector3(), toward: new Vector3(), speed: 4, count: 2, size: 0.33, grow: 1.51, life: 0.35, gravity: -1.2 };
  s.at(0.21, () => { s.w.heroPose("command"); sound.rocket(0.9); });
  s.at(0.48, () => sound.buzz());
  s.at(hit, () => {
    s.w.impact(0.056, true);
    wham(s, road.spot.mark, truck || dozer ? 2.4 : 1.73);
    sound.boom();
    s.rubble(road.spot.foot, 9);
    s.sparks(road.spot.mark, 13, road.way);
    s.hit(1, true, road.spot.mark);
  });
  return () => {
    const t = s.t, age = t - hit, yaw = road.step(t), k = size * pop(t / 0.22) * (1 - ease((age - 0.34) / 0.18));
    const wheelie = (motor ? 0.66 : truck ? 0.31 : 0.05) * ease((t - 0.19) / 0.24) * (1 - ease((age + 0.12) / 0.23));
    const jump = Math.sin(clamp01(age / 0.34) * Math.PI) * (dozer ? 0.07 : 0.51);
    body.position.copy(road.at).setY(k * (jump + 1.04 * Math.sin(wheelie) + axles[0]!.r * (1 - Math.cos(wheelie))));
    body.rotation.set(-wheelie, yaw, 0, "YXZ");
    body.scale.setScalar(k);
    for (const axle of axles) axle.wheel.rotation.x = (t * 3 + t * t * 7) / axle.r;
    if (t > 0.1 && age < 0.33) {
      body.localToWorld(exhaust.at.set(0, motor ? 0.78 : 0.26, -1.48));
      exhaust.toward.copy(road.way).negate().setY(0.27);
      particles.burst(exhaust);
    }
    return age > 0.52;
  };
};
