import { Color, Group, Mesh, MeshBasicMaterial, Vector3, type Camera } from "three";
import { look } from "../looks/look";
import { letterGeometry } from "./letters";

export interface WordMesh {
  root: Group;
  letters: Group[];
  setColor(hex: string): void;
  dispose(): void;
}

const INK = new MeshBasicMaterial({ color: look.letters.line, fog: false });

/** A word as fat inked letters, each its own node so they can fly around separately. */
export function wordMesh(word: string, color: string, glow = 1): WordMesh {
  const root = new Group();
  const material = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(glow), fog: false });
  const letters = letterGeometry(word).map(({ geometry, back, x }) => {
    const node = new Group();
    const face = new Mesh(geometry, material);
    const line = new Mesh(back, INK);
    line.renderOrder = 8;
    face.renderOrder = 9;
    node.add(line, face);
    node.position.x = x;
    root.add(node);
    return node;
  });
  return {
    root,
    letters,
    setColor: (hex) => void material.color.set(hex).multiplyScalar(glow),
    dispose() {
      root.removeFromParent();
      material.dispose();
    },
  };
}

interface Popup {
  word: WordMesh;
  live: number;
  life: number;
  size: number;
  vel: Vector3;
}

/** Damage numbers and short reactions, written in the air. */
export class Popups {
  readonly root = new Group();
  private items: Popup[] = [];

  add(text: string, at: Vector3, color: string, size = 0.7, life = 0.95, rise = 2.2): void {
    const word = wordMesh(text, color);
    word.root.position.copy(at);
    this.root.add(word.root);
    this.items.push({ word, live: life, life, size: size * 0.92, vel: new Vector3((Math.random() - 0.5) * 0.8, rise * 0.7, 0) });
    if (this.items.length > 14) this.items.shift()!.word.dispose();
  }

  clear(): void {
    for (const i of this.items) i.word.dispose();
    this.items = [];
  }

  update(dt: number, camera: Camera): void {
    this.items = this.items.filter((p) => {
      p.live -= dt;
      if (p.live <= 0) {
        p.word.dispose();
        return false;
      }
      const k = 1 - p.live / p.life;
      p.vel.y *= Math.exp(-dt * 2.4);
      p.word.root.position.addScaledVector(p.vel, dt);
      p.word.root.quaternion.copy(camera.quaternion);
      p.word.root.rotateZ(0.09);
      p.word.root.scale.setScalar(p.size * (1 + 0.5 * Math.exp(-k * 22)) * Math.min(1, (1 - k) * 5));
      return true;
    });
  }
}
