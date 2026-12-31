import { BufferAttribute, BufferGeometry, Group, Mesh, type Material } from "three";
import type { Rig } from "../actors/rig";
import { asset } from "../looks/look";
import { slim } from "./detail";

interface Header {
  joints: { name: string; parent: string | null; at: [number, number, number] }[];
  meshes: { joint: string; verts: number; indices: number; lo: number[]; ext: number[]; pos: number; nor: number; color: number; fx: number; uv?: number; index: number }[];
}
export interface Piece {
  joint: string;
  geometry: BufferGeometry;
  /** The texture sheet it was painted on, when a body mixes several. */
  from?: string;
}
export interface Clay {
  joints: Header["joints"];
  parts: Piece[];
}

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => Math.pow(i / 255, 2.2));
const shelf = new Map<string, Promise<Clay>>();

/** Loads a body sculpted by art/bake.ts. The file is gzipped, so it stays small on any host. */
export function loadClay(name: string): Promise<Clay> {
  let c = shelf.get(name);
  if (!c) shelf.set(name, (c = read(name)));
  return c;
}

async function read(name: string): Promise<Clay> {
  const res = await fetch(asset(name, "clay"));
  if (!res.ok || !res.body) throw new Error(`Could not load ${name} (${res.status})`);
  const raw = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const size = new DataView(raw).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size))) as Header;
  const base = 4 + size;
  return {
    joints: head.joints,
    parts: head.meshes.map((m) => {
      const pos = new Float32Array(m.verts * 3);
      new Uint16Array(raw, base + m.pos, m.verts * 3).forEach((v, i) => (pos[i] = m.lo[i % 3]! + (v / 65535) * m.ext[i % 3]!));
      const bytes = new Uint8Array(raw, base + m.color, m.verts * 4);
      const color = new Float32Array(m.verts * 3);
      const shade = new Uint8Array(m.verts);
      for (let i = 0; i < m.verts; i++) {
        for (let k = 0; k < 3; k++) color[i * 3 + k] = LINEAR[bytes[i * 4 + k]!]!;
        shade[i] = 255 - bytes[i * 4 + 3]!;
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(pos, 3));
      geometry.setAttribute("normal", new BufferAttribute(new Int8Array(raw, base + m.nor, m.verts * 3), 3, true));
      geometry.setAttribute("color", new BufferAttribute(color, 3));
      geometry.setAttribute("aFx", new BufferAttribute(new Uint8Array(raw, base + m.fx, m.verts * 4), 4, true));
      geometry.setAttribute("aShade", new BufferAttribute(shade, 1, true));
      if (m.uv !== undefined) geometry.setAttribute("uv", new BufferAttribute(new Float32Array(raw.slice(base + m.uv, base + m.uv + m.verts * 8)), 2));
      const Index = m.verts > 65535 ? Uint32Array : Uint16Array;
      geometry.setIndex(new BufferAttribute(new Index(raw, base + m.index, m.indices), 1));
      geometry.computeBoundingSphere();
      return { joint: m.joint, geometry };
    }),
  };
}

/** Builds the joints on a rig and hangs the meshes on them. */
export function assemble(clay: Clay, rig: Rig, paint: (part: Piece) => Material): Map<string, Mesh> {
  for (const j of clay.joints) rig.joint(j.name, j.parent ?? rig.root, j.at);
  const meshes = new Map<string, Mesh>();
  for (const part of clay.parts) {
    const { joint, geometry } = part;
    const mesh = slim(new Mesh(geometry, paint(part)));
    mesh.castShadow = mesh.receiveShadow = true;
    rig.get(joint).add(mesh);
    meshes.set(joint, mesh);
  }
  return meshes;
}

/** Loose objects from one file, by name. */
export const pieces = (clay: Clay): Map<string, BufferGeometry> => new Map(clay.parts.map((p) => [p.joint, p.geometry]));

/** Scenery: every part in one still group. */
export function still(clay: Clay, material: Material): Group {
  const g = new Group();
  for (const { geometry } of clay.parts) {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}
