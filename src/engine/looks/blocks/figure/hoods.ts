import { Cast, ink, milk, orange, sides, type Point } from "./mesh";
import { swatch } from "./swatches";

const peel = swatch("agent", "head"), honey = "#eb9914", inside = "#fff1a0";
const snow = "=#fff9f3", pearl = "=#ddddee", rose = swatch("grandma", "head");
const sea = swatch("shark", "head"), wave = "#1859ac", ice = "=#ecfbff";
const caseWhite = "=#edf4fc", steel = "*=#aab9d4", lamp = "!#28ffe0";

export function banana(b: Cast, eyes: Cast) {
  b.oval(peel, 0, 250, -82, 316, 273, 205, 0.84, 26, 10);
  b.loft(peel, [[372, 270, 210], [436, 271, 232], [519, 202, 200], [602, 142, 143, 18, -21], [682, 89, 87, 56, -45], [723, 53, 53, 104, -72], [761, 33, 37, 160, -98]], 18);
  b.sweep("=#573031", [[142, 749, -94, 34], [172, 769, -104, 37], [193, 779, -109, 42]], 10);
  b.sweep(inside, [[-89, 494, 203, 8], [-46, 597, 130, 17], [26, 671, 50, 10], [98, 723, -14, 2]], 12, 0.55);
  // Curled strips of peel, pale on the inside and golden along the folded edges.
  for (let i = 0; i < 5; i++) {
    const a = (i + 0.5) * Math.PI * 2 / 5, m = b.mark();
    const tip = i === 0 || i === 4 ? 288 : 175;
    for (const [c, h, w] of [[honey, -12, 1.02], [peel, 0, 1], [inside, 20, 0.79]] as const) {
      b.sweep(c, [[0, 427 + h, 82, 60], [0, 477 + h, 180, 105 * w], [0, 470 + h, 280, 98 * w], [0, 419 + h, 351, 74 * w], [14, tip + 28 + h, 375, 42 * w], [36, tip + h, 414, 3]], 12, 0.32, [0, 1, 0]);
    }
    b.warp(m, (x, y, z) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)]);
  }
  for (const s of [-1, 1]) {
    b.sweep(honey, [[s * 166, 452, -189, 4], [s * 193, 371, -229, 9], [s * 189, 227, -255, 8], [s * 144, 90, -229, 6], [s * 83, 14, -171, 2]], 10);
    b.sweep(inside, [[s * 170, 452, -189, 4], [s * 202, 371, -223, 5], [s * 199, 228, -251, 6], [s * 151, 90, -226, 3]], 10);
  }
  for (const [x, y, r] of [[-84, 127, 9], [-108, 153, 13], [-134, 122, 6]] as const)
    b.oval("=#954d28", x, y, y > 130 ? -269 : -261, r, r, 6, 1, 8, 4);
  b.sweep(ink, [[-54, 296, 263, 13], [0, 307, 261, 12], [54, 296, 263, 13]]);
  for (const side of sides) {
    const m = b.mark(), e = eyes.mark();
    b.oval(ink, 121, 270, 255, 112, 86, 21, 0.64, 24, 8);
    b.oval("+#313050", 121, 271, 267, 101, 75, 20, 0.64, 20, 8);
    b.oval("+=#15152e", 121, 257, 271, 94, 59, 19, 0.69, 20);
    b.sweep("*#ffd55a", [[24, 334, 272, 5], [107, 354, 273, 7], [222, 343, 261, 6]], 8);
    b.pad("*#fff1aa", 215, 313, 270, 9, 8, 9);
    eyes.sweep("!=#89e9ff", [[70, 244, 296, 3], [129, 318, 294, 13]], 8, 0.5);
    eyes.sweep(milk, [[101, 247, 296, 2], [151, 308, 294, 6]], 8, 0.5);
    const wrap = (x: number, y: number, z: number): Point => [x, y + (x - 120) * 0.08, z - x * x * 0.001];
    b.warp(m, wrap);
    eyes.warp(e, wrap);
    b.sweep(ink, [[213, 314, 209, 13], [286, 305, 107, 17], [310, 277, -16, 13]]);
    b.oval(peel, 273, 229, 20, 53, 172, 102);
    if (side === "L") { b.mirror(m); eyes.mirror(e); }
  }
  for (const [x, y, r] of [[65, 572, 10], [90, 588, 6], [82, 555, 4]] as const)
    b.oval("=#944e22", x, y, 156 - (y - 555) * 0.86, r, r, 8, 1, 8, 4);
}

export function bun(b: Cast) {
  b.oval(pearl, 0, 306, -96, 314, 255, 191, 0.87, 26, 10);
  b.oval(snow, 0, 432, -32, 308, 125, 245, 0.9, 24, 8);
  b.oval(rose, 0, 521, -122, 162, 61, 155, 0.84, 20);
  b.oval(pearl, 0, 612, -137, 180, 132, 147, 1, 22, 10);
  for (let i = -2; i <= 2; i++) {
    const x = i * 60, h = 24 * i * i;
    b.sweep(i % 2 ? "=#f3edf1" : snow, [[x - 57, 546, -83, 39], [x - 31, 651 - h, -30, 54], [x + 7, 712 - h, -125, 50], [x + 30, 676 - h, -233, 56], [x + 35, 557, -250, 33]], 12);
  }
  b.sweep(rose, [[-52, 267, 266, 10], [0, 283, 275, 10], [52, 267, 266, 10]]);
  for (const side of sides) {
    const m = b.mark(), yarn = side === "L" ? rose : "#1daabf";
    b.sweep(yarn, [[-241, 471, -137, 2], [-178, 507, -138, 10], [290, 751, -138, 12]]);
    b.oval(yarn, 291, 753, -138, 31, 31, 31);
    b.sweep(snow, [[-29, 463, 152, 31], [78, 473, 175, 92], [208, 442, 132, 86], [282, 370, 53, 64], [285, 266, 24, 20]], 16);
    b.sweep(pearl, [[-9, 468, 227, 2], [109, 489, 258, 6], [211, 449, 219, 8], [293, 364, 111, 3]], 12);
    for (let i = 0; i < 4; i++)
      b.oval(i % 2 ? snow : pearl, 278 - i * i * 23, 314 - i * 25, 47 - 84 * i, 61 + i * 7, 81, 80);
    b.oval("skin", 274, 203, 13, 46, 67, 45);
    for (let i = 0; i < 3; i++)
      b.sweep(i === 1 ? pearl : snow, [[264, 295 - i * 47, -91, 43], [214, 318 - i * 65, -189, 55], [116, 365 - i * 88, -250, 61], [-6, 423 - i * 97, -258, 47]], 10);
    b.oval("*#ffe5bf", 301, 141, 39, 26, 31, 26);
    const frame = b.mark();
    for (const [c, z, r] of [[ink, 277, 15], [rose, 286, 12]] as const) {
      const arc: [number, number, number, number][] = [];
      for (let i = -1; i <= 29; i++) {
        const a = i * Math.PI / 14;
        arc.push([114 + 102 * Math.sin(a), 268 + 90 * Math.cos(a), z, r]);
      }
      b.sweep(c, arc, 8);
    }
    b.oval("*#ffca59", 214, 300, 290, 13, 13, 10);
    b.warp(frame, (x, y, z) => [x, y, z - x * x * 0.0011]);
    b.sweep(rose, [[214, 301, 238, 12], [278, 298, 145, 12], [298, 270, 22, 10]]);
    const cheek = b.mark();
    b.oval("=#ff8486", 193, 164, 192, 39, 23, 7, 1, 16);
    b.oval("=#ffc0ac", 184, 171, 200, 10, 4, 3, 1, 8, 4);
    b.warp(cheek, (x, y, z) => [x, y, z - (x - 193) * 0.57]);
    if (side === "L") b.mirror(m);
  }
}

export function shark(b: Cast, fitted: boolean) {
  b.oval(sea, 0, 268, -93, 356, 321, 246, 0.74, 32, 12);
  b.oval(sea, 0, 501, 61, 347, 115, 296, 0.8, 32, 12);
  if (!fitted) b.loft(wave, [[520, 69, 156, 0, -105], [620, 54, 116, 0, -143], [719, 32, 78, 0, -198], [806, 6, 9, 0, -289]], 14);
  b.sweep(wave, [[0, 9, -247, 4], [0, 106, -309, 6], [0, 217, -338, 7], [0, 328, -337, 7], [0, 441, -318, 7], [0, 537, -258, 3]], 12);
  b.oval(ice, 0, 9, 106, 289, 58, 154, 0.82, 26, 8);
  for (const side of sides) {
    const m = b.mark();
    for (const [x, y, z, size] of [[157, 299, -326, 23], [212, 274, -311, 14], [178, 247, -320, 11]] as const)
      b.oval("#68c2fd", x, y, z, size, size, 8, 1, 10, 4);
    b.oval(sea, 288, 217, 47, 73, 216, 146, 0.7, 16, 8);
    b.sweep(ice, [[-3, 411, 309, 24], [144, 406, 276, 26], [240, 378, 214, 28], [281, 304, 168, 26], [267, 158, 156, 24], [221, 75, 171, 35], [96, 28, 201, 33]], 12);
    b.sweep(wave, [[-2, 442, 345, 8], [143, 437, 307, 9], [248, 410, 237, 9], [294, 348, 173, 9]], 12);
    for (let i = 0; i < 3; i++) {
      const x = 39 + 75 * i, z = 325 - x * x * 0.00143;
      b.sweep(milk, [[x, 419 - i * 8, z, 41], [x, 385 - i * 6, z - 5, 30], [x - 4, 342 + i * 4, z - 9, 4]], 8, 0.64);
      b.sweep(milk, [[x, 48 + i * 12, 229 - i * 17, 36], [x - 6, 85 + i * 14, 231 - i * 17, 3]], 8, 0.68);
      const v = i * 52;
      b.sweep(wave, [[325, 127, 49 - v, 3], [353, 185, 25 - v, 9], [357, 255, 25 - v, 11], [342, 312, 37 - v, 3]], 8);
    }
    b.sweep(milk, [[274, 374, 215, 38], [227, 316, 222, 4]], 8, 0.62);
    b.sweep(milk, [[273, 156, 172, 32], [225, 195, 186, 3]], 8, 0.62);
    b.oval(ice, 272, 477, 221, 68, 68, 58, 1, 18, 8);
    b.oval("+=#19142e", 285, 481, 245, 48, 51, 44, 1, 16, 8);
    b.oval(milk, 281, 500, 284, 13, 15, 9);
    b.oval(wave, 84, 504, 350, 13, 9, 7);
    if (side === "L") b.mirror(m);
  }
}

export function robot(b: Cast, eyes: Cast) {
  b.oval(caseWhite, 0, 257, -8, 322, 261, 243, 0.49, 32, 14);
  b.oval(orange, 0, 252, 130, 301, 231, 122, 0.48, 32, 12);
  b.oval(ink, 0, 248, 163, 288, 218, 103, 0.49, 32, 12);
  b.oval("+=#232345", 0, 244, 180, 272, 200, 91, 0.54, 32, 10);
  b.pad(ink, 0, 254, -244, 194, 119, 19);
  for (let i = -2; i <= 2; i++) b.pad(i < 2 ? lamp : "=#4d5478", i * 61, 259, -265, 21, 55, 5);
  for (const side of sides) {
    const m = b.mark(), e = eyes.mark();
    eyes.oval(lamp, 111, 285, 272, 42, 69, 10, 0.65, 16, 8);
    eyes.oval("!=#f4ffef", 105, 302, 282, 24, 40, 4, 0.62);
    b.sweep(lamp, [[56, 390, 269, 8], [101, 406, 263, 12], [152, 404, 252, 5]]);
    for (let i = 0; i < 3; i++) b.pad("!#ff7138", 182 + 21 * i, 185, 263 - i * 3, 5, 15, 5);
    b.oval(ink, 314, 245, 0, 38, 128, 123, 0.71);
    b.oval(orange, 348, 245, 0, 46, 111, 109, 0.65, 20, 8);
    b.oval(caseWhite, 385, 245, 0, 19, 80, 80, 0.84);
    b.oval(ink, 399, 245, 0, 10, 49, 49);
    b.oval(lamp, 407, 245, 0, 7, 36, 36);
    b.pad(steel, 266, 236, -197, 16, 128, 26);
    if (side === "L") { b.mirror(m); eyes.mirror(e); }
  }
  b.pad(ink, 0, 521, -40, 78, 32, 63);
  b.sweep(steel, [[0, 540, -39, 15], [26, 667, -42, 11]]);
  b.oval(orange, 27, 682, -42, 49, 49, 49, 1, 16, 8);
  b.oval("!#ffda4a", 26, 685, -17, 34, 34, 31);
}

export function lamps(open: boolean) {
  const mouth = new Cast();
  for (let i = -4; i <= 4; i++) {
    const x = i * 36, curve = (i / 4) ** 2;
    for (const dir of [-1, 1]) {
      const y = open ? 7 + dir * 48 * (1 - curve) + 29 * curve : 42 * curve + dir * 5;
      mouth.pad(lamp, x, y, 71 - 0.00022 * x * x + y * 0.045, 14, 13, 7, 0.57);
    }
  }
  return mouth;
}
