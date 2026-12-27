import { parsePart, type Attack, type Element, type Material, type Part, type Recipe, type Tag } from "./recipe";
import { ideaKey } from "./idea";

/** The starter armory: hand-made recipes, so the show works before anyone has invented anything. */
type Row = [name: string, base: string, atk: Attack, el: Element, mat: Material, size: number, wt: number, n: number, tags: string, line: string, parts: string[]];

const ROWS: Row[] = [
  ["Frozen Trout", "trout", "swing", "ice", "ice", 3, 2, 1, "food animal cold blunt", "Straight from the freezer aisle.", [
    "fish 0 .25 0 .8 .95 1.7 -90 0 0 7fd0f0", "snowflake 0 .95 .2 .55 .55 .2 0 0 0 ffffff", "snowflake .3 .1 .25 .4 .4 .15 0 0 20 e4f7ff", "crystal -.25 -.35 .1 .3 .5 .3 0 0 25 c8f0ff"]],
  ["Bee Cannon", "bee", "shoot", "poison", "metal", 3, 2, 10, "insect animal pierce", "They are not paid enough for this.", [
    "barrel 0 0 .1 .8 1.5 .8 90 0 0 ffc52e", "ring 0 0 .3 .95 .95 .5 0 0 0 2a1430", "ring 0 0 -.25 .95 .95 .5 0 0 0 2a1430", "ball 0 0 -.65 .7 .7 .7 0 0 0 ffc52e", "wing .5 .4 -.1 .7 .5 .2 0 0 -20 dff6ff", "wing -.5 .4 -.1 -.7 .5 .2 0 0 20 dff6ff", "rod 0 -.6 -.35 .22 .7 .22 -15 0 0 7a3b1d"]],
  ["Fire Hose", "hose", "beam", "water", "metal", 3, 3, 1, "water metal", "Full pressure. Zero training.", [
    "tube 0 0 .5 .35 1 .35 90 0 0 ffc52e", "ring 0 0 .95 .5 .5 .4 0 0 0 fff1d6", "coil 0 -.15 -.45 1 .9 1 0 0 90 e5303b", "ball 0 0 -.05 .45 .45 .45 0 0 0 e5303b", "drop 0 0 1.15 .3 .4 .3 90 0 0 5fd3ff"]],
  ["Fridge Magnet", "magnet", "throw", "none", "metal", 3, 3, 1, "magnetic metal", "Holds up takeout menus. And knights.", [
    "magnet 0 0 0 1.6 1.7 .7 0 0 0 e5303b", "bolt .75 .95 0 .3 .5 .2 0 0 -20 ffc52e", "bolt -.75 .95 0 .3 .5 .2 0 0 20 ffc52e"]],
  ["Grand Piano", "piano", "drop", "sound", "wood", 5, 5, 1, "music heavy wooden furniture", "In B flat. Very flat.", [
    "box 0 0 0 1.7 .5 1.2 0 0 0 2a1c3a", "box 0 .12 .7 1.6 .18 .4 0 0 0 fff1d6", "wedge 0 .55 -.15 1.6 .9 .12 -25 0 0 3b2a52", "rod -.65 -.55 .35 .2 .8 .2 0 0 0 c98a2b", "rod .65 -.55 .35 .2 .8 .2 0 0 0 c98a2b", "rod 0 -.55 -.45 .2 .8 .2 0 0 0 c98a2b", "note .75 .95 .2 .5 .6 .2 0 0 0 ffc52e"]],
  ["Baguette", "baguette", "swing", "none", "food", 3, 1, 1, "bread food blunt", "Day old. Structurally perfect.", [
    "pill 0 .15 0 .45 2 .45 0 0 0 e0a044", "wedge 0 .6 .2 .32 .12 .12 0 0 25 fbe3b0", "wedge 0 .2 .22 .32 .12 .12 0 0 25 fbe3b0", "wedge 0 -.2 .2 .32 .12 .12 0 0 25 fbe3b0", "box 0 -.75 0 .5 .5 .5 0 0 0 fff1d6"]],
  ["Car Battery", "battery", "bomb", "electric", "plastic", 3, 4, 1, "electric tech heavy acid", "Red to red. Black to face.", [
    "box 0 -.1 0 1.4 .9 .9 0 0 0 2b3a67", "box 0 .4 0 1.45 .16 .95 0 0 0 1d1430", "rod -.45 .6 0 .25 .35 .25 0 0 0 e5303b", "rod .45 .6 0 .25 .35 .25 0 0 0 d8d8e6", "bolt 0 -.1 .5 .5 .7 .15 0 0 0 ffc52e"]],
  ["Rubber Duck", "duck", "throw", "water", "plastic", 2, 1, 1, "toy animal water", "Quack. That is all.", [
    "ball 0 -.2 0 1.2 .9 1.3 0 0 0 ffc52e", "ball 0 .55 .3 .75 .75 .75 0 0 0 ffc52e", "cone 0 .48 .78 .35 .35 .35 90 0 0 ff7a1f", "eye .22 .68 .6 .2 .2 .2 0 15 0 ffffff", "eye -.22 .68 .6 .2 .2 .2 0 -15 0 ffffff", "wing .55 -.1 -.1 .5 .5 .2 0 0 -60 f0a81c", "wing -.55 -.1 -.1 -.5 .5 .2 0 0 60 f0a81c"]],
  ["Giant Spoon", "spoon", "swing", "none", "metal", 4, 3, 1, "cutlery metal blunt giant", "Dinner is served. So are you.", [
    "spoon 0 .1 0 1 2.2 1 0 0 0 cfd6e6", "heart 0 -.85 .1 .3 .3 .15 0 0 0 e5303b"]],
  ["Snowman", "snowman", "throw", "ice", "ice", 3, 3, 1, "cold water", "He had a family. Of snow.", [
    "ball 0 -.55 0 1.1 1 1.1 0 0 0 f2fbff", "ball 0 .15 0 .85 .8 .85 0 0 0 f2fbff", "ball 0 .7 0 .6 .6 .6 0 0 0 f2fbff", "cone 0 .7 .4 .15 .45 .15 90 0 0 ff7a1f", "hat 0 1.05 0 .7 .55 .7 0 0 0 2a1430", "rod .6 .25 0 .08 .7 .08 0 0 -60 7a3b1d", "rod -.6 .25 0 .08 .7 .08 0 0 60 7a3b1d"]],
  ["Monster Truck", "truck", "charge", "fire", "metal", 5, 5, 1, "vehicle heavy metal giant", "Sunday! Sunday! SUNDAY!", [
    "box 0 .2 0 1 .4 1.7 0 0 0 7a2bd6", "box 0 .55 -.15 .8 .4 .8 0 0 0 5fd3ff", "wheel .65 -.35 .6 .45 .9 .9 0 0 0 2a1430", "wheel -.65 -.35 .6 .45 .9 .9 0 0 0 2a1430", "wheel .65 -.35 -.6 .45 .9 .9 0 0 0 2a1430", "wheel -.65 -.35 -.6 .45 .9 .9 0 0 0 2a1430", "flame .45 .75 -.6 .25 .5 .25 0 0 0 ff7a1f", "flame -.45 .75 -.6 .25 .5 .25 0 0 0 ff7a1f"]],
  ["Love Letter", "letter", "guard", "light", "paper", 2, 1, 1, "love paper", "Sealed with a kiss. Smells like toast.", [
    "box 0 0 0 1.6 1.1 .12 0 0 0 fff1d6", "wedge 0 .22 .08 1.55 .65 .08 180 0 0 ffd9e0", "heart 0 0 .16 .5 .5 .2 0 0 0 e5303b", "wing .95 .2 -.05 .8 .7 .2 0 0 -10 ffffff", "wing -.95 .2 -.05 -.8 .7 .2 0 0 10 ffffff"]],
  ["Bagpipes", "bagpipe", "beam", "sound", "cloth", 3, 2, 1, "music sound cloth", "A war crime in some villages.", [
    "ball 0 -.1 0 1.1 .85 .8 0 0 10 c42a4a", "rod -.3 .6 -.1 .16 1.1 .16 0 0 15 5a2c18", "rod 0 .7 -.1 .16 1.2 .16 0 0 0 5a2c18", "rod .3 .6 -.1 .16 1.1 .16 0 0 -15 5a2c18", "trumpet 0 -.3 .6 .4 .9 .4 90 0 0 ffc52e", "ring 0 -.1 0 1.15 1.15 .3 90 0 0 19b5a5"]],
  ["Lunch Box", "box", "trap", "none", "metal", 3, 2, 1, "container metal food", "Contents may have shifted. Violently.", [
    "box 0 -.2 0 1.5 .8 .9 0 0 0 19b5a5", "box 0 .45 -.35 1.5 .16 .9 -50 0 0 0f8f88", "ring 0 .05 .5 .5 .4 .25 0 0 0 ffc52e", "star 0 -.25 .48 .5 .5 .12 0 0 0 ffc52e", "ball .3 .2 0 .4 .4 .4 0 0 0 e5303b"]],
  ["Swarm of Socks", "sock", "swarm", "wind", "cloth", 2, 1, 9, "cloth gross", "None of them match.", [
    "boot 0 0 0 1 1.3 1.2 0 0 0 ff7a8a", "ring 0 .5 -.1 .75 .75 .5 90 0 0 fff1d6", "ring 0 .25 -.1 .72 .72 .5 90 0 0 19b5a5", "cloud 0 .95 -.1 .5 .35 .5 0 0 0 b7d94c"]],
];

export const STARTER: Recipe[] = ROWS.map(([name, base, atk, el, mat, size, wt, n, tags, line, parts]) => ({
  name, base, atk, el, mat, size, wt, n, line, ammo: name === "Bee Cannon" ? "bee" : "ball",
  ...(name === "Love Letter" && { side: "gift" as const }),
  tags: tags.split(" ") as Tag[],
  parts: parts.map(parsePart).filter((p): p is Part => p !== null),
}));

export const STARTER_BY_KEY = new Map(STARTER.map((r) => [ideaKey(r.name), r]));
