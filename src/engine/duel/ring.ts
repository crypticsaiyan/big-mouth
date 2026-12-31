import { CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, RingGeometry, Sprite, SpriteMaterial, SRGBColorSpace, type Vector3 } from "three";
import { P } from "../gfx/palette";
import { look } from "../looks/look";
import { SIZE } from "../world/size";

/** Two people need less room than a giant. The painted line shows where the ring ends. */
export const RING = SIZE.ring;

/** The name over somebody's head. */
class Tag {
  private tag: Sprite;
  /** Everybody who looks like them has the name as well. */
  private more: Sprite[];
  private until = 0;

  constructor(private root: Group, name: string, private quiet: boolean) {
    this.tag = new Sprite(new SpriteMaterial({ map: label(name, quiet ? "#3a2f58" : undefined), transparent: true, depthTest: false, depthWrite: false, fog: false }));
    this.more = [0, 1, 2].map(() => new Sprite(this.tag.material));
    for (const t of [this.tag, ...this.more]) {
      t.renderOrder = quiet ? 29 : 30;
      t.center.set(0.5, 0);
      t.visible = false;
    }
    root.add(this.tag, ...this.more);
  }

  /** What happened to them is written where the name is. The name makes room for it. */
  hush(ms: number): void {
    this.until = performance.now() + ms;
  }

  /** `far` is the distance from the lens: the tag keeps its size on the screen. */
  place(x: number, y: number, z: number, far: number, shown: boolean, copies: readonly Vector3[]): void {
    shown &&= performance.now() > this.until;
    this.tag.visible = shown;
    this.tag.position.set(x, y + 2.25, z);
    const h = (0.45 + far * 0.042) * (this.quiet ? 0.72 : 1);
    this.tag.scale.set(h * 4, h, 1);
    this.more.forEach((t, i) => {
      const at = copies[i];
      t.visible = shown && at !== undefined && at.y > -9;
      if (at) t.position.set(at.x, at.y + 2.25, at.z);
      t.scale.copy(this.tag.scale);
    });
  }

  dispose(): void {
    this.root.remove(this.tag, ...this.more);
    this.tag.material.map?.dispose();
    this.tag.material.dispose();
  }
}

/** The line on the floor and the names over the rivals, so nobody gets lost in a colorful town. */
export class Ring {
  readonly root = new Group();
  /** By seat: the red plate of whoever the player goes for, and the dark one that the others wear. */
  private tags = new Map<number, Tag[]>();
  private paint = new MeshBasicMaterial({ color: new Color(P.tooth), transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  private line: Mesh;

  /** `rivals` are the names by seat. A single one needs no second plate. */
  constructor(rivals: ReadonlyMap<number, string>, size = RING) {
    this.line = new Mesh(new RingGeometry(size + 0.45, size + 0.7, 128).rotateX(-Math.PI / 2), this.paint);
    this.line.position.y = 0.03;
    this.root.add(this.line);
    for (const [seat, name] of rivals) this.tags.set(seat, (rivals.size > 1 ? [false, true] : [false]).map((quiet) => new Tag(this.root, name, quiet)));
  }

  hush(seat: number, ms: number): void {
    for (const t of this.tags.get(seat) ?? []) t.hush(ms);
  }

  place(seat: number, x: number, y: number, z: number, far: number, shown: boolean, copies: readonly Vector3[] = [], main = true): void {
    this.tags.get(seat)?.forEach((t, i) => t.place(x, y, z, far, shown && (i === 0) === main, copies));
  }

  dispose(): void {
    this.root.removeFromParent();
    this.line.geometry.dispose();
    this.paint.dispose();
    for (const list of this.tags.values()) for (const t of list) t.dispose();
  }
}

/** A name on a red plate with a point at the bottom. */
export function label(name: string, plate = "#e8142c"): CanvasTexture {
  const paper = Object.assign(document.createElement("canvas"), { width: 512, height: 128 });
  const pen = paper.getContext("2d")!;
  pen.font = `800 46px "${look.letters.family}"`;
  const wide = Math.min(440, pen.measureText(name).width) + 48, left = (512 - wide) / 2;
  pen.fillStyle = plate;
  pen.strokeStyle = "#17102b";
  pen.lineWidth = 8;
  pen.lineJoin = "round";
  pen.beginPath();
  pen.moveTo(left, 8);
  pen.lineTo(left + wide, 8);
  pen.lineTo(left + wide, 78);
  pen.lineTo(280, 78);
  pen.lineTo(256, 116);
  pen.lineTo(232, 78);
  pen.lineTo(left, 78);
  pen.closePath();
  pen.stroke();
  pen.fill();
  pen.fillStyle = "#ffffff";
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.fillText(name, 256, 45, 440);
  const map = new CanvasTexture(paper);
  map.colorSpace = SRGBColorSpace;
  return map;
}
