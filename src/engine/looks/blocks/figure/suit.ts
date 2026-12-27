import type { SetId } from "../../../../../shared/outfit";
import { Cast, ink, mango, milk, ocean, orange, sides, type Cut } from "./mesh";
import { patch } from "./head";
import { blazer, cardigan, cuff, flipper, hoodie, rolled, sequins, stage, tailored } from "./jackets";
import { belt, boot, glitter, shorts, slacks, stockings, waist } from "./trousers";
import { swatch } from "./swatches";

const coat = "#ffefcd", lining = "#c28a5e", plum = swatch("loudmouth", "legs"), grape = "#332457", violet = "#63509d";
const glove = "=#30274d", suit = "=#353854", steel = "*=#aab9d4", shell = "=#edf4fc", led = "!#28ffe0";
const red = "#e94116";

function fist(set: SetId) {
  const robot = set === "robot", bare = set === "grandma" || set === "shark";
  const palm = bare ? "skin" : robot ? shell : set === "popstar" ? "#ff47ab" : glove;
  const b = new Cast();
  b.oval(bare ? "skin" : robot ? suit : "=#3a3055", -24, -82, 69, 56, 61, 40, 0.68);
  b.oval(bare ? "skin" : ink, 8, -47, -9, 95, 91, 108, 0.62, 16, 8);
  b.oval(palm, 52, -47, -8, 69, 102, 112, 0.6, 16, 8);
  for (let i = 0; i < 4; i++) {
    const z = 77 - i * 52, y = i === 3 ? -112 : -128;
    b.sweep(bare ? "skin" : robot ? steel : "=#483a65", [[61, -85, z, 31], [54, y, z, 33], [24, y - 13, z, 32], [-20, y - 10, z, 31], [-57, y + 12, z, 30], [-69, y + 42, z, 30], [-59, y + 67, z, 24]], 10, 0.94);
  }
  b.sweep(palm, [[0, -21, 80, 33], [-43, -44, 90, 42], [-80, -80, 79, 42], [-84, -106, 42, 38], [-74, -114, 17, 25], [-64, -115, 6, 8]], 12, 1, [1, 0, 0]);
  if (bare) return b;
  b.pad(robot ? orange : "#594e79", 115, -45, -6, 14, 46, 69, 0.52);
  for (const z of [-29, 0, 29]) b.pad(robot ? led : orange, 129, -52 + z * 0.22, z, 4, 21, 6);
  return b;
}

function jacket(b: Cast) {
  b.loft(grape, [[-58, 228, 141], [86, 240, 144], [320, 297, 176], [453, 286, 163], [523, 174, 120]], 24);
  cuff(b, 6, 271, 171, 41, orange);
  cuff(b, 0, 274, 174, 10, milk);
  b.loft(coat, [[21, 256, 160, 0, 0, 0.6], [42, 285, 179, 0, 0, 0.24], [81, 315, 191], [127, 308, 181, 0, 0, 0.14, 12], [160, 296, 183], [265, 310, 193], [384, 343, 196], [448, 353, 183], [515, 304, 167, 0, 0, 0.13], [549, 212, 133, 0, 0, 0.43]], 32, 0.75);
  // Recessed tee panel between two rolled facings.
  b.loft(grape, [[-26, 64, 32, 0, 160], [69, 74, 32, 0, 164], [182, 79, 27, 0, 166], [350, 94, 31, 0, 173], [451, 119, 35, 0, 155], [517, 145, 45, 0, 132], [544, 141, 35, 0, 102]], 20, 0.48);
  cuff(b, 536, 165, 151, 23, grape);
  cuff(b, 555, 147, 136, 14, ink);
  b.sweep(ink, [[-95, 476, 182, 12], [0, 441, 196, 13], [95, 476, 182, 12]]);
  for (const side of sides) {
    const from = b.mark();
    const edge = [[63, -25, 181], [72, 80, 193], [78, 177, 188], [92, 342, 197], [109, 438, 180], [151, 517, 141]] as const;
    b.sweep(orange, edge.map(([x, y, z]) => [x, y, z, 24]), 10);
    b.sweep(mango, edge.map(([x, y, z]) => [x - 10, y, z + 21, 6]), 6);
    for (let i = 0; i < 12; i++) {
      const y = 65 + 27 * i, x = 55 + (y - 65) * 0.082;
      b.oval(mango, x, y, 204 + Math.max(0, y - 185) * 0.05, 7, 5, 5, 0.45, 6, 3);
    }
    b.sweep(lining, [[123, 424, 189, 4], [203, 410, 171, 4], [262, 389, 151, 4], [322, 361, 112, 4]], 6);
    b.sweep(lining, [[142, 89, 185, 16], [183, 155, 162, 18], [240, 219, 137, 16]]);
    b.sweep(orange, [[145, 94, 192, 12], [186, 155, 171, 13], [239, 217, 145, 12]]);
    b.sweep(orange, [[92, 427, 171, 27], [143, 497, 150, 42], [184, 534, 69, 43], [174, 554, -69, 51], [101, 559, -136, 52], [-4, 558, -152, 53]], 12, 1, [1, 0, 0]);
    b.sweep(mango, [[114, 444, 191, 7], [176, 505, 167, 8], [226, 532, 67, 8], [217, 553, -81, 8]], 7);
    if (side === "L") b.mirror(from);
  }
  b.pad(steel, 69, 59, 214, 20, 22, 9);
  b.pad(ink, 66, 12, 221, 14, 43, 6);
  b.pad(ocean, 66, -4, 227, 9, 12, 3);
  const badge = b.mark();
  b.oval(ink, -199, 345, 168, 60, 60, 14, 1, 18);
  b.oval(orange, -199, 345, 178, 52, 52, 9, 1, 18);
  for (const i of [-1, 0, 1]) b.pad(milk, -199 + i * 18, 345 + i * 3, 188, 6, i ? 15 : 30, 4);
  b.warp(badge, (x, y, z) => [x, y - 8, z + 8 + (x + 199) * 0.32]);
  b.sweep(orange, [[-297, 377, -133, 9], [-225, 402, -172, 9], [-156, 419, -186, 9], [0, 433, -191, 9], [156, 419, -186, 9], [225, 402, -172, 9], [297, 377, -133, 9]], 12);
  const logo = b.mark();
  patch(b);
  b.warp(logo, (x, y, z) => [-x * 1.19, 244 + y * 1.26, -194 - z * 0.72]);
}

function sleeve(b: Cast) {
  b.loft(coat, [[-514, 101, 112, 0, 0, 0.36], [-492, 132, 138], [-449, 147, 150, 5], [-415, 142, 150, 7, 0, 0.08, 5], [-377, 130, 141, 7, 0, 0.23, 20], [-361, 145, 150, 4, 0, 0, 18], [-325, 141, 143], [-292, 123, 131, 2, 0, 0.32], [-257, 137, 143, 0, 0, 0, -12], [-206, 142, 144], [-102, 154, 158], [-24, 157, 162, -9], [22, 147, 146, -33], [63, 122, 118, -62], [93, 85, 72, -94], [112, 36, 35, -122]], 20);
  cuff(b, -532, 114, 121, 43, orange);
  cuff(b, -535, 117, 124, 10, milk);
  cuff(b, -165, 151, 155, 22, orange);
  cuff(b, -213, 147, 149, 10, orange);
  b.sweep(orange, [[-90, 90, 26, 18], [18, 64, 24, 22], [93, 32, 24, 23], [146, -22, 22, 23], [151, -86, 22, 20], [145, -142, 22, 20]], 10, 1.44);
}

function armor(b: Cast) {
  b.loft(suit, [[-60, 221, 139], [92, 247, 145], [268, 269, 156], [499, 186, 116]], 16, 0.55);
  for (const y of [30, 94, 158]) b.pad(steel, 0, y, 146, 145, 21, 23);
  b.loft(shell, [[164, 249, 153], [208, 289, 184], [356, 358, 211], [437, 344, 199], [495, 282, 145], [529, 202, 132]], 20, 0.56);
  cuff(b, 528, 177, 159, 34, orange);
  for (const dir of [-1, 1]) {
    const m = b.mark();
    b.oval(orange, 0, 336, 196, 158, 149, 41, 0.72, 24, 8);
    b.oval(ink, 0, 340, 227, 119, 119, 26, 1, 24, 8);
    b.oval(led, 0, 340, 248, 86, 86, 19, 1, 24, 8);
    for (const s of [-1, 1]) for (const y of [290, 332, 374]) b.pad(suit, 225 * s, y, 199, 41, 9, 10);
    if (dir < 0) b.warp(m, (x, y, z) => [-x, y, -z]);
  }
}

function machineArm(b: Cast) {
  b.oval(suit, 0, -128, 0, 111, 203, 121, 0.7);
  b.loft(shell, [[-183, 134, 140], [-152, 155, 153], [21, 181, 176], [92, 134, 132], [104, 86, 90]], 12, 0.52);
  b.loft(orange, [[-174, 150, 149], [-167, 158, 159], [-124, 163, 163], [-117, 158, 159]], 12, 0.52);
  b.oval(steel, 0, -288, 0, 145, 112, 112);
  b.oval(led, 136, -288, 0, 25, 65, 65);
  b.loft(shell, [[-544, 106, 111], [-481, 123, 132], [-374, 147, 150], [-346, 123, 126]], 12, 0.56);
  b.loft(orange, [[-577, 115, 117], [-566, 127, 126], [-494, 128, 137], [-486, 122, 134]], 12, 0.56);
  b.loft(suit, [[-433, 140, 148], [-412, 143, 151]], 12, 0.56);
}

export function top(set: SetId, packed = false): Cut {
  const b = new Cast();
  const torso = { loudmouth: jacket, agent: blazer, popstar: stage, grandma: cardigan, shark: hoodie, robot: armor };
  const sleeves = { loudmouth: sleeve, agent: tailored, popstar: sequins, grandma: rolled, shark: flipper, robot: machineArm };
  torso[set](b, packed);
  b.oval("skin", 0, 545, 0, 113, 126, 109);
  const cut = [b.finish("body")];
  for (const s of sides) {
    const arm = new Cast(), hand = fist(set);
    sleeves[set](arm);
    if (s === "L") {
      arm.mirror(0);
      hand.mirror(0);
    }
    cut.push(arm.finish("arm" + s), hand.finish("hand" + s));
  }
  return cut;
}

function cargos(b: Cast) {
  b.loft(plum, [[-714, 84, 91], [-657, 108, 119, 0, 0, 0.5], [-643, 130, 143], [-609, 137, 146, 0, 0, 0.08, -12], [-585, 121, 129, 0, 0, 0.45, -22], [-559, 133, 143, 0, 0, 0.1, -24], [-505, 129, 144, 0, 0, 0, 9], [-459, 121, 134, 0, 4, 0.18], [-414, 123, 143, 0, 9], [-384, 132, 149, 0, 9, 0, 16], [-357, 125, 142, 0, 3, 0.31, 17], [-329, 146, 156], [-212, 156, 171], [-165, 160, 174], [-116, 166, 179], [-69, 166, 178], [-28, 159, 170], [4, 143, 153], [72, 101, 114]], 18);
  b.pad(grape, 141, -226, 0, 47, 112, 117);
  b.pad(violet, 160, -238, 0, 44, 91, 111);
  b.pad(grape, 175, -160, 0, 38, 31, 121);
  b.pad(orange, 211, -181, 41, 9, 39, 22);
  b.pad(mango, 219, -170, 41, 3, 7, 18);
  cuff(b, -290, 156, 171, 22, grape);
  b.sweep(violet, [[102, -323, 119, 6], [88, -385, 126, 6], [81, -425, 124, 5], [88, -501, 122, 5], [91, -560, 115, 6]], 7);
  b.sweep(grape, [[-76, -474, 112, 5], [0, -487, 151, 6], [82, -510, 130, 3]], 8);
  b.pad(grape, 77, -302, 154, 27, 46, 8);
  b.pad(orange, 77, -305, 162, 16, 30, 5);
  cuff(b, -655, 114, 119, 31, grape);
}

function sneaker(b: Cast, robot: boolean) {
  const upper = robot ? shell : orange, accent = robot ? orange : red;
  const sole = b.mark();
  b.loft(ink, [[-99, 140, 220, 0, 63], [-90, 158, 236, 0, 63], [-67, 159, 237, 0, 63]], 22, 0.68);
  b.loft(milk, [[-78, 155, 236, 0, 63], [-66, 166, 242, 0, 63], [-19, 165, 241, 0, 63], [-9, 154, 229, 0, 63]], 22, 0.68);
  b.loft(upper, [[-17, 154, 231, 0, 62], [12, 154, 226, 0, 60], [46, 148, 210, 0, 49], [71, 143, 181, 0, 23], [113, 134, 143, 0, -9], [142, 124, 132, 0, -12]], 22, 0.67);
  b.warp(sole, (x,y,z) => [x * (0.96 + z * 0.00032), y + Math.max(0, z - 173) ** 2 * 0.0016, z]);
  b.sweep(accent, [[-138, 6, 199, 14], [-96, 19, 258, 14], [0, 29, 288, 15], [96, 19, 258, 14], [138, 6, 199, 14]], 12);
  b.pad(accent, 0, 83, -121, 114, 64, 40, 0.6);
  b.pad(milk, 0, 33, -160, 89, 14, 9);
  b.pad(ink, 0, 139, -146, 25, 46, 11);
  b.pad(robot ? led : mango, 0, 150, -157, 21, 10, 4);
  b.oval(accent, 0, 95, 116, 94, 92, 56, 0.65, 16);
  b.pad(robot ? led : mango, 0, 161, 157, 43, 14, 9);
  for (const i of [0, 1, 2]) b.sweep(robot ? suit : milk, [[-96, 130 - i * 28, 107 + i * 33, 11], [-55, 134 - i * 28, 175 + i * 21, 13], [55, 129 - i * 28, 175 + i * 21, 13], [96, 124 - i * 28, 107 + i * 33, 11]], 8);
  for (const z of [-35, 18]) b.sweep(robot ? led : milk, [[133, 96, z - 41, 12], [148, 37, z, 14], [149, -9, z + 33, 13]], 8);
  for (const z of [-90, -27, 36, 99, 162]) b.pad(ink, 0, -95, z, 139, 7, 19);
}

export function legs(set: SetId): Cut {
  const robot = set === "robot";
  const b = new Cast();
  b.loft(robot ? suit : set === "loudmouth" ? plum : waist[set], [[-153, 205, 127], [-114, 269, 157], [-80, 294, 166], [-52, 302, 165], [-20, 295, 162], [19, 279, 153], [64, 255, 146]], 22, 0.62);
  if (robot || set === "loudmouth") {
    cuff(b, 9, 305, 181, 31, robot ? orange : grape);
    b.pad(steel, 0, 9, 178, 51, 34, 12);
    b.pad(ink, 0, 9, 190, 35, 18, 6);
  } else belt(b, set);
  const cut = [b.finish("hips")];
  for (const s of sides) {
    const leg = new Cast(), foot = new Cast();
    if (robot) {
      leg.oval(suit, 0, -149, 0, 109, 251, 113, 0.58);
      cuff(leg, -195, 147, 163, 119, shell);
      cuff(leg, -288, 151, 166, 22, orange);
      leg.oval(suit, 0, -420, 0, 143, 135, 131);
      leg.oval(steel, 124, -420, 0, 32, 87, 87);
      leg.oval(led, 149, -420, 0, 17, 69, 69);
      leg.loft(shell, [[-717, 104, 112], [-616, 126, 139], [-498, 148, 152], [-476, 133, 132]], 12, 0.56);
      leg.pad(orange, 0, -525, 134, 96, 96, 38, 0.57);
      leg.pad(suit, 0, -532, 170, 64, 28, 9);
      leg.pad(led, 0, -532, 180, 46, 12, 4);
    } else if (set === "loudmouth") cargos(leg);
    else ({ agent: slacks, popstar: glitter, grandma: stockings, shark: shorts })[set](leg);
    if (robot || set === "loudmouth") sneaker(foot, robot);
    else boot(foot, set);
    foot.warp(0, (x, y, z) => [x * 1.06, (y + 100) * 1.06 - 100, z * 1.07]);
    if (s === "L") {
      leg.mirror(0);
      foot.mirror(0);
    }
    cut.push(leg.finish("leg" + s), foot.finish("foot" + s));
  }
  return cut;
}
