import { BufferAttribute, Matrix4, Vector3, type BufferGeometry, type Camera, type Mesh, type Object3D, type SkinnedMesh } from "three";
import type { Done, Job } from "./detail.worker";

/**
 * Nobody can see a round edge that is smaller than a pixel, but the graphics chip works on it all the same. Every shape
 * gets lighter lists of triangles between the same corners, one after the other in one buffer. Each time it is drawn, the
 * lightest list whose error stays under a pixel is taken, and for its shadow the one that stays under a point of the
 * shadow map. A worker makes the lists while the title is on the screen. Until then everything is drawn in full.
 */
interface Step {
  from: number;
  count: number;
  /** How far, in units of the shape, the surface may be from the real one. */
  error: number;
  /** Only good enough for a shadow. */
  dark: boolean;
}

/** Height of the picture in pixels, and meters in one point of the shadow map. The stage and the world keep them up to date. */
export const grain = { tall: 1080, shadow: 0.02 };
/** Errors to try, in meters on the screen. */
const ERRORS = [0.003, 0.005, 0.008, 0.013, 0.02, 0.035, 0.06, 0.1, 0.17, 0.3, 0.5];
/** Part of a pixel that may be wrong. */
const PIXEL = 0.5;

const steps = new WeakMap<BufferGeometry, Step[]>();
const asked = new WeakSet<BufferGeometry>();
const waiting = new Map<number, WeakRef<BufferGeometry>>();
let worker: Worker | null = null, ids = 0, failed = false;

function crew(): Worker | null {
  if (worker || failed || typeof Worker === "undefined") return worker;
  try {
    worker = new Worker(new URL("./detail.worker.ts", import.meta.url), { type: "module" });
  } catch {
    failed = true;
    return null;
  }
  // Without it everything is drawn in full, as heavy as it is.
  worker.onerror = () => {
    failed = true;
    worker?.terminate();
    worker = null;
    waiting.clear();
  };
  worker.onmessage = ({ data }: MessageEvent<Done>) => {
    const g = waiting.get(data.id)?.deref();
    waiting.delete(data.id);
    if (g) install(g, data.lists);
  };
  return worker;
}

/** Puts the lighter lists behind the full one. */
export function install(g: BufferGeometry, lists: Done["lists"]): void {
  if (!lists.length) return;
  const full = g.index!.array, found: Step[] = [{ from: 0, count: full.length, error: 0, dark: false }];
  let long = full.length;
  for (const { index, error, dark } of lists) {
    found.push({ from: long, count: index.length, error, dark });
    long += index.length;
  }
  const all = full instanceof Uint32Array ? new Uint32Array(long) : new Uint16Array(long);
  all.set(full);
  lists.forEach(({ index }, i) => all.set(index, found[i + 1]!.from));
  g.setIndex(new BufferAttribute(all, 1));
  g.setDrawRange(0, full.length);
  steps.set(g, found);
}

/** What has to stay as it is besides the shape, with how many meters a full change of it counts for. */
function traits(g: BufferGeometry): { data: Float32Array; weights: number[]; dark: number[] } {
  const n = g.getAttribute("position").count, normal = g.getAttribute("normal"), color = g.getAttribute("color"), morph = g.morphAttributes.position?.[0], bones = g.getAttribute("skinIndex"), pull = g.getAttribute("skinWeight");
  // A mouth that opens has to fit in both shapes. An arm that hangs straight needs few triangles, but its elbow bends. So the bones of each corner count as well.
  const used = bones ? [...new Set(Array.from({ length: n * 4 }, (_, i) => (pull!.array[i]! > 0 ? bones.array[i]! : -1)))].filter((b) => b >= 0).slice(0, 20) : [];
  const weights = [...(normal ? [0.05, 0.05, 0.05] : []), ...(color ? [0.1, 0.1, 0.1] : []), ...(morph ? [0.7, 0.7, 0.7] : []), ...used.map(() => 0.12)], wide = weights.length, data = new Float32Array(n * wide);
  for (let i = 0; i < n; i++) {
    let at = i * wide;
    for (const a of [normal, color, morph]) if (a) {
      data[at++] = a.getX(i);
      data[at++] = a.getY(i);
      data[at++] = a.getZ(i);
    }
    for (let k = 0; bones && k < 4; k++) {
      const spot = used.indexOf(bones.array[i * 4 + k]!);
      if (spot >= 0) data[at + spot]! += pull!.array[i * 4 + k]!;
    }
  }
  const plain = (normal ? 3 : 0) + (color ? 3 : 0);
  return { data, weights, dark: weights.map((w, i) => (i < plain ? 0 : w)) };
}

/** Orders lighter lists for a shape. `scale` is how much larger it is shown than it was built. */
function order(g: BufferGeometry, scale: number): void {
  if (asked.has(g) || !g.index || g.index.count < 300 || g.hasAttribute("uv")) return;
  const crewed = crew();
  if (!crewed) return;
  asked.add(g);
  const pos = g.getAttribute("position"), place = new Float32Array(pos.count * 3), { data, weights, dark } = traits(g);
  for (let i = 0; i < pos.count; i++) {
    place[i * 3] = pos.getX(i);
    place[i * 3 + 1] = pos.getY(i);
    place[i * 3 + 2] = pos.getZ(i);
  }
  const job: Job = { id: ++ids, index: Uint32Array.from(g.index.array), place, traits: data, weights: weights.map((w) => w / scale), dark: dark.map((w) => w / scale), errors: ERRORS.map((e) => e / scale) };
  waiting.set(job.id, new WeakRef(g));
  crewed.postMessage(job, [job.index.buffer, place.buffer, data.buffer]);
}

function take(g: BufferGeometry, error: number, dark = false): void {
  const list = steps.get(g);
  if (!list) return;
  let best = list[0]!;
  for (const step of list) if (step.error <= error && step.count < best.count && (dark || !step.dark)) best = step;
  g.setDrawRange(best.from, best.count);
}
/** Others may draw the same shape without asking. They get all of it. */
function whole(g: BufferGeometry): void {
  const list = steps.get(g);
  if (list) g.setDrawRange(0, list[0]!.count);
}

/** A copy to work on. Bodies are built again from the same pieces, and those may already carry their lighter lists. */
export function copyOf(g: BufferGeometry): BufferGeometry {
  const copy = g.clone(), list = steps.get(g);
  if (list) copy.setIndex(new BufferAttribute(g.index!.array.slice(0, list[0]!.count), 1)).setDrawRange(0, Infinity);
  return copy;
}

const eye = new Vector3(), at = new Vector3(), back = new Matrix4();
/** Meters in one pixel at the near side of a thing. */
function pixel(mesh: Mesh, camera: Camera, scale: number): number {
  eye.setFromMatrixPosition(camera.matrixWorld);
  // A bent body is somewhere around its root. Its shape does not know where.
  if ((mesh as SkinnedMesh).isSkinnedMesh) return size(camera, eye.distanceTo(at.setFromMatrixPosition(mesh.matrixWorld)) - (mesh.geometry.boundingSphere?.radius ?? 1) * scale);
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  return size(camera, mesh.geometry.boundingBox!.distanceToPoint(eye.applyMatrix4(back.copy(mesh.matrixWorld).invert())) * scale);
}
/** Meters in one pixel this far away. */
export const size = (camera: Camera, far: number): number => (Math.max(far, 0.1) * 2) / (camera.projectionMatrix.elements[5]! * grain.tall);

/** Draws this mesh with as many triangles as can be seen. `near` tells the size of a pixel for meshes that are in many places at once. */
export function slim<T extends Mesh>(mesh: T, near?: (camera: Camera) => number): T {
  let scale = 0;
  const grown = () => mesh.matrixWorld.getMaxScaleOnAxis();
  mesh.onBeforeRender = (_r, _s, camera, geometry) => {
    // The first picture knows how large it really is.
    if (!scale) order(geometry, (scale = grown()));
    if (steps.has(geometry)) {
      const now = grown();
      take(geometry, ((near ? near(camera) : pixel(mesh, camera, now)) * PIXEL) / now);
    }
  };
  mesh.onAfterRender = (_r, _s, _c, geometry) => whole(geometry);
  mesh.onBeforeShadow = (_r, _o, _c, _l, geometry) => take(geometry, grain.shadow / grown(), true);
  mesh.onAfterShadow = (_r, _o, _c, _l, geometry) => whole(geometry);
  return mesh;
}

/** The same for everything below a thing. */
export function slimAll(root: Object3D): void {
  root.traverse((o) => (o as Mesh).isMesh && slim(o as Mesh));
}
