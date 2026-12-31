import { BufferAttribute, Matrix4, MeshDepthMaterial, Skeleton, SkinnedMesh, Vector3, type Bone, type BufferGeometry, type Material, type Mesh } from "three";
import type { Rig } from "../actors/rig";
import { copyOf, slim } from "./detail";

/**
 * Bodies are painted as separate stiff pieces. This makes the pieces bend: every point near a joint follows both sides
 * of it, so elbows, knees and hips fold like cloth and muscle instead of like a wooden puppet.
 * All bodies hang straight down at rest, so the height of a point says where along a limb it is.
 */
export interface Fold {
  /** The joint above the cut and the joint below it. The cut is at `at`, `soft` meters to each side are shared. */
  upper: string;
  lower: string;
  at: number;
  soft: number;
  /** How much of the lower part really follows. A long skirt only half follows a leg. */
  most?: number;
  /** Left and right share this cut: -1 takes the left half, 1 the right half. */
  side?: -1 | 1;
}

const smooth = (a: number, b: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Where a joint is in the body when nothing moves. */
export function restOf(rig: Rig, name: string): Vector3 {
  const out = new Vector3();
  for (let n: string | null = name; n; n = rig.parentOf(n)) out.add(rig.restAt(n));
  return out;
}

export class Skin {
  private names: string[];
  private skeleton: Skeleton;

  constructor(private rig: Rig, private folds: Fold[]) {
    this.names = rig.names;
    const bones = this.names.map((n) => rig.get(n) as unknown as Bone);
    this.skeleton = new Skeleton(bones, this.names.map((n) => new Matrix4().setPosition(restOf(rig, n).negate())));
  }

  /** Swaps a stiff piece for one that bends. */
  soften(stiff: Mesh, joint: string): SkinnedMesh {
    const geometry = copyOf(stiff.geometry);
    const rest = restOf(this.rig, joint);
    geometry.translate(rest.x, rest.y, rest.z);
    const pos = geometry.getAttribute("position");
    const index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4);
    const w = new Float32Array(this.names.length);
    const own = this.names.indexOf(joint);
    const folds = this.folds.map((f) => ({ ...f, u: this.names.indexOf(f.upper), l: this.names.indexOf(f.lower) }));
    for (let i = 0; i < pos.count; i++) {
      w.fill(0);
      w[own] = 1;
      const x = pos.getX(i), y = pos.getY(i);
      for (const f of folds) {
        const both = w[f.u]! + w[f.l]!;
        if (both === 0) continue;
        let k = smooth(f.at + f.soft, f.at - f.soft, y) * (f.most ?? 1);
        if (f.side) {
          // A piece that already belongs to the leg keeps it, a skirt is split down the middle.
          if (w[f.l]! === 0) k *= smooth(-0.35 * f.soft, 0.35 * f.soft, x * f.side);
          else k = smooth(f.at + f.soft, f.at - f.soft, y);
        }
        w[f.l] = both * k;
        w[f.u] = both * (1 - k);
      }
      const best = Array.from(w, (v, n) => [v, n] as const).filter(([v]) => v > 0.002).sort((a, b) => b[0] - a[0]).slice(0, 4);
      const sum = best.reduce((s, [v]) => s + v, 0);
      best.forEach(([v, n], k) => {
        index[i * 4 + k] = n;
        weight[i * 4 + k] = v / sum;
      });
    }
    geometry.setAttribute("skinIndex", new BufferAttribute(index, 4));
    geometry.setAttribute("skinWeight", new BufferAttribute(weight, 4));
    return bend(geometry, stiff.material as Material, this.skeleton);
  }
}

/** Three.js draws all shadows with one paint and works out its shader anew whenever a bending body follows a stiff thing. Bending bodies get their own. */
const SHADOW = new MeshDepthMaterial();

export function bend(geometry: BufferGeometry, material: Material, skeleton: Skeleton): SkinnedMesh {
  const mesh = new SkinnedMesh(geometry, material);
  if (!material.alphaTest) mesh.customDepthMaterial = SHADOW;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(skeleton, new Matrix4());
  return slim(mesh);
}
