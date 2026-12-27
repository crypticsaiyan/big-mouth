import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, RingGeometry, ShaderMaterial } from "three";
import { matterGlobals } from "../../gfx/matter";
import { daylight } from "../../gfx/shading/soft";
import { picture } from "../../gfx/textures";
import { NOISE, standing } from "../../world/print";

/** Hills of the island: direction in degrees, distance, height, width. */
const HILLS = [[52, 74, 17, 20], [84, 80, 11, 18], [20, 82, 14, 22], [-14, 78, 9, 16], [-48, 76, 19, 21], [-80, 82, 12, 18], [118, 88, 9, 10], [-117, 90, 13, 11], [180, 92, 16, 15]] as const;
const SPOTS = HILLS.map(([a, r, h, w]) => ({ x: Math.sin((a * Math.PI) / 180) * r, z: Math.cos((a * Math.PI) / 180) * r, h, w }));

/** Height of the island. The town in the middle is flat, the beach lies at the edge. */
export function heightAt(x: number, z: number): number {
  const r = Math.hypot(x, z), a = Math.atan2(x, z);
  const shore = 98 + Math.sin(a * 3 + 1) * 8 + Math.sin(a * 5) * 4 - Math.exp(-(((Math.abs(a) - 2.42) / 0.3) ** 2)) * 34;
  let y = 0;
  for (const s of SPOTS) y += s.h * Math.exp(-((x - s.x) ** 2 + (z - s.z) ** 2) / (s.w * s.w));
  y *= Math.min(1, Math.max(0, (r - 42) / 16)) ** 1.5;
  const out = (r - shore) / 14;
  return out <= 0 ? y : y * Math.max(0, 1 - out) - Math.min(4, out * out * 2.4);
}

/** The whole island in one mesh: a stone plaza in the middle, lawn around it, sand at the edge. */
export function island(): Mesh {
  const rings = 64, turns = 128, pos: number[] = [0, 0, 0], index: number[] = [];
  for (let i = 1; i <= rings; i++) for (let k = 0; k < turns; k++) {
    const r = 128 * (i / rings) ** 1.25, a = (k / turns) * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
    pos.push(x, heightAt(x, z), z);
  }
  const at = (i: number, k: number) => (i ? 1 + (i - 1) * turns + (k % turns) : 0);
  for (let i = 0; i < rings; i++) for (let k = 0; k < turns; k++) {
    index.push(at(i, k), at(i + 1, k), at(i + 1, k + 1));
    if (i) index.push(at(i, k), at(i + 1, k + 1), at(i, k + 1));
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new MeshStandardMaterial({ roughness: 0.75 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, standing, matterGlobals, daylight, { uPlaza: { value: picture("plaza", false, true) }, uGrass: { value: picture("grass", false, true) } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWorld;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWorld = (modelMatrix * vec4(position, 1.)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vWorld; uniform vec4 uStand[2]; uniform sampler2D uPlaza; uniform sampler2D uGrass; uniform vec3 uSkyTint; uniform vec3 uSunTint; uniform float uTime; float gShade; ${NOISE}
        // Rows of stones laid around the middle. Returns the paint and how deep the gap is.
        vec4 stones(vec2 g, float r){
          float wide = 1.18, row = floor((r - 9.55) / wide), rr = fract((r - 9.55) / wide) * wide, mid = 9.55 + (row + .5) * wide;
          float n = floor(mid * 6.28318 / (1.35 + .5 * gh(vec2(row, 7.)))); float a = (atan(g.x, g.y) / 6.28318 + .5 + gh(vec2(row, 3.))) * n; a += .22 * sin(a * 2.7 + row) * .5;
          float id = floor(a), along = fract(a) * mid * 6.28318 / n, len = mid * 6.28318 / n; vec2 p = vec2(along - len * .5, rr - wide * .5);
          p += (vec2(gn(g * 1.7), gn(g * 1.7 + 9.)) - .5) * .13; vec2 q = abs(p) - vec2(len, wide) * .5 + .2; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .2;
          float pick = gh(vec2(id, row)); vec3 c = mix(vec3(.86,.55,.31), vec3(.93,.66,.40), pick); c = mix(c, vec3(.80,.40,.24), step(.8, gh(vec2(id, row + 40.))));
          if (row == 4. || row == 5.) c = mix(vec3(.30,.21,.40), vec3(.38,.27,.48), pick);
          c *= .93 + .14 * gn(g * 2.3) ; c *= 1. - .07 * step(.72, gn(g * 6.1));
          float edge = smoothstep(-.17, -.05, d); float side = dot(normalize(p / vec2(len, wide) + 1e-4), vec2(0., -1.));
          c *= 1. + edge * .16 * sin(atan(g.x, g.y) + 2.2); return vec4(c * (1. - edge * .1), smoothstep(-.055, .0, d));
        }`)
      .replace("#include <color_fragment>", /* glsl */ `
        vec2 g = vWorld.xz; float r = length(g); gShade = 1.; vec3 c;
        vec3 lawn = texture2D(uGrass, g / 7.5).rgb; vec3 wide = texture2D(uGrass, g.yx / 31. + .3).rgb; lawn = mix(lawn, wide, .35); lawn *= .86 + .4 * gf(g * .06); lawn = mix(lawn, vec3(.30,.62,.05), .25);
        if (r < 9.55) { c = texture2D(uPlaza, g * vec2(1., -1.) / 20.02 + .5).rgb; }
        else {
          vec4 s = stones(g, r); vec3 gap = mix(vec3(.36,.20,.12), vec3(.16,.30,.04), smoothstep(.45, .7, gn(g * .8)) * smoothstep(12., 22., r)); c = mix(s.rgb, gap, s.a);
          float ragged = 27.6 + (gn(g * .9) - .5) * 1.6 + s.a * .5; vec2 d45 = abs(vec2(g.x + g.y, g.x - g.y)) * .7071; float path = min(d45.x, d45.y);
          float grassy = smoothstep(ragged - .12, ragged + .12, r) * smoothstep(3.3, 3.6, path + (gn(g * 1.3) - .5) * .9); vec3 sand = mix(vec3(.86,.66,.38), vec3(.94,.78,.50), gn(g * 3.)); 
          c = mix(c, sand * .96, smoothstep(ragged - .1, ragged + .1, r) * (1. - smoothstep(3.3, 3.6, path + (gn(g * 1.3) - .5) * .9)) * step(r, 74.)); c = mix(c, lawn, grassy);
          gShade *= mix(1., .72, smoothstep(1.4, 0., abs(r - ragged - .7)) * grassy * .6);
          c = mix(c, sand, smoothstep(.9, .1, vWorld.y + (gn(g * .4) - .5) * .8) * smoothstep(56., 62., r));
          // Steep places show rock.
          float steep = 1. - normalize(cross(dFdx(vWorld), dFdy(vWorld))).y; c = mix(c, vec3(.60,.42,.32) * (.8 + .4 * gn(vec2(vWorld.x + vWorld.z, vWorld.y * 3.) * .5)), smoothstep(.2, .32, steep) * smoothstep(50., 60., r));
        }
        diffuseColor.rgb = c;`)
      .replace("#include <aomap_fragment>", /* glsl */ `
        float power = dot(reflectedLight.directDiffuse * PI / max(diffuseColor.rgb, vec3(.01)), vec3(.3333)); float lit = smoothstep(0., 1.6, power);
        for (int i = 0; i < 2; i++) { vec4 s = uStand[i]; if (s.z > 0.) gShade *= mix(.58, 1., smoothstep(s.w * .3, s.w * 1.25, length(vWorld.xz - s.xy))); }
        // Shadows of clouds drift over the island.
        lit *= mix(1., .45, smoothstep(.52, .66, gf(vWorld.xz * .018 + uTime * .012)) * smoothstep(22., 40., length(vWorld.xz)));
        vec3 ground = diffuseColor.rgb * (uSkyTint * .60 + uSunTint * lit * .78) * gShade; ground += diffuseColor.rgb * vec3(.4,.1,.02) * lit * (1. - lit); ground += diffuseColor.rgb * max(power - 1.8, 0.) * .5;`)
      .replace("#include <opaque_fragment>", "outgoingLight = ground;\n#include <opaque_fragment>");
  };
  const mesh = new Mesh(g, m);
  mesh.receiveShadow = true;
  return mesh;
}

/** The sea, with foam where it meets the sand. */
export function sea(): Mesh {
  const mesh = new Mesh(new RingGeometry(50, 420, 96, 10).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms: { uTime: matterGlobals.uTime },
    vertexShader: "varying vec3 vP; varying float vD; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; vec4 v=viewMatrix*vec4(vP,1.); vD=length(v.xyz); gl_Position=projectionMatrix*v; }",
    fragmentShader: /* glsl */ `
      varying vec3 vP; varying float vD; uniform float uTime; ${NOISE}
      void main(){
        vec2 g = vP.xz; float r = length(g), a = atan(g.x, g.y); float shore = 98. + sin(a * 3. + 1.) * 8. + sin(a * 5.) * 4. - exp(-pow((abs(a) - 2.42) / .3, 2.)) * 34. + 9.; float off = r - shore;
        vec3 c = mix(vec3(.10,.80,.78), vec3(.02,.42,.78), smoothstep(0., 60., off)); c = mix(c, vec3(.02,.26,.66), smoothstep(60., 220., off));
        float wave = gn(g * vec2(.16,.4) + vec2(uTime * .25, uTime * .1)) * .6 + gn(g * vec2(.5,.9) - uTime * .3) * .4; c += vec3(.10,.16,.16) * smoothstep(.55, .75, wave); c -= vec3(.0,.05,.06) * smoothstep(.4, .2, wave);
        float lap = fract(off * .12 - uTime * .12) ; float foam = smoothstep(.82, .95, lap + (gn(g * .5) - .5) * .4) * smoothstep(16., 0., off); foam = max(foam, smoothstep(2.4, .2, off + (gn(g * .6 + uTime * .3) - .5) * 3.)); c = mix(c, vec3(1.), foam * .85);
        c += vec3(1.,.95,.8) * step(.965, gn(g * 1.1 + uTime * .8)) * .5 * smoothstep(10., 60., off);
        c = mix(c, vec3(.62,.85,1.), smoothstep(120., 380., vD) * .75); gl_FragColor = vec4(c, 1.);
      }`,
  }));
  mesh.position.y = -1.1;
  return mesh;
}
