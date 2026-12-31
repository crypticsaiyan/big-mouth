import { BufferAttribute, BufferGeometry, Matrix4, Mesh, Skeleton, SkinnedMesh, type Bone, type Object3D } from "three";
import type { Rig } from "../actors/rig";
import { copyOf } from "./detail";
import { twin, type Matter } from "./matter";
import { bend, restOf } from "./skin";

type List = BufferAttribute["array"];

/** One list after the other. Lists of different kinds become plain numbers. */
function join(all: BufferAttribute[]): BufferAttribute {
  const { itemSize, normalized, array } = all[0]!, total = all.reduce((n, a) => n + a.count, 0);
  if (all.every((a) => a.array.constructor === array.constructor && a.normalized === normalized)) {
    const out = new (array.constructor as new (n: number) => List)(total * itemSize);
    let at = 0;
    for (const a of all) {
      out.set(a.array, at);
      at += a.array.length;
    }
    return new BufferAttribute(out, itemSize, normalized);
  }
  const out = new Float32Array(total * itemSize);
  let at = 0;
  for (const a of all) for (let i = 0; i < a.count; i++) for (let k = 0; k < itemSize; k++) out[at++] = a.getComponent(i, k);
  return new BufferAttribute(out, itemSize);
}

/** Would both be drawn by the same shader with the same numbers? */
const alike = (a: Matter, b: Matter) =>
  a === b || (a.matter === b.matter && a.map === b.map && a.side === b.side && !a.map && a.transparent === b.transparent && a.opacity === b.opacity && a.customProgramCacheKey() === b.customProgramCacheKey());

/**
 * A body of fifteen stiff pieces costs fifteen orders to the graphics chip and fifteen more for its shadow, and giving
 * orders is most of what the processor does in a frame. Pieces that hang on the same bones and share a paint become one
 * shape here, each point following the bone its piece hung on. `loose` pieces stay as they are, because they can fall off.
 */
export function fuse(rig: Rig, loose: ReadonlySet<Object3D> = new Set()): void {
  const names = rig.names, bones = names.map((n) => rig.get(n) as unknown as Bone), spot = new Map<Object3D, number>(bones.map((b, i) => [b, i]));
  const groups: { paint: Matter; traits: string; meshes: Mesh[] }[] = [], rest: Mesh[] = [];
  const walk = (o: Object3D) => {
    if (loose.has(o)) return o.traverse((m) => m instanceof Mesh && rest.push(m));
    o.children.forEach(walk);
    if (!(o instanceof Mesh)) return;
    const paint = o.material as Matter, g = o.geometry as BufferGeometry;
    const bent = o instanceof SkinnedMesh, hung = bent ? o.skeleton.bones.every((b) => spot.has(b)) : spot.has(o.parent!);
    if (!paint.matter || !g.index || g.morphAttributes.position || !hung || o.children.length) return void rest.push(o);
    const traits = Object.keys(g.attributes).filter((n) => !n.startsWith("skin")).sort().join();
    const group = groups.find((x) => x.traits === traits && alike(x.paint, paint));
    if (group) group.meshes.push(o);
    else groups.push({ paint, traits, meshes: [o] });
  };
  walk(rig.root);
  let skeleton: Skeleton | null = null;
  for (const { paint, traits, meshes } of groups) {
    if (meshes.length < 2) {
      rest.push(...meshes);
      continue;
    }
    const lists = new Map<string, BufferAttribute[]>([...traits.split(","), "skinIndex", "skinWeight"].map((n) => [n, []]));
    const index: number[] = [];
    let first = 0;
    for (const mesh of meshes) {
      const stiff = !(mesh instanceof SkinnedMesh), g = copyOf(mesh.geometry as BufferGeometry), { count } = g.getAttribute("position");
      const follow = new Uint8Array(count * 4), pull = new Float32Array(count * 4);
      if (stiff) {
        mesh.updateMatrix();
        g.applyMatrix4(new Matrix4().setPosition(restOf(rig, names[spot.get(mesh.parent!)!]!)).multiply(mesh.matrix));
        for (let i = 0; i < count; i++) {
          follow[i * 4] = spot.get(mesh.parent!)!;
          pull[i * 4] = 1;
        }
      } else {
        const which = mesh.skeleton.bones.map((b) => spot.get(b)!), was = g.getAttribute("skinIndex"), much = g.getAttribute("skinWeight");
        for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) {
          follow[i * 4 + k] = which[was.getComponent(i, k)]!;
          pull[i * 4 + k] = much.getComponent(i, k);
        }
      }
      for (const n of traits.split(",")) lists.get(n)!.push(g.getAttribute(n) as BufferAttribute);
      lists.get("skinIndex")!.push(new BufferAttribute(follow, 4));
      lists.get("skinWeight")!.push(new BufferAttribute(pull, 4));
      for (const v of g.index!.array) index.push(v + first);
      first += count;
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    const whole = new BufferGeometry();
    for (const [n, all] of lists) whole.setAttribute(n, join(all));
    whole.setIndex(new BufferAttribute(first > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
    whole.computeBoundingSphere();
    skeleton ??= new Skeleton(bones, names.map((n) => new Matrix4().setPosition(restOf(rig, n).negate())));
    rig.root.add(bend(whole, paint, skeleton));
  }
  if (skeleton) for (const m of rest) if (!(m instanceof SkinnedMesh) && (m.material as Matter).matter) m.material = twin(m.material as Matter);
}
