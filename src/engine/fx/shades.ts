import { Group, type Material, Matrix4, Mesh, type Object3D, Sprite, Vector3 } from "three";
import type { Particles } from "./particles";

/** Where a copy stands, seen from the real one: a turn around the feet and a step aside. */
export interface Place {
  at: Vector3;
  turn: number;
}

/**
 * Whatever the real one holds, throws or glows with, the copies have too. Otherwise one look at the hands would tell
 * them apart. Every mesh gets a twin per copy that shares its shape and paint and is drawn somewhere else.
 */
export class Shades {
  private root = new Group();
  private twins = new Map<string, { node: Mesh | Sprite; seen: number }>();
  private round = 0;
  private moves: Matrix4[] = [];

  constructor(parent: Object3D) {
    parent.add(this.root);
  }

  /** `from` are the feet of the real one. */
  sync(sources: readonly Object3D[], from: Vector3, places: readonly Place[]): void {
    this.round++;
    this.moves = places.map(({ at, turn }) => new Matrix4().makeTranslation(at.x, at.y, at.z).multiply(new Matrix4().makeRotationY(turn)).multiply(new Matrix4().makeTranslation(-from.x, -from.y, -from.z)));
    for (const source of sources) {
      source.updateWorldMatrix(true, true);
      source.traverseVisible((o) => {
        if (!(o instanceof Mesh || o instanceof Sprite)) return;
        this.moves.forEach((move, i) => {
          const key = `${o.id}:${i}`, twin = this.twins.get(key) ?? this.twin(key, o);
          twin.seen = this.round;
          twin.node.matrix.multiplyMatrices(move, o.matrixWorld);
          twin.node.matrixWorldNeedsUpdate = true;
        });
      });
    }
    for (const [key, { node, seen }] of this.twins) {
      if (seen === this.round) continue;
      node.removeFromParent();
      this.twins.delete(key);
    }
  }

  private twin(key: string, o: Mesh | Sprite): { node: Mesh | Sprite; seen: number } {
    const node = o instanceof Mesh ? new Mesh(o.geometry, o.material as Material) : new Sprite(o.material);
    node.matrixAutoUpdate = node.frustumCulled = false;
    node.renderOrder = o.renderOrder;
    node.onBeforeRender = o.onBeforeRender;
    this.root.add(node);
    const twin = { node, seen: 0 };
    this.twins.set(key, twin);
    return twin;
  }

  /** The same for sparks: whatever flies off the real one flies off all of them. */
  fan(particles: Particles): Particles {
    const all = Object.create(particles) as Particles;
    all.burst = (b) => {
      particles.burst(b);
      for (const m of this.moves) particles.burst({ ...b, at: b.at.clone().applyMatrix4(m), ...(b.toward && { toward: b.toward.clone().transformDirection(m).multiplyScalar(b.toward.length()) }) });
    };
    return all;
  }

  end(): void {
    this.moves = [];
    this.twins.clear();
    this.root.clear();
    this.root.removeFromParent();
  }
}
