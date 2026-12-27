import { Cast, ink, milk, type Point } from "./mesh";
import { cuff } from "./jackets";
import { swatch } from "./swatches";

const gold = "*#ffc535", suit = swatch("agent", "legs"), ochre = "#df8e11";
const teal = swatch("popstar", "legs"), pool = "#097ca2", pink = "#ff48aa";
const check = swatch("grandma", "legs"), grape = "#412e85", plum = "#8a68d8";
const sand = "#ffb663", rubber = swatch("shark", "legs"), wave = "#15539c";
const leather = "=#7c4032", cocoa = "=#452839", lace = "=#ffda8e";

export function slacks(b: Cast) {
  b.loft(suit, [[-713, 125, 135], [-708, 137, 148], [-677, 138, 149], [-657, 123, 139, 0, 0, 0.26, 9], [-606, 132, 141], [-494, 115, 130], [-431, 117, 139, 0, 7], [-401, 126, 143, 0, 7, 0.12, -14], [-378, 117, 133], [-333, 132, 143], [-210, 145, 155], [-94, 154, 166], [12, 148, 153], [73, 91, 101]], 18, 0.67);
  b.sweep(ochre, [[138, -58, 68, 6], [145, -195, 17, 9], [129, -339, 11, 8], [120, -424, 3, 7], [117, -513, 6, 7], [132, -615, 4, 7], [123, -661, 9, 6]], 7);
  b.sweep(ink, [[145, -75, 85, 10], [155, -119, 19, 11], [145, -173, -52, 8]]);
  cuff(b, -688, 142, 154, 18, "#ffe856");
}

export function glitter(b: Cast) {
  b.loft(teal, [[-543, 98, 109], [-461, 102, 119], [-412, 108, 125, 0, 8], [-368, 117, 132, 0, 3], [-294, 124, 136], [-162, 144, 156], [-80, 156, 163], [15, 134, 152], [64, 93, 97]], 18);
  b.sweep(pool, [[145, -57, 5, 16], [141, -150, 0, 19], [123, -289, 0, 19], [109, -393, 6, 14], [103, -491, 1, 12]], 8);
  b.sweep(milk, [[151, -66, 11, 6], [157, -147, 9, 7], [134, -287, 9, 7], [122, -389, 8, 7], [110, -482, 6, 7]], 6);
  for (let i = 0; i < 3; i++) b.star(gold, 64, -126 - 76 * i, 147 - 9 * i, 43 - 8 * i, 9);
  b.loft(milk, [[-747, 110, 117], [-678, 112, 122], [-569, 128, 141], [-491, 140, 152]], 18);
  cuff(b, -503, 147, 155, 31, pink);
  cuff(b, -532, 144, 153, 10, gold);
  b.star(gold, 0, -563, 145, 58, 10);
  b.star(pink, 0, -563, 155, 34, 8);
}

export function shorts(b: Cast) {
  b.loft("skin", [[-644, 80, 85], [-534, 103, 114], [-466, 97, 112], [-410, 108, 124, 0, 9], [-361, 110, 121], [-269, 122, 127]], 16);
  b.loft(wave, [[-324, 155, 159], [-260, 159, 165], [-115, 160, 174], [-21, 153, 167], [65, 110, 108]], 18);
  cuff(b, -305, 167, 174, 30, "#2476bd");
  cuff(b, -296, 169, 176, 9, milk);
  b.pad("#113b7b", 142, -148, -8, 38, 86, 104);
  b.pad("#2476bd", 155, -148, -8, 37, 82, 104);
  b.pad(wave, 176, -105, -8, 28, 31, 108);
  b.oval(rubber, 203, -110, 3, 10, 17, 17);
  for (let i = 0; i < 3; i++) b.sweep(milk, [[7 + i * 34, -196, 174 - i * 4, 5], [30 + i * 34, -145, 170 - i * 6, 9]], 6);
  b.loft("+" + rubber, [[-732, 109, 116], [-685, 121, 129], [-645, 116, 123], [-551, 135, 149], [-512, 133, 149]], 16);
  cuff(b, -513, 146, 156, 29, sand);
  cuff(b, -503, 148, 158, 13, rubber);
  b.pad(wave, 130, -491, 0, 16, 55, 35);
  b.oval(milk, 141, -506, 0, 9, 13, 13);
}

export function stockings(b: Cast) {
  b.loft("skin", [[-488, 91, 102], [-403, 112, 120, 0, 6], [-263, 103, 106], [-202, 85, 86]], 16);
  b.loft(grape, [[-265, 107, 111], [-218, 110, 105], [-112, 103, 93], [-14, 99, 86], [59, 86, 85]], 16);
  b.loft(milk, [[-708, 91, 104], [-631, 118, 131], [-588, 110, 125], [-554, 119, 130], [-513, 114, 122], [-421, 110, 122, 0, 5]], 16);
  cuff(b, -439, 123, 137, 26, milk);
  for (const y of [-438, -483]) cuff(b, y, y === -438 ? 126 : 117, y === -438 ? 140 : 128, 9, check);
  cuff(b, -654, 137, 151, 39, leather);
  cuff(b, -623, 143, 155, 16, cocoa);
}

function skirt(b: Cast) {
  const ys = [-321, -305, -293, -280, -273, -229, -195, -179, -172, -125, -93, -77, -70, -28, 8];
  const steps = [0, 0.21, 0.41, 0.47, 0.65, 0.82];
  const stitch = "#ffcb8d";
  b.weave(96, ys.length - 1, (i, j) => {
    const angle = (Math.floor(i / 6) + steps[i % 6]!) * Math.PI / 8;
    const y = ys[j]!, t = -y / 321;
    const pleat = 1 + t * Math.cos(angle * 16) * 0.035;
    return [(310 + 76 * t) * pleat * Math.sin(angle), y, (197 + 88 * t) * pleat * Math.cos(angle)];
  }, (i, j) => {
    if (!j) return grape;
    const stripe = i % 6, band = (j - 1) % 4;
    if (stripe === 2 || band === 2) return stitch;
    if (stripe === 1 || band === 1) return grape;
    return stripe === 0 || band === 0 ? plum : check;
  });
  b.loft(grape, [[-322, 373, 272], [-309, 373, 272]], 48, 1);
}

export const waist = { agent: suit, shark: wave, popstar: teal, grandma: check };
export function belt(b: Cast, set: keyof typeof waist) {
  if (set === "grandma") skirt(b);
  cuff(b, 8, 312, 192, 31, set === "popstar" ? pink : set === "shark" ? "#2476bd" : ink);
  for (const s of [-1, 1]) b.pad(waist[set], s * 149, 10, 183, 17, 42, 12);
  if (set === "popstar") b.star(gold, 0, 7, 198, 72, 12);
  else if (set === "shark") {
    for (const s of [-1, 1]) b.sweep(milk, [[s * 21, 9, 188, 10], [s * 27, -32, 213, 11], [s * 48, -81, 211, 11]]);
  } else {
    b.pad(gold, 0, 8, 190, 58, 36, 12);
    b.pad(ink, 0, 8, 203, 39, 19, 5);
    b.pad(gold, 28, 8, 210, 24, 6, 4);
  }
}

export function boot(b: Cast, set: keyof typeof waist) {
  const agent = set === "agent", pop = set === "popstar", shark = set === "shark";
  const upper = agent ? "+=#342943" : pop ? milk : shark ? "+" + rubber : leather;
  const trim = agent ? ink : pop ? pink : shark ? sand : cocoa;
  b.loft(ink, [[-99, 142, 224, 0, 56], [-90, 156, 238, 0, 56], [-63, 157, 241, 0, 56]], 20, 0.71);
  b.loft(trim, [[-74, 159, 240, 0, 57], [-60, 164, 247, 0, 57], [-25, 162, 243, 0, 57], [-14, 157, 237, 0, 57]], 20, 0.69);
  b.loft(upper, [[-22, 156, 238, 0, 57], [13, 157, 235, 0, 56], [53, 152, 216, 0, 47], [76, 136, 170, 0, 15], [112, 128, 140], [agent ? 128 : 167, 120, 128]], 20, 0.73);
  const round = (x: number, y: number, z: number): Point => [x * (0.95 + z * 0.00032), y + Math.max(0, z - 162) ** 2 * 0.0015, z];
  b.warp(0, round);
  b.pad(trim, 0, 51, -142, 83, 64, 32, 0.65);
  b.pad(agent ? gold : milk, 0, 49, -174, 61, 10, 5);
  if (shark) {
    b.loft(sand, [[-18, 161, 241, 0, 56], [4, 163, 243, 0, 56], [17, 157, 238, 0, 56]], 20);
    b.oval(wave, 0, 87, 164, 44, 45, 18);
    b.oval(milk, 0, 88, 178, 31, 31, 10);
    b.sweep(wave, [[-18, 78, 189, 5], [0, 95, 190, 7], [18, 78, 189, 5]]);
  } else if (agent) {
    b.sweep(ink, [[-133, 33, 94, 20], [-82, 73, 151, 22], [0, 84, 165, 22], [82, 73, 151, 22], [133, 33, 94, 20]]);
    b.pad(gold, 0, 91, 178, 61, 14, 11);
    for (const s of [-1, 1]) b.pad(gold, s * 51, 91, 178, 9, 22, 12);
  } else {
    b.oval(trim, 0, 104, 123, 85, 82, 53, 0.58);
    for (let i = 0; i < 3; i++) b.sweep(pop ? gold : lace, [[-79, 135 - 26 * i, 141, 10], [-49, 138 - 26 * i, 175 + i * 14, 11], [49, 136 - 26 * i, 175 + i * 14, 11], [79, 133 - 26 * i, 141, 10]]);
    if (pop) {
      const m = b.mark();
      b.star(gold, 0, 64, 134, 69, 12);
      b.warp(m, (x, y, z) => [z, y, -x]);
    } else {
      b.sweep(cocoa, [[-134, 6, 183, 16], [-76, 49, 256, 17], [0, 56, 282, 19], [76, 49, 256, 17], [134, 6, 183, 16]], 12);
    }
  }
}
