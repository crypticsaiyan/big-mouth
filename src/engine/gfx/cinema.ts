import { Color, Uniform, Vector2, Vector4, type Texture } from "three";
import { BlendFunction, Effect } from "postprocessing";

const CUTS = 14;

/**
 * Things only a drawn film can do to its own picture: cuts that slide the frame apart, black and white impact frames,
 * speed lines, a world that breaks like glass. It costs nothing while nothing happens, because the pass is switched off.
 */
export class Cinema extends Effect {
  /** Each cut: a point on it, its direction. In screen heights from the middle. */
  private cuts = Array.from({ length: CUTS }, () => new Vector4());
  /** Each cut: how far the line is drawn, how far the halves have slid, how wide it gapes, its glow. */
  private state = Array.from({ length: CUTS }, () => new Vector4());

  constructor() {
    super(
      "Cinema",
      /* glsl */ `
      uniform vec4 uCut[${CUTS}]; uniform vec4 uCutState[${CUTS}]; uniform vec3 uCutColor;
      uniform float uInk; uniform vec3 uPaper; uniform vec3 uInkColor; uniform float uRays; uniform vec3 uRayColor; uniform vec2 uFocus; uniform float uSeed;
      uniform float uGlass; uniform sampler2D uSnap; uniform float uStill; uniform float uFlash;
      float h1(float n){ n=fract(n*.1031); n*=n+33.33; n*=n+n; return fract(n); }
      vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
      float lum(vec3 c){ return dot(c, vec3(.3,.59,.11)); }
      vec3 clean(vec3 c){ return any(isnan(c)) || any(isinf(c)) ? vec3(0.) : c; }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec2 wide = vec2(aspect, 1.); vec2 p = (uv - .5) * wide; vec2 q = p; float line = 0.; float halo = 0.; float gap = 0.;
        for (int i = 0; i < ${CUTS}; i++) {
          vec4 s = uCutState[i]; if (s.x <= 0.) continue;
          vec2 d = uCut[i].zw, n = vec2(-d.y, d.x), r = p - uCut[i].xy; float side = dot(r, n), along = dot(r, d);
          // The line is drawn from one end to the other and is thickest in the middle, like a pen stroke.
          float head = mix(-1.5, 1.5, s.x); float drawn = step(along, head); float taper = pow(clamp(1. - abs(along) / 1.5, 0., 1.), .6);
          float w = .0032 * taper * s.w;
          line = max(line, drawn * smoothstep(w + .0012, w, abs(side)) * step(.001, s.w));
          halo += drawn * exp(-abs(side) * 90.) * s.w * taper * .5 + exp(-length(r - d * head) * 26.) * s.w * step(s.x, .99);
          q -= d * sign(side) * s.y; q -= n * sign(side) * s.z; gap = max(gap, step(abs(side), s.z) * step(.0005, s.z));
        }
        // Where a slid piece no longer covers the frame there is nothing.
        vec2 edge = abs(q / wide); gap = max(gap, step(.5, max(edge.x, edge.y)));
        vec3 c = clean(texture2D(inputBuffer, clamp(q / wide + .5, .001, .999)).rgb);
        if (uGlass > 0.) {
          // Shards of the last frame fall away and the live picture shows behind them.
          vec2 g = p * 4.2; vec2 id = floor(g); float best = 9., second = 9.; vec2 cell = vec2(0.);
          for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = id + vec2(x, y); vec2 at = o + h2(o + 7.) - g; float d = dot(at, at); if (d < best) { second = best; best = d; cell = o; } else if (d < second) second = d; }
          vec2 rnd = h2(cell + 3.); vec2 mid = (cell + h2(cell + 7.)) / 4.2; float start = length(mid - (uFocus - .5) * wide) * .28 + rnd.x * .18;
          float k = clamp((uGlass - start) / .55, 0., 1.); float turn = (rnd.y - .5) * 1.6 * k; vec2 local = p - mid; local = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * local * (1. + k * 1.4);
          vec2 from = mid + local + vec2((rnd.x - .5) * .25 * k, k * k * .7); float edge = sqrt(second) - sqrt(best);
          vec3 shard = clean(texture2D(uSnap, clamp(from / wide + .5, .001, .999)).rgb);
          shard += vec3(.75,.9,1.) * smoothstep(.055, .0, edge) * smoothstep(0., .06, uGlass) * 1.3 + (rnd.y - .4) * .16 * smoothstep(0., .1, uGlass);
          c = mix(shard, c, step(.62 + rnd.y * .3, k + smoothstep(.09, .0, edge) * k * .8));
        }
        c = mix(c, vec3(lum(c)) * vec3(.72,.82,1.15) * .9, uStill);
        c = mix(c, vec3(.0), gap);
        if (uRays > .001) {
          vec2 f = p - (uFocus - .5) * wide; float a = atan(f.y, f.x) * 24.; float cell = floor(a); float rnd = h1(cell + uSeed * 17.); float w = abs(fract(a) - .5) * 2.;
          float inner = .34 + rnd * .5 - uRays * .12; float reach = smoothstep(inner, inner + .5, length(f)); float ray = step(w, reach * (.35 + rnd * .65)) * step(.42, h1(cell * 1.7 + uSeed * 5.));
          c = mix(c, uRayColor, ray * uRays);
        }
        if (uInk > .001) {
          float l = lum(c); vec2 f = p - (uFocus - .5) * wide; float a = atan(f.y, f.x); float brush = h1(floor(a * 40.) + uSeed * 13.) * .22 + h1(floor(a * 11.) + uSeed * 7.) * .16;
          float cut = smoothstep(.2, .23, l + (brush - .19) * smoothstep(.1, .7, length(f)));
          c = mix(c, mix(uInkColor, uPaper, cut), uInk);
        }
        c += uCutColor * halo; c = mix(c, vec3(1.), line); c = mix(c, vec3(1.), uFlash);
        outputColor = vec4(c, inputColor.a);
      }`,
      {
        blendFunction: BlendFunction.NORMAL,
        uniforms: new Map<string, Uniform>([
          ["uCut", new Uniform(null)], ["uCutState", new Uniform(null)], ["uCutColor", new Uniform(new Color("#b9a4ff"))],
          ["uInk", new Uniform(0)], ["uPaper", new Uniform(new Color("#ffffff"))], ["uInkColor", new Uniform(new Color("#05030a"))],
          ["uRays", new Uniform(0)], ["uRayColor", new Uniform(new Color("#ffffff"))], ["uFocus", new Uniform(new Vector2(0.5, 0.5))], ["uSeed", new Uniform(0)],
          ["uGlass", new Uniform(0)], ["uSnap", new Uniform(null)], ["uStill", new Uniform(0)], ["uFlash", new Uniform(0)],
        ]),
      },
    );
    this.uniforms.get("uCut")!.value = this.cuts;
    this.uniforms.get("uCutState")!.value = this.state;
  }

  private u(name: string) {
    return this.uniforms.get(name)!;
  }
  /** True while there is anything to draw. */
  get busy(): boolean {
    return ["uInk", "uRays", "uGlass", "uStill", "uFlash"].some((n) => this.u(n).value > 0.001) || this.state.some((s) => s.x > 0);
  }

  /** Places a cut. `x` and `y` in screen heights from the middle, `angle` in radians. */
  cut(i: number, x: number, y: number, angle: number): void {
    this.cuts[i % CUTS]!.set(x, y, Math.cos(angle), Math.sin(angle));
  }
  /** `drawn` 0 to 1, `slide` and `gape` in screen heights, `glow` 0 to 1. */
  setCut(i: number, drawn: number, slide = 0, gape = 0, glow = 1): void {
    this.state[i % CUTS]!.set(drawn, slide, gape, glow);
  }
  clearCuts(): void {
    for (const s of this.state) s.set(0, 0, 0, 0);
  }
  set cutColor(c: string) { (this.u("uCutColor").value as Color).set(c); }
  /** Black and white impact frame. */
  ink(strength: number, paper = "#ffffff", ink = "#05030a"): void {
    this.u("uInk").value = strength;
    (this.u("uPaper").value as Color).set(paper);
    (this.u("uInkColor").value as Color).set(ink);
  }
  rays(strength: number, color = "#ffffff"): void {
    this.u("uRays").value = strength;
    (this.u("uRayColor").value as Color).set(color);
  }
  /** Seconds since the glass broke, 0 is whole. */
  set glass(v: number) { this.u("uGlass").value = v; }
  set still(v: number) { this.u("uStill").value = v; }
  set flash(v: number) { this.u("uFlash").value = v; }
  set snap(t: Texture) { this.u("uSnap").value = t; }
  set seed(v: number) { this.u("uSeed").value = v; }
  focus(x: number, y: number): void {
    (this.u("uFocus").value as Vector2).set(x, y);
  }
  reset(): void {
    this.clearCuts();
    for (const n of ["uInk", "uRays", "uGlass", "uStill", "uFlash"]) this.u(n).value = 0;
  }
}
