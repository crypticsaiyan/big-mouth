import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, InstancedBufferAttribute, InstancedMesh, MathUtils, Matrix4, Quaternion, ShaderMaterial, Sphere, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fans } from "../../world/crowd";
import { TONES } from "../../../../shared/outfit";

const UP = new Vector3(0, 1, 0), eye = new Vector3();
/** Pieces of the ring. */
const SLICES = 12;
/** Closer to the middle than this, in meters, a lens sees only faces. */
const INSIDE = 23.4;
/** In stands that have grown the people grow less. */
const SMALL = 1 / 1.2;
const SHIRTS = ["#f0403a", "#ffc21f", "#2f7fe0", "#35b45a", "#ff7a2e", "#8a5cff", "#22c4d6", "#ff6fb0", "#ffffff"];
const PANTS = ["#2b3a67", "#3d4354", "#6b4a2e", "#2f6fbf", "#e8e4da"];
const HAIR = ["#2b2024", "#6b3d1e", "#d99a2b", "#a3341f", "#ffc21f", "#f0403a", "#2f7fe0"];

const [RIGHT, LEFT, TOP, BOTTOM, FRONT, BACK] = [1, 2, 4, 8, 16, 32], ROUND = RIGHT | LEFT | FRONT;

/**
 * One little brick person. Every box says which color it wants and whether it is an arm that can go up, and has only the
 * sides that somebody can see. The backs come last. Seen from inside the ring the drawing stops before them: `few`.
 */
function person(): { shape: BufferGeometry; few: number } {
  let few = 0;
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, part: number, arm: number, sides: number) => {
    const g = new BoxGeometry(w, h, d).translate(x, y, z), n = g.getAttribute("position").count, index = g.index!.array;
    g.setAttribute("aPart", new BufferAttribute(new Float32Array(Array.from({ length: n * 2 }, (_, i) => (i % 2 ? arm : part))), 2));
    g.setIndex(Array.from(index).filter((_, i) => sides & (1 << Math.floor(i / 6))));
    return g;
  };
  const backs = [
    box(0.38, 0.12, 0.37, 0, 1.36, -0.01, 3, 0, BACK), box(0.38, 0.24, 0.1, 0, 1.24, -0.15, 3, 0, BACK | BOTTOM), box(0.44, 0.5, 0.24, 0, 0.75, 0, 1, 0, BACK),
    box(0.19, 0.5, 0.2, -0.105, 0.25, 0, 2, 0, BACK | RIGHT), box(0.19, 0.5, 0.2, 0.105, 0.25, 0, 2, 0, BACK | LEFT),
    box(0.15, 0.48, 0.18, -0.31, 0.76, 0, 1, -1, BACK), box(0.15, 0.12, 0.18, -0.31, 0.46, 0, 0, -1, BACK), box(0.15, 0.48, 0.18, 0.31, 0.76, 0, 1, 1, BACK), box(0.15, 0.12, 0.18, 0.31, 0.46, 0, 0, 1, BACK),
  ];
  const fronts = [
    box(0.34, 0.32, 0.32, 0, 1.18, 0, 0, 0, ROUND | BOTTOM), box(0.38, 0.12, 0.37, 0, 1.36, -0.01, 3, 0, ROUND | TOP), box(0.38, 0.24, 0.1, 0, 1.24, -0.15, 3, 0, RIGHT | LEFT),
    box(0.44, 0.5, 0.24, 0, 0.75, 0, 1, 0, ROUND | TOP), box(0.19, 0.5, 0.2, -0.105, 0.25, 0, 2, 0, LEFT | FRONT), box(0.19, 0.5, 0.2, 0.105, 0.25, 0, 2, 0, RIGHT | FRONT),
    box(0.15, 0.48, 0.18, -0.31, 0.76, 0, 1, -1, ROUND | TOP), box(0.15, 0.12, 0.18, -0.31, 0.46, 0, 0, -1, ROUND | BOTTOM), box(0.15, 0.48, 0.18, 0.31, 0.76, 0, 1, 1, ROUND | TOP), box(0.15, 0.12, 0.18, 0.31, 0.46, 0, 0, 1, ROUND | BOTTOM),
    box(0.05, 0.08, 0.01, -0.08, 1.21, 0.165, 4, 0, FRONT), box(0.05, 0.08, 0.01, 0.08, 1.21, 0.165, 4, 0, FRONT), box(0.15, 0.04, 0.01, 0, 1.1, 0.165, 4, 0, FRONT),
  ];
  for (const g of fronts) few += g.index!.count;
  return { shape: mergeGeometries([...fronts, ...backs])!, few };
}

/** Brick spectators on the stands, in slices, so that those behind the lens cost nothing. They hop and throw their arms up when the fight gets loud. */
export class BrickPeople implements Fans {
  readonly root = new Group();
  readonly seats: Vector3[] = [];
  mood = 0.25;
  private hype = 0.25;
  private uHype = { value: 0.25 };
  private uTime = { value: 0 };
  private slices: { mesh: InstancedMesh; mats: Matrix4[] }[] = [];
  private inside = INSIDE;

  constructor(rows: { r: number; y: number }[], sun: Vector3, fog: Color, free: (angle: number) => boolean) {
    const crowd = Array.from({ length: SLICES }, () => ({ mats: [] as Matrix4[], look: [] as number[], shirt: [] as number[], pants: [] as number[], hair: [] as number[], skin: [] as number[] }));
    const q = new Quaternion(), c = new Color();
    const pick = (list: readonly string[], out: number[]) => c.set(list[Math.floor(Math.random() * list.length)]!).toArray(out, out.length);
    rows.forEach(({ r, y }, row) => {
      const n = Math.floor((Math.PI * 2 * r) / 0.86);
      for (let i = 0; i < n; i++) {
        const a = ((i + (row % 2) * 0.5 + (Math.random() - 0.5) * 0.25) / n) * Math.PI * 2;
        if (Math.random() < 0.08 || free(a)) continue;
        const at = new Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
        const { mats, look, shirt, pants, hair, skin } = crowd[Math.floor((a / (Math.PI * 2) + 1) * SLICES) % SLICES]!;
        const k = 1.12 + Math.random() * 0.22;
        mats.push(new Matrix4().compose(at, q.setFromAxisAngle(UP, a + Math.PI + (Math.random() - 0.5) * 0.5), new Vector3(k, k, k)));
        look.push(Math.random(), Math.random());
        pick(SHIRTS, shirt);
        pick(PANTS, pants);
        pick(HAIR, hair);
        pick(TONES, skin);
        if (row > 0 && row < 3 && Math.cos(a) < -0.4 && Math.random() < 0.3) this.seats.push(at.clone().setY(y + 2.2));
      }
    });
    const { shape, few } = person(), paint = new ShaderMaterial({
      uniforms: { uHype: this.uHype, uTime: this.uTime, uSun: { value: sun.clone().normalize() }, uFog: { value: fog } },
      vertexShader: /* glsl */ `
        attribute vec2 aPart; attribute vec2 aLook; attribute vec3 aShirt; attribute vec3 aPants; attribute vec3 aHair; attribute vec3 aSkin;
        uniform float uHype; uniform float uTime; varying vec3 vC; varying vec3 vN; varying float vD;
        void main(){
          vC = aPart.x < .5 ? aSkin : aPart.x < 1.5 ? aShirt : aPart.x < 2.5 ? aPants : aPart.x < 3.5 ? aHair : vec3(.02,.015,.03);
          float ph = aLook.x * 6.283, wild = smoothstep(aLook.y - .15, aLook.y + .1, uHype), beat = sin(uTime * (4. + 4. * uHype) + ph);
          vec3 p = position, n = normal; float raise = aPart.y == 0. ? 0. : wild * (2.75 + .3 * beat) + (1. - wild) * (.12 + .1 * sin(uTime * 1.3 + ph));
          if (raise > 0.) { vec2 o = vec2(aPart.y * .31, .95); float a = aPart.y * raise; mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)); p.xy = m * (p.xy - o) + o; n.xy = m * n.xy; }
          p.x += (1. - wild) * .03 * sin(uTime * 1.1 + ph) * p.y; p.y += wild * max(beat, 0.) * .22;
          vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * n); vec4 v = viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.); vD = -v.z; gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun; uniform vec3 uFog; varying vec3 vC; varying vec3 vN; varying float vD;
        void main(){ if (vD < 3.2) discard; vec3 n = normalize(vN); float d = max(dot(n, uSun), 0.);
          vec3 c = vC * (mix(vec3(.42,.36,.36), vec3(.40,.52,.82), n.y * .5 + .5) + vec3(1.02,.92,.74) * smoothstep(0., .9, d));
          gl_FragColor = vec4(mix(c, uFog, smoothstep(30., 190., vD) * .75), 1.); }`,
    });
    for (const { mats, look, shirt, pants, hair, skin } of crowd) {
      if (!mats.length) continue;
      const g = new BufferGeometry().setIndex(shape.index);
      for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a);
      const each = (name: string, data: number[], size: number) => g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(data), size));
      each("aLook", look, 2);
      each("aShirt", shirt, 3);
      each("aPants", pants, 3);
      each("aHair", hair, 3);
      each("aSkin", skin, 3);
      const mesh = new InstancedMesh(g, paint, mats.length), all = shape.index!.count;
      mats.forEach((m, i) => mesh.setMatrixAt(i, m));
      // Room for arms and hops.
      g.boundingSphere = new Sphere(new Vector3(0, 0.95, 0), 1.25);
      // Only from above the stands can a lens see their backs.
      mesh.onBeforeRender = (_r, _s, camera) => g.setDrawRange(0, eye.setFromMatrixPosition(camera.matrixWorld).setY(0).length() < this.inside ? few : all);
      this.root.add(mesh);
      this.slices.push({ mesh, mats });
    }
  }

  /** How much the stands around them have grown. */
  widen(by: number): void {
    this.inside = INSIDE * by;
    const m = new Matrix4(), small = new Vector3().setScalar(by > 1 ? SMALL : 1);
    for (const { mesh, mats } of this.slices) {
      mats.forEach((own, i) => mesh.setMatrixAt(i, m.copy(own).scale(small)));
      mesh.instanceMatrix.needsUpdate = true;
    }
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
