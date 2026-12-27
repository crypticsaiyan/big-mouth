/** What the picture gives up on slower machines, from the full one to the plainest. `scale` is sharpness, `taps` the care taken with contact shadows. */
export const LEVELS: readonly { scale: number; taps: number; shadows: number }[] = [
  { scale: 1, taps: 12, shadows: 1 },
  { scale: 0.85, taps: 8, shadows: 1 },
  { scale: 0.72, taps: 6, shadows: 2 },
  { scale: 0.6, taps: 5, shadows: 2 },
  { scale: 0.5, taps: 0, shadows: 3 },
];
const LAST = LEVELS.length - 1;

/** Frames that are judged together, and the ones after a change that say nothing yet. */
const WINDOW = 24, REST = 12;
/** Milliseconds per frame. Above `SLOW` the machine cannot hold 60 pictures a second, below `FINE` it can. */
const SLOW = 19.5, FINE = 17.6;
/** Seconds of smooth running before a better picture is tried again: longer after every failure, then never. */
const PATIENCE = [6, 30, 120, Infinity];

/** The names small graphics chips go by. They start in the middle instead of stuttering their way down. */
const SMALL = /intel|uhd|iris|mali|adreno|powervr|radeon\(tm\) graphics|radeon graphics|vega \d/i, NONE = /swiftshader|llvmpipe|software|basic render/i;

const KEY = "pace";
function remembered(name: string): number | null {
  const [level, chip] = (localStorage.getItem(KEY) ?? "").split("|");
  return chip === name && LEVELS[Number(level)] ? Number(level) : null;
}

/** Watches how long frames really take and picks the level. It goes down within half a second and comes back slowly, so the picture does not flicker between two. */
export class Pace {
  level = 0;
  /** Milliseconds per frame lately. */
  mean = 16;
  held = false;
  private gaps: number[] = [];
  private work = 0;
  private last = 0;
  private rest = REST;
  private smooth = 0;
  private failed = 0;
  /** A better level was just tried. If it fails, the last one was right. */
  private trying = false;
  private chip = "";

  constructor(gl: WebGL2RenderingContext) {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    this.chip = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).replace(/\|/g, " ");
    this.level = remembered(this.chip) ?? (NONE.test(this.chip) ? LAST : SMALL.test(this.chip) ? 1 : 0);
  }

  /** Returns true when the level has changed. */
  tick(now: number, work: number): boolean {
    const gap = now - this.last;
    this.last = now;
    // A tab that slept, or one long hitch, says nothing about the picture.
    if (gap > 250 || gap <= 0) {
      this.gaps.length = 0;
      return false;
    }
    if (this.rest > 0) {
      this.rest--;
      return false;
    }
    this.gaps.push(gap);
    this.work += work;
    // A machine far too slow is not asked for the whole window.
    const sum = this.gaps.reduce((a, b) => a + b, 0);
    if (this.gaps.length < WINDOW && !(sum > 450 && this.gaps.length > 5)) return false;
    // The two worst frames are hitches, not the pace.
    const steady = [...this.gaps].sort((a, b) => a - b).slice(0, -2), mean = steady.reduce((a, b) => a + b, 0) / steady.length, busy = this.work / this.gaps.length;
    this.gaps.length = this.work = 0;
    this.mean = mean;
    if (this.held) return false;
    if (mean > SLOW) {
      this.smooth = 0;
      // Fewer pixels do not help a processor that has too much to do. It only gets rid of half the shadows.
      const most = busy > mean * 0.8 ? 2 : LAST;
      if (this.level >= most) return false;
      if (this.trying) this.failed++;
      return this.go(Math.min(most, this.level + (this.trying ? 1 : mean > 45 ? 3 : mean > 28 ? 2 : 1)));
    }
    this.smooth = mean < FINE ? this.smooth + sum / 1000 : 0;
    if (this.trying && this.smooth > 3) this.trying = false;
    if (this.level > 0 && this.smooth > PATIENCE[Math.min(this.failed, PATIENCE.length - 1)]!) {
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
