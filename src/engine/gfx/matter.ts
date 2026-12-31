import { Color, FrontSide, MeshStandardMaterial, type Side, type Texture } from "three";
import { look } from "../looks/look";
import { cel } from "./shading/cel";
import { real } from "./shading/real";
import { soft } from "./shading/soft";
import { picture } from "./textures";

/** How one look turns light into color: pieces of shader that replace parts of three.js' own standard material. */
export interface Shading {
  uniforms: Record<string, { value: unknown }>;
  /** Declarations for the fragment shader. */
  head: string;
  /** Declarations and lines for the vertex shader. */
  vertex: [string, string];
  parts: Record<string, string>;
  /** Painted bodies bring a third sheet with fine relief. */
  normals?: boolean;
}
const shading: Shading = look.shade === "real" ? real() : look.shade === "cel" ? cel : soft;

/**
 * The one material every solid thing is made of, so any weapon the AI invents belongs at once, in every look.
 * Each point carries: color, aFx (metal, gloss, glow, wear) and aShade (baked contact shadow).
 */
export const matterGlobals = {
  uTime: { value: 0 },
  /** Drawn looks: what a surface in shadow is multiplied with, and the color of the light on its edges. */
  uShadeTint: { value: new Color(0.4, 0.33, 0.66) },
  uRimTint: { value: new Color(1.0, 0.62, 0.38) },
};

export interface MatterControls {
  uFlash: { value: number };
  uFlashColor: { value: Color };
  /** 0 to 1, tints toward uStatusColor. Used for frozen, burning, rusty. */
  uStatus: { value: number };
  uStatusColor: { value: Color };
  uWobble: { value: number };
  /** Strength and color of the light on the edges of forged weapons. */
  uAura: { value: number };
  uAuraColor: { value: Color };
}
export type Matter = MeshStandardMaterial & { matter: MatterControls };

export interface MatterOptions {
  map?: Texture;
  side?: Side;
  /** Jelly movement for slime. */
  wobble?: number;
  aura?: number;
  auraColor?: string;
  /** Built by the forge from small painted pieces, tinted with the color the AI picked. */
  relic?: boolean;
  /** Uses the texture sheets of a painted body made by art/paint.py. */
  painted?: string;
  /** Carved rock instead of armor, cloth and skin. Measured look only. */
  stone?: boolean;
  /** Texture repeats per unit. Measured look only. */
  grain?: number;
  /** Several materials on one body flash and freeze together. */
  controls?: MatterControls;
  /** New clothes from old paint: turns the hue of everything but skin, 0 to 1 is once around the color wheel. */
  dye?: number;
  /** Paints skin in this tone. */
  skin?: string;
  transparent?: boolean;
  opacity?: number;
}

const VERT = /* glsl */ `
#include <common>
attribute vec4 aFx; attribute float aShade;
#ifdef RELIC
attribute vec2 aSheet; varying vec2 vSheet;
#endif
varying vec4 vFx; varying float vShade; varying vec3 vP;
uniform float uWobble; uniform float uTime;
`;
const VERT_MAIN = /* glsl */ `
#include <begin_vertex>
#ifdef RELIC
vSheet = aSheet;
#endif
vFx = aFx; vShade = aShade; vP = position;
if (uWobble > 0.0) {
  float k = sin(position.y * 2.3 + uTime * 5.0) + sin(position.x * 2.9 - uTime * 4.1) + sin(position.z * 2.6 + uTime * 3.7);
  transformed += normalize(position + vec3(0.0001)) * k * 0.035 * uWobble;
}
`;
const FRAG = /* glsl */ `
#include <common>
varying vec4 vFx; varying float vShade; varying vec3 vP;
uniform float uFlash; uniform vec3 uFlashColor; uniform float uStatus; uniform vec3 uStatusColor; uniform float uAura; uniform vec3 uAuraColor; uniform float uTime; uniform vec3 uShadeTint; uniform vec3 uRimTint;
float gMetal = 0.; float gGlow = 0.;
#ifdef PAINTED
uniform sampler2D uLook;
#endif
#ifdef RELIC
varying vec2 vSheet; uniform sampler2D uKit;
#endif
#ifdef DRESSED
uniform float uDye; uniform vec4 uSkin;
// art/paint.py marks skin and faces in the painting: 0.2 is skin, 0.6 keeps its color, 1 is cloth.
vec3 redress(vec3 c, float mark){
  vec3 s = sqrt(max(c, 0.)); float hi = max(s.r, max(s.g, s.b)), lo = min(s.r, min(s.g, s.b)), sat = (hi - lo) / (hi + 1e-4);
  float a = uDye * 6.28318; vec3 k = vec3(.57735); vec3 turned = s * cos(a) + cross(k, s) * sin(a) + k * dot(k, s) * (1. - cos(a));
  s = mix(s, clamp(turned, 0., 1.), step(.001, abs(uDye)) * smoothstep(.12, .3, sat) * smoothstep(.72, .9, mark));
  float tone = dot(s, vec3(.3,.59,.11)) / .64; return mix(s * s, uSkin.rgb * tone * tone, smoothstep(.45, .3, mark) * uSkin.a);
}
#endif
`;

/** Painted bodies use the usual upright texture layout. */
const sheet = (name: string, data = false): Texture => picture(name, data, true);

export function matter(options: MatterOptions = {}): Matter {
  const controls: MatterControls = options.controls ?? {
    uFlash: { value: 0 },
    uFlashColor: { value: new Color(look.shade === "real" ? "#ffd9a0" : "#ffffff") },
    uStatus: { value: 0 },
    uStatusColor: { value: new Color("#a5ecff") },
    uWobble: { value: options.wobble ?? 0 },
    uAura: { value: options.aura ?? 0 },
    uAuraColor: { value: new Color(options.auraColor ?? "#ffb84a") },
  };
  const material = new MeshStandardMaterial({
    vertexColors: true,
    map: options.map ?? null,
    side: options.side ?? FrontSide,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    roughness: 0.42,
    metalness: 0,
  }) as Matter;
  material.matter = controls;
  const own: Record<string, { value: unknown }> = { uGrain: { value: options.grain ?? (options.stone ? 0.33 : 0.62) } };
  const defines: Record<string, string> = {};
  if (options.painted) {
    material.map = sheet(options.painted);
    material.alphaTest = 0.5;
    own.uLook = { value: sheet(`${options.painted}_m`, true) };
    if (shading.normals) {
      material.normalMap = sheet(`${options.painted}_n`, true);
      material.normalScale.set(1.1, 1.1);
    }
    defines.PAINTED = "";
  }
  if (options.relic) {
    if (look.relics) own.uKit = { value: sheet("kit") };
    defines[look.relics ? "RELIC" : "PLAIN"] = "";
  }
  if (options.stone) defines.STONE = "";
  if (options.dye || options.skin) {
    const tone = new Color(options.skin ?? "#ffffff");
    own.uDye = { value: options.dye ?? 0 };
    own.uSkin = { value: [tone.r, tone.g, tone.b, options.skin ? 1 : 0] };
    defines.DRESSED = "";
  }
  material.defines = { ...material.defines, ...defines };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, matterGlobals, shading.uniforms, controls, own);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", VERT + shading.vertex[0]).replace("#include <begin_vertex>", VERT_MAIN + shading.vertex[1]);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", FRAG + shading.head);
    for (const [from, to] of Object.entries(shading.parts)) {
      shader.fragmentShader = shader.fragmentShader.replace(from, () => to.replace("REDRESS", options.dye || options.skin ? "diffuseColor.rgb = redress(diffuseColor.rgb, texture2D(uLook, vMapUv).a);" : ""));
    }
  };
  material.customProgramCacheKey = () => Object.keys(defines).join("-");
  return material;
}

const twins = new WeakMap<Matter, Matter>();
/**
 * The same paint once more. Three.js works out the shader anew each time one paint moves from a bending body to a stiff
 * thing and back, in every frame. With a paint for each of them it never has to.
 */
export function twin(paint: Matter): Matter {
  let t = twins.get(paint);
  if (!t) {
    t = paint.clone() as Matter;
    t.matter = paint.matter;
    t.onBeforeCompile = paint.onBeforeCompile;
    t.customProgramCacheKey = paint.customProgramCacheKey;
    twins.set(paint, t);
  }
  return t;
}
