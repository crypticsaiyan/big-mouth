import type { Body } from "../../../actors/body";
import type { Clay } from "../../../gfx/clay";
import { matter } from "../../../gfx/matter";
import { Cast, milk, sides, type Point } from "../figure/mesh";
import { face } from "./soup-face";
import { limbs, ladle } from "./soup-limbs";

const joints: Clay["joints"] = ([
  ["hips", null, [0, 2.5, 0]], ["torso", "hips", [0, 0.3, 0]], ["head", "torso", [0, 1.9, -0.5]], ["jaw", "head", [0, 0, 0.1]], ["shawl", "torso", [0, 1.7, -1.66]],
  ["armL", "torso", [-1.86, 1.4, -0.1]], ["armR", "torso", [1.86, 1.4, -0.1]], ["foreL", "armL", [-0.04, -1.02, 0]], ["foreR", "armR", [0.04, -1.02, 0]], ["sword", "foreR", [0.02, -1, 0.12]],
  ["legL", null, [-0.6, 2.3, 0]], ["legR", null, [0.6, 2.3, 0]], ["shinL", "legL", [0, -0.82, 0.02]], ["shinR", "legR", [0, -0.82, 0.02]], ["footL", "shinL", [0, -1.18, 0]], ["footR", "shinR", [0, -1.18, 0]],
] as [string, string | null, Point][]).map(([name, parent, at]) => ({ name, parent, at }));

const copper = "*#ce532c", dark = "*#852935", gold = "*#ffb627", bronze = "*#f77b38";
const soup = "+#ff950b", noodle = "#ffca40", cream = "#ffdf77", red = "#ec2342";

function pot(b: Cast) {
  const turn = (c: string, contour: [number, number, number?][]) =>
    b.loft(c, contour.map(([y, r, shade]) => [y, r, r, 0, -100, shade]), 48, 1);
  turn(dark, [[-500, 930], [-484, 1146], [-421, 1267], [-316, 1365]]);
  turn(copper, [[-405, 1190, 0.4], [-327, 1390], [-174, 1560], [26, 1650], [216, 1664], [390, 1620], [725, 1522], [846, 1510, 0.4], [980, 1516], [1354, 1598], [1400, 1602, 0.4]]);
  turn(gold, [[-386, 1226], [-373, 1310], [-334, 1365], [-308, 1351]]);
  turn(dark, [[756, 1513], [787, 1562], [864, 1576], [918, 1521]]);
  turn(bronze, [[795, 1552], [813, 1585], [868, 1586], [897, 1560], [904, 1513]]);
  turn(dark, [[1260, 1576], [1294, 1634], [1406, 1673], [1453, 1582]]);
  turn(bronze, [[1297, 1607], [1323, 1677], [1372, 1696], [1446, 1695], [1490, 1676], [1516, 1621], [1512, 1517]]);
  turn(soup, [[1449, 1570], [1490, 1582], [1524, 1560], [1543, 1446], [1546, 500]]);
  for (const side of sides) {
    const m = b.mark();
    // The two shoulder pins carry brass handles that turn back on themselves.
    b.sweep(gold, [[78, 1004, 1538, 68], [211, 819, 1566, 80], [276, 608, 1591, 88], [239, 448, 1661, 88], [55, 383, 1732, 91], [-113, 417, 1739, 88], [-216, 551, 1728, 89], [-212, 662, 1724, 72], [-163, 675, 1719, 38]], 14);
    b.oval(dark, 0, 952, 1546, 233, 238, 105, 0.98, 24, 8);
    b.oval(gold, 0, 960, 1610, 199, 201, 94, 0.91, 22, 8);
    b.oval("*#bc5312", 0, 960, 1685, 156, 157, 53, 1, 20);
    b.oval(gold, 0, 960, 1721, 116, 116, 63, 1, 18);
    b.warp(m, (x, y, z) => [0.57 * x + 0.82 * z, y, 0.57 * z - 0.82 * x - 100]);
    if (side === "L") b.mirror(m);
  }
}

function broth(b: Cast) {
  for (const [a, length, width] of [[-1.39, 306, 87], [-1.15, 495, 101], [-0.98, 232, 76], [0.8, 268, 81], [1.03, 389, 94], [1.29, 188, 78], [2.24, 515, 114], [2.45, 306, 91], [-2.1, 362, 113], [-2.35, 207, 66]] as const) {
    const m = b.mark();
    b.sweep(soup, [[0, 1490, 1327, width], [0, 1511, 1528, width * 1.4], [0, 1465, 1671, width * 1.25], [0, 1381, 1711, width * 0.91], [0, 1430 - length, 1670, width * 0.83], [0, 1392 - length, 1667, width], [0, 1334 - length, 1665, width * 0.83], [0, 1308 - length, 1661, width * 0.3]], 12, 1, [1, 0, 0]);
    b.warp(m, (x, y, z) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a) - 100]);
  }
  for (let i = 0; i < 17; i++) {
    const a = 0.67 + i * 0.307, r = i % 2 ? 1342 : 1240, x = Math.sin(a) * r, z = Math.cos(a) * r - 100;
    if (i % 3 === 0) b.oval("+#ed4723", x, 1555, z, 157, 152, 153, 1, 14, 8);
    else if (i % 3 === 1) {
      b.oval("#4cbf46", x, 1545, z, 122, 111, 115);
      b.oval("#afe844", x + 123, 1550, z + 78, 86, 89, 83);
    } else {
      const m = b.mark();
      b.pad("#ff6613", 0, 0, 0, 126, 126, 126);
      b.warp(m, (u, v, w) => [x + u * 0.89 - v * 0.45, 1531 + u * 0.45 + v * 0.89, z + w]);
    }
  }
}

function beard(b: Cast) {
  // Locks flow over the rim and stay on the pot when he turns his head.
  for (const side of sides) {
    const m = b.mark();
    b.sweep(cream, [[430, 1538, 632, 103], [497, 1642, 989, 140], [545, 1566, 1363, 138], [642, 1376, 1463, 111], [756, 1216, 1452, 94], [929, 1192, 1384, 79], [1013, 1279, 1308, 64], [965, 1356, 1287, 45], [907, 1348, 1346, 16]], 14);
    b.sweep(noodle, [[178, 1554, 756, 88], [262, 1648, 1134, 157], [384, 1576, 1440, 162], [489, 1372, 1549, 135], [480, 1192, 1558, 117], [342, 992, 1560, 101], [356, 821, 1616, 83], [448, 760, 1614, 59], [515, 804, 1569, 23]], 14);
    if (side === "L") b.mirror(m);
  }
  b.sweep("#fba120", [[-131, 1577, 742, 143], [-236, 1693, 1099, 154], [-199, 1578, 1486, 175], [-73, 1366, 1554, 175], [-149, 1105, 1551, 158], [-56, 908, 1538, 91]], 12);
  b.sweep(cream, [[-59, 1542, 754, 87], [-30, 1688, 1086, 164], [86, 1616, 1452, 185], [158, 1406, 1571, 166], [91, 1184, 1650, 140], [-111, 948, 1650, 123], [-120, 736, 1699, 102], [-32, 629, 1724, 79], [93, 644, 1721, 52], [129, 720, 1693, 19]], 16);
}

function shawl(b: Cast) {
  for (let i = -4; i <= 4; i++) {
    const x = 176 * i;
    b.oval(i % 2 ? "#ffddb2" : red, x, -808, 0, 97, 812, 54, 0.32, 12, 10);
  }
  b.pad("#b01536", 0, -1552, -14, 801, 75, 66);
  b.pad(milk, 0, -1447, -23, 792, 33, 49);
  b.warp(0, (x, y, z) => [x * (1 - y / 7000), y + 0.00016 * x * x, z - 163 + 0.00019 * x * x + 0.0002 * (y + 1224) ** 2]);
}

export function boss(): Body {
  const torso = new Cast(), hips = new Cast(), towel = new Cast();
  pot(torso);
  broth(torso);
  beard(torso);
  shawl(towel);
  hips.oval("#3d2141", 0, -80, 0, 1111, 466, 861, 0.77, 24, 8);
  const parts = [torso.finish("torso", undefined, true)(0, 0), hips.finish("hips", undefined, true)(0, 0), towel.finish("shawl", undefined, true)(0, 0), ...face(), ...limbs(), ladle()];
  const skin = matter();
  // The shared shader clock lifts the lid on a brief puff of steam.
  const compile = skin.onBeforeCompile;
  skin.onBeforeCompile = (shader, renderer) => {
    compile.call(skin, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      float puff = max(0., sin(5.4 * uTime));
      transformed.y += aFx.w * puff * puff * (.122 + .055 * position.x);`);
  };
  skin.customProgramCacheKey = () => "soup";
  return { stiff: true, clay: { joints, parts }, skin: [skin], paint: () => skin };
}
