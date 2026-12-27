import type { SetId } from "../../../../../shared/outfit";
import { banana, bun, lamps, robot, shark } from "./hoods";
import { swatch } from "./swatches";
import { Cast, ink, mango, milk, ocean, orange, sides, type Cut } from "./mesh";

const blue = swatch("loudmouth", "head"), cobalt = "#38388c", aqua = "#00bedd", pink = swatch("popstar", "head"), cherry = "#cd2579";
const lip = "=#f52a43", dark = "=#60132d";

/** One curved smile die for both the face and the enamel patch on the bomber. */
function grin(b: Cast, patch: boolean, open = false) {
  const base = b.mark();
  b.oval(dark, 0, -2, 0, patch ? 204 : 180, patch ? 89 : 67, 20, 0.64, 24, 6);
  b.oval(patch ? lip : "=#b81f39", 0, 0, 7, patch ? 198 : 176, patch ? 86 : 64, 21, 0.64, 24, 6);
  b.oval("=#320d2a", 0, 1, 19, 172, 59, 15, 0.66, 24, 6);
  const tongue = b.mark();
  if (!patch) {
    b.oval("=#f64a6c", 0, -40, 33, 82, 17, 5, 0.88, 18);
    b.oval("=#ff8994", -30, -32, 37, 27, 5, 2);
  }
  if (!patch) b.warp(tongue, (x, y, z) => [x, y, open ? z : z - 19]);
  const teeth = b.mark();
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 52, edge = i === 0 || i === 5;
    b.oval(milk, x, 24, 32, 26.1, edge ? 18 : 25, 10, 0.41, 10, 4);
    if (patch) b.pad(milk, x, -22, 32, 26, edge ? 15 : 19, 10);
  }
  if (!patch) b.warp(teeth, (x, y, z) => [x, open ? 33 + (y - 24) * 0.59 : 1 + (y - 24) * 1.68, z]);
  b.warp(base, (x, y, z) => {
    const t = (x / 190) ** 2;
    if (patch) return [x, y * (1 - 0.28 * t) + 48 * t, z - 23 * t];
    const h = open ? y * 1.19 * (1 - 0.34 * t) + 29 * t - 10 : y * 0.52 * (1 - 0.46 * t) + 48 * t;
    return [x, h, z * 0.77 + 22 + h * 0.16 - 44 * t];
  });
}

export function patch(b: Cast) { grin(b, true); }

function eyes(b: Cast, face: Cast, set: SetId) {
  const start = b.mark();
  b.oval(ink, 108, 269, 236, 80, 70, 19, 0.84, 20, 8);
  b.oval("=#fff8ec", 107, 267, 241, 74, 63, 20, 0.84, 18, 8);
  b.oval(ink, 95, 266, 258, 46, 56, 9, 0.95, 18, 8);
  b.oval("=#166682", 95, 259, 262, 39, 49, 8, 1, 16, 6);
  b.oval("=#23c7dc", 95, 243, 265, 33, 29, 6, 1, 20);
  b.oval("=#100f29", 95, 274, 269, 30, 43, 7, 1, 16, 8);
  b.oval("!=#ffffff", 79, 294, 275, 13, 15, 4);
  b.oval("!=#b3faff", 111, 246, 274, 6, 7, 3);
  b.sweep(ink, [[32, 285, 247, 3], [47, 306, 250, 8], [85, 325, 249, 10], [130, 331, 246, 10], [167, 314, 241, 9], [197, 320, 229, 1]], 12, 0.8);
  const brow = face.mark();
  face.sweep(set === "grandma" ? "=#957b8c" : ink, [[23, 337, 249, 6], [38, 343, 253, 14], [97, 368, 250, 18], [151, 375, 245, 14], [192, 363, 231, 3]], 10, 0.6);
  face.warp(brow, (x, y, z) => [x, y + (x - 108) * 0.09, z - 0.00112 * x * x]);
  const scale = set === "grandma" ? 0.87 : set === "shark" ? 0.88 : 1;
  b.warp(start, (x, y, z) => [x, 268 + scale * (y - 268) + (x - 108) * 0.09, z - 0.00112 * x * x]);
}

function star(b: Cast, eyes: Cast) {
  const start = b.mark();
  for (const [scale, z, c] of [[133, 255, milk], [110, 270, "+#381e74"], [95, 276, "+#1874b8"]] as const) {
    b.star(c, 122, 272, z, scale, 9);
  }
  const e = eyes.mark();
  eyes.sweep("!#8cedff", [[87, 254, 288, 4], [146, 308, 288, 8]], 6, 0.4);
  eyes.sweep("!#ffffff", [[111, 250, 289, 2], [157, 291, 289, 4]], 6, 0.4);
  eyes.warp(e, (x, y, z) => [x, y, z - 0.00085 * x * x]);
  b.warp(start, (x, y, z) => [x, y, z - 0.00085 * x * x]);
  b.sweep(milk, [[217, 298, 213, 12], [255, 298, 165, 14], [283, 286, 18, 11]], 8);
}

function phones(b: Cast) {
  const m = b.mark();
  // Cushions, anodised shell, inset record and a three-bar sound meter.
  for (const [c, h, r, d] of [[ink, 285, 137, 48], [orange, 326, 140, 37], [mango, 355, 121, 14], ["#e64612", 365, 103, 12], [ink, 374, 94, 10], [blue, 383, 77, 6]] as const)
    b.oval(c, 0, h, 0, r, d, r, 0.97, 18, 6);
  b.warp(m, (x, y, z) => [y, 245 - x, z - 8]);
  for (let i = -1; i <= 1; i++) b.pad(i ? milk : ocean, 390, 245 + i * 7, -8 + i * 31, 5, i ? 26 : 47, 9, 0.6);
  b.sweep(orange, [[324, 282, -13, 26], [322, 371, -26, 29], [287, 460, -40, 29], [219, 525, -50, 26], [115, 563, -57, 24], [-2, 574, -58, 22]], 12, 1.42);
  b.pad("#ea5016", 325, 380, -28, 29, 36, 49, 0.5);
  b.pad(mango, 352, 381, -28, 6, 11, 32);
}

function locks(b: Cast) {
  b.sweep(blue, [[-156, 408, 112, 67], [-96, 477, 139, 113], [10, 524, 134, 110], [119, 556, 108, 79], [220, 651, 42, 4]], 16);
  b.sweep(cobalt, [[-140, 449, 177, 68], [-46, 475, 209, 88], [63, 490, 214, 77], [163, 521, 190, 53], [241, 622, 133, 4]], 16, 0.92);
  b.sweep(blue, [[-62, 467, 191, 55], [56, 450, 209, 60], [158, 449, 185, 54], [236, 476, 140, 36], [298, 538, 93, 3]], 14);
  b.sweep(blue, [[-110, 443, 86, 68], [-203, 464, 107, 82], [-265, 447, 107, 51], [-325, 419, 120, 3]], 14);
  b.sweep(aqua, [[10, 535, 130, 35], [-96, 498, 189, 78], [-165, 447, 217, 72], [-201, 375, 213, 48], [-214, 287, 192, 3]], 16, 0.84);
  b.sweep(ocean, [[-27, 555, 162, 8], [-92, 527, 213, 42], [-145, 475, 248, 48], [-172, 422, 269, 29], [-173, 357, 268, 2]], 14, 0.58);
  b.sweep("#81fcff", [[-77, 545, 225, 2], [-114, 506, 268, 9], [-140, 469, 278, 2]], 6);
  b.sweep(cobalt, [[-82, 512, -86, 67], [15, 553, -105, 92], [116, 575, -127, 68], [187, 615, -142, 3]], 14);
  b.sweep("#5453ac", [[-43, 490, 293, 2], [7, 503, 289, 7], [76, 524, 278, 6], [110, 542, 254, 1]], 12, 0.4);
  b.sweep("#4647a1", [[-84, 479, 191, 44], [11, 518, 235, 55], [112, 559, 243, 35], [198, 627, 243, 2]], 14);
  b.sweep(blue, [[-113, 444, 177, 41], [-21, 439, 239, 49], [104, 431, 265, 31], [181, 464, 277, 1]], 14);
  b.sweep(aqua, [[-106, 478, 221, 26], [-148, 432, 272, 32], [-161, 386, 284, 18], [-150, 349, 292, 1]], 12);
  b.sweep(cobalt, [[123, 422, 86, 48], [211, 390, 145, 55], [256, 336, 141, 25], [285, 307, 136, 1]], 12);
  for (let i = -2; i <= 2; i++) {
    const x = i * 97, z = x * x * 0.0013, h = i % 2 ? 23 : 0;
    b.sweep(i === -1 ? ocean : i % 2 ? cobalt : blue, [[x * 0.64 + 41, 524, -147 + z, 69], [x + 38, 460, -218 + z, 84], [x + 18, 393 + h, -257 + z, 81], [x - 22, 339 + h, -289 + z, 58], [x - 92, 267 + h + i * 12, -319 + z, 4]], 12, 0.94);
    b.sweep(i % 2 ? blue : cobalt, [[x * 0.8, 325, -208 + z, 69], [x, 225, -252 + z, 80], [x - 14, 148 + h, -245 + z, 63], [x - 54, 69 + h - i * 9, -270 + z, 3]], 12);
  }
}

function face(b: Cast, gaze: Cast, set: SetId, fitted: boolean) {
  const pop = set === "popstar", hair = pop ? pink : blue;
  b.loft("skin", [[4, 84, 104, 0, 11], [24, 168, 162, 0, 13], [53, 216, 191, 0, 11], [89, 249, 211, 0, 8], [155, 279, 231, 0, 4], [212, 285, 238], [287, 284, 238], [367, 270, 229], [432, 227, 190], [478, 123, 100]], 40, 0.77);
  b.blush();
  b.oval("skin", 0, 203, 233, 22, 15, 19, 0.9, 16, 8);
  if (set === "agent") return banana(b, gaze);
  if (set === "grandma") bun(b);
  if (set === "shark") shark(b, fitted);
  if (pop || set === "loudmouth") {
    b.oval(hair, 0, 409, -38, 302, 151, 263, 0.86, 28, 12);
    b.oval(hair, 0, 261, -116, 284, 242, 141, 0.87, 24, 10);
    if (!pop) {
      locks(b);
    } else {
      for (let i = -2; i <= 2; i++) {
        const x = i * 90, z = 0.0016 * x * x;
        b.sweep(i % 2 ? "#f6409d" : pink, [[x * 0.44, 527, -106, 42], [x, 414, -214 + z, 85], [x, 233, -221 + z, 78], [x * 1.16, 131, -216 + z, 60], [x * 1.33, 111, -279 + z, 12]], 12);
      }
      b.pad(milk, 0, 283, 255, 54, 11, 10);
      b.sweep(pink, [[-206, 397, 111, 53], [-119, 457, 183, 92], [25, 451, 215, 81], [155, 431, 189, 61], [237, 368, 144, 9]], 16);
    }
  }
  for (const side of sides) {
    const from = b.mark(), e = gaze.mark();
    if (set === "grandma" || set === "shark") {
      eyes(gaze, b, set);
    } else {
      for (const [x, y, r] of [[167, 195, 5], [191, 204, 6], [199, 183, 4]] as const)
        b.oval("=#ad503e", x, y, 244 - 0.00119 * x * x, r, r, 4, 1, 8, 4);
      b.oval("skin", 278, 204, 8, 47, 68, 49);
      b.oval("=#b7584b", 297, 211, 43, 20, 36, 14);
      b.sweep(hair, [[189, 432, 90, 51], [246, 389, 113, 59], [258, 316, 95, 36], [243, 222, 104, 2]], 12);
      if (pop) {
        b.sweep(pink, [[87, 442, 164, 52], [168, 426, 176, 57], [240, 390, 158, 38], [271, 311, 134, 4]], 12);
        b.sweep(cherry, [[204, 357, -110, 59], [226, 235, -111, 62], [206, 155, -125, 61], [246, 99, -142, 16]], 12);
        star(b, gaze);
        b.oval(cherry, 268, 493, -58, 153, 149, 150, 1, 16, 6);
        for (let i = 0; i < 7; i++) {
          const a = i * Math.PI * 2 / 7;
          b.oval(i % 3 ? pink : "#ff81c6", 274 + Math.sin(a) * 98, 516 + Math.cos(a) * 98, -49, 80, 80, 116, 1, 12, 8);
        }
        b.oval(pink, 288, 513, 34, 98, 99, 87, 1, 16, 8);
        b.oval("*#ffbd24", 305, 148, 42, 29, 35, 29);
      } else {
        eyes(gaze, b, set);
        phones(b);
      }
    }
    if (side === "L") { b.mirror(from); gaze.mirror(e); }
  }
}

function smile(set: SetId, open: boolean) {
  if (set === "robot") return lamps(open);
  const b = new Cast(), size = set === "loudmouth" ? 1 : set === "agent" ? 0.72 : 0.81;
  grin(b, false, open);
  b.warp(0, (x, y, z) => [
    x * size + (set === "agent" ? 22 : 0),
    y * size + (set === "agent" ? x * 0.115 : set === "shark" ? 15 : 0),
    z + 0.0011 * x * x * (1 - size * size) - (set === "agent" ? x * 0.028 : 0),
  ]);
  return b;
}

export function head(set: SetId, fitted = false): Cut {
  const b = new Cast(), gaze = new Cast();
  if (set === "robot") robot(b, gaze);
  else face(b, gaze, set, fitted);
  if (fitted) {
    // Fold the antenna, peel and high locks under a solid hat.
    const foldAt = { agent: 575, loudmouth: 522, grandma: 589, shark: 617, robot: 519, popstar: 674 }[set];
    b.warp(0, (x, y, z) => {
      const t = Math.max(0, y - foldAt);
      const k = set === "grandma" || set === "popstar" ? 1 : Math.max(0.2, 1 - t * 0.004);
      return [x * k, y - t * (set === "robot" ? 0.95 : 0.54), z * k];
    });
  }
  gaze.warp(0, (x, y, z) => [x, y - 270, z]);
  const lids = set === "shark" || set === "grandma" || set === "loudmouth" ? gaze.closedEyes() : undefined;
  return [b.finish("hood"), gaze.finish("eyes", lids), smile(set, false).finish("mouth", smile(set, true))];
}
