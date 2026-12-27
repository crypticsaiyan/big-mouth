import { AdditiveBlending, Color, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, PointLight, ShaderMaterial, type Vector3 } from "three";

const VERT = /* glsl */ `
attribute float aSeed; varying vec2 vUv; varying float vSeed; varying float vNear;
void main(){
  vUv = uv; vSeed = aSeed;
  vec4 c = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.); vec2 s = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
  // Stands upright and turns to the camera.
  vec3 f = normalize(vec3(cameraPosition.x - c.x, 0., cameraPosition.z - c.z)); vec3 r = vec3(f.z, 0., -f.x);
  c.xyz += r * position.x * s.x + vec3(0.,1.,0.) * position.y * s.y + f * .3;
  // A flame right in front of the lens would hide the fight.
  vNear = smoothstep(2.5, 5.5, distance(cameraPosition, c.xyz));
  gl_Position = projectionMatrix * viewMatrix * c;
}`;
const FRAG = /* glsl */ `
varying vec2 vUv; varying float vSeed; varying float vNear; uniform float uTime;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return n(p)*.5+n(p*2.03+3.)*.27+n(p*4.1+9.)*.15+n(p*8.2)*.08; }
void main(){
  float t = uTime * 1.5 + vSeed * 37.; vec2 p = vec2(vUv.x*2.-1., vUv.y);
  p.x += (fb(vec2(p.y*2.2 - t*1.3, vSeed*9.)) - .5) * 1.1 * p.y;
  float body = 1. - pow(abs(p.x) / (mix(.62, .08, pow(max(p.y, 0.), .75)) + .02), 1.6);
  float tongues = fb(vec2(p.x*3.2 + vSeed*5., p.y*2.4 - t*2.1));
  float k = body * 1.15 + (tongues - .55) * 2.1 - p.y * .75; k *= smoothstep(0., .07, vUv.y);
  if (k < .02) discard;
  vec3 c = mix(vec3(.75,.09,.01), vec3(2.2,.62,.08), smoothstep(.05,.45,k)); c = mix(c, vec3(4.2,2.3,.75), smoothstep(.45,1.1,k));
  gl_FragColor = vec4(c * smoothstep(0.,.3,k) * vNear, 1.);
}`;
const SPARK = /* glsl */ `
attribute float aSeed; uniform float uTime; varying float vLife; varying vec2 vUv;
void main(){
  float life = fract(uTime * (.22 + fract(aSeed*7.13)*.2) + aSeed); vLife = life; vUv = uv;
  vec4 c = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
  float a = aSeed * 40. + life * 5.; c.xyz += vec3(sin(a) * life * 1.1 + life * 1.4, life * 4.6, cos(a*1.3) * life * 1.1);
  vec4 v = viewMatrix * c; v.xy += position.xy * .055 * (1. - life * .6); gl_Position = projectionMatrix * v;
}`;

/** Real-looking flames with sparks. Two lights move to whichever fires matter most. */
export class Fires {
  readonly root = new Group();
  private uTime = { value: 0 };
  private lights: { light: PointLight; base: number; seed: number }[] = [];

  constructor(spots: { at: Vector3; size: number }[], lit: number[]) {
    const seeds = (n: number) => new InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => (i * 0.618) % 1), 1);
    const plane = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
    plane.setAttribute("aSeed", seeds(spots.length));
    const flames = new InstancedMesh(plane, new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime: this.uTime }, transparent: true, depthWrite: false, blending: AdditiveBlending }), spots.length);
    spots.forEach((s, i) => flames.setMatrixAt(i, new Matrix4().makeScale(s.size * 1.1, s.size * 1.9, 1).setPosition(s.at)));
    const PER = 9;
    const dot = new PlaneGeometry(1, 1);
    dot.setAttribute("aSeed", seeds(spots.length * PER));
    const sparks = new InstancedMesh(
      dot,
      new ShaderMaterial({
        vertexShader: SPARK, uniforms: { uTime: this.uTime }, transparent: true, depthWrite: false, blending: AdditiveBlending,
        fragmentShader: "varying float vLife; varying vec2 vUv; void main(){ float d=length(vUv-.5)*2.; float a=smoothstep(1.,.2,d)*(1.-vLife)*step(.02,vLife); gl_FragColor=vec4(vec3(4.,1.5,.35)*a,1.); }",
      }),
      spots.length * PER,
    );
    for (let i = 0; i < spots.length * PER; i++) sparks.setMatrixAt(i, new Matrix4().setPosition(spots[Math.floor(i / PER)]!.at));
    for (const m of [flames, sparks]) {
      m.frustumCulled = false;
      m.renderOrder = 4;
      this.root.add(m);
    }
    for (const i of lit) {
      const { at, size } = spots[i]!;
      const light = new PointLight(new Color("#ff9c55"), 0, 20, 1.6);
      light.position.set(at.x * 0.96, at.y + size, at.z * 0.96);
      this.root.add(light);
      this.lights.push({ light, base: 17 * size, seed: i });
    }
  }

  update(t: number): void {
    this.uTime.value = t;
    for (const { light, base, seed } of this.lights) light.intensity = base * (0.82 + 0.12 * Math.sin(t * 11 + seed * 3) + 0.1 * Math.sin(t * 23.7 + seed));
  }
}
