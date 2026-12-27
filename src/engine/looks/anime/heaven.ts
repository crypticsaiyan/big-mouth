import { BackSide, Mesh, MirroredRepeatWrapping, ShaderMaterial, SphereGeometry } from "three";
import { picture } from "../../gfx/textures";
import { NOISE } from "../../world/print";

/** The painted evening sky and, at its foot, the far city as flat blue silhouettes with lit windows. */
export function heaven(): Mesh {
  const map = picture("dusk", false, true);
  map.wrapS = MirroredRepeatWrapping;
  const mesh = new Mesh(new SphereGeometry(300, 48, 24), new ShaderMaterial({
    side: BackSide, depthWrite: false,
    uniforms: { uMap: { value: map }, uTime: { value: 0 } },
    vertexShader: "varying vec3 vP; void main(){ vP=position; vec4 v=viewMatrix*vec4(position+cameraPosition,1.); gl_Position=projectionMatrix*v; }",
    fragmentShader: /* glsl */ `
      varying vec3 vP; uniform sampler2D uMap; uniform float uTime; ${NOISE}
      // One row of far houses: their height is a random step function of the direction.
      vec3 row(vec3 sky, float a, float y, float cells, float low, float high, vec3 wall, vec3 lamp, float seed){
        float x = a * cells; float id = floor(x); float n = gh(vec2(id, seed)); float top = low + (high - low) * n * n; float split = step(.55, gh(vec2(id, seed + 4.)));
        top *= 1. - .22 * split * step(.5, fract(x)); top += step(.8, gh(vec2(id, seed + 9.))) * step(abs(fract(x) - .5), .02) * .035;
        if (y > top) return sky;
        vec2 cell = vec2(floor(fract(x) * 9.), floor(y * 260.)); vec2 inner = vec2(fract(fract(x) * 9.), fract(y * 260.));
        float on = step(.62, gh(cell + id * 7. + seed)) * step(.25, inner.x) * step(inner.x, .8) * step(.3, inner.y) * step(inner.y, .75);
        return mix(wall, lamp * (.7 + .6 * gh(cell + seed)), on);
      }
      void main(){
        vec3 d = normalize(vP); float a = atan(d.x, -d.z) / 6.28318 + .5; float up = asin(clamp(d.y, -1., 1.));
        vec3 c = texture2D(uMap, vec2(a * 2. + .18 + uTime * .0004, clamp((up + .02) / 1.02, .004, .996))).rgb;
        c = mix(c, vec3(.012,.02,.16), smoothstep(.8, 1.1, up));
        float hot = smoothstep(.62, 1., max(c.r, c.g)); c += c * hot * .22;
        c = row(c, a, up, 90., .05, .21, vec3(.30,.13,.33), vec3(1.,.62,.42), 1.);
        c = row(c, a + .013, up, 62., .03, .165, vec3(.135,.07,.25), vec3(1.2,.72,.36), 21.);
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}
