import { Box3, CircleGeometry, Color, DataTexture, DynamicDrawUsage, type Frustum, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, NearestFilter, SRGBColorSpace, Vector3, type PerspectiveCamera } from "three";
import { size } from "../../gfx/detail";
import { matterGlobals } from "../../gfx/matter";
import { stud } from "../../gfx/sculpt";
import { LIGHTS } from "../../gfx/shading/lights";
import { daylight } from "../../gfx/shading/soft";
import { NOISE, standing } from "../../world/print";
import { CROWDED, SIZE } from "../../world/size";

/** One stud every half meter. */
const CELL = 0.5, CELLS = 256, REAL = SIZE.fence - 1.1, TILE = 8;
const PAL = { light: "#dfe5ec", dim: "#cdd5df", line: "#ffc21f", blue: "#2f7fe0", road: "#7d8898", road2: "#75808f", mark: "#f4f6f8", grass: "#62c24a", grass2: "#58b643", lip: "#ec2b3c", tooth: "#ffffff", ink: "#23202e" };

/** The show's smile in bricks, seen from the south. L lip, T tooth, # gap. */
const SMILE = [
  "....LLLLLLLLLL......LLLLLLLLLL....",
  "..LLLLLLLLLLLLLL..LLLLLLLLLLLLLL..",
  ".LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL.",
  "LLLLLTTTT#TTTT#TTTT#TTTT#TTTTLLLLL",
  "LLTT#TTTT#TTTT#TTTT#TTTT#TTTT#TTLL",
  "LLTT#TTTT#TTTT#TTTT#TTTT#TTTT#TTLL",
  "LL#T#TTTT#TTTT#TTTT#TTTT#TTTT#T#LL",
  ".LL############################LL.",
  ".LLL#TTTT#TTTT#TTTT#TTTT#TTTT#LLL.",
  "..LLLTTTT#TTTT#TTTT#TTTT#TTTTLLL..",
  "...LLLTTT#TTTT#TTTT#TTTT#TTTLLL...",
  "....LLLLLLTTTT#TTTT#TTTTLLLLLL....",
  "......LLLLLLLLLLLLLLLLLLLLLL......",
  ".........LLLLLLLLLLLLLLLL.........",
];

/** Color of the brick at a place, in a town that has grown `by` so much. */
function brickAt(i: number, k: number, by: number): string {
  const x = ((i + 0.5) * CELL) / by, z = ((k + 0.5) * CELL) / by, r = Math.hypot(x, z);
  const row = SMILE[k + 7], c = row?.[i + 17];
  if (c === "L") return PAL.lip;
  if (c === "T") return PAL.tooth;
  if (c === "#") return PAL.ink;
  const check = (Math.floor(i / 4) + Math.floor(k / 4)) % 2 === 0;
  // Yellow and blue on both sides of the white line where the ring of two people ends.
  if (r > SIZE.ring - 0.4 && r < SIZE.ring + 0.3) return PAL.line;
  if (r > SIZE.ring + 0.8 && r < SIZE.ring + 1.7) return PAL.blue;
  if (r < SIZE.edge) return check ? PAL.light : PAL.dim;
  if (r < SIZE.fence + 1.3) return check ? PAL.road : PAL.road2;
  // Two streets cross the town, everything else is lawn.
  const lane = Math.min(Math.abs(x), Math.abs(z)), long = Math.max(Math.abs(x), Math.abs(z));
  if (lane < 5) return lane < 0.5 && Math.floor(long / 2) % 2 ? PAL.mark : lane > 4.5 ? PAL.light : check ? PAL.road : PAL.road2;
  if (r > SIZE.fence + 8.5 && r < SIZE.fence + 11.7) return PAL.light;
  return check ? PAL.grass : PAL.grass2;
}

/** The baseplate. Close to the fight its studs are real, farther out they are drawn. */
export function baseplate(radius: number): { root: Group; /** Makes everything on it bigger, or as it was. */ widen(on: boolean): void; /** Call when the lens has moved. */ watch(lens: PerspectiveCamera, level: number, view: Frustum): void } {
  const data = new Uint8Array(CELLS * CELLS * 4), c = new Color();
  const color = (by: number) => {
    for (let k = 0; k < CELLS; k++) for (let i = 0; i < CELLS; i++) {
      const { r, g, b } = c.set(brickAt(i - CELLS / 2, k - CELLS / 2, by)).convertLinearToSRGB();
      data.set([r * 255, g * 255, b * 255, 255], (k * CELLS + i) * 4);
    }
  };
  color(1);
  const map = new DataTexture(data, CELLS, CELLS);
  map.colorSpace = SRGBColorSpace;
  map.magFilter = map.minFilter = NearestFilter;
  map.needsUpdate = true;

  const reach = { value: REAL };
  let real = REAL;
  const paint = (studs: boolean) => {
    const m = new MeshStandardMaterial({ color: "#ffffff", roughness: 0.4 });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, standing, matterGlobals, daylight, { uBricks: { value: map }, uReach: reach });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWorld; varying vec2 vCell;")
        .replace("#include <begin_vertex>", studs ? "#include <begin_vertex>\nvWorld = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz; vCell = instanceMatrix[3].xz;" : "#include <begin_vertex>\nvWorld = (modelMatrix * vec4(position, 1.)).xyz; vCell = vWorld.xz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>
          varying vec3 vWorld; varying vec2 vCell; uniform vec4 uStand[2]; uniform sampler2D uBricks; uniform float uReach; uniform vec3 uSkyTint; uniform vec3 uSunTint; float gUnder; float gShine; ${NOISE}`)
        .replace("#include <color_fragment>", /* glsl */ `
          vec2 at = (floor(vCell / ${CELL}) + .5) / ${CELLS}. + .5; float far = max(abs(vCell.x), abs(vCell.y)) / ${(CELL * CELLS) / 2}.;
          vec3 brick = far < .998 ? texture2D(uBricks, at).rgb : mix(vec3(.12,.53,.07), vec3(.1,.47,.06), step(.5, gh(floor(vCell / 2.)))); gUnder = 1.; gShine = 0.;
          brick *= .96 + .08 * gh(floor(vCell / ${CELL}));
          ${studs ? "gShine = 1.;" : /* glsl */ `
          vec2 p = fract(vWorld.xz / ${CELL}) - .5; float blur = fwidth(vWorld.x) / ${CELL} + fwidth(vWorld.z) / ${CELL}; float clear = smoothstep(1.1, .3, blur), real = step(length(vWorld.xz), uReach); float d = length(p);
          vec2 seam = abs(fract(vWorld.xz / 2.) - .5); float edge = smoothstep(.5 - .012 - blur * .12, .5, max(seam.x, seam.y));
          // A drawn stud: lit top edge toward the sun, its own little shadow on the other side.
          float ring = smoothstep(.33 + blur, .33, d), side = dot(normalize(p + 1e-4), normalize(vec2(.62, .78)));
          float drawn = ring * (.05 + .14 * side * smoothstep(.2, .32, d)) - (1. - ring) * smoothstep(.5, .33, length(p + vec2(.06, .075))) * .3;
          gUnder = 1. - clear * mix(0., .28 * smoothstep(.47, .31, d), real); brick *= 1. + clear * drawn * (1. - real); brick *= 1. - edge * .16 * smoothstep(1.5, .2, blur);`}
          diffuseColor.rgb = brick;`)
        .replace("#include <lights_fragment_begin>", LIGHTS).replace("#include <lights_fragment_maps>", "").replace("#include <lights_fragment_end>", "")
        .replace("#include <aomap_fragment>", /* glsl */ `
          float power = dot(reflectedLight.directDiffuse * PI / max(diffuseColor.rgb, vec3(.01)), vec3(.3333)); float lit = smoothstep(0., 1.6, power);
          for (int i = 0; i < 2; i++) { vec4 s = uStand[i]; if (s.z > 0.) gUnder *= mix(.62, 1., smoothstep(s.w * .3, s.w * 1.25, length(vWorld.xz - s.xy))); }
          float up = .5 + .5 * dot(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz));
          vec3 ground = diffuseColor.rgb * (uSkyTint * .62 * mix(.7, 1., up) + uSunTint * lit * .78) * gUnder;
          ground += uSunTint * smoothstep(.05, .6, dot(reflectedLight.directSpecular, vec3(.3333))) * .28 * (.4 + gShine); ground += diffuseColor.rgb * max(power - 1.8, 0.) * .5;`)
        .replace("#include <opaque_fragment>", "outgoingLight = ground;\n#include <opaque_fragment>");
    };
    m.customProgramCacheKey = () => `plate${studs}`;
    return m;
  };
  const root = new Group(), floor = new Mesh(new CircleGeometry(radius, 64).rotateX(-Math.PI / 2), paint(false));
  floor.receiveShadow = true;
  root.add(floor);
  // The studs lie in square tiles. What is behind the lens is not drawn, and far tiles have fewer corners.
  const skin = paint(true), capacity = (2 * Math.ceil(REAL * CROWDED / CELL)) ** 2;
  // Fewer corners for studs farther away. Each is a little larger, so it is as much too wide at the corners as it is too narrow between them: `off` meters.
  const rounds = [6, 8, 12].map((n) => {
    const flat = Math.cos(Math.PI / n), k = 2 / (1 + flat);
    const mesh = new InstancedMesh(stud(n).clone().scale(k, 1, k), skin, capacity);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.instanceMatrix.onUpload(() => mesh.instanceMatrix.clearUpdateRanges());
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.count = 0;
    root.add(mesh);
    return { mesh, off: 0.168 * (k - 1), shown: [] as Float32Array[], tiles: 0, first: Infinity };
  });
  const lay = (from: number, to: number) => {
    const tiles = new Map<string, { at: Vector3; spots: Float32Array; used: number; bounds: Box3 }>(), n = Math.ceil(to / CELL);
    const point = new Vector3(), matrix = new Matrix4().makeScale(0.336, 0.056, 0.336);
    for (let k = -n; k < n; k++) for (let i = -n; i < n; i++) {
      const x = (i + 0.5) * CELL, z = (k + 0.5) * CELL, r = Math.hypot(x, z);
      if (r < from || r >= to) continue;
      const tx = Math.floor(x / TILE + 0.5), tz = Math.floor(z / TILE + 0.5), name = `${tx},${tz}`;
      let t = tiles.get(name);
      if (!t) tiles.set(name, (t = { at: new Vector3(tx * TILE, 0, tz * TILE), spots: new Float32Array(16 * (TILE / CELL) ** 2), used: 0, bounds: new Box3() }));
      t.bounds.expandByPoint(point.set(x, 0.028, z));
      matrix.setPosition(point).toArray(t.spots, t.used);
      t.used += 16;
    }
    return [...tiles.values()].map(({ at, spots, used, bounds }) => ({ at, spots: spots.subarray(0, used), bounds: bounds.expandByScalar(0.19) }));
  };
  const laid = lay(0, REAL);
  let wide: typeof laid | undefined, tiles = laid;
  return {
    root,
    widen(on) {
      tiles = on ? (wide ??= laid.concat(lay(REAL, REAL * CROWDED))) : laid;
      real = on ? REAL * CROWDED : REAL;
      reach.value = real;
      color(on ? CROWDED : 1);
      map.needsUpdate = true;
    },
    watch(lens, level, view) {
      // Only the plainest pictures have to live with painted ones.
      const flat = level > 2;
      if (flat && reach.value === 0) return;
      reach.value = flat ? 0 : real;
      for (const round of rounds) {
        round.tiles = round.mesh.count = 0;
        round.mesh.visible = false;
      }
      if (flat) return;
      // One draw per shape. A tile that kept its place needs no new upload.
      const { x, y, z } = lens.position, half = TILE / 2;
      for (const { at, spots, bounds } of tiles) {
        if (!view.intersectsBox(bounds)) continue;
        const pixel = size(lens, Math.hypot(Math.max(0, Math.abs(x - at.x) - half), y, Math.max(0, Math.abs(z - at.z) - half)));
        const round = rounds[0]!.off < pixel ? rounds[0]! : rounds[1]!.off < pixel ? rounds[1]! : rounds[2]!;
        const { mesh, shown } = round, i = round.tiles++;
        if (shown[i] !== spots) {
          // The tiles differ in length, so the rest may have shifted too.
          shown.length = i;
          shown.push(spots);
          mesh.instanceMatrix.array.set(spots, mesh.count * 16);
          round.first = Math.min(round.first, mesh.count);
        }
        mesh.visible = true;
        mesh.count += spots.length / 16;
      }
      for (const round of rounds) {
        const { first, mesh } = round;
        if (first >= mesh.count) continue;
        mesh.instanceMatrix.addUpdateRange(first * 16, (mesh.count - first) * 16);
        mesh.instanceMatrix.needsUpdate = true;
        round.first = Infinity;
      }
    },
  };
}
