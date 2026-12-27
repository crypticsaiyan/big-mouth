import { picture } from "../textures";
import type { Shading } from "../matter";

/**
 * Real materials. Scanned scratches, rust pits, leather and weave (CC0, Poly Haven) are projected on from three sides,
 * so nothing needs a texture layout, and forged weapons turn into old relics with light burning in their cracks.
 */
const HEAD = /* glsl */ `
varying vec3 vN0; varying mat3 vTurn;
uniform sampler2D uWear; uniform sampler2D uPit; uniform sampler2D uWeave; uniform sampler2D uHide; uniform sampler2D uRock; uniform sampler2D uRockN; uniform sampler2D uCrack;
uniform float uGrain;
vec3 gW; vec2 gX, gY, gZ; mat3 gDx; mat3 gDy;
vec3 tri(sampler2D t, float s){
  return textureGrad(t, gX*s, gDx[0].xy*s, gDy[0].xy*s).rgb*gW.x + textureGrad(t, gY*s, gDx[1].xy*s, gDy[1].xy*s).rgb*gW.y + textureGrad(t, gZ*s, gDx[2].xy*s, gDy[2].xy*s).rgb*gW.z;
}
vec3 triBump(sampler2D t, float s){
  vec2 a = textureGrad(t, gX*s, gDx[0].xy*s, gDy[0].xy*s).xy*2.-1.; vec2 b = textureGrad(t, gY*s, gDx[1].xy*s, gDy[1].xy*s).xy*2.-1.; vec2 c = textureGrad(t, gZ*s, gDx[2].xy*s, gDy[2].xy*s).xy*2.-1.;
  return vec3(0., a.y, a.x)*gW.x + vec3(b.x, 0., b.y)*gW.y + vec3(c.xy, 0.)*gW.z;
}
vec3 gBump; float gRough; float gShade;
`;
const SURFACE = /* glsl */ `
#include <color_fragment>
{
  vec3 n0 = normalize(vN0);
  gW = pow(abs(n0) + 1e-3, vec3(5.)); gW /= gW.x + gW.y + gW.z;
  vec3 p = vP * uGrain;
  gX = p.zy; gY = p.xz; gZ = p.xy;
  vec3 dx = dFdx(p), dy = dFdy(p);
  gDx = mat3(vec3(dx.zy,0.), vec3(dx.xz,0.), vec3(dx.xy,0.)); gDy = mat3(vec3(dy.zy,0.), vec3(dy.xz,0.), vec3(dy.xy,0.));
  gShade = 1. - vShade;
  #ifdef PAINTED
    vec3 look = texture2D(uLook, vMapUv).rgb;
    float metalish = look.r; gRough = look.g; gMetal = metalish * .8; gGlow = look.b; gBump = vec3(0.);
    diffuseColor.rgb = pow(diffuseColor.rgb, vec3(.92)) * mix(1.05, 1.75, metalish);
  #elif defined(STONE)
    vec3 r = tri(uRock, 1.); vec3 big = tri(uRock, .23);
    diffuseColor.rgb *= mix(vec3(1.), r * 2.1, .85) * mix(.65, 1.25, big.g) * mix(vec3(.62,.66,.6), vec3(1.), smoothstep(.15,.8,gShade));
    gBump = triBump(uRockN, 1.) * 1.3; gMetal = 0.; gRough = .92 - vFx.y * .5;
  #else
    vec3 w = tri(uWear, 1.);
    if (vFx.x > .5) {
      float coarse = tri(uWear, .31).g;
      float rust = smoothstep(.62, .9, w.g * .55 + coarse * .45 + vFx.w * 1.05 - .28 + (1. - gShade) * .22);
      vec3 rustColor = mix(vec3(.075,.026,.012), vec3(.30,.105,.034), w.r * .75 + w.g * .3);
      diffuseColor.rgb = mix(diffuseColor.rgb * mix(.62, 1.12, w.r), rustColor, rust);
      gMetal = 1. - rust * .85;
      gRough = mix(mix(.62, .2, vFx.y) + (.5 - w.r) * .34, .93, rust);
      gBump = triBump(uPit, 1.) * mix(.16, .9, rust);
    } else {
      gMetal = 0.;
      float cloth = smoothstep(.6, .9, vFx.w); float hide = smoothstep(.12, .4, vFx.w) * (1. - cloth);
      diffuseColor.rgb *= mix(1., mix(.45, 1.35, w.b), cloth) * mix(1., mix(.75, 1.12, w.r), hide);
      gRough = mix(.95, .16, vFx.y) + cloth * .1;
      gBump = cloth > .01 ? triBump(uWeave, 1.6) * cloth * .9 : triBump(uHide, 1.1) * (.25 + hide);
    }
    #ifdef RELIC
      vec4 kit = texture2D(uKit, vSheet);
      bool cutFromPainting = vSheet.x > .001;
      if (cutFromPainting) {
        if (kit.a < .5) discard;
        // The painting gives the detail, the forge's color only tints it.
        diffuseColor.rgb = kit.rgb * mix(vec3(1.), diffuseColor.rgb * 1.9, .55);
        gRough = mix(.75, .35, vFx.y); gMetal *= .7;
        float up = dot(kit.rgb, vec3(.5)); vec2 slope = vec2(dFdx(up), dFdy(up));
        gBump = transpose(vTurn) * vec3(-slope * 9., 0.);
      }
      float lum = dot(diffuseColor.rgb, vec3(.3, .59, .11));
      float dent = tri(uRock, .55).g;
      if (!cutFromPainting) diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, .66) * mix(.3, .78, smoothstep(.12, .5, dent)) * vec3(1.04, .98, .9);
      if (!cutFromPainting) gBump += triBump(uRockN, .55) * .55; gRough = clamp(gRough + .12, .22, 1.);
      // Broken once and mended with light, like kintsugi: the joints of the scanned flagstones make the crack pattern.
      float vein = smoothstep(.72, .5, tri(uCrack, .3).r) * smoothstep(.2, .5, dent + .1);
      gGlow = vein * (.75 + .35 * sin(uTime * 3. + vP.y * 6.));
    #endif
  #endif
  REDRESS
  diffuseColor.rgb = mix(diffuseColor.rgb, uStatusColor * (.22 + dot(diffuseColor.rgb, vec3(.5))), uStatus * .8);
  diffuseColor.rgb *= mix(.5, 1., gShade);
}
`;
const NORMAL = /* glsl */ `
#include <normal_fragment_maps>
normal = normalize(normal + vTurn * gBump * .9);
`;
const LIGHT = /* glsl */ `
#include <emissivemap_fragment>
{
  float f = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.6);
  #ifdef RELIC
    totalEmissiveRadiance += uAuraColor * gGlow * 1.5; gGlow = 0.;
  #endif
  totalEmissiveRadiance += diffuseColor.rgb * (vFx.z * 4.5 + gGlow * (7. + 2. * sin(uTime * 7.) + 1.5 * sin(uTime * 17.3))) + uAuraColor * uAura * (f * 1.5 + .05) + uStatusColor * uStatus * (f * .8 + .06);
}
`;
const OUT = /* glsl */ `
outgoingLight = mix(outgoingLight, uFlashColor * (1.2 + outgoingLight), uFlash * .55);
#include <opaque_fragment>
`;
const DARK = "reflectedLight.indirectDiffuse *= gShade; reflectedLight.indirectSpecular *= mix(gShade * gShade, 1., .15); reflectedLight.directDiffuse *= mix(.45, 1., gShade); reflectedLight.directSpecular *= mix(.2, 1., gShade);";

export const real = (): Shading => ({
  uniforms: {
    uWear: { value: picture("wear", true) }, uPit: { value: picture("pit_n", true) }, uWeave: { value: picture("weave_n", true) }, uHide: { value: picture("hide_n", true) },
    uRock: { value: picture("rock") }, uRockN: { value: picture("rock_n", true) }, uCrack: { value: picture("floor_arm", true) },
  },
  head: HEAD,
  vertex: [
    "varying vec3 vN0; varying mat3 vTurn;",
    /* glsl */ `vN0 = normal; vTurn = normalMatrix;
#ifdef USE_INSTANCING
  vP += instanceMatrix[3].xyz;
#endif`,
  ],
  parts: {
    "#include <color_fragment>": SURFACE,
    "#include <roughnessmap_fragment>": "float roughnessFactor = clamp(gRough, .08, 1.);",
    "#include <metalnessmap_fragment>": "float metalnessFactor = gMetal;",
    "#include <normal_fragment_maps>": NORMAL,
    "#include <emissivemap_fragment>": LIGHT,
    "#include <aomap_fragment>": DARK,
    "#include <opaque_fragment>": OUT,
  },
  normals: true,
});
