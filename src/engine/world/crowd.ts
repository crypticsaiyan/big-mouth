import { DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, MathUtils, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, Vector4 } from "three";
import { picture } from "../gfx/textures";

const UP = new Vector3(0, 1, 0);

/** Whoever watches the fight. */
export interface Fans {
  root: Group;
  /** Resting excitement, 0 to 1. Cheers decay back to this. */
  mood: number;
  /** A few seats where shouted suggestions pop up from. */
  readonly seats: Vector3[];
  cheer(amount?: number): void;
  update(dt: number, t: number): void;
}

/** Rows of people: where they stand, how big they are, and how the picture's colors meet the light of the place. */
export interface Stand {
  rows: number;
  /** Distance of the first row, how far apart rows are, height of the first row and how much each one rises. */
  r: number;
  step: number;
  y: number;
  rise: number;
  /** Meters per person along the row. */
  gap: number;
  size: number;
  /** Rows that leave the gate free, seen from the middle. */
  gate?: (angle: number, row: number) => boolean;
  /** Share of people who hold something that shines, and what shines: phones that flash or torches that burn. */
  shine: number;
  torches?: boolean;
  tint: [number, number, number];
  far: [number, number, number, density: number];
}
export const STREET: Stand = { rows: 6, r: 19.6, step: 1.0, y: 0, rise: 0.2, gap: 0.98, size: 1.72, shine: 0.3, tint: [1.12, 0.98, 1.12], far: [0.42, 0.2, 0.4, 0.0105] };

/**
 * About 1,100 painted spectators behind the barriers in one draw call. Each is a flat cut-out that faces the ring.
 * The picture holds six people in three moods: still, shouting, and filming with a phone.
 */
export class Crowd implements Fans {
  readonly root = new Group();
  private uHype = { value: 0.25 };
  private uTime = { value: 0 };
  private hype = 0.25;
  mood = 0.25;
  readonly seats: Vector3[] = [];

  constructor(o: Stand) {
    const mats: Matrix4[] = [];
    const who: number[] = [];
    const tint: number[] = [];
    const q = new Quaternion();
    for (let row = 0; row < o.rows; row++) {
      const r = o.r + row * o.step;
      const y = o.y + row * o.rise;
      const n = Math.floor((Math.PI * 2 * r) / o.gap);
      for (let i = 0; i < n; i++) {
        if (Math.random() < 0.06) continue;
        const a = ((i + (row % 2) * 0.5 + (Math.random() - 0.5) * 0.4) / n) * Math.PI * 2;
        if (o.gate?.(a, row)) continue;
        const at = new Vector3(Math.sin(a) * r, y, Math.cos(a) * r + (Math.random() - 0.5) * 0.3);
        q.setFromAxisAngle(UP, a + Math.PI + (Math.random() - 0.5) * 0.4);
        const k = o.size * (1 + Math.random() * 0.17);
        mats.push(new Matrix4().compose(at, q, new Vector3(Math.random() < 0.5 ? -k : k, k, k)));
        who.push(Math.floor(Math.random() * 6), Math.random(), Math.random() < o.shine ? 1 : 0);
        const dim = 0.62 + Math.random() * 0.4;
        tint.push(dim * o.tint[0], dim * o.tint[1], dim * o.tint[2] * (1 + Math.random() * 0.12));
        if (row > 0 && row < 3 && Math.cos(a) < -0.4 && Math.random() < 0.3) this.seats.push(at.clone().setY(y + 2.2));
      }
    }
    const plane = new PlaneGeometry(0.72, 1.35).translate(0, 0.62, 0);
    plane.setAttribute("aWho", new InstancedBufferAttribute(new Float32Array(who), 3));
    plane.setAttribute("aTint", new InstancedBufferAttribute(new Float32Array(tint), 3));
    const fans = new InstancedMesh(
      plane,
      new ShaderMaterial({
        side: DoubleSide,
        uniforms: { uMap: { value: picture("crowd") }, uHype: this.uHype, uTime: this.uTime, uFar: { value: new Vector4(...o.far) }, uTorch: { value: o.torches ? 1 : 0 } },
        vertexShader: /* glsl */ `
          attribute vec3 aWho; attribute vec3 aTint; uniform float uHype; uniform float uTime; varying vec2 vUv; varying vec3 vTint; varying float vD; varying float vGlow; varying vec2 vCell;
          void main(){ vCell = vec2(uv.x, 1. - uv.y);
            float ph = aWho.y * 6.283; float up = step(aWho.y, uHype * .9 + .12 * sin(uTime * .7 + ph * 3.));
            float row = aWho.z > .5 ? 2. : up;
            vUv = vec2((aWho.x + clamp(uv.x, .01, .99)) / 6., (row + 1. - uv.y) / 3.);
            vec3 p = position; float beat = sin(uTime * (3.5 + 4. * uHype) + ph);
            p.y += up * max(beat, 0.) * .16 * uHype; p.x += sin(uTime * 1.1 + ph) * .02 * position.y; p.y *= 1. + .012 * sin(uTime * 1.7 + ph);
            vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.); vec4 v = viewMatrix * w; vD = -v.z; vTint = aTint; vGlow = aWho.z;
            gl_Position = projectionMatrix * v;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap; uniform vec4 uFar; uniform float uTorch; uniform float uTime; varying vec2 vUv; varying vec3 vTint; varying float vD; varying float vGlow; varying vec2 vCell;
          void main(){
            vec4 c = texture2D(uMap, vUv); if (c.a < .5 || vD < 3.2) discard;
            // Phones flash now and then, each at its own time.
            float spark = vGlow * step(.985, fract(sin(vTint.x * 91.7) * 43.7 + uTime * .23)) * smoothstep(.12, .0, length(vCell - vec2(.5, .1)));
            float fire = vGlow * smoothstep(.55, .95, max(c.r, c.g)) * smoothstep(.1, .5, c.r - c.b) * (3. + sin(uTime * 13. + vTint.x * 90.));
            vec3 col = c.rgb * vTint + mix(vec3(3.) * spark, c.rgb * fire, uTorch);
            float fog = 1. - exp(-pow(vD * uFar.w, 2.4));
            gl_FragColor = vec4(mix(col, uFar.rgb, fog * .8), 1.);
          }`,
      }),
      mats.length,
    );
    mats.forEach((m, i) => fans.setMatrixAt(i, m));
    fans.frustumCulled = false;
    this.root.add(fans);
  }

  cheer(amount = 1): void {
    this.hype = Math.max(this.hype, amount);
  }

  update(dt: number, t: number): void {
    this.hype = MathUtils.damp(this.hype, this.mood, 0.9, dt);
    this.uHype.value = MathUtils.damp(this.uHype.value, Math.min(1, this.hype), 6, dt);
    this.uTime.value = t;
  }
}
