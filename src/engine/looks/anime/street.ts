import { CircleGeometry, Mesh, MeshStandardMaterial } from "three";
import { matterGlobals } from "../../gfx/matter";
import { reflection } from "../../world/mirror";
import { grin, NOISE, standing } from "../../world/print";

/** Wet asphalt with crossings, road paint and puddles that mirror the neon. */
export function street(radius: number): Mesh {
  const material = new MeshStandardMaterial({ color: "#ffffff", roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, standing, reflection, matterGlobals, { uGrin: { value: grin() } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWorld;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWorld = (modelMatrix * vec4(position, 1.)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vWorld; uniform vec4 uStand[2]; uniform sampler2D uMirror; uniform mat4 uMirrorAt; uniform sampler2D uGrin; uniform vec3 uShadeTint; float gWet; vec3 gGlow;${NOISE}
        float edge(float d, float w){ return 1. - smoothstep(-w, w, d); }`)
      .replace("#include <color_fragment>", /* glsl */ `
        vec2 g = vWorld.xz; float r = length(g); float w = max(fwidth(g.x) + fwidth(g.y), .004) * .6;
        float grit = gn(g * 9.) * .5 + gn(g * 23.) * .5; float big = gf(g * .17);
        // Asphalt in three flat tones, like a painted background.
        vec3 road = mix(vec3(.034,.030,.062), vec3(.056,.048,.092), smoothstep(.45,.5,big)); road = mix(road, vec3(.022,.019,.042), smoothstep(.62,.645,gf(g*.33+9.)));
        road *= .9 + .2 * step(.55, grit);
        // Sidewalk tiles beyond the curb, except where four streets lead out.
        vec2 q = abs(g); float lane = min(q.x, q.y); vec2 d45 = abs(vec2(g.x + g.y, g.x - g.y)) * .7071; float out4 = min(d45.x, d45.y);
        float walk = smoothstep(25.6 - w, 25.6 + w, r) * smoothstep(8. - w, 8. + w, out4);
        vec2 tile = g / 1.2; vec2 f = abs(fract(tile) - .5); float seam = step(.47, max(f.x, f.y));
        vec3 pave = mix(vec3(.17,.14,.24), vec3(.21,.17,.28), step(.5, gh(floor(tile)))) * (1. - seam * .45);
        road = mix(road, pave, walk); road = mix(road, vec3(.36,.31,.42), edge(abs(r - 25.6) - .16, w) * smoothstep(8. - w, 8. + w, out4));
        // Road paint: the ring, four crossings, the grin.
        float worn = smoothstep(.34, .4, gn(g * 5.1) * .5 + gn(g * 1.3 + 5.) * .5 + .1);
        float ring = edge(abs(r - 11.3) - .13, w) + edge(abs(r - 11.75) - .05, w);
        vec2 e = q.x > q.y ? vec2(q.x, g.y) : vec2(q.y, g.x);
        float zebra = edge(abs(fract(e.y / 1.5) - .5) * 1.5 - .42, w) * edge(abs(e.x - 15.1) - 1.9, w) * edge(abs(e.y) - 8.6, w);
        vec2 dg = vec2(g.x + g.y, g.x - g.y) * .7071; vec2 de = d45.x > d45.y ? vec2(d45.x, dg.y) : vec2(d45.y, dg.x);
        float stop = edge(abs(de.x - 17.6) - .16, w) * edge(abs(de.y) - 5.2, w) + edge(abs(de.y) - .07, w) * step(24., de.x) * step(.45, fract(de.x / 5.));
        vec3 paint = vec3(.80,.77,.86); float painted = clamp(ring + zebra + stop, 0., 1.) * worn;
        road = mix(road, paint, painted * .93);
        vec2 gu = vec2(g.x / 8.8 + .5, .5 - g.y / 4.4); if (gu.x > 0. && gu.x < 1. && gu.y > 0. && gu.y < 1.) { vec4 mouth = texture2D(uGrin, gu); road = mix(road, mouth.rgb * .86, mouth.a * mix(.82, 1., worn)); }
        // Tire marks and cracks, thin dark lines.
        float crack = smoothstep(.018, .0, abs(gf(g * .52 + 3.) - .5)) * step(.52, gn(g * .3 + 21.)); road *= 1. - crack * .6;
        gWet = mix(.34, 1., smoothstep(.47, .5, gf(g * .21 + 40.))) * (1. - walk * .55) * (1. - painted * .45);
        diffuseColor.rgb = road;`)
      .replace("#include <aomap_fragment>", /* glsl */ `
        float lit = smoothstep(.28, .34, dot(reflectedLight.directDiffuse * PI / max(diffuseColor.rgb, vec3(.01)), vec3(.3333)));
        float under = 1.;
        for (int i = 0; i < 2; i++) { vec4 s = uStand[i]; if (s.z > 0.) under *= mix(.45, 1., smoothstep(s.w * .9, s.w * 1.05, length((vWorld.xz - s.xy) * vec2(1., 1.2)))); }
        vec3 ground = diffuseColor.rgb * mix(uShadeTint, vec3(1.18, 1.08, 1.12), lit) * under;
        // Reflections smear downward on wet ground, so a few looks are taken along the way to the lens.
        vec4 at = uMirrorAt * vec4(vWorld, 1.); vec2 mu = at.xy / at.w; vec2 shake = (vec2(gn(vWorld.xz * 6.), gn(vWorld.xz * 6. + 31.)) - .5) * vec2(.010, .03) * (1.35 - gWet);
        vec3 sum = vec3(0.); for (int i = 0; i < 5; i++) { float k = float(i) - 2.; sum += min(texture2D(uMirror, mu + shake + vec2(0., k * .011 * (1.5 - gWet))).rgb, vec3(4.)); }
        vec3 mirror = sum / 5.; vec3 eye = normalize(cameraPosition - vWorld); float graze = pow(1. - max(eye.y, 0.), 3.);
        gGlow = mirror * gWet * (.24 + .62 * graze);
        gGlow = mix(gGlow, vec3(0.), smoothstep(60., 95., length(vWorld.xz)));`)
      .replace("#include <opaque_fragment>", /* glsl */ `
        vec3 far = vec3(.42,.20,.40); float haze = 1. - exp(-pow(length(vViewPosition) * .0105, 2.4));
        outgoingLight = mix(ground * (1. - gWet * .25) + gGlow, far, haze * .8);
        #include <opaque_fragment>`);
  };
  const mesh = new Mesh(new CircleGeometry(radius, 96).rotateX(-Math.PI / 2), material);
  mesh.receiveShadow = true;
  return mesh;
}
