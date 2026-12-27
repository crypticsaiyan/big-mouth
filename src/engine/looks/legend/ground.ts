import { CircleGeometry, Mesh, MeshStandardMaterial } from "three";
import { NOISE, standing } from "../../world/print";
import { picture } from "../../gfx/textures";

/** Rain-wet flagstones with mud blown into the corners and puddles that mirror the sky. */
export function ground(radius: number): Mesh {
  const material = new MeshStandardMaterial({ color: "#ffffff" });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, standing, {
      uFloor: { value: picture("floor") }, uFloorN: { value: picture("floor_n", true) }, uFloorA: { value: picture("floor_arm", true) },
      uMud: { value: picture("mud") }, uMudN: { value: picture("mud_n", true) },
    });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vG; varying vec3 vWorld;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvG = vec2(position.x, -position.z); vWorld = (modelMatrix * vec4(position, 1.)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec2 vG; uniform vec4 uStand[2]; varying vec3 vWorld; uniform sampler2D uFloor, uFloorN, uFloorA, uMud, uMudN; vec3 gN; float gR; float gAO; float gWet;${NOISE}`)
      .replace(
        "#include <color_fragment>",
        `
        vec2 u = vG / 5.6;
        vec3 stone = texture2D(uFloor, u).rgb; vec3 arm = texture2D(uFloorA, u).rgb; vec3 sn = texture2D(uFloorN, u).xyz * 2. - 1.;
        float big = gf(vG * .16); float r = length(vG);
        stone = mix(vec3(dot(stone, vec3(.33))), stone, .55) * mix(.55, 1.35, big) * vec3(.95, .98, 1.);
        vec2 mu = vG / 4.1; vec3 mud = texture2D(uMud, mu).rgb * vec3(1.15, 1.02, .86); vec3 mn = texture2D(uMudN, mu).xyz * 2. - 1.;
        // Dirt settles in the joints first, then spreads.
        float cover = smoothstep(.5, .66, gf(vG * .3 + 11.) + smoothstep(11., 19., r) * .28 + (1. - arm.r) * .3 - .1);
        float wet = smoothstep(.47, .58, gf(vG * .24 + 40.) - cover * .06 + (.5 - arm.r) * .12) * (1. - smoothstep(15., 19., r)) * smoothstep(2.6, 5., r + 1.6 * gn(vG * .7));
        vec3 c = mix(stone, mud, cover);
        gN = normalize(mix(mix(sn, mn, cover) * vec3(1.5, 1.5, 1.), vec3(0., 0., 1.), wet * .92));
        gR = mix(mix(arm.g * .8, .95, cover * .8), .13, wet); gAO = mix(arm.r, 1., wet);
        gWet = wet; diffuseColor.rgb = c * mix(.9, .3, wet);`,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(gR, .04, 1.);")
      .replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(gN.x, gN.z, -gN.y, 0.)).xyz);")
      .replace("#include <aomap_fragment>", `reflectedLight.indirectDiffuse *= gAO;
        vec3 away = normalize(vWorld - cameraPosition); away.y = -away.y;
        for (int i = 0; i < 2; i++) {
          vec4 s = uStand[i]; vec2 d = s.xy - vWorld.xz; float run = length(away.xz) + 1e-4; vec2 dir = away.xz / run;
          float along = dot(d, dir); float miss = abs(d.x * dir.y - d.y * dir.x); float high = along * away.y / run;
          float wide = s.w * mix(.55, 1., smoothstep(0., .45, high / max(s.z, .01))) * mix(1., .4, smoothstep(.78, .92, high / max(s.z, .01)));
          float seen = step(0., along) * smoothstep(wide + .18, wide - .12, miss) * smoothstep(s.z, s.z * .94, high);
          reflectedLight.indirectSpecular *= 1. - .82 * seen * step(.01, s.z);
          float near = s.z > .01 ? exp(-dot(d, d) / (s.w * s.w * .8)) : 0.;
          reflectedLight.indirectDiffuse *= 1. - .92 * near; reflectedLight.directDiffuse *= 1. - .62 * near; reflectedLight.indirectSpecular *= 1. - .5 * near;
        } reflectedLight.indirectSpecular *= gAO; reflectedLight.directSpecular *= mix(1., .16, gWet);`);
  };
  const mesh = new Mesh(new CircleGeometry(radius, 64).rotateX(-Math.PI / 2), material);
  mesh.receiveShadow = true;
  return mesh;
}
