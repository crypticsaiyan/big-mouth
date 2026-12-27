import type { Shading } from "../matter";

/** Drawn like a cinema anime cel: one flat color, one crisp shadow with a violet tint, a hard highlight on metal and a thin rim of evening light. */
const SURFACE = /* glsl */ `
#include <color_fragment>
{
  #ifdef PAINTED
    vec3 look = texture2D(uLook, vMapUv).rgb; gMetal = look.r; gGlow = look.b;
  #else
    gMetal = step(.5, vFx.x); gGlow = vFx.z;
    #ifdef RELIC
      if (vSheet.x > .001) {
        vec4 kit = texture2D(uKit, vSheet); if (kit.a < .5) discard;
        // The painting brings lines and shapes, the forge's color brings the paint.
        float ink = dot(kit.rgb, vec3(.3,.59,.11));
        diffuseColor.rgb = mix(kit.rgb, diffuseColor.rgb * clamp(ink * 2.1, 0., 1.5), .72);
      }
    #endif
  #endif
  REDRESS
  diffuseColor.rgb = mix(diffuseColor.rgb, uStatusColor * (.35 + dot(diffuseColor.rgb, vec3(.6))), uStatus * .8);
}
`;
/** Everything three.js worked out about light is boiled down to one number, then cut into bands. */
const CEL = /* glsl */ `
vec3 celPaint = max(diffuseColor.rgb, vec3(.012));
vec3 celRaw = reflectedLight.directDiffuse * PI / celPaint;
float celSum = dot(celRaw, vec3(.3333)) * mix(.45, 1., smoothstep(.75, .1, vShade));
vec3 celHue = celRaw / max(max(celRaw.r, max(celRaw.g, celRaw.b)), .001);
float celLit = smoothstep(.30, .335, celSum);
float celHot = smoothstep(1.5, 1.6, celSum);
float celSpec = smoothstep(.10, .14, dot(reflectedLight.directSpecular, vec3(.3333))) * gMetal;
vec3 celEye = normalize(vViewPosition);
float celFacing = clamp(abs(dot(normal, celEye)), 0., 1.);
float celRim = smoothstep(.70, .76, 1. - celFacing) * smoothstep(-.1, .35, normal.y + normal.x * -.35);
vec3 cel = celPaint * mix(uShadeTint, mix(vec3(1.), celHue, .45) * 1.04, celLit);
cel += celPaint * celHue * celHot * .5;
cel += vec3(1., .96, .9) * celSpec * .55;
cel += uRimTint * celRim * (.16 + .5 * celPaint) * (.55 + .45 * celLit);
cel = mix(cel, celPaint * (1.5 + 1.1 * gGlow), clamp(gGlow, 0., 1.));
cel += uAuraColor * uAura * (smoothstep(.5, .62, 1. - celFacing) * .8);
cel += uStatusColor * uStatus * smoothstep(.55, .62, 1. - celFacing) * .7;
`;
const OUT = /* glsl */ `
outgoingLight = mix(cel, uFlashColor * 1.6, uFlash * .85);
#include <opaque_fragment>
`;

export const cel: Shading = {
  uniforms: {},
  head: "",
  vertex: ["", ""],
  parts: { "#include <color_fragment>": SURFACE, "#include <aomap_fragment>": CEL, "#include <opaque_fragment>": OUT },
};
