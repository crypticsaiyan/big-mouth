import { Color, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial } from "three";

/** Low fog in soft drifting sheets that always face the camera. Thin near the lens so the fight stays clear. */
export class Mist {
  readonly root = new Group();
  private uTime = { value: 0 };

  constructor() {
    const spots: [x: number, z: number, w: number, h: number, a: number][] = [
      [0, -13, 40, 5, 0.4], [-13, -9, 26, 4.4, 0.36], [13, -9, 26, 4.4, 0.36], [-17, 3, 24, 4, 0.34], [17, 3, 24, 4, 0.34], [0, -6.5, 26, 2.6, 0.2], [-9, -1, 18, 2, 0.14], [9, -1, 18, 2, 0.14],
      [0, 17, 40, 4, 0.36], [0, -24, 70, 13, 0.34],
    ];
    spots.forEach(([x, z, w, h, a], i) => {
      const m = new Mesh(
        new PlaneGeometry(w, h),
        new ShaderMaterial({
          transparent: true, depthWrite: false, side: DoubleSide,
          uniforms: { uTime: this.uTime, uSeed: { value: i * 5.3 }, uAlpha: { value: a }, uColor: { value: new Color("#8f8f8c") } },
          vertexShader: `varying vec2 vUv; varying float vD; varying vec3 vW;
            void main(){ vUv=uv; vec4 c=modelMatrix*vec4(0.,0.,0.,1.); vec3 f=normalize(vec3(cameraPosition.x-c.x,0.,cameraPosition.z-c.z)); vec3 r=vec3(f.z,0.,-f.x); c.xyz+=r*position.x+vec3(0.,position.y,0.); vW=c.xyz; vec4 v=viewMatrix*c; vD=-v.z; gl_Position=projectionMatrix*v; }`,
          fragmentShader: `varying vec2 vUv; varying float vD; varying vec3 vW; uniform float uTime,uSeed,uAlpha; uniform vec3 uColor;
            float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
            float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
            void main(){ vec2 p=vec2(vUv.x*4.+uSeed+uTime*.035, vUv.y*1.5-uTime*.012+uSeed); float f=n(p)*.5+n(p*2.1+uTime*.04)*.3+n(p*4.7)*.2;
              float e=smoothstep(0.,.25,vUv.x)*smoothstep(1.,.75,vUv.x)*smoothstep(0.,.18,vUv.y)*pow(max(1.-vUv.y,0.),1.5);
              float a=smoothstep(.25,.85,f)*e*uAlpha*2.4*smoothstep(3.,9.,vD); float back=smoothstep(2.,-22.,vW.z);
              gl_FragColor=vec4(uColor*mix(vec3(.42,.46,.52),vec3(1.0,.82,.56),back*.75)*.62,a); }`,
        }),
      );
      m.position.set(x, h * 0.42, z);
      m.renderOrder = 3;
      m.frustumCulled = false;
      this.root.add(m);
    });
  }

  update(t: number): void {
    this.uTime.value = t;
  }
}
