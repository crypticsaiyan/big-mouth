export interface Header {
  joints: { name: string; parent: string | null; at: [number, number, number] }[];
  meshes: { joint: string; verts: number; indices: number; lo: number[]; ext: number[]; pos: number; nor: number; color: number; fx: number; uv?: number; index: number }[];
}

/** Nearby vertices and triangle indices have small differences, which gzip can repeat. */
export function clayData(raw: ArrayBuffer, mode: "pack" | "unpack" | "plain") {
  const size = new DataView(raw).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size))) as Header;
  const base = 4 + size;
  const delta = (values: Uint16Array | Uint32Array, stride: number) => {
    if (mode === "pack") {
      for (let i = values.length - 1; i >= stride; i--) values[i] = values[i]! - values[i - stride]!;
    } else {
      for (let i = stride; i < values.length; i++) values[i] = values[i]! + values[i - stride]!;
    }
  };
  if (mode === "plain") return { head, base };
  for (const m of head.meshes) {
    const Index = m.verts > 65535 ? Uint32Array : Uint16Array;
    delta(new Uint16Array(raw, base + m.pos, m.verts * 3), 3);
    delta(new Index(raw, base + m.index, m.indices), 1);
  }
  return { head, base };
}
