import { DYES, type SetId } from "../../../../../shared/outfit";

type Part = "head" | "top" | "legs";

// Neutral shells, hair and shirts use their dyed trim.
const colors: Record<SetId, Record<Part, string>> = {
  loudmouth: { head: "#25235e", top: "#ff7518", legs: "#49387e" },
  agent: { head: "#ffd21f", top: "#ffd21f", legs: "#ffd21f" },
  popstar: { head: "#ff56aa", top: "#793fe0", legs: "#17c7c9" },
  grandma: { head: "#ca2755", top: "#e8344e", legs: "#6a4fc2" },
  shark: { head: "#399fea", top: "#399fea", legs: "#ffd21f" },
  robot: { head: "#ff7518", top: "#ff7518", legs: "#ff7518" },
};

export function swatch(set: SetId, part: Part): string {
  return colors[set][part];
}

// Three rotates HSL in linear RGB. A CSS hue rotation gives a different result.
export function dyedSwatch(set: SetId, part: Part, dye: number): string {
  const hex = swatch(set, part), turn = DYES[dye];
  if (!turn) return hex;
  const linear = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const r = linear(1), g = linear(3), b = linear(5);
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), range = hi - lo;
  if (!range) return hex;
  const hue = hi === r ? (g - b) / range : hi === g ? 2 + (b - r) / range : 4 + (r - g) / range;
  const channel = (offset: number) => {
    const k = (hue + turn * 6 + offset + 6) % 6;
    const c = lo + range * Math.max(0, Math.min(1, Math.abs(k - 3) - 1));
    const srgb = c < 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
    return Math.round(255 * srgb).toString(16).padStart(2, "0");
  };
  return "#" + channel(0) + channel(4) + channel(2);
}
