import { Color, DoubleSide, FrontSide, ShaderMaterial } from "three";

/** A body that is only a drawing: flat ink inside, a hard colored edge, white eyes of light where it faces away. */
export const shade = (color: string) => new ShaderMaterial({
  side: DoubleSide,
  uniforms: { uColor: { value: new Color(color) }, uT: { value: 0 } },
  vertexShader: `#include <common>
    #include <skinning_pars_vertex>
    varying vec3 vN; varying vec3 vV; varying vec3 vW;
    void main(){
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 v=modelViewMatrix*vec4(transformed,1.); vV=-v.xyz; vN=normalMatrix*objectNormal; vW=(modelMatrix*vec4(transformed,1.)).xyz; gl_Position=projectionMatrix*v;
    }`,
  fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW; uniform vec3 uColor; uniform float uT;
    void main(){
      float rim=1.-clamp(abs(dot(normalize(vN),normalize(vV))),0.,1.); vec3 hue=uColor/max(.4,max(uColor.r,max(uColor.g,uColor.b)));
      float flick=step(.5,fract(floor(uT*12.)*.5)); vec3 c=mix(vec3(.03,.015,.07),hue*.3,step(.28,rim)); c=mix(c,hue*1.4,step(.5+.06*flick,rim)); c=mix(c,vec3(2.2),step(.8,rim)); gl_FragColor=vec4(c,1.);
    }`,
});

/** What the eye still sees where somebody just was: only the edge, going out. */
export const afterimage = (color: string) => {
  const m = shade(color);
  m.transparent = true;
  m.depthWrite = false;
  m.side = FrontSide;
  m.uniforms.uK = { value: 0 };
  m.fragmentShader = `varying vec3 vN; varying vec3 vV; varying vec3 vW; uniform vec3 uColor; uniform float uK;
    void main(){ float rim=1.-clamp(dot(normalize(vN),normalize(vV)),0.,1.); vec3 hue=uColor/max(.4,max(uColor.r,max(uColor.g,uColor.b))); float a=(.16+.84*smoothstep(.25,.75,rim))*uK; gl_FragColor=vec4(mix(hue,vec3(1.6),smoothstep(.6,.9,rim)),a); }`;
  return m;
};
