import { look } from "../looks/look";
import { Color, CustomBlending, Group, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, RingGeometry, ShaderMaterial, Vector2, Vector4 } from "three";
import { P } from "../gfx/palette";

const NOISE = `float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }`;
const VERT = "varying vec2 vP; varying vec2 vW; uniform vec2 uSize; void main(){ vP=vec2(position.x*uSize.x, position.z*uSize.y); vec4 w=modelMatrix*vec4(vP.x,0.,vP.y,1.); vW=w.xz; gl_Position=projectionMatrix*viewMatrix*w; }";
/** Hazard paint: a crisp red outline at once, then stripes that fill it. When the filling reaches the edge, the blow lands. */
const FRAG = `varying vec2 vP; varying vec2 vW; uniform float uK; uniform float uTime; uniform int uShape; uniform vec4 uBox; uniform float uSure;
${NOISE}
float in0(float d){ return clamp(.5-d/max(fwidth(d),1e-5),0.,1.); }
void main(){
  float d; float run; float r=length(vP);
  if (uShape==0) { vec2 q=vec2(abs(vP.x)-uBox.x, abs(vP.y-(uBox.y+uBox.z)*.5)-(uBox.z-uBox.y)*.5); d=max(q.x,q.y); run=(vP.y-uBox.y)/(uBox.z-uBox.y); }
  else if (uShape==1) { d=r-uBox.x; run=r/uBox.x; }
  else { float a=abs(atan(vP.x,vP.y)); d=max(max(uBox.y-r, r-uBox.z), (a-uBox.x)*r); run=(r-uBox.y)/(uBox.z-uBox.y); }
  float inside=in0(d); if(inside<.004) discard;
  float t=floor(uTime*12.)/12.; float full=in0((run-uK)*3.); float stripe=in0(abs(fract((vW.x+vW.y)*.55-t*.9)-.5)-.25);
  float line=in0(-d-.10); float front=in0(abs(run-uK)*4.-.07); float hot=step(.82,uK)*step(.5,fract(uTime*9.));
  vec3 red=mix(vec3(1.,.07,.05),vec3(.42,.05,1.),uSure), amber=mix(vec3(1.,.42,.05),vec3(.78,.22,1.),uSure);
  vec3 c=mix(red*.8,mix(red,amber,stripe),full); float a=mix(.5+.16*stripe,.78,full);
  float ink=in0(-d-.24); c=mix(c,mix(vec3(.35,.0,.02),vec3(.1,.0,.3),uSure),ink); a=max(a,ink*.9); c=mix(c,vec3(1.5,1.25,.9),max(line,front)); a=max(a,max(line,front)); c=mix(c,vec3(1.8,1.6,1.3),hot*.5*full); a*=smoothstep(0.,.06,uK)*inside;
  gl_FragColor=vec4(c*a,a);
}`;
const quad = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

/** One danger zone that can follow the boss or the hero until the attack commits. */
export interface Mark {
  place(x: number, z: number, angle?: number): void;
}

/** Everything drawn on the floor during a fight: danger zones and the shock waves you jump over. */
export class Marks {
  readonly root = new Group();
  private skipped = 0;
  private step = 0;
  private live: { mesh: Mesh<PlaneGeometry, ShaderMaterial>; time: number; life: number }[] = [];
  private waves: { mesh: Mesh<RingGeometry, ShaderMaterial>; last: number }[] = [];

  private add(shape: 0 | 1 | 2, box: Vector4, half: [x: number, z: number], life: number, sure = false): Mark {
    const mesh = new Mesh(quad, new ShaderMaterial({
      transparent: true, depthWrite: false, premultipliedAlpha: true, vertexShader: VERT, fragmentShader: FRAG, polygonOffset: true, polygonOffsetFactor: -2,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      uniforms: { uK: { value: 0 }, uTime: { value: 0 }, uShape: { value: shape }, uBox: { value: box }, uSure: { value: sure ? 1 : 0 }, uSize: { value: new Vector2(...half) } },
    }));
    mesh.position.y = 0.04;
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    this.live.push({ mesh, time: -this.skipped, life });
    return {
      place(x, z, angle = 0) {
        mesh.position.set(x, 0.04, z);
        mesh.rotation.y = angle;
      },
    };
  }

  /** A strip that starts `from` meters ahead. */
  lane = (width: number, from: number, to: number, life: number): Mark => this.add(0, new Vector4(width / 2, from, to, 0), [width / 2 + 0.3, to + 0.3], life);
  /** `sure` paints it violet: nobody gets out of this one. */
  circle = (radius: number, life: number, sure = false): Mark => this.add(1, new Vector4(radius, 0, 0, 0), [radius + 0.3, radius + 0.3], life, sure);
  /** Part of a ring. `spread` is the angle to each side. */
  arc = (inner: number, outer: number, spread: number, life: number): Mark => this.add(2, new Vector4(spread, inner, outer, 0), [outer + 0.3, outer + 0.3], life);

  /** Draws a running shock wave at this size. Call it every frame while the wave lives. */
  wave(slot: number, x: number, z: number, radius: number, fade: number, sure = false): void {
    let w = this.waves[slot];
    if (!w) {
      const material = new ShaderMaterial({
        transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { uColor: { value: new Color(P.bulb) }, uFade: { value: 1 }, uR: { value: 1 }, uSure: { value: 0 } },
        vertexShader: "varying vec3 vP; varying vec3 vW; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
        fragmentShader: `varying vec3 vP; varying vec3 vW; uniform vec3 uColor; uniform float uFade; uniform float uR; uniform float uSure;
          ${NOISE}
          float in0(float d){ return clamp(.5-d/max(fwidth(d),1e-5),0.,1.); }
          void main(){ float back=(1.-length(vP.xz))*uR; float a=atan(vP.z,vP.x)*12.; float tooth=.35+.5*n(vec2(a*1.6,floor(uR*5.)))+.4*pow(abs(fract(a*.5)-.5)*2.,2.);
            float body=in0(back-tooth*(.5+.5*uFade)); float heart=in0(back-tooth*.32); float ink=in0(back-tooth*(.5+.5*uFade)-.09); if(ink<.01) discard;
            vec3 c=mix(${look.shade === "cel" ? "vec3(.012,.006,.032)" : "vec3(.42,.05,.01)"},mix(vec3(1.,.32,.06),vec3(.55,.1,1.),uSure)*1.2,body); c=mix(c,mix(vec3(2.,1.7,1.1),vec3(1.7,1.2,2.),uSure),heart); gl_FragColor=vec4(c*uFade*ink,ink*uFade); }`,
      });
      w = this.waves[slot] = { mesh: new Mesh(new RingGeometry(0.4, 1, 96, 1).rotateX(-Math.PI / 2), material), last: 0 };
      w.mesh.renderOrder = 2;
      this.root.add(w.mesh);
    }
    w.last = this.step;
    w.mesh.position.set(x, 0.06, z);
    w.mesh.scale.set(radius, 1, radius);
    w.mesh.material.uniforms.uFade!.value = fade;
    w.mesh.material.uniforms.uR!.value = radius;
    w.mesh.material.uniforms.uSure!.value = sure ? 1 : 0;
  }

  clear(): void {
    for (const { mesh } of this.live) {
      mesh.removeFromParent();
      mesh.material.dispose();
    }
    this.live.length = this.skipped = 0;
    for (const w of this.waves) if (w) w.last = -1;
  }

  /** A newly painted warning only ages from the step that made it. */
  skip(dt: number): void {
    this.skipped += dt;
    this.step++;
  }

  update(dt: number, t: number): void {
    dt += this.skipped;
    let n = 0;
    for (const m of this.live) {
      m.time += dt;
      m.mesh.material.uniforms.uK!.value = Math.min(1, m.time / m.life);
      m.mesh.material.uniforms.uTime!.value = t;
      if (m.time < m.life + 0.1) this.live[n++] = m;
      else {
        m.mesh.removeFromParent();
        m.mesh.material.dispose();
      }
    }
    this.live.length = n;
    for (const w of this.waves) if (w) w.mesh.visible = w.last === this.step;
    this.step++;
    this.skipped = 0;
  }
}
