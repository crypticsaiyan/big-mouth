import { Box3, DoubleSide, Group, Mesh, Vector3, type BufferGeometry, type Matrix4 } from "three";
import type { Recipe } from "../../../shared/recipe";
import type { Rig } from "../actors/rig";
import { ELEMENT_COLOR } from "../gfx/palette";
import { matter, type Matter } from "../gfx/matter";
import { matrixOf, Sculpt } from "../gfx/sculpt";
import { letterGeometry } from "../fx/letters";
import { addPart, FINISH } from "./parts";
import { armOf } from "./armory";
import { armed, held } from "./moves/props";
import { relicOf, type Relic } from "./relics";

export const heldSize = (r: Recipe) => 1.0 + r.size * 0.34;

export interface BuiltWeapon {
  /** Longest side is 1. Scale it to taste. +Y up, +Z toward the target. */
  root: Group;
  material: Matter;
  /** One entry per recipe part, for the forging animation. Hidden once `fuse` is called. */
  pieces: Group[];
  fuse(): void;
  /** Things with a grip follow the hands by themselves until somebody lets go. */
  carry?: ((rig: Rig, toward: Vector3) => void) | undefined;
  /** The point of the blade or the end of the barrel, in the space of `root`, when the model knows it. */
  tip?: Vector3 | undefined;
  dispose(): void;
}

/** A weapon that exists as one finished painting. */
function finished({ geometry, sheet }: Relic, recipe: Recipe): BuiltWeapon {
  // Fire, ice and friends show as light along its edges.
  const material = matter({ painted: sheet, side: DoubleSide, aura: recipe.el === "none" ? 0.3 : 0.45, auraColor: ELEMENT_COLOR[recipe.el] });
  const root = new Group();
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  const box = new Box3().setFromBufferAttribute(geometry.getAttribute("position") as never);
  const size = box.getSize(new Vector3());
  const k = 1 / Math.max(size.x, size.y, size.z);
  mesh.scale.setScalar(k);
  mesh.position.copy(box.getCenter(new Vector3())).multiplyScalar(-k);
  const piece = new Group();
  piece.add(mesh);
  root.add(piece);
  return { root, material, pieces: [piece], fuse() {}, dispose: () => (root.removeFromParent(), material.dispose()) };
}

/** Recipe in, model out. Whatever the forge returned is centered and scaled so nothing can come out broken-sized. */
export function buildWeapon(recipe: Recipe): BuiltWeapon {
  if (recipe.move && !recipe.parts.length) return armed(recipe);
  const relic = relicOf(recipe);
  if (relic) return finished(relic, recipe);
  // A real weapon by name gets the real model, whatever parts the forge drew for it.
  const arm = !recipe.boost && (recipe.atk === "swing" || recipe.atk === "shoot") ? armOf(recipe.name) : null;
  if (arm) return held(arm, recipe);
  const material = matter({ wobble: recipe.mat === "slime" ? 0.9 : 0, aura: 0.8, relic: true });
  const root = new Group();
  const inner = new Group();
  root.add(inner);
  const finish = FINISH[recipe.mat];
  const whole = new Sculpt();
  const pieces: Group[] = [];

  const addPiece = (add: (s: Sculpt) => void) => {
    const single = new Sculpt();
    add(single);
    whole.append(single);
    const group = single.build(material);
    pieces.push(group);
    inner.add(group);
  };

  if (recipe.parts.length === 0) {
    letterGeometry(recipe.name.toUpperCase(), 0.5).forEach(({ geometry, x }, i) =>
      // A second copy faces backward, so a spinning word never reads as mirror writing.
      addPiece((s) => {
        const color = i % 2 ? "#ff7d14" : "#fff6e8";
        s.add(geometry, { at: [-x, 0, -0.12], rot: [0, 180, 0], color, gloss: 1 });
        s.add(geometry, { at: [x, 0, 0], color, gloss: 1 });
      }),
    );
  } else {
    for (const part of recipe.parts) {
      const m: Matrix4 = matrixOf(part.at, part.rot, part.size);
      addPiece((s) => addPart(s, part.shape, part.color, finish, m));
    }
  }

  const merged = whole.build(material);
  merged.visible = false;
  inner.add(merged);
  const box = new Box3().setFromBufferAttribute(((merged.children[0] as Mesh).geometry as BufferGeometry).getAttribute("position") as never);
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const k = 1 / Math.max(size.x, size.y, size.z, 0.001);
  inner.scale.setScalar(k);
  inner.position.copy(center).multiplyScalar(-k);

  return {
    root,
    material,
    pieces,
    fuse() {
      merged.visible = true;
      for (const p of pieces) p.visible = false;
    },
    dispose() {
      root.removeFromParent();
      root.traverse((o) => {
        if (o instanceof Mesh) (o.geometry as BufferGeometry).dispose();
      });
      material.dispose();
    },
  };
}
