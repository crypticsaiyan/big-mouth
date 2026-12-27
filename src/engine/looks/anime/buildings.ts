import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, type Texture } from "three";
import { picture } from "../../gfx/textures";

/** Paintings of house fronts. `base` is the height of the shop floor in the picture, `from` to `to` the part whose floors can repeat. */
const FRONTS = {
  ramen: { picture: "facade_1", wide: 13, tall: 19.5, base: 1, from: 0.4, to: 0.8 },
  office: { picture: "facade_2", wide: 21, tall: 31.5, base: 0.243, from: 0.243, to: 0.962 },
  arcade: { picture: "facade_3", wide: 13, tall: 19.5, base: 1, from: 0.72, to: 0.98 },
  flats: { picture: "facade_4", wide: 13, tall: 19.5, base: 0.336, from: 0.336, to: 0.955 },
} as const;
export type Front = keyof typeof FRONTS;

export interface House {
  front: Front;
  /** Angle seen from the middle of the crossing (0 is south) and distance of the front. */
  angle: number;
  r: number;
  /** How often the upper floors repeat. */
  up?: number;
  turn?: number;
  scale?: number;
}

/** Painted walls glow by themselves: windows and signs are the light of this city. */
export function painted(map: Texture): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: { uMap: { value: map } },
    vertexShader: "attribute float aTone; varying vec2 vUv; varying float vTone; varying float vD; varying float vY; void main(){ vUv=uv; vTone=aTone; vec4 w=modelMatrix*vec4(position,1.); vY=w.y; vec4 v=viewMatrix*w; vD=length(v.xyz); gl_Position=projectionMatrix*v; }",
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vTone; varying float vD; varying float vY; uniform sampler2D uMap;
      void main(){
        vec3 c = texture2D(uMap, vUv).rgb; float top = max(c.r, max(c.g, c.b));
        // Lamps and lit rooms are the brightest paint in the picture, so they alone get to bloom.
        float lamp = smoothstep(.5, .95, top) * smoothstep(.02, .3, c.r - c.b * .5);
        c = c * vTone + c * lamp * 1.1;
        vec3 far = mix(vec3(.52,.24,.36), vec3(.20,.12,.36), smoothstep(0., 60., vY));
        float haze = 1. - exp(-pow(vD * .0085, 2.));
        gl_FragColor = vec4(mix(c, far, haze * .85), 1.);
      }`,
  });
}

/** Collects quads that share one picture into one mesh. */
class Walls {
  private pos: number[] = [];
  private uv: number[] = [];
  private tone: number[] = [];

  /** A standing rectangle from (ax, az) to (bx, bz), with the picture's part [u0, v0, u1, v1]. */
  quad(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, [u0, v0, u1, v1]: number[], tone: number): void {
    const p = [[ax, y0, az, u0, v0], [bx, y0, bz, u1, v0], [bx, y1, bz, u1, v1], [ax, y0, az, u0, v0], [bx, y1, bz, u1, v1], [ax, y1, az, u0, v1]] as const;
    for (const [x, y, z, u, v] of p) {
      this.pos.push(x, y, z);
      this.uv.push(u!, v!);
      this.tone.push(tone);
    }
  }

  mesh(map: Texture): Mesh {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute("uv", new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute("aTone", new BufferAttribute(new Float32Array(this.tone), 1));
    return new Mesh(g, painted(map));
  }
}

export interface Roof {
  x: number;
  y: number;
  z: number;
  turn: number;
  wide: number;
  deep: number;
}

/** Stacks shop floor and upper floors into houses. Returns one mesh per painting, and the roofs, so things can stand on them. */
export function buildings(list: House[]): { meshes: Mesh[]; roofs: Roof[] } {
  const walls = new Map<Front, Walls>();
  const roofs: Roof[] = [];
  for (const h of list) {
    const f = FRONTS[h.front];
    let w = walls.get(h.front);
    if (!w) walls.set(h.front, (w = new Walls()));
    const size = h.scale ?? 1;
    const wide = f.wide * size, deep = wide * 0.8;
    const cx = Math.sin(h.angle) * h.r, cz = Math.cos(h.angle) * h.r;
    const face = h.angle + Math.PI + (h.turn ?? 0);
    // Unit vectors: to the right along the front, and into the house.
    const rx = Math.cos(face), rz = -Math.sin(face), ix = -Math.sin(face), iz = -Math.cos(face);
    const left = [cx - (rx * wide) / 2, cz - (rz * wide) / 2] as const, right = [cx + (rx * wide) / 2, cz + (rz * wide) / 2] as const;
    const back = (p: readonly [number, number]) => [p[0] + ix * deep, p[1] + iz * deep] as const;
    const bl = back(left), br = back(right);
    let y = 0;
    const layer = (v0: number, v1: number) => {
      const top = y + (v1 - v0) * f.tall * size;
      w.quad(...left, ...right, y, top, [0, v0, 1, v1], 1);
      // The sides show upper floors only, in shadow.
      const from = f.base < 1 && v0 >= f.from ? v0 : f.from, to = f.base < 1 && v0 >= f.from ? v1 : f.to;
      w.quad(...bl, ...left, y, top, [0.12, from, 0.9, to], 0.55);
      w.quad(...right, ...br, y, top, [0.12, from, 0.9, to], 0.7);
      y = top;
    };
    layer(0, f.base);
    if (f.base < 1) for (let i = 0; i < (h.up ?? 1); i++) layer(f.from, f.to);
    // Parapet and roof edge.
    w.quad(...left, ...right, y, y + 0.7 * size, [0, 0.985, 1, 1], 0.8);
    w.quad(...bl, ...left, y, y + 0.7 * size, [0, 0.985, 1, 1], 0.5);
    w.quad(...right, ...br, y, y + 0.7 * size, [0, 0.985, 1, 1], 0.6);
    roofs.push({ x: cx + (ix * deep) / 2, y, z: cz + (iz * deep) / 2, turn: face, wide, deep });
  }
  return { meshes: [...walls].map(([front, w]) => w.mesh(picture(FRONTS[front].picture, false, true))), roofs };
}
