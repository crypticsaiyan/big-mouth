/** From the full picture to the plainest. Shadows are drawn once every few frames. `scale` is sharpness, `phone` the same for small screens, which start with fewer pixels. */
export const LEVELS = [
  { scale: 1, phone: 1, taps: 12, shadows: 1, map: 2048, mirror: 1 },
  { scale: 0.85, phone: 1, taps: 8, shadows: 2, map: 1536, mirror: 2 },
  { scale: 0.72, phone: 0.85, taps: 0, shadows: 3, map: 1024, mirror: 3 },
  { scale: 0.6, phone: 0.68, taps: 0, shadows: 3, map: 768, mirror: 0 },
  { scale: 0.5, phone: 0.5, taps: 0, shadows: 4, map: 512, mirror: 0 },
] as const;
/** Phones begin at `PHONE` and may earn one better, `BEST`. */
const LAST = LEVELS.length - 1, PHONE = 2, BEST = 1;

/** What a player can ask for. Only `auto` watches the clock, the others stay as they are. */
export const PICTURES = ["auto", "high", "medium", "low"] as const;
export type Picture = (typeof PICTURES)[number];
const PICTURE = "picture";
export function savedPicture(): Picture {
  try {
    return PICTURES.find((p) => p === localStorage.getItem(PICTURE)) ?? "auto";
  } catch {
    return "auto";
  }
}
export function savePicture(picture: Picture): void {
  try {
    localStorage.setItem(PICTURE, picture);
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
}

/** Frames that are judged together, and the ones after a change that say nothing yet. */
const WINDOW = 24, REST = 12;
/** Loading makes every machine stumble. That says nothing about its graphics chip, nor do the first pictures after it. */
const SETTLE = 90;
const SLOW = 19.5, FINE = 17.6;
/** A failed step up makes the next try wait longer. A hot phone may cool down again. */
const PATIENCE = [10, 45, 120, 600];

const SMALL = /intel|uhd|iris|mali|adreno|powervr|radeon\(tm\) graphics|radeon graphics|vega \d/i, NONE = /swiftshader|llvmpipe|software|basic render/i;

const KEY = "pace3";
function remembered(name: string): number | null {
  try {
    const [level, chip] = (localStorage.getItem(KEY) ?? "").split("|");
    return chip === name && LEVELS[Number(level)] ? Number(level) : null;
  } catch {
    return null;
  }
}

/** Watches how long frames really take. A step down is quick, a step up needs a long run of smooth frames. */
export class Pace {
  level: number;
  mean = 16;
  held = false;
  /** The player has chosen the picture. */
  fixed = false;
  private count = 0;
  private sum = 0;
  private worst = 0;
  private second = 0;
  private capped = 0;
  private work = 0;
  private last = 0;
  private rest = REST;
  private smooth = 0;
  private failed = 0;
  private trying = false;
  /** The level before the plainest picture was tried, to learn why there are 30 pictures a second. */
  private asked: number | null = null;
  /** The browser itself allows no more than 30, to save power. */
  private limited = false;
  private chip: string;

  constructor(gl: WebGL2RenderingContext, readonly phone = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches) {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    this.chip = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).replace(/\|/g, " ");
    this.level = this.start();
  }

  private start(): number {
    const start = NONE.test(this.chip) ? LAST : SMALL.test(this.chip) ? 1 : 0;
    return this.phone ? Math.max(BEST, remembered(this.chip) ?? Math.max(PHONE, start)) : (remembered(this.chip) ?? start);
  }

  choose(picture: Picture): void {
    const fixed = picture !== "auto";
    if (!fixed && !this.fixed) return;
    this.fixed = fixed;
    this.level = picture === "auto" ? this.start() : picture === "high" ? (this.phone ? BEST : 0) : picture === "medium" ? 2 : LAST;
    this.trying = this.limited = false;
    this.asked = null;
    this.failed = this.smooth = 0;
    this.rest = REST;
    this.reset();
  }

  /** Call while the game is loading. */
  settle(now: number): void {
    this.last = now;
    this.rest = SETTLE;
    this.smooth = 0;
    this.reset();
  }

  /** At 120 Hz draw on alternate refreshes. At 90 Hz keep a regular rhythm. */
  draw(now: number): boolean {
    return !this.phone || this.held || now - this.last >= 10;
  }

  private reset(): void {
    this.count = this.sum = this.work = this.worst = this.second = this.capped = 0;
  }

  /** Returns true when the level has changed. */
  tick(now: number, work: number): boolean {
    const gap = now - this.last;
    this.last = now;
    if (gap > 250 || gap <= 0) {
      this.reset();
      this.smooth = 0;
      return false;
    }
    if (this.rest > 0) {
      this.rest--;
      return false;
    }
    this.count++;
    this.sum += gap;
    this.work += work;
    if (Math.abs(gap - 1000 / 30) < 1.5) this.capped++;
    if (gap >= this.worst) {
      this.second = this.worst;
      this.worst = gap;
    } else this.second = Math.max(this.second, gap);
    if (this.count < WINDOW && !(this.sum > 450 && this.count > 5)) return false;
    // Forgive two hitches.
    const mean = (this.sum - this.worst - this.second) / (this.count - 2), busy = this.work / this.count;
    const capped = this.capped >= this.count - 2 && busy < 12;
    const seconds = this.sum / 1000;
    this.reset();
    this.mean = mean;
    if (this.held || this.fixed) return false;
    // Exactly 30 with an idle processor is either low power mode or a graphics chip that just misses every second
    // refresh. They look the same from here, so the plainest picture is tried once: only the chip gets faster by it.
    if (capped) {
      if (this.limited || this.level === LAST) {
        const back = this.asked;
        this.asked = null;
        if (back === null) return false;
        this.limited = true;
        return this.go(back);
      }
      if (this.trying) {
        this.failed++;
        return this.go(this.level + 1);
      }
      this.asked = this.level;
      return this.go(LAST);
    }
    if (mean < FINE) this.limited = false;
    if (this.asked !== null) {
      const from = this.asked;
      this.asked = null;
      if (mean <= SLOW) return this.go(Math.min(LAST, from + 1));
    }
    if (mean > SLOW) {
      this.smooth = 0;
      if (this.level === LAST) return false;
      if (this.trying) this.failed++;
      return this.go(Math.min(LAST, this.level + (this.trying ? 1 : mean > 45 ? 3 : mean > 28 ? 2 : 1)));
    }
    this.smooth = mean < FINE && busy < 13 ? this.smooth + seconds : 0;
    if (this.trying && this.smooth > 5) this.trying = false;
    if (this.level > (this.phone ? BEST : 0) && this.smooth > PATIENCE[Math.min(this.failed, PATIENCE.length - 1)]!) {
      this.go(this.level - 1);
      return (this.trying = true);
    }
    return false;
  }

  private go(level: number): boolean {
    this.level = level;
    this.rest = REST;
    this.smooth = 0;
    this.trying = false;
    try {
      localStorage.setItem(KEY, `${level}|${this.chip}`);
    } catch {
      // Private windows may refuse. Then the next visit finds its level again.
    }
    return true;
  }
}
