import { Matrix4, Mesh, type BufferGeometry } from "three";
import type { BackId, HatId, Outfit } from "../../../shared/outfit";
import type { Body } from "../actors/body";
import { slim } from "../gfx/detail";
import { matter } from "../gfx/matter";
import { bevel, cutout, G, lathe, matrixOf, noodle, poly, Sculpt } from "../gfx/sculpt";

const GOLD = "#ffc42e", RED = "#f2303f", CREAM = "#fff4e2", DARK = "#33304a", STEEL = "#c4cbe0", ORANGE = "#ff7d14";

const tile = bevel(0.12, 1, 1, 1);

/** Hats are built for a head one unit wide on each side, with the top of the head at zero. */
const HAT: Record<Exclude<HatId, "none">, (s: Sculpt, m: Matrix4) => void> = {
  cone(s, m) {
    s.add(tile, { at: [0, -0.305, 0], scale: [2.07, 0.08, 2.07], color: DARK }, m);
    s.add(tile, { at: [0, -0.22, 0], scale: [2.05, 0.18, 2.05], color: ORANGE }, m);
    s.add(lathe([[0.82, -0.2], [0.13, 1.85], [0.001, 1.9]], 28, true), { color: ORANGE }, m);
    s.add(lathe([[0.14, 1.77], [0.16, 1.8], [0.16, 1.88], [0.085, 1.9]], 20), { color: ORANGE, gloss: 0.6 }, m);
    s.add(G.rod(), { at: [0, 1.901, 0], scale: [0.17, 0.006, 0.17], color: DARK }, m);
    for (const [y, h] of [[0.35, 0.36], [1.0, 0.28]] as const) s.add(lathe([[0.83 - (y + 0.2) * 0.337, y], [0.83 - (y + h + 0.2) * 0.337, y + h]], 28), { color: CREAM }, m);
  },
  crown(s, m) {
    s.add(lathe([[0.92, -0.35], [1.0, 0.3], [0.9, 0.3], [0.82, -0.35], [0.92, -0.35]], 30), { color: GOLD, metal: 1, gloss: 1 }, m);
    s.add(lathe([[0.94, -0.35], [0.98, -0.31], [0.98, -0.22], [0.94, -0.19]], 32), { color: "#ffe778", metal: 1 }, m);
    s.add(lathe([[0.98, 0.21], [1.03, 0.24], [1.03, 0.3], [0.96, 0.32]], 32), { color: "#fff2a4", metal: 1 }, m);
    const point = poly([[-0.42, 0], [0, 0.72], [0.42, 0]], 0.12, 0.03);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), turn = (a * 180) / Math.PI;
      s.add(point, { at: [x * 0.93, 0.24, z * 0.93], rot: [0, turn, 0], color: GOLD, metal: 1, gloss: 1 }, m);
      s.add(G.ball(12), { at: [x * 0.97, 1.0, z * 0.97], scale: 0.24, color: RED, gloss: 1 }, m);
      s.add(G.rod(0.5, 0.5, 4), { at: [x, 0.014, z], rot: [90, 0, -turn], scale: [0.42, 0.065, 0.42], color: "#a95c1b", metal: 1 }, m);
      s.add(G.gem(0), { at: [x * 1.06, 0.02, z * 1.06], rot: [0, turn, 45], scale: 0.26, color: i % 2 ? "#28d2f5" : RED, gloss: 1 }, m);
    }
  },
  propeller(s, m) {
    const panels = [RED, GOLD, "#28a8ff", "#3ccf6a"];
    for (let i = 0; i < 8; i++) {
      const g = lathe([[1.06, -0.3], [1.04, 0.0], [0.86, 0.38], [0.5, 0.62], [0.001, 0.7]], 6);
      // One slice of the dome per color.
      const p = g.getAttribute("position");
      for (let v = 0; v < p.count; v++) {
        const r = Math.hypot(p.getX(v), p.getZ(v)), a = Math.atan2(p.getX(v), p.getZ(v));
        const b = ((a < -1e-4 ? a + Math.PI * 2 : a) / (Math.PI * 2)) * (Math.PI / 4) + (i * Math.PI) / 4;
        p.setXYZ(v, Math.sin(b) * r, p.getY(v), Math.cos(b) * r);
      }
      g.computeVertexNormals();
      s.add(g, { color: panels[i % 4]! }, m);
    }
    s.add(cutout((p) => { p.absarc(0, 0, 1.06, 0.4, Math.PI - 0.4, false); p.bezierCurveTo(-0.9, 1.6, 0.9, 1.6, Math.cos(0.4) * 1.06, Math.sin(0.4) * 1.06); }, 0.1, 0.03), { at: [0, -0.26, 0], rot: [82, 0, 0], color: RED }, m);
    s.add(lathe([[1.06, -0.32], [1.08, -0.29], [1.08, -0.2], [1.04, -0.17]], 32), { color: "#234db1" }, m);
    s.add(G.ball(12), { at: [0, 0.686, 0], scale: [0.27, 0.13, 0.27], color: RED }, m);
    s.add(G.rod(), { at: [0, 0.86, 0], scale: [0.1, 0.4, 0.1], color: STEEL, metal: 1 }, m);
    for (const side of [0, 180]) s.add(G.pill(), { at: [side ? -0.42 : 0.42, 1.06, 0], rot: [side ? 24 : -24, 0, 90], scale: [0.09, 0.84, 0.32], color: GOLD }, m);
    s.add(G.ball(12), { at: [0, 1.08, 0], scale: 0.2, color: RED }, m);
  },
  tophat(s, m) {
    s.add(lathe([[1.45, -0.22], [1.5, -0.14], [1.42, -0.1], [0.86, -0.1]], 32, true), { color: DARK }, m);
    s.add(lathe([[0.86, -0.12], [0.84, 0.5], [0.96, 1.42], [0.88, 1.5], [0.001, 1.5]], 32), { color: DARK }, m);
    s.add(lathe([[0.89, -0.1], [0.875, 0.26]], 32), { color: RED }, m);
    s.add(lathe([[0.957, 1.37], [0.976, 1.43], [0.914, 1.5]], 32), { color: "#534368" }, m);
    for (const z of [-1, 1]) {
      s.add(tile, { at: [0, 0.08, z * 0.9], scale: [0.43, 0.33, 0.09], color: GOLD, metal: 1 }, m);
      s.add(tile, { at: [0, 0.08, z * 0.95], scale: [0.28, 0.19, 0.03], color: "#ab162d" }, m);
      s.add(tile, { at: [0.08, 0.08, z * 0.98], scale: [0.22, 0.06, 0.03], color: GOLD, metal: 1 }, m);
    }
  },
  pot(s, m) {
    s.add(lathe([[1.14, -0.55], [1.2, -0.5], [1.12, -0.42], [1.06, 0.62], [0.92, 0.78], [0.001, 0.82]], 32), { color: STEEL, metal: 1, gloss: 1 }, m);
    for (const x of [-1, 1]) s.add(G.arc(0.12, Math.PI), { at: [x * 1.08, 0.1, 0], rot: [90, 0, x > 0 ? -90 : 90], scale: [0.7, 0.62, 0.8], color: DARK }, m);
    s.add(lathe([[1.15, -0.44], [1.14, -0.34]], 32), { color: "#596588", metal: 1 }, m);
    s.add(lathe([[1.08, 0.4], [1.08, 0.51]], 32), { color: "#98a2b6", metal: 1 }, m);
    for (const x of [-1, 1]) for (const z of [-1, 1])
      s.add(G.ball(10), { at: [x * 0.93, 0.11, z * 0.57], scale: 0.17, color: "#5f6883", metal: 1 }, m);
  },
  duck(s, m) {
    s.add(G.ball(20), { at: [0, 0.32, -0.08], scale: [1.5, 1.0, 1.75], color: GOLD, gloss: 0.6 }, m);
    s.add(G.cone(14), { at: [0, 0.62, -0.95], rot: [-52, 0, 0], scale: [0.72, 0.7, 0.4], color: GOLD, gloss: 0.6 }, m);
    s.add(G.ball(20), { at: [0, 1.12, 0.38], scale: 1.02, color: GOLD, gloss: 0.6 }, m);
    s.add(G.ball(14), { at: [0, 1.02, 0.94], scale: [0.62, 0.2, 0.52], color: ORANGE }, m);
    s.add(G.ball(14), { at: [0, 0.94, 0.94], scale: [0.53, 0.12, 0.4], color: "#df511b" }, m);
    for (const x of [-1, 1]) {
      s.add(G.ball(10), { at: [x * 0.391, 1.08, 0.695], scale: [0.11, 0.096, 0.12], color: "#ff804c" }, m);
      s.add(G.ball(12), { at: [x * 0.27, 1.27, 0.79], scale: [0.2, 0.28, 0.14], color: "#ffffff" }, m);
      s.add(G.ball(12), { at: [x * 0.27, 1.27, 0.85], scale: [0.11, 0.17, 0.08], color: "#1c1830" }, m);
      s.add(G.ball(14), { at: [x * 0.72, 0.36, -0.15], rot: [0, 0, x * 16], scale: [0.28, 0.62, 1.05], color: "#ffb01f" }, m);
    }
  },
  horns(s, m) {
    s.add(noodle([[-0.84, -0.32, 0.09], [0, -0.18, 0.1], [0.84, -0.32, 0.09]], 0.078, 14, 8), { color: "#733338" }, m);
    for (const x of [-1, 1]) {
      s.add(noodle([[x * 0.62, -0.42, 0.1], [x * 1.15, -0.1, 0.12], [x * 1.4, 0.5, 0.2], [x * 1.12, 1.08, 0.36]], (t) => 0.3 * (1 - t) + 0.02, 22, 12), { color: "#e8d6b4" }, m);
      s.add(noodle([[x * 0.908, -0.27, 0.11], [x * 0.995, -0.195, 0.115]], 0.31, 4, 12), { color: GOLD, metal: 1 }, m);
      s.add(noodle([[x * 0.6, -0.44, 0.1], [x * 0.92, -0.26, 0.11]], 0.34, 6, 12), { color: RED }, m);
    }
  },
  halo(s, m) {
    for (const x of [-1, 1]) s.add(G.gem(0), { at: [x * 0.92, 1.22, 0.04], scale: [0.24, 0.47, 0.24], color: CREAM, glow: 0.9 }, m);
    s.add(G.ring(0.038), { at: [0, 1.13, 0], rot: [72, 0, 0], scale: [2.14, 2.14, 2.14], color: "#ffe36b", glow: 1 }, m);
  },
};

/** Things on the back, in meters. The back is at zero and everything grows away from it. */
const BACK: Record<Exclude<BackId, "none">, (s: Sculpt, m: Matrix4) => void> = {
  megaphone(s, m0) {
    const m = m0.clone().multiply(matrixOf([0, 0.02, -0.156], [-16, 0, 36]));
    s.add(tile, { at: [0, -0.025, -0.055], scale: [0.18, 0.24, 0.14], color: DARK }, m0);
    s.add(lathe([[0.077, -0.078], [0.094, -0.07], [0.106, 0.025], [0.09, 0.032]], 20), { color: GOLD, metal: 1 }, m);
    for (const y of [-0.24, -0.17, -0.10]) s.add(G.rod(), { at: [0, y, 0], scale: [0.196, 0.018, 0.196], color: DARK }, m);
    s.add(lathe([[0.18, 0.24], [0.212, 0.3]], 28), { color: CREAM }, m);
    s.add(lathe([[0.055, -0.4], [0.075, -0.1], [0.12, 0.14], [0.27, 0.42], [0.285, 0.43], [0.27, 0.45], [0.1, 0.16], [0.001, 0.1]], 28), { color: RED }, m);
    s.add(lathe([[0.275, 0.405], [0.3, 0.43], [0.275, 0.455]], 28), { color: CREAM }, m);
    s.add(G.rod(), { at: [0, -0.18, 0], scale: [0.19, 0.24, 0.19], color: CREAM }, m);
    s.add(G.rod(), { at: [0, -0.42, 0], scale: [0.17, 0.06, 0.17], color: DARK }, m);
    s.add(tile, { at: [0, -0.16, -0.14], scale: [0.07, 0.2, 0.12], color: DARK }, m);
  },
  jetpack(s, m) {
    for (const x of [-1, 1]) {
      s.add(G.pill(), { at: [x * 0.13, 0, -0.14], scale: [0.23, 0.56, 0.23], color: STEEL, metal: 1, gloss: 1 }, m);
      s.add(G.rod(), { at: [x * 0.13, 0.07, -0.14], scale: [0.245, 0.11, 0.245], color: ORANGE }, m);
      s.add(lathe([[0.05, 0], [0.105, -0.13], [0.09, -0.13], [0.04, 0]], 18), { at: [x * 0.13, -0.25, -0.14], color: DARK, metal: 1 }, m);
      for (const y of [-0.153, 0.149, 0.011]) s.add(G.rod(), { at: [x * 0.13, y, -0.14], scale: [0.248, 0.028, 0.248], color: DARK }, m);
      for (let i = 0; i < 3; i++) s.add(tile, { at: [x * 0.13, -0.036 - 0.037 * i, -0.254], scale: [0.108, 0.022, 0.019], color: "#28e0f5", glow: 0.77 }, m);
      s.add(G.rod(), { at: [x * 0.13, -0.373, -0.14], scale: [0.214, 0.035, 0.214], color: ORANGE }, m);
      s.add(G.cone(12), { at: [x * 0.13, -0.46, -0.14], rot: [180, 0, 0], scale: [0.14, 0.2, 0.14], color: "#ffc42e", glow: 1 }, m);
    }
    s.add(tile, { at: [0, 0.02, -0.08], scale: [0.2, 0.3, 0.14], color: DARK }, m);
    s.add(G.ball(12), { at: [0, 0.08, -0.17], scale: 0.09, color: "#28e0f5", glow: 0.9 }, m);
  },
  guitar(s, m0) {
    const m = m0.clone().multiply(matrixOf([0.02, -0.02, -0.148], [-23, 0, -42]));
    s.add(tile, { at: [0, 0.025, -0.061], scale: [0.193, 0.184, 0.152], color: DARK }, m0);
    s.add(cutout((p) => { p.moveTo(0, -0.34); p.bezierCurveTo(0.24, -0.36, 0.28, -0.08, 0.15, 0.0); p.bezierCurveTo(0.27, 0.1, 0.16, 0.26, 0.05, 0.16); p.lineTo(-0.05, 0.16); p.bezierCurveTo(-0.12, 0.3, -0.3, 0.16, -0.15, 0.0); p.bezierCurveTo(-0.28, -0.08, -0.24, -0.36, 0, -0.34); }, 0.09, 0.02), { color: "#ff3d8b", gloss: 0.8 }, m);
    s.add(cutout((p) => { p.moveTo(-0.02, -0.2); p.lineTo(0.11, -0.22); p.bezierCurveTo(0.16, -0.12, 0.08, -0.04, 0.1, 0.06); p.lineTo(-0.02, 0.08); p.closePath(); }, 0.02, 0.005), { at: [0, 0, -0.055], color: CREAM }, m);
    s.add(tile, { at: [0, 0.42, -0.02], scale: [0.06, 0.62, 0.05], color: "#8a4b24" }, m);
    s.add(tile, { at: [0.015, 0.78, -0.02], rot: [0, 0, -8], scale: [0.11, 0.17, 0.05], color: "#ff3d8b" }, m);
    s.add(tile, { at: [0, 0.41, -0.05], scale: [0.068, 0.586, 0.014], color: DARK }, m);
    for (let i = 0; i < 8; i++) s.add(tile, { at: [0, 0.175 + i * 0.067, -0.062], scale: [0.065, 0.009, 0.008], color: GOLD, metal: 1 }, m);
    for (const x of [-0.018, 0, 0.018]) s.add(tile, { at: [x, 0.242, -0.086], scale: [0.004, 0.9, 0.005], color: CREAM }, m);
    for (const x of [0.111, 0.164]) s.add(G.ball(10), { at: [x, -0.192, -0.065], scale: 0.044, color: GOLD, metal: 1 }, m);
    for (let i = 0; i < 3; i++) for (const x of [-0.06, 0.09]) s.add(G.ball(8), { at: [x, 0.73 + i * 0.045, -0.02], scale: 0.035, color: STEEL, metal: 1 }, m);
    for (const y of [-0.16, -0.06]) s.add(tile, { at: [0, y, -0.068], scale: [0.12, 0.03, 0.02], color: DARK }, m);
  },
  wings(s, m) {
    // Two tiers of tapered flight feathers, swept back from a gold clasp.
    const feather = lathe([[0.01, -0.5], [0.4, -0.36], [0.5, -0.05], [0.39, 0.28], [0.16, 0.46], [0.005, 0.5]], 10);
    for (const x of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const a = (41 + 13 * i) * Math.PI / 180, length = 0.78 - i * 0.041;
        for (const layer of [0, 1]) {
          const reach = length * (layer ? 0.57 : 1);
          s.add(feather, {
            at: [x * (0.116 + reach * Math.sin(a) * 0.47), 0.146 - i * 0.018 + reach * Math.cos(a) * 0.46, -0.123 - layer * 0.052 - i * 0.009],
            rot: [0, x * 11, -x * (41 + 13 * i)], scale: [layer ? 0.135 : 0.174, reach, 0.075],
            color: layer ? "#fffaf2" : i % 2 ? "#d4daff" : "#edf3ff",
          }, m);
        }
      }
      s.add(G.ball(12), { at: [x * 0.092, 0.09, -0.103], scale: [0.24, 0.32, 0.22], color: CREAM }, m);
    }
    s.add(G.ball(14), { at: [0, 0.1, -0.206], scale: [0.211, 0.212, 0.058], color: GOLD, metal: 1 }, m);
    s.add(G.gem(1), { at: [0, 0.1, -0.237], scale: [0.16, 0.16, 0.073], color: "#4acaff", gloss: 1 }, m);
  },
  turtle(s, m) {
    s.add(G.ball(26), { at: [0, -0.06, -0.02], scale: [0.6, 0.72, 0.44], color: "#176747" }, m);
    s.add(G.ring(0.09), { at: [0, -0.06, -0.02], scale: [0.72, 0.84, 0.5], color: "#ffe2a0" }, m);
    for (const [x, y] of [[0, 0], [0.8, 0.45], [-0.8, 0.45], [0.8, -0.45], [-0.8, -0.45], [0, 0.92], [0, -0.92]] as const) {
      const px = x * 0.19, py = y * 0.25, k = Math.sqrt(Math.max(0, 1 - (px / 0.3) ** 2 - (py / 0.36) ** 2));
      const plate = m.clone().multiply(matrixOf([px, py - 0.06, -0.023 - 0.215 * k], [-90 + (py / 0.36) * 40, 0, (px / 0.3) * -42]));
      s.add(G.rod(0.43, 0.5, 6), { scale: [0.201, 0.046, 0.228], color: "#359f56" }, plate);
      s.add(G.rod(0.36, 0.47, 6), { at: [0, 0.032, 0], scale: [0.163, 0.036, 0.189], color: x ? "#61cc72" : "#97df65" }, plate);
    }
  },
  balloon(s, m) {
    s.add(G.ball(14), { at: [0, -0.09, -0.039], scale: [0.126, 0.128, 0.091], color: GOLD, metal: 1 }, m);
    s.add(noodle([[0, -0.1, -0.06], [-0.18, 0.3, -0.229], [-0.346, 0.75, -0.32], [-0.36, 1.12, -0.38]], 0.008, 20, 5), { color: CREAM }, m);
    s.add(lathe([[0.001, 0], [0.04, 0.03], [0.02, 0.05], [0.14, 0.18], [0.25, 0.38], [0.24, 0.56], [0.14, 0.7], [0.001, 0.74]], 26), { at: [-0.36, 1.1, -0.38], color: RED, gloss: 1 }, m);
    for (const z of [-1, 1]) for (const x of [-1, 1]) {
      s.add(G.ball(10), { at: [-0.36 + x * 0.077, 1.64, -0.38 + z * 0.22], scale: [0.049, 0.079, 0.034], color: DARK }, m);
      s.add(G.ball(8), { at: [-0.365 + x * 0.077, 1.656, -0.38 + z * 0.236], scale: 0.018, color: CREAM }, m);
    }
    // It grins, of course, on both sides.
    for (const z of [-1, 1]) s.add(cutout((p) => { p.moveTo(-0.13, 0.05); p.quadraticCurveTo(0, 0.0, 0.13, 0.05); p.quadraticCurveTo(0, -0.17, -0.13, 0.05); }, 0.03, 0.006), { at: [-0.36, 1.52, -0.38 + z * 0.235], rot: [z * -4, 0, 0], color: "#ffffff" }, m);
  },
};

const shelf = new Map<string, BufferGeometry>();
function piece(name: string, make: (s: Sculpt, m: Matrix4) => void, place: Matrix4): BufferGeometry {
  let g = shelf.get(name);
  if (!g) {
    const s = new Sculpt();
    make(s, new Matrix4());
    shelf.set(name, (g = s.geometry()));
  }
  return g.clone().applyMatrix4(place);
}

/** Puts the hat and the thing on the back onto a body. They are the same in every look, only the light differs. */
export function wear(body: Body, outfit: Outfit): Body {
  if (outfit.hat === "none" && outfit.back === "none") return { ...body, worn: body.worn ?? [] };
  const worn = [...(body.worn ?? [])];
  const paint = matter({ controls: body.skin[0]!.matter });
  const put = (joint: string, g: BufferGeometry) => {
    const mesh = slim(new Mesh(g, paint));
    mesh.castShadow = mesh.receiveShadow = true;
    worn.push([joint, mesh]);
  };
  const { crown = { y: 0.35, r: 0.17 }, spine = { y: 0.36, z: -0.16 } } = body;
  if (outfit.hat !== "none") put("hood", piece(outfit.hat, HAT[outfit.hat], matrixOf([0, crown.y, crown.z ?? 0], [-4, 0, 0], crown.r)));
  if (outfit.back !== "none") put("body", piece(outfit.back, BACK[outfit.back], matrixOf([0, spine.y, spine.z])));
  return { ...body, worn };
}
