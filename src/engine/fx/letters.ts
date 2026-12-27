import { Box3, BufferGeometry, Vector3 } from "three";
import { Font, type FontData } from "three/examples/jsm/loaders/FontLoader.js";
import { look } from "../looks/look";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js";

let font: Font | null = null;
const cache = new Map<string, { geometry: BufferGeometry; back: BufferGeometry; width: number }>();

/** The outlines lie ready as JSON. Reading a font file needs a parser that three.js fetches from somebody else's server, and the title would wait for it. */
export async function loadLetters(): Promise<void> {
  if (font) return;
  const answer = await fetch(`/fonts/${look.letters.file}.json`);
  if (!answer.ok) throw new Error(`The letters did not load (${answer.status})`);
  font = new Font((await answer.json()) as FontData);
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

/** Every letter a word can have. Making one takes a few milliseconds on a slow machine, too much for a whole word in one frame. */
export const LETTERS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?&'.-";
export const prepare = (char: string): void => void (font && glyph(char));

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
  return out.map((o) => ({ geometry: size === 1 ? o.geometry : o.geometry.clone().scale(size, size, size), back: o.back, x: (o.x - mid) * size, char: o.char }));
}
