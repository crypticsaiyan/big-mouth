import { Color, Group, Mesh, MeshBasicMaterial, Vector3, type Camera } from "three";
import { look } from "../looks/look";
import { letterGeometry, popupGeometry } from "./letters";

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

const paint = new MeshBasicMaterial({ vertexColors: true, fog: false });

function remove({ mesh }: Popup): void {
  mesh.removeFromParent();
  mesh.geometry.dispose();
}

interface Popup {
  mesh: Mesh;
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
    const mesh = new Mesh(popupGeometry(text, color), paint);
    mesh.renderOrder = 9;
    mesh.position.copy(at);
    this.root.add(mesh);
    this.items.push({ mesh, live: life, life, size: size * 0.92, vel: new Vector3((Math.random() - 0.5) * 0.8, rise * 0.7, 0) });
    if (this.items.length > 14) remove(this.items.shift()!);
  }

  clear(): void {
    for (const i of this.items) remove(i);
    this.items.length = 0;
  }

  update(dt: number, camera: Camera): void {
    let n = 0;
    for (const p of this.items) {
      p.live -= dt;
      if (p.live <= 0) {
        remove(p);
        continue;
      }
      const k = 1 - p.live / p.life;
      p.vel.y *= Math.exp(-dt * 2.4);
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.quaternion.copy(camera.quaternion);
      p.mesh.rotateZ(0.09);
      p.mesh.scale.setScalar(p.size * (1 + 0.5 * Math.exp(-k * 22)) * Math.min(1, (1 - k) * 5));
      this.items[n++] = p;
    }
    this.items.length = n;
  }
}
