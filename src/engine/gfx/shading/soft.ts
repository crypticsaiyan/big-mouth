import { Color } from "three";
import type { Shading } from "../matter";
import { LIGHTS } from "./lights";

/** The daylight of the bright looks. Each world sets its own. */
export const daylight = {
  uSkyTint: { value: new Color(0.52, 0.66, 1.0) },
  uFloorTint: { value: new Color(0.62, 0.5, 0.42) },
  uSunTint: { value: new Color(1.0, 0.9, 0.72) },
  uAirTint: { value: new Color(0.75, 0.9, 1.0) },
  /** How shiny plain things are. */
  uPolish: { value: 0.35 },
};

/**
 * Sculpted and hand painted, like a big cartoon adventure: light wraps around round shapes, shadows turn blue instead
 * of gray, the edge of a shadow glows a little warm, and the sky draws a soft line along every silhouette.
 */
const SURFACE = /* glsl */ `
#include <color_fragment>
{
  #ifdef PAINTED
    vec3 look = texture2D(uLook, vMapUv).rgb; gMetal = look.r; gGlow = look.b; gPolish = 1. - look.g;
  #else
    gMetal = step(.5, vFx.x); gGlow = vFx.z; gPolish = max(vFx.y, uPolish);
    #ifdef RELIC
      if (vSheet.x > .001) {
        vec4 kit = texture2D(uKit, vSheet); if (kit.a < .5) discard;
        float ink = dot(kit.rgb, vec3(.3,.59,.11));
        diffuseColor.rgb = mix(kit.rgb, diffuseColor.rgb * clamp(ink * 2.1, 0., 1.5), .72);
      }
    #endif
  #endif
  #ifdef STONE
    // Rows of bricks on every upright wall, one unit long and half a unit tall.
    vec3 flatWay = abs(normalize(cross(dFdx(vP), dFdy(vP)))); vec2 wall = vec2(flatWay.x > flatWay.z ? vP.z : vP.x, vP.y * 2.);
    float line = floor(wall.y); vec2 cell = vec2(wall.x + mod(line, 2.) * .5, wall.y); vec2 near = min(fract(cell), 1. - fract(cell)) * vec2(1., .5); vec2 blur = max(fwidth(wall) * vec2(1., .5), vec2(.012));
    float seam = (1. - smoothstep(.0, blur.x * 1.4, near.x) * smoothstep(.0, blur.y * 1.4, near.y)) * step(flatWay.y, .5) * smoothstep(.5, .08, max(blur.x, blur.y));
    diffuseColor.rgb *= (1. - seam * .3) * (1. + .1 * (fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5) - .5) * step(flatWay.y, .5));
  #endif
  REDRESS
  diffuseColor.rgb = mix(diffuseColor.rgb, uStatusColor * (.35 + dot(diffuseColor.rgb, vec3(.6))), uStatus * .8);
}
`;
const LIGHT = /* glsl */ `
vec3 paint = max(diffuseColor.rgb, vec3(.004));
vec3 raw = reflectedLight.directDiffuse * PI / paint;
float open = 1. - vShade * .75;
vec3 hue = raw / max(max(raw.r, max(raw.g, raw.b)), .001);
float sum = dot(raw, vec3(.3333));
float lit = smoothstep(.0, 1.0, sum / 1.6);
vec3 eyeWay = normalize(vViewPosition); vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
float high = .5 + .5 * dot(normal, up); float facing = clamp(dot(normal, eyeWay), 0., 1.);
vec3 fill = mix(uFloorTint, uSkyTint, smoothstep(.1, .85, high)) * open;
// Paint gets richer, not grayer, where the sun does not reach.
float mid = dot(paint, vec3(.3,.59,.11)); vec3 rich = max(mix(vec3(mid), paint, 1.12), 0.);
vec3 soft = rich * fill * .66 + paint * mix(vec3(1.), hue * uSunTint * 1.1, .8) * lit * .74 * mix(.7, 1., open);
soft += paint * vec3(.5, .12, .02) * lit * (1. - lit) * .4;
soft += paint * hue * smoothstep(2.2, 6., sum) * .8;
// Gloss: a broad highlight, and for metal the sky and the floor mirrored in the paint.
float shine = dot(reflectedLight.directSpecular, vec3(.3333));
soft += uSunTint * smoothstep(.02, .5, shine) * mix(.10, .55, gPolish) * mix(1., 1.4, gMetal);
vec3 away = reflect(-eyeWay, normal); float skyward = dot(away, up);
vec3 mirror = mix(uFloorTint * .55, mix(vec3(1.05), uSkyTint * 1.15, smoothstep(.08, .7, skyward)), smoothstep(-.12, .1, skyward));
soft = mix(soft, paint * mirror * 1.5 + soft * .35, gMetal * .62);
float rim = pow(1. - facing, 3.2);
soft += mix(uAirTint, mirror, .4) * rim * (.12 + .3 * smoothstep(.35, .9, high)) * open * mix(.7, 1.3, gPolish);
soft = mix(soft, paint * (1.5 + 1.3 * gGlow), clamp(gGlow, 0., 1.));
soft += uAuraColor * uAura * pow(1. - facing, 2.2) * .9;
soft += uStatusColor * uStatus * pow(1. - facing, 1.8) * .7;
`;
const OUT = /* glsl */ `
outgoingLight = mix(soft, uFlashColor * 1.6, uFlash * .8);
#include <opaque_fragment>
`;

export const soft: Shading = {
  uniforms: daylight,
  head: "uniform vec3 uSkyTint; uniform vec3 uFloorTint; uniform vec3 uSunTint; uniform vec3 uAirTint; uniform float uPolish; float gPolish = 0.;",
  vertex: ["", ""],
  parts: { "#include <lights_fragment_begin>": LIGHTS, "#include <lights_fragment_maps>": "", "#include <lights_fragment_end>": "", "#include <color_fragment>": SURFACE, "#include <aomap_fragment>": LIGHT, "#include <opaque_fragment>": OUT },
};
