import { Color, CustomBlending, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from "three";
import type { Element, Shape } from "../../../shared/recipe";
import { matter } from "../gfx/matter";
import { G, matrixOf, Sculpt } from "../gfx/sculpt";
import { look } from "../looks/look";
import { addPart } from "../weapons/parts";
import { sheet } from "./sheets";

/** Sparks, flames and puffs are drawn sprites, the rest are small solid models. */
const SPRITES = { puff: 0, flame: 1, star: 2, bolt: 2, confetti: 3, heart: 3, note: 3, snowflake: 4 } as const;
type Sprite = keyof typeof SPRITES;
export type Bit = Sprite | "shard" | Extract<Shape, "drop" | "bee" | "leaf" | "fish" | "gear">;

export interface Burst {
  at: Vector3;
  bit: Bit;
  count: number;
  color: string | string[];
  speed?: number;
  /** Direction to favor. */
  toward?: Vector3;
  size?: number;
  life?: number;
  gravity?: number;
  drag?: number;
  /** Size multiplier over life: above 1 swells like smoke. */
  grow?: number;
  spread?: number;
}

interface Mote {
  live: number;
  life: number;
  pos: Vector3;
  vel: Vector3;
  size: number;
  spin: Vector3;
  rot: Vector3;
  gravity: number;
  drag: number;
  grow: number;
}

const m = new Matrix4();
const q = new Quaternion();
const s3 = new Vector3();
const axis = new Vector3();
const color = new Color();

const motes = (count: number): Mote[] =>
  Array.from({ length: count }, () => ({ live: 0, life: 1, pos: new Vector3(), vel: new Vector3(), size: 1, spin: new Vector3(), rot: new Vector3(), gravity: 0, drag: 0, grow: 0 }));

function launch(p: Mote, b: Burst, spin: number): void {
  p.life = p.live = (b.life ?? 0.7) * (0.7 + Math.random() * 0.6);
  p.pos.copy(b.at);
  const speed = (b.speed ?? 6) * (0.45 + Math.random() * 0.75);
  p.vel.set(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).normalize().multiplyScalar(speed * (b.spread ?? 1));
  if (b.toward) p.vel.addScaledVector(b.toward, speed);
  p.pos.addScaledVector(p.vel, 0.02);
  p.size = (b.size ?? 0.35) * (0.6 + Math.random() * 0.8);
  p.gravity = b.gravity ?? 12;
  p.drag = b.drag ?? 0.6;
  p.grow = b.grow ?? 0;
  p.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spin);
  p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
}

function fall(p: Mote, dt: number): void {
  p.live -= dt;
  p.vel.y -= p.gravity * dt;
  p.vel.multiplyScalar(Math.exp(-p.drag * dt));
  p.pos.addScaledVector(p.vel, dt);
  if (p.pos.y < 0.06 && p.gravity > 0) {
    p.pos.y = 0.06;
    p.vel.y *= -0.35;
    p.vel.x *= 0.7;
    p.vel.z *= 0.7;
  }
  p.rot.addScaledVector(p.spin, dt);
}

const SPRITE_VERT = /* glsl */ `
attribute vec4 aPos; attribute vec4 aVel; attribute vec4 aLook; varying vec2 vUv; varying vec3 vC; varying float vK; varying float vKind; varying float vSeed; varying float vNear;
void main(){
  float k = aVel.w; vK = k; vKind = aLook.w; vC = aLook.rgb; vSeed = fract(aPos.x * 3.7 + aPos.z * 5.1 + aPos.w * 9.); vUv = uv * 2. - 1.;
#ifdef BRICKS
  if (vKind < .5) vSeed = fract(float(gl_InstanceID) * .618034);
#endif
  vec4 v = viewMatrix * vec4(aPos.xyz, 1.); vec2 p = position.xy * aPos.w; vNear = smoothstep(1.2, 5., -v.z);
  if (vKind > 1.5 && vKind < 2.5) {
    // Sparks stretch along their flight, like a real long exposure.
    vec2 d = (viewMatrix * vec4(aVel.xyz, 0.)).xy; float l = length(d); d = l > .01 ? d / l : vec2(0., 1.);
    float len = aPos.w * (.5 + min(l * .11, 2.6)); p = d * position.y * len + vec2(-d.y, d.x) * position.x * aPos.w * .16;
  } else { float a = vKind > .5 && vKind < 1.5 ? (vSeed - .5) * 1.1 : vSeed * 6.28 + k * (vSeed - .5) * 2.; p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p; }
  v.xy += p; gl_Position = projectionMatrix * v;
}`;
const SPRITE_FRAG = /* glsl */ `
varying vec2 vUv; varying vec3 vC; varying float vK; varying float vKind; varying float vSeed; varying float vNear;
#ifdef CEL
const vec3 INK = vec3(.012,.006,.032);
#else
#define INK (vC * vC * .22)
#endif
float h(float n){ return fract(fract(n * .1031) * (n + 33.33) * .731); }
float n1(vec2 p){ vec3 q=fract(vec3(floor(p).xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n(vec2 p){ vec2 f=fract(p); f=f*f*(3.-2.*f); return mix(mix(n1(p),n1(p+vec2(1,0)),f.x),mix(n1(p+vec2(0,1)),n1(p+vec2(1,1)),f.x),f.y); }
float in0(float d){ return clamp(.5 - d / max(fwidth(d), 1e-5), 0., 1.); }
vec4 o = vec4(0.);
void lay(float m, vec3 c){ o = mix(o, vec4(c, 1.), m); }
void main(){
  vec2 p = vUv; float r = length(p);
#ifdef SOFT
  if (vKind < .5) {
    // Nothing left to draw: a lobe without size would cover half of every pixel.
    if (vK > .985) discard;
    // Small lit lobes break apart as the smoke thins.
    float eat = smoothstep(.45, 1., vK); float top = -9.; vec3 nrm = vec3(0., 0., 1.); float cover = 0.;
    for (int i = 0; i < 6; i++) {
      float f = float(i); float a = f * 1.2566 + vSeed * 6.28; vec2 c = i == 5 ? vec2(0.) : vec2(cos(a), sin(a)) * (.40 + .1 * h(f + 3. + floor(vSeed * 40.)));
      float s = (i == 5 ? .52 : .30 + .16 * h(f + floor(vSeed * 40.))) * (1. - eat); vec2 e = (p - c) / max(s, .001);
#ifdef BRICKS
      float l = mix(length(e),max(abs(e.x),abs(e.y)),.32);
#else
      float l = length(e);
#endif
      float z = sqrt(max(0., 1. - l * l)) * s + h(f + 20.) * .1; float m = in0((l - 1.) * s);
      if (m > 0. && z > top) { top = z; nrm = vec3(e, sqrt(max(.02, 1. - min(l * l, 1.)))); }
      cover = max(cover, m);
    }
    // The sprite is turned, so up has to be turned with it.
    float turn = vSeed * 6.28 + vK * (vSeed - .5) * 2.; vec2 up = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vec2(-.3, .95);
    float lit = .5 + .5 * dot(normalize(nrm), normalize(vec3(up, .55)));
#ifdef BRICKS
    // Overlapping trails must leave the fighter visible.
    float alpha = .48 * smoothstep(0.,.09,vK) * (1.-smoothstep(.15,.90,vK)) * vNear;
    o = vec4(vC * (.54+.58*lit) + .055*lit,1.) * cover * alpha;
#else
    vec3 base = mix(vC, vec3(1.), .28); o = vec4(base * mix(vec3(.50,.50,.66), vec3(1.04,1.01,.96), smoothstep(.1, .95, lit)), 1.) * cover; o *= vNear > .15 ? 1. : 0.;
#endif
  } else
#endif
#ifdef DUST
  if (vKind < .5) {
    // Real dust: thin, torn, see-through.
    float body = smoothstep(1., .1, r + (n(p * 2.6 + vSeed * 40.) - .5) * .9 + (n(p * 6. + vSeed * 90.) - .5) * .4); float a = body * .5 * (1. - vK) * smoothstep(0., .08, vK) * vNear;
    o = vec4(vC * (.34 + .22 * p.y), 1.) * a;
  } else
#endif
  if (vKind < .5) {
    // A drawn puff: round lobes, one lit side, one line. It is eaten away, it never turns see-through.
    float eat = smoothstep(.35, 1., vK); float d = 9.; vec2 mid = vec2(0.);
    for (int i = 0; i < 4; i++) { float f = float(i); float a = f * 2.1 + vSeed * 6.28; vec2 c = i == 0 ? vec2(0.) : vec2(cos(a), sin(a)) * .42; float s = i == 0 ? .52 : .28 + .16 * h(f + floor(vSeed * 40.)); float e = length(p - c) - s; if (e < d) { d = e; mid = (p - c) / s; } }
    float hole = length(p - vec2(.7, -.6) * (1. - eat * .8)) - 1.35 * eat; d = max(d, -hole * step(.001, eat));
    vec3 base = mix(vec3(.30,.22,.42), vC, .72); lay(in0(d - .06), INK); lay(in0(d), base * vec3(.42,.34,.62)); lay(in0(max(d + .03, .06 - dot(mid, vec2(-.5,.8)))), base * 1.05); o *= vNear > .15 ? 1. : 0.;
  } else if (vKind < 1.5) {
    // A lick of flame: a round belly, a torn tip that leans with the wind, holes when it dies.
    float t = floor(vK * 9.) + vSeed * 40.; float y = p.y * 1.05 + .12; float lean = (n(vec2(y * 1.7 - vK * 3., t * .6)) - .5) * .75 * smoothstep(-.3, .9, y); float x = abs(p.x - lean);
    float belly = length(vec2(p.x, y + .32) * vec2(1., 1.1)) - .56; float tip = x - .55 * pow(max(1. - (y + .32) / 1.22, 0.), .8); float d = y > -.32 ? tip : belly; d = max(d, y - .9);
    d += (n(p * 4.5 + t) - .42) * .26 * smoothstep(-.5, .6, y) + smoothstep(.3, 1., vK) * .62;
    vec3 deep = mix(vec3(.95,.12,.02), vC * vC, .45), mid = mix(vec3(1.,.42,.05), vC, .6) * 1.2;
    lay(in0(d - .06), INK); lay(in0(d), deep); lay(in0(d + .12), mid); lay(in0(d + .27), mix(vec3(1.,.8,.3), vC, .25) * 1.6); lay(in0(d + .42), vec3(2.4));
  } else if (vKind < 2.5) {
    // A spark: a hard streak, thick in front.
    float w = .75 * (1. - vK) * smoothstep(-1., .7, p.y) * smoothstep(1., .8, p.y); float d = abs(p.x) - w; lay(in0(d) * step(.02, w), vC * 1.5); lay(in0(d + w * .5) * step(.02, w), vec3(2.6));
  } else if (vKind < 3.5) {
    // Paper confetti that turns over as it falls.
    float flip = abs(sin(vK * 26. + vSeed * 60.)); float d = max(abs(p.x) - .8 * flip, abs(p.y) - .5); lay(in0(d), vC * (.55 + .6 * step(.5, flip)));
  } else {
    vec2 a = abs(p); float d = a.x * a.y * 9. + r * .55 - .5 * (1. - vK); lay(in0(d - .1), INK); lay(in0(d), vC * 1.3); lay(in0(d + .18), vec3(2.4));
  }
  if (o.a < .01) discard; gl_FragColor = o;
}`;

/** Smoke and sparks follow the way the world around them is drawn. */
const STYLE: Record<string, string> = look.shade === "cel" ? { CEL: "" } : look.shade === "real" ? { DUST: "" } : look.id === "blocks" ? { SOFT: "", BRICKS: "" } : { SOFT: "" };

const puffScale = look.id === "blocks" ? 0.84 : 1.5;
const puffLimit = look.id === "blocks" ? 0.075 : 0.16;
const flameLimit = look.id === "blocks" ? 0.05 : 0.12;

/** All sprites of one blend mode live in one draw call. */
class SpritePool {
  readonly mesh: InstancedMesh;
  private items: Mote[];
  private kind: Float32Array;
  private pos: InstancedBufferAttribute;
  private vel: InstancedBufferAttribute;
  private look: InstancedBufferAttribute;
  private next = 0;
  private end = 0;

  constructor(private cap: number, order: number) {
    this.items = motes(cap);
    this.kind = new Float32Array(cap);
    const g = new PlaneGeometry(2, 2);
    const make = (name: string) => {
      const a = new InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      a.setUsage(DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    this.pos = make("aPos");
    this.vel = make("aVel");
    this.look = make("aLook");
    this.mesh = new InstancedMesh(g, new ShaderMaterial({ defines: STYLE, vertexShader: SPRITE_VERT, fragmentShader: SPRITE_FRAG, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }), cap);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
  }

  spawn(b: Burst, tint: string) {
    const i = this.next;
    this.next = (this.next + 1) % this.cap;
    this.end = Math.max(this.end, i + 1);
    launch(this.items[i]!, b, 0);
    color.set(tint);
    this.look.setXYZW(i, color.r, color.g, color.b, SPRITES[b.bit as Sprite]);
    this.kind[i] = SPRITES[b.bit as Sprite];
    this.look.needsUpdate = true;
  }

  update(dt: number, eye: Vector3) {
    if (!this.end) return;
    let n = 0;
    for (let i = 0; i < this.end; i++) {
      const p = this.items[i]!;
      if (p.live <= 0) {
        this.pos.setXYZW(i, 0, -99, 0, 0);
        continue;
      }
      n = i + 1;
      fall(p, dt);
      const k = Math.min(1, 1 - p.live / p.life);
      const swell = p.grow ? 0.35 + Math.pow(k, 0.45) * p.grow : 1;
      // Nothing right in front of the lens may cover the fight, above all on a phone.
      const cap = p.pos.distanceTo(eye) * (this.kind[i] === 0 ? puffLimit : this.kind[i] === 1 ? flameLimit : 0.12);
      this.pos.setXYZW(i, p.pos.x, p.pos.y, p.pos.z, Math.min(p.size * swell * (this.kind[i] === 0 ? puffScale : this.kind[i] === 3 ? 0.26 : 1), cap));
      this.vel.setXYZW(i, p.vel.x, p.vel.y, p.vel.z, k);
    }
    this.mesh.visible = n > 0;
    this.end = this.mesh.count = n;
    if (n) this.pos.needsUpdate = this.vel.needsUpdate = true;
  }
}

const SOLIDS = 70;
class SolidPool {
  readonly mesh: InstancedMesh;
  private items = motes(SOLIDS);
  private next = 0;
  private end = 0;

  constructor(bit: Bit) {
    const s = new Sculpt();
    if (bit === "shard") s.add(G.gem(0), { color: "#ffffff", gloss: 0.4, scale: [1, 0.55, 0.8] });
    else addPart(s, bit as Shape, "#ffffff", { metal: 0, gloss: 0.9, glow: 0 }, matrixOf());
    this.mesh = new InstancedMesh(s.geometry(), matter(), SOLIDS);
    this.mesh.setColorAt(0, color.set("#fff"));
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  spawn(b: Burst, tint: string) {
    const i = this.next;
    this.next = (this.next + 1) % SOLIDS;
    this.end = Math.max(this.end, i + 1);
    launch(this.items[i]!, b, 16);
    this.mesh.setColorAt(i, color.set(tint).multiplyScalar(0.7));
    this.mesh.instanceColor!.needsUpdate = true;
  }

  update(dt: number, eye: Vector3) {
    if (!this.end) return;
    let n = 0;
    for (let i = 0; i < this.end; i++) {
      const p = this.items[i]!;
      if (p.live <= 0) {
        this.mesh.setMatrixAt(i, m.makeScale(0, 0, 0));
        continue;
      }
      n = i + 1;
      fall(p, dt);
      const size = Math.min(p.size * Math.min(1, (p.live / p.life) * 3.2), p.pos.distanceTo(eye) * 0.05);
      axis.copy(p.rot);
      q.setFromAxisAngle(axis.normalize(), p.rot.length());
      this.mesh.setMatrixAt(i, m.compose(p.pos, q, s3.setScalar(Math.max(size, 0.0001))));
    }
    this.end = this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** What each element throws off when it hits. */
export const ELEMENT_BIT: Record<Element, { bit: Bit; color: string[]; gravity: number }> = {
  none: { bit: "star", color: ["#ffc070", "#ffe2b0"], gravity: 9 },
  fire: { bit: "flame", color: ["#ff7a1f", "#ff5a1f", "#ffa52e"], gravity: -5 },
  ice: { bit: "snowflake", color: ["#cfefff", "#8fd4f5"], gravity: 5 },
  water: { bit: "drop", color: ["#7fd0ff", "#c9efff"], gravity: 16 },
  electric: { bit: "bolt", color: ["#9fc4ff", "#e4eeff"], gravity: 2 },
  poison: { bit: "puff", color: ["#7f9a3a", "#5d7a2c"], gravity: -2 },
  sticky: { bit: "drop", color: ["#c98a2b", "#8a5a1f"], gravity: 14 },
  wind: { bit: "leaf", color: ["#d9f7ee", "#8fd6b0", "#f2f7d0"], gravity: 2 },
  sound: { bit: "star", color: ["#ffd48a", "#e8c9ff"], gravity: -2 },
  light: { bit: "heart", color: ["#ffe2a0", "#ffc46a"], gravity: -3 },
  dark: { bit: "puff", color: ["#2a1a3c", "#120c1c"], gravity: -1 },
  magic: { bit: "star", color: ["#c77dff", "#7db4ff", "#ff9ae0"], gravity: 3 },
};

export class Particles {
  readonly root = new Group();
  private smoke = new SpritePool(170, 6);
  private glow = new SpritePool(420, 7);
  private solids = new Map<Bit, SolidPool>();
  /** Four blow stars, then three explosions, reused in turn. */
  private marks: { mesh: Mesh; live: number; life: number; size: number; turn: number }[] = [];
  private rings: { mesh: Mesh; live: number; life: number; size: number }[] = [];

  constructor() {
    this.root.add(this.smoke.mesh, this.glow.mesh);
    for (let i = 0; i < 7; i++) {
      const mesh = new Mesh(new PlaneGeometry(2, 2), sheet(i < 4 ? "impact" : "burst"));
      mesh.visible = false;
      mesh.renderOrder = i < 4 ? 9 : 8;
      this.root.add(mesh);
      this.marks.push({ mesh, live: 0, life: 1, size: 1, turn: 0 });
    }
    for (const bit of ["shard", "drop"] as Bit[]) this.solid(bit);
    for (let i = 0; i < 8; i++) {
      const material = sheet("hoop");
      const mesh = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material);
      mesh.visible = false;
      mesh.renderOrder = 5;
      this.root.add(mesh);
      this.rings.push({ mesh, live: 0, life: 1, size: 1 });
    }
  }

  private solid(bit: Bit): SolidPool {
    let p = this.solids.get(bit);
    if (!p) {
      this.solids.set(bit, (p = new SolidPool(bit)));
      this.root.add(p.mesh);
    }
    return p;
  }

  burst(b: Burst): void {
    const pool = b.bit in SPRITES ? (b.bit === "puff" ? this.smoke : this.glow) : this.solid(b.bit);
    const colors = typeof b.color === "string" ? [b.color] : b.color;
    for (let i = 0; i < b.count; i++) pool.spawn(b, colors[Math.floor(Math.random() * colors.length)]!);
  }

  element(el: Element, at: Vector3, count: number, power = 1): void {
    const e = ELEMENT_BIT[el];
    const swells = e.bit === "puff" || e.bit === "flame";
    this.burst({ at, bit: e.bit, color: e.color, count: swells ? count : count * 2, speed: 7 * power, size: (swells ? 0.7 : 0.45) * power, gravity: e.gravity, drag: swells ? 2.5 : 0.8, life: 0.9, grow: swells ? 1.6 : 0 });
  }

  private mark(from: number, to: number, at: Vector3, size: number, tint: string, life: number): void {
    const m = this.marks.slice(from, to).reduce((a, b) => (a.live <= b.live ? a : b));
    Object.assign(m, { live: life, life, size, turn: Math.random() * 6.3 });
    m.mesh.position.copy(at);
    m.mesh.visible = true;
    const u = (m.mesh.material as ShaderMaterial).uniforms;
    u.uColor!.value.set(tint);
    u.uSeed!.value = Math.floor(Math.random() * 90);
  }

  /** The white star of a blow that lands. */
  impact(at: Vector3, size: number, tint: string): void {
    this.mark(0, 4, at, size, tint, 0.24);
  }

  /** A drawn explosion, `size` meters to each side. */
  explode(at: Vector3, size: number, tint: string, life = 0.95): void {
    if (look.id === "blocks") {
      size *= 0.84;
      life *= 0.78;
    }
    this.mark(4, 7, at, size, tint, life);
    this.impact(at, size * 1.3, tint);
  }

  /** Shockwave of light on the floor, or facing the camera when `face` is given. */
  ring(at: Vector3, size: number, tint: string, life = 0.45, face?: Quaternion): void {
    const r = this.rings.reduce((a, b) => (a.live <= b.live ? a : b));
    r.life = r.live = life;
    r.size = size;
    r.mesh.position.copy(at);
    if (face) r.mesh.quaternion.copy(face).multiply(q.setFromAxisAngle(axis.set(1, 0, 0), Math.PI / 2));
    else {
      r.mesh.quaternion.identity();
      r.mesh.position.y = Math.max(at.y, 0.05);
    }
    (r.mesh.material as ShaderMaterial).uniforms.uColor!.value.set(tint);
    r.mesh.visible = true;
  }

  /** Paper confetti in the colors of the show. */
  confetti(at: Vector3, count = 70): void {
    this.burst({ at, bit: "confetti", count, color: ["#ff4a3c", "#ffd23f", "#35d6e8", "#ffffff", "#8a5cff"], speed: 11, size: 0.5, gravity: 3, drag: 1.6, life: 3.4 });
  }

  update(dt: number, eye: Vector3, lens: Quaternion): void {
    for (const m of this.marks) {
      if (m.live <= 0) continue;
      m.live -= dt;
      const u = (m.mesh.material as ShaderMaterial).uniforms;
      u.uK!.value = 1 - Math.max(m.live, 0) / m.life;
      u.uT!.value = m.life - m.live;
      m.mesh.scale.setScalar(m.size);
      m.mesh.quaternion.copy(lens);
      m.mesh.rotateZ(m.turn);
      if (m.live <= 0) m.mesh.visible = false;
    }
    this.smoke.update(dt, eye);
    this.glow.update(dt, eye);
    for (const p of this.solids.values()) p.update(dt, eye);
    for (const r of this.rings) {
      if (r.live <= 0) continue;
      r.live -= dt;
      const k = 1 - Math.max(r.live, 0) / r.life;
      (r.mesh.material as ShaderMaterial).uniforms.uK!.value = k;
      (r.mesh.material as ShaderMaterial).uniforms.uT!.value = r.life - r.live;
      r.mesh.scale.setScalar(r.size * (0.15 + 0.85 * (1 - Math.pow(1 - k, 3))));
      if (r.live <= 0) r.mesh.visible = false;
    }
  }
}
