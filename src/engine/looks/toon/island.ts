import { BackSide, Color, Fog, InstancedMesh, Matrix4, Mesh, MirroredRepeatWrapping, ShaderMaterial, SphereGeometry, type BufferGeometry, type Material, type Scene } from "three";
import { matter } from "../../gfx/matter";
import { daylight } from "../../gfx/shading/soft";
import { matrixOf, Sculpt, type V3 } from "../../gfx/sculpt";
import { picture } from "../../gfx/textures";
import { corners, Cover } from "../../world/cover";
import { Crowd } from "../../world/crowd";
import { EchoScreen } from "../../world/screen";
import { World } from "../../world/world";
import { heightAt, island, sea } from "./ground";
import { front, shell } from "./houses";
import { balloons, barrels, bunting, cart, far, fence, heap, lamp, palm, stage } from "./props";

const HAZE = new Color("#bfe4ff"), DEG = Math.PI / 180;

function sky(): Mesh {
  const map = picture("sky", false, true);
  map.wrapS = MirroredRepeatWrapping;
  const mesh = new Mesh(new SphereGeometry(330, 40, 20), new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { uMap: { value: map }, uTime: { value: 0 } },
    vertexShader: "varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }",
    fragmentShader: /* glsl */ `varying vec3 vP; uniform sampler2D uMap; uniform float uTime; void main(){ vec3 d = normalize(vP); float a = atan(d.x, -d.z) / 6.28318, up = asin(clamp(d.y, -1., 1.)); vec3 c = texture2D(uMap, vec2(a * 3. + .5 + uTime * .0008, clamp((up + .1) / 1.05, .004, .996))).rgb; c = mix(c, vec3(.01,.15,.72), smoothstep(.7, 1.2, up)); c = mix(vec3(.70,.88,1.), c, smoothstep(-.06, .12, up)); gl_FragColor = vec4(c * 1.04, 1.); }`,
  }));
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

/** A fishing town on a small island, on the one day of the year when a giant comes to fight. */
export class Island extends World {
  readonly crowd = new Crowd({ rows: 6, r: 19.7, step: 1.1, y: 0, rise: 0.34, gap: 1.12, size: 1.95, shine: 0.3, tint: [1.02, 1, 1.02], far: [HAZE.r, HAZE.g, HAZE.b, 0.006], gate: (a) => Math.abs(((((a / DEG) % 90) + 90) % 90) - 45) < 3.4 });
  readonly screen = new EchoScreen();
  readonly cover: Cover;
  private sky = sky();

  constructor(scene: Scene) {
    super(scene, { color: "#fff0cf", power: 2.15, from: [12, 18, 12], softness: 2.5 });
    daylight.uSkyTint.value.set("#a9c4ff");
    daylight.uFloorTint.value.set("#c79a7e");
    daylight.uSunTint.value.set("#ffecc8");
    daylight.uAirTint.value.set("#cfeaff");
    daylight.uPolish.value = 0.3;
    scene.fog = new Fog(HAZE, 60, 420);
    const shapes = [cart(), barrels()];
    this.cover = new Cover(corners((i) => ({ shape: shapes[i % 2]!, reach: i % 2 ? 0 : 0.95 })));
    this.screen.root.add(stage().build(matter(), false));

    const spin = (deg: number, r: number, size = 1, turn = 0) => {
      const x = Math.sin(deg * DEG) * r, z = Math.cos(deg * DEG) * r;
      return matrixOf([x, heightAt(x, z) - 0.05, z], [0, deg + 180 + turn, 0], size);
    };
    // Rows of houses with a view of the sea on both sides of the screen.
    const homes: [kind: number, deg: number, r: number, size?: number, turn?: number][] = [
      [0, 6, 35], [2, 17, 38, 1.12], [1, 28, 36], [3, -6, 38, 1.1], [1, -17, 35, 0.94], [0, -28, 37, 1.06], [3, 60, 36, 0.92], [2, 71, 38, 1.14], [0, 82, 35], [1, 93, 37.5, 1.08], [3, 104, 35.5, 0.9, -6], [0, -60, 37, 1.06], [3, -71, 35, 0.94], [1, -82, 38, 1.14], [2, -93, 35.5], [0, -104, 37, 0.92, 6],
      [2, 36, 55, 1.15], [3, 51, 56, 1.1], [0, 66, 54, 1.15], [1, 78, 57, 1.2], [2, 92, 55, 1.1], [1, -36, 56, 1.1], [2, -51, 55, 1.15], [1, -66, 56, 1.1], [0, -80, 55, 1.2], [3, -94, 57, 1.1], [1, 10, 56, 1.2], [2, -9, 57, 1.15], [0, 22, 58, 1.1], [3, -23, 56, 1.1],
      [2, 124, 46, 0.95, -20], [3, -124, 46, 0.95, 20],
    ];
    const paint = matter({ map: picture("houses", false, true) });
    for (let k = 0; k < 4; k++) {
      const lean = [0.5, -0.45, 0.35, -0.55][k]!, at = homes.filter(([kind]) => kind === k).map(([, a, r, size, turn]) => spin(a, r, size, turn));
      this.repeat(front(k, lean), at, paint);
      this.repeat(shell(k, lean), at);
    }
    const near = [38, 52, 128, 142, -38, -52, -128, -142];
    this.repeat(palm(0), [...near.map((a, i) => spin(a, 31 + (i % 3), 1 + (i % 2) * 0.15, i * 77)), ...Array.from({ length: 16 }, (_, i) => spin(i * 22.5 + 8, 66 + ((i * 13) % 22), 1.3, i * 50))]);
    this.repeat(palm(1), [...[33, 57, 119, 148, -33, -57, -119, -148].map((a, i) => spin(a, 34 + (i % 3) * 1.6, 1.05, i * 63)), ...Array.from({ length: 14 }, (_, i) => spin(i * 26 + 3, 70 + ((i * 17) % 20), 1.4, i * 80))]);
    this.repeat(heap(true), [...[111, -111, 135, -135, 0, 40, -40].map((a, i) => spin(a, 38 + (i % 3) * 2, 1, i * 50)), ...Array.from({ length: 34 }, (_, i) => spin(i * 10.6, 60 + ((i * 11) % 26), 1.1 + (i % 4) * 0.22, i * 40))]);
    this.repeat(heap(false), Array.from({ length: 44 }, (_, i) => ({ a: i * 8.18 + 2, r: 29.6 + (i % 3) * 0.7 })).filter(({ a }) => Math.abs((a % 90) - 45) > 8 && Math.abs(a - 180) > 26).map(({ a, r }, i) => spin(a, r, 0.8 + (i % 4) * 0.16, i * 90)));
    for (const k of [0, 1] as const) this.repeat(fence(k), Array.from({ length: 24 }, (_, i) => spin((i * 2 + k) * 7.5, 18.7)));
    const posts = Array.from({ length: 12 }, (_, i) => i * 30 + 15);
    this.repeat(lamp(), posts.map((a) => spin(a, 27, 1.15, 90)));
    this.repeat(balloons(), [38, 97, 156, -38, -97, -156].map((a, i) => spin(a, 26.8, 1.2, i * 40)));

    const s = new Sculpt();
    const top = (a: number, r: number, y: number): V3 => [Math.sin(a * DEG) * r, y, Math.cos(a * DEG) * r];
    posts.forEach((a, i) => bunting(s, top(a, 27, 5.9), top(a + 30, 27, 5.9), 1.2, i));
    for (const x of [-1, 1]) bunting(s, [x * 14.4, 24, -32.6], top(x * 105, 27, 5.9), 3.2, 1);
    this.root.add(this.sky, sea(), island(), s.build(matter(), false), far(heightAt).build(matter(), false), this.crowd.root, this.screen.root, this.cover.root);
  }

  private repeat(g: BufferGeometry, at: Matrix4[], material: Material = matter()): void {
    const mesh = new InstancedMesh(g, material, at.length);
    at.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.frustumCulled = false;
    this.root.add(mesh);
  }

  protected live(_dt: number, t: number): void {
    (this.sky.material as ShaderMaterial).uniforms.uTime!.value = t;
  }
}
