import { Color, CustomBlending, CylinderGeometry, DoubleSide, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial } from "three";
import { look } from "../looks/look";

const tube = new CylinderGeometry(1, 1, 1, 40, 60, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);

/** A drawn beam from the mesh's origin along +Z, one meter long and wide: ink, color, white heart, with edges that lick like flames. It is shaded as if seen from the side, so it stays bright for whoever stands behind it. */
export function shaft(color: string): Mesh<CylinderGeometry, ShaderMaterial> {
  const mesh = new Mesh(tube, new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    uniforms: { uColor: { value: new Color(color) }, uT: { value: 0 }, uK: { value: 0 }, uLong: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vA; varying float vAlong; uniform float uT; uniform float uLong; uniform float uK;
      void main(){ vec3 p=position; float s=p.z*uLong; vAlong=s; float t=floor(uT*12.)/12.; p.xy*=uK*(1.+.12*sin(s*2.1-t*31.)+.08*sin(s*5.3-t*53.))*mix(.1,1.,smoothstep(0.,4.5,s)); vec4 v=modelViewMatrix*vec4(p,1.); vV=-v.xyz; vN=normalMatrix*vec3(position.xy,0.); vA=normalMatrix*vec3(0.,0.,1.); gl_Position=projectionMatrix*v; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vA; varying float vAlong; uniform vec3 uColor; uniform float uT; uniform float uK;
      float h(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
      float jag(float x){ float i=floor(x); return mix(h(i),h(i+1.),fract(x)); }
      void main(){
        if(uK<.02) discard; float t=floor(uT*12.)/12.; vec3 A=normalize(vA); vec3 V=normalize(vV); V=normalize(V-A*dot(V,A)+1e-5); float face=clamp(abs(dot(normalize(vN),V)),0.,1.); vec3 hue=uColor/max(.45,max(uColor.r,max(uColor.g,uColor.b)));
        float e=face+(jag(vAlong*2.3-t*40.)-.5)*.22; vec3 c=${look.shade === "cel" ? "vec3(.012,.006,.032)" : "hue*hue*.2"};
        c=mix(c,hue*1.2,step(.24,e)); c=mix(c,mix(hue,vec3(1.),.45)*1.5,step(.56,e)); c=mix(c,vec3(2.6),step(.74,e+(jag(vAlong*.9-t*30.)-.5)*.14));
        gl_FragColor=vec4(c,1.);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return mesh;
}
