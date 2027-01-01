import { Box3, BufferAttribute, BufferGeometry, Color, Vector3 } from "three";
import { Font, type FontData } from "three/examples/jsm/loaders/FontLoader.js";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js";
import { asset } from "../../assets";
import { solidShape } from "../gfx/sculpt";
import { look } from "../looks/look";

let font: Font | null = null;
const cache = new Map<string, { geometry: BufferGeometry; back: BufferGeometry; width: number }>();

/** The outlines lie ready as JSON. Reading a font file needs a parser that three.js fetches from somebody else's server, and the title would wait for it. */
export async function loadLetters(): Promise<void> {
  if (font) return;
  const answer = await fetch(asset(`/fonts/${look.letters.file}.json`));
  if (!answer.ok || !answer.body) throw new Error(`The letters did not load (${answer.status})`);
  const json = import.meta.env.PROD ? new Response(answer.body.pipeThrough(new DecompressionStream("gzip"))) : answer;
  font = new Font((await json.json()) as FontData);
}

function glyph(char: string) {
  let hit = cache.get(char);
  if (!hit) {
    if (!font) throw new Error("letters are not loaded yet");
    const geometry = new TextGeometry(char, { font, size: 1, depth: 0.06, curveSegments: 5, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.015, bevelSegments: 1 });
    geometry.computeBoundingBox();
    const box = geometry.boundingBox ?? new Box3();
    const width = Math.max(box.max.x - box.min.x, 0.2);
    const center = box.getCenter(new Vector3());
    geometry.translate(-center.x, -0.31, -center.z);
    // The ink behind it: the same letter, swollen, a little further back.
    const back = new TextGeometry(char, { font, size: 1, depth: 0.01, curveSegments: 4, bevelEnabled: true, bevelSize: look.letters.fat, bevelThickness: 0.01, bevelSegments: 1 });
    back.translate(-center.x, -0.31, -center.z - 0.09);
    hit = { geometry, back, width };
    cache.set(char, hit);
  }
  return hit;
}

/** The forge uses smaller, solid letters. Join their corners once, before the first shout. */
const forged = new Map<string, BufferGeometry>();
function solid(char: string): BufferGeometry {
  let hit = forged.get(char);
  if (!hit) {
    hit = solidShape(glyph(char).geometry.clone().scale(0.5, 0.5, 0.5));
    forged.set(char, hit);
  }
  return hit;
}

/** Every letter a word can have. Making one takes a few milliseconds on a slow machine, too much for a whole word in one frame. */
export const LETTERS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?&'.-";
export function prepare(char: string): void {
  if (!font) return;
  glyph(char);
  small(char);
  if (char === char.toUpperCase()) solid(char);
}

/** Centered letters for a word. `size` is cap height. */
export function letterGeometry(word: string, size = 1): { geometry: BufferGeometry; back: BufferGeometry; x: number; char: string }[] {
  const chars = [...word.replace(/[^A-Z0-9 !?&'.-]/gi, "")];
  let x = 0;
  const out: { geometry: BufferGeometry; back: BufferGeometry; x: number; char: string }[] = [];
  for (const char of chars) {
    if (char === " ") {
      x += 0.5;
      continue;
    }
    const g = glyph(char);
    out.push({ geometry: g.geometry, back: g.back, x: x + g.width / 2, char });
    x += g.width + 0.09;
  }
  const mid = x / 2;
  return out.map((o) => ({ geometry: size === 1 ? o.geometry : size === 0.5 ? solid(o.char) : o.geometry.clone().scale(size, size, size), back: o.back, x: (o.x - mid) * size, char: o.char }));
}

const ink = new Color(look.letters.line);
const smalls = new Map<string, { face: Float32Array; line: Float32Array; width: number }>();

/** A popup always faces the lens. Keep just the front of each shape, out to the lip of the bevel. */
function small(char: string) {
  let hit = smalls.get(char);
  if (hit) return hit;
  if (!font) throw new Error("letters are not loaded yet");
  const cap = (fat: number, z: number) => {
    const g = new TextGeometry(char, { font: font!, size: 1, depth: 0, curveSegments: 2, bevelEnabled: true, bevelSegments: 1, bevelSize: 0, bevelOffset: fat });
    const p = g.getAttribute("position"), out: number[] = [];
    for (const { start, count, materialIndex } of g.groups) {
      if (materialIndex !== 0) continue;
      for (let i = start + count / 2; i < start + count; i++) out.push(p.getX(i), p.getY(i) - 0.31, z);
    }
    return new Float32Array(out);
  };
  const face = cap(0.012, 0.03), line = cap(look.letters.fat, -0.11);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < face.length; i += 3) {
    lo = Math.min(lo, face[i]!);
    hi = Math.max(hi, face[i]!);
  }
  for (const points of [face, line]) for (let i = 0; i < points.length; i += 3) points[i]! -= (lo + hi) / 2;
  smalls.set(char, hit = { face, line, width: Math.max(hi - lo, 0.2) });
  return hit;
}

export function popupGeometry(text: string, color: string): BufferGeometry {
  const chars = text.replace(/[^A-Z0-9 !?&'.-]/gi, ""), fill = new Color(color);
  let width = 0, length = 0;
  for (const c of chars) {
    if (c === " ") width += 0.5;
    else {
      const g = small(c);
      width += g.width + 0.09;
      length += g.face.length + g.line.length;
    }
  }
  const pos = new Float32Array(length), rgb = new Float32Array(length);
  let x = -width / 2, i = 0;
  function put(points: Float32Array, tint: Color, center: number) {
    pos.set(points, i);
    for (const end = i + points.length; i < end; i += 3) {
      pos[i]! += center;
      tint.toArray(rgb, i);
    }
  }
  for (const c of chars) {
    if (c === " ") x += 0.5;
    else {
      const g = small(c);
      put(g.line, ink, x + g.width / 2);
      put(g.face, fill, x + g.width / 2);
      x += g.width + 0.09;
    }
  }
  return new BufferGeometry().setAttribute("position", new BufferAttribute(pos, 3)).setAttribute("color", new BufferAttribute(rgb, 3));
}
