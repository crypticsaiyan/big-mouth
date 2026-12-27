import { BackSide, Color, CustomBlending, DoubleSide, MirroredRepeatWrapping, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, Vector4, type Side, type Texture } from "three";
import { picture } from "../gfx/textures";
import { look } from "../looks/look";
import { reflection } from "../world/mirror";
import { standing } from "../world/print";
import { MOVE_DRAW } from "./moveSheets";

/**
 * Attack drawings. Every shape is built like an animator would ink it: a white heart, one flat color, one dark line
 * around it, and it only changes twelve times a second. Nothing is soft, nothing is see-through smoke.
 * Outside the drawn world the line is a deep shade of the color instead of black ink.
 * uK runs 0 to 1 over the effect's life, uT is seconds, uOut closes it at the end of the scene.
 */
const HEAD = /* glsl */ `
varying vec2 vUv; varying vec3 vPos; varying vec3 vW; varying vec3 vN; varying vec3 vV;
uniform vec3 uColor; uniform float uK; uniform float uT; uniform float uSeed; uniform float uMode; uniform float uOut; uniform vec3 uAxis; uniform vec2 uView; uniform vec4 uCut;
${look.shade === "cel" ? "const vec3 INK = vec3(.012,.006,.032);" : "#define INK (hue()*hue()*.2)"}
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return vn(p)*.55+vn(p*2.1+7.)*.28+vn(p*4.3+3.)*.17; }
float jagl(float x){ float i=floor(x); return mix(h11(i+uSeed),h11(i+1.+uSeed),fract(x)); }
// Seconds, on twos.
float twos(){ return floor(uT*12.)/12.; }
float frame(){ return floor(uT*12.); }
// Coverage of everything where d is below zero, one pixel soft.
float in0(float d){ return clamp(.5-d/max(fwidth(d),1e-5),0.,1.); }
vec3 hue(){ return uColor/max(.45,max(uColor.r,max(uColor.g,uColor.b))); }
vec4 o=vec4(0.);
void lay(float m, vec3 c){ o=mix(o,vec4(c,1.),m); }
// White heart, colored body, ink line. d is a distance in the picture's own units.
void inked(float d, float line, float body, float heart){ lay(in0(d-line),INK); lay(in0(d),hue()*1.15); lay(in0(d+body),mix(hue(),vec3(1.),.45)*1.5); lay(in0(d+heart),vec3(2.4)); }
`;

const DRAW = {
  // A crescent that races through and thins out from its tail.
  slash: /* glsl */ `
    vec2 p=vUv*2.-1.; float k=uK; float head=mix(-1.1,1.15,smoothstep(0.,.28,k)), tail=mix(-1.2,1.1,smoothstep(.22,1.,k));
    float x=p.x; float bow=.62*(1.-x*x)-.32; float thick=.34*pow(max(1.-x*x,0.),.8)*(1.-.75*smoothstep(.3,1.,k));
    float along=smoothstep(tail,tail+.5,x)*smoothstep(head+.02,head-.25,x); thick*=along;
    float d=abs(p.y-bow)-thick*.5; d+=(vn(vec2(x*3.+frame()*1.7,(p.y-bow)*46.))-.45)*.16*smoothstep(.5,-.9,x)*smoothstep(.05,.4,k); d=thick<.004?1.:d;
    inked(d,.035,thick*.24,thick*.36);
    // Speed lines beside the cut.
    for(int i=0;i<4;i++){ float f=float(i); float y=bow+(f<2.?1.:-1.)*(.2+.13*h11(f+uSeed)+mod(f,2.)*.12); float s=.012*along*(1.-k); lay(in0(abs(p.y-y)-s)*step(.002,s),hue()*1.6); }`,

  // One straight cut through the air, as thin as a hair, that opens for a blink.
  cut: /* glsl */ `
    vec2 p=vUv*2.-1.; float head=mix(-1.1,1.1,smoothstep(0.,.18,uK)); float w=(1.-p.x*p.x)*(uK<.45?.30:.30+.55*smoothstep(.45,.6,uK))*(1.-smoothstep(.6,1.,uK))*step(p.x,head);
    float d=abs(p.y)-w; if(w<.004) d=1.; lay(in0(d-.22),INK); lay(in0(d),hue()*1.7); lay(in0(d+w*.45),vec3(3.));`,

  // Bolts are redrawn from scratch on every second frame.
  lightning: /* glsl */ `
    vec2 p=vec2((vUv.x*2.-1.)*1.25,vUv.y*7.); float s=frame()*13.; float d=9.;
    float bolt=(jagl(p.y*1.1+s)-.5)*1.05+(jagl(p.y*3.3+s+40.)-.5)*.42+(jagl(p.y*9.+s+80.)-.5)*.12; bolt*=smoothstep(0.,1.2,p.y);
    d=min(d,abs(p.x-bolt)-.055*(1.+p.y*.09));
    for(int i=0;i<4;i++){ float f=float(i); float y0=1.6+f*1.3+h11(f+s)*.8, side=h11(f*3.+s)>.5?1.:-1.; float t=(y0-p.y)/1.7; if(t>0.&&t<1.){ float bx=(jagl(y0*1.1+s)-.5)*1.05+(jagl(y0*3.3+s+40.)-.5)*.42; float x=bx+side*t*.95+(jagl(p.y*5.+s+f*9.)-.5)*.34; d=min(d,abs(p.x-x)-.04*(1.-t)); } }
    float gone=smoothstep(.55,1.,uK)*.09; d+=gone; inked(d,.055,.012,.03); if(uK>.92) o=vec4(0.);
    // The ground under it bursts into a small star.
    float g=length(vec2(p.x,p.y*1.4)); float a=atan(p.y,p.x); float star=g-(.22+.55*pow(h11(floor(a*5.)+s),2.))*(1.-uK); lay(in0(star-.05),INK); lay(in0(star),hue()*1.6); lay(in0(star+.12),vec3(2.6));`,

  // A drawn explosion: heaps of round puffs, white hot in the middle, orange, red, then violet smoke that holes eat away.
  burst: /* glsl */ `
    vec2 p=(vUv*2.-1.)*1.2; float k=uK; float grow=1.-pow(1.-min(k*1.7,1.),3.); vec3 tint=hue();
    vec3 c0=vec3(2.6,2.4,1.9), c1=mix(vec3(1.75,1.15,.22),tint*1.7,.35), c2=mix(vec3(1.5,.42,.05),tint*1.25,.4), c3=mix(vec3(.80,.10,.06),tint*.55,.4), c4=vec3(.27,.19,.42), c5=vec3(.115,.07,.21);
    for(int i=0;i<24;i++){ float f=float(i); float q=1.-f/23.; float r=h11(f+uSeed*3.); float a=f*2.39996+uSeed; float far=sqrt(max(q,0.))*.76*grow; vec2 c=vec2(cos(a),sin(a)*.9)*far; c.y+=k*k*(.16+.2*r);
      float size=mix(.33,.21,q)*(.75+.5*r)*(.2+.8*grow); vec2 l=p-c; float ang=atan(l.y,l.x); float d=length(l)-size*(.86+.17*abs(sin(ang*2.5+f*1.7))+.05*abs(sin(ang*6.5+f)));
      float eat=smoothstep(.4+r*.2,1.,k+q*.08); float hole=length(l-vec2(cos(a)*.6,sin(a)*.6+.4)*size*(1.-eat)*1.3)-size*1.75*eat; if(eat>.001) d=max(d,-hole);
      float heat=1.12-q*.55-k*1.75+r*.22; float shade=dot(l/size,vec2(-.42,.78)); float side=in0(.05-shade+.12*sin(ang*3.+f)); float h=heat+mix(-.17,.1,side);
      vec3 col=h>.72?c0:h>.42?c1:h>.14?c2:h>-.1?c3:side>.5?c4:c5; lay(in0(d-.016),INK); lay(in0(d),col);
      // One arc of light along the upper edge.
      lay(in0(max(d+.012,-(d+.03)))*in0(.42-shade)*step(h,.72),mix(col,vec3(1.),.35)*1.25); }
    // Let the fighter show through the cooling smoke.
    ${look.id === "blocks" ? "float clear=smoothstep(.21,.68,k); o*=mix(1.,smoothstep(.04,.86,length(p)),clear)*(1.-.62*clear);" : ""}
    // Pieces and streaks shot out of the middle.
    float r=length(p), a=atan(p.y,p.x), cell=floor(a*8.); float ray=abs(fract(a*8.)-.5)*r*.8; float s0=k*1.6-.1*h11(cell+uSeed), s1=s0-.35*(1.-k); float d=max(ray-.012*(1.-k),max(r-s0*1.2,s1-r)); if(h11(cell+uSeed*5.)>.45) lay(in0(d)*step(k,.7),vec3(2.4));`,

  // The white star of a blow that lands. Lives for three drawings.
  impact: /* glsl */ `
    vec2 p=vUv*2.-1.; float r=length(p), a=atan(p.y,p.x)/6.28318+.5; float n=17.; float c=floor(a*n), f=abs(fract(a*n)-.5)*2.; float t=frame()+uSeed;
    float tip=mix(.34,.98,pow(h11(c+t),1.6)); float R=mix(tip,.2,pow(f,.55))*(1.-uK*.35); float d=r-R; inked(d,.04,.10,.16);
    float hole=r-uK*uK*.62; o*=1.-in0(hole);`,

  // A shock wave as a broken hoop.
  hoop: /* glsl */ `
    vec2 p=vUv*2.-1.; float r=length(p), a=atan(p.y,p.x)/6.28318+.5; float t=frame(); float w=.11*(1.-uK)*(.55+.45*h11(floor(a*22.)+t)); float gone=step(uK*1.15-.35,h11(floor(a*36.)+uSeed));
    float d=abs(r-.86)-w; d=max(d,(.5-gone)*.1); inked(d,.02,.045,.07);`,

  // A tear in the picture. Behind it is another sky.
  rift: /* glsl */ `
    vec2 p=vUv*2.-1.; float open=smoothstep(0.,.14,uK)*(1.-smoothstep(.8,1.,uK)); float x=p.x; float edge=pow(max(1.-x*x,0.),.7)*open;
    float up=edge*(.42+.42*jagl(x*5.+20.)+.16*jagl(x*15.+frame()*3.)), low=edge*(.42+.42*jagl(x*5.+60.)+.16*jagl(x*15.+90.+frame()*3.)); float d=max(p.y-up,-low-p.y); if(edge<.01) d=1.;
    vec2 s=gl_FragCoord.xy/uView; vec3 sky=texture2D(uWorld,vec2(s.x*.55+.22+uT*.01,.34+s.y*.6)).rgb*1.35;
    lay(in0(d-.1),INK); lay(in0(d-.055),hue()*1.7); lay(in0(d-.025),vec3(2.6)); lay(in0(d),sky);`,

  // A ball of gathered power: a white heart, skins of color that churn, licks on the rim, light bending in from outside.
  orb: /* glsl */ `
    vec2 p=(vUv*2.-1.)*1.5; float r=length(p), a=atan(p.y,p.x); float t=twos(), fr=frame(); vec3 C=hue(); vec3 pale=mix(C,vec3(1.),.55);
    // Streams that curl into the ball from all around.
    float arm=(a+r*1.5)/6.28318*9.; float id=floor(arm); float run=fract(h11(id+uSeed)+uT*(1.3+h11(id+3.))); float at=mix(1.5,.95,run*run); float st=max(abs(fract(arm)-.5)*r*.7-.016*(1.6-r)*2.,abs(r-at)-.17); st=max(st,.96-r); st+=uMode; lay(in0(st-.014),C*.55); lay(in0(st),vec3(2.2));
    float lick=.10*pow(vn(vec2(abs(a)*3.6+9.,t*7.)),1.5)+.05*vn(vec2(abs(a)*11.,t*12.)); float d=r-.84-lick; lay(in0(d-.035),INK); lay(in0(d),C*1.1);
    // The surface turns like water in a glass ball.
    float z=sqrt(max(0.,1.-r*r/.72)); vec2 q=p/(.55+.6*z); float turn=t*1.6; vec2 w=vec2(q.x+turn,q.y-turn*.35); float n=fb(w*2.1+fb(w*3.+4.)*1.3); float band=n-.18+.42*(1.-z);
    lay(in0(r-.80),mix(C*.62,vec3(.10,.03,.30),.25)); lay(in0(r-.80)*in0(band-.40),C*1.05); lay(in0(r-.80)*in0(band-.30),pale*1.35); lay(in0(r-(.44+.05*sin(a*7.+fr*2.1)+.03*sin(a*13.-fr))),pale*1.6); lay(in0(r-(.34+.05*sin(a*5.-fr*1.7))),vec3(2.7));
    // Small bolts crawl over it.
    for(int i=0;i<3;i++){ float f=float(i); float s=floor(fr*.5)*7.+f*31.; float dir=h11(s)*6.28318; vec2 u=mat2(cos(dir),-sin(dir),sin(dir),cos(dir))*p; float y=u.y-(.35+.3*h11(s+2.))-(jagl(u.x*7.+s)-.5)*.3-(jagl(u.x*19.+s)-.5)*.1; float b=max(abs(y)*.7-.011,abs(u.x)-.55); lay(in0(b-.018)*in0(r-1.05),INK); lay(in0(b)*in0(r-1.05),vec3(2.6)); }
    lay(in0(abs(r-.72)-.018)*step(.2,a)*step(a,1.5),vec3(2.3));`,

  // A black hole: the hoop of light around nothing, and drawn streams falling in.
  vortex: /* glsl */ `
    vec2 p=(vUv*2.-1.)*1.05; float r=length(p); float a=atan(p.y,p.x); float open=smoothstep(0.,.2,uK)*(1.-smoothstep(.86,1.,uK)); float R=.34*open+.001; float t=twos();
    vec2 q=vec2(p.x,p.y*3.4); float qr=length(q); float swirl=fract((a+log(qr+.02)*2.6-t*5.)*3./6.28318); float arm=smoothstep(1.,.35,qr/open)*open;
    float d=abs(swirl-.5)-.36*arm*(.7+.3*h11(floor(qr*7.)+frame())); if(qr<R*1.05||qr>.99*open) d=1.; lay(in0((d-.06)),INK); lay(in0(d),hue()*1.2); lay(in0(d+.16),vec3(2.));
    float halo=abs(r-R*1.12)-.028*open; lay(in0(halo-.05),INK); lay(in0(halo-.02),hue()*1.6); lay(in0(halo),vec3(3.)); lay(in0(r-R),vec3(0.,0.,.004));
    // The near half of the disk passes in front of the hole.
    if(p.y<0.&&qr<.95*open){ float f=abs(p.y+.06*(1.-p.x*p.x*1.2))-.035*open*(1.-abs(p.x)); lay(in0(f-.02),hue()*1.5); lay(in0(f),vec3(2.8)); }`,

  // Light that shoots out of the floor. Wrapped around a tube.
  pillar: /* glsl */ `
    float face=abs(dot(normalize(vN),normalize(vV))); float open=smoothstep(0.,.1,uK)*(1.-smoothstep(.72,1.,uK)); float y=vUv.y*15.; float t=frame();
    float wob=(vn(vec2(vUv.x*14.,y*.7-uT*34.))-.5)*.5; float d=(1.-open)*1.1+.18+wob*.6-face; lay(in0(d-.09),INK); lay(in0(d),hue()*1.2); lay(in0(d+.34),mix(hue(),vec3(1.),.4)*1.4); lay(in0(d+.56),vec3(2.2));
    float streak=step(.86,vn(vec2(floor(vUv.x*60.),y*.35-t*2.7))); lay(streak*in0(d+.05),vec3(3.));`,

  // Battle aura: flame tongues in two flat colors.
  aura: /* glsl */ `
    float v=vUv.y; float t=twos(); float x=vUv.x*22.; float tongue=vn(vec2(x,v*2.6-t*7.))*.75+vn(vec2(x*2.3,v*5.-t*11.))*.35; float open=smoothstep(0.,.25,uK)*uOut;
    float d=v*1.55+.12-tongue*open*1.25; lay(in0(d-.05),INK); lay(in0(d),hue()*1.15); lay(in0(d+.3),mix(hue(),vec3(1.),.3)*1.35); lay(in0(d+.62),mix(hue(),vec3(1.),.75)*1.7); o*=step(.02,open);`,

  // Seal on the floor: crisp lines, signs and a star, turning in steps.
  circle: /* glsl */ `
    vec2 p=vUv*2.-1.; float r=length(p); float t=twos(); float open=min(uK*1.5,1.)*uOut; float a=atan(p.y,p.x); float fw=fwidth(r); vec3 C=hue()*1.8; float m=0.;
    float sweep=step(fract(a/6.28318+.25),open);
    m=max(m,in0(abs(r-.96)-.012)); m=max(m,in0(abs(r-.90)-.005)); m=max(m,in0(abs(r-.70)-.007)); m=max(m,in0(abs(r-.30)-.009));
    float g=(a+t*.5)/6.28318*28.; vec2 q=vec2(fract(g)-.5,(r-.80)/.13); float id=floor(g)+uSeed; float s=9.; for(int i=0;i<4;i++){ float f=float(i); vec2 u=(h22(vec2(id,f))-.5)*vec2(.8,1.2), w=(h22(vec2(id,f+9.))-.5)*vec2(.8,1.2); vec2 pa=q-u, ba=w-u; s=min(s,length(pa-ba*clamp(dot(pa,ba)/max(dot(ba,ba),.001),0.,1.))); } m=max(m,in0(s-.075)*step(abs(q.y),.75));
    for(int i=0;i<2;i++){ float side=i==0?1.:-1.; float b=a+t*.35*side+float(i)*.52; float seg=mod(b,2.0944)-1.0472; float line=abs(r*cos(seg)-.35)-.007; m=max(m,in0(line)*step(r,.705)); }
    lay(m*sweep,C); lay(in0(abs(r-.96)-.004)*sweep,vec3(3.));`,

  // A door to somewhere else.
  portal: /* glsl */ `
    vec2 p=vUv*2.-1.; float r=length(p); float a=atan(p.y,p.x); float open=(1.-pow(1.-min(uK*2.2,1.),3.))*uOut; float t=twos(); float flame=.13*pow(vn(vec2(abs(a)*5.+20.,t*6.)),2.)+.05*vn(vec2(abs(a)*15.,t*9.));
    float d=r-(.78+flame)*open; vec2 s=gl_FragCoord.xy/uView; float tw=(1.-r)*2.5; vec2 q=mat2(cos(tw),-sin(tw),sin(tw),cos(tw))*(s-.5); vec3 sky=texture2D(uWorld,q*.6+vec2(.5,.62)).rgb*1.2;
    lay(in0(d-.05),INK); lay(in0(d),hue()*1.5); lay(in0(d+.055*open),vec3(2.7)); lay(in0(d+.09*open),INK); lay(in0(d+.11*open),sky);`,

  // A great wave like an old woodcut: stripes that follow the curl, claws of foam.
  wave: /* glsl */ `
    float u=vUv.x*27., v=vUv.y; float t=twos(); float lip=.80+.12*vn(vec2(u*.55,t*2.))+.07*abs(sin(u*2.3+t*4.)); float d=v-lip; vec3 deep=hue()*.22+vec3(0.,.01,.05), mid=hue()*.62, pale=mix(hue(),vec3(1.),.55);
    float curve=v*5.5+vn(vec2(u*.35,2.))*2.2+sin(u*.32)*1.1-t*3.2; float stripe=fract(curve); lay(in0(d),deep); lay(in0(d)*step(.5,stripe),mid); lay(in0(d)*step(.86,stripe),pale);
    float foam=lip-.16-.10*vn(vec2(u*1.7,t*3.)); vec2 cell=vec2(u*1.5,v*9.-t*2.); vec2 id=floor(cell); float bub=length(fract(cell)-.5-(h22(id)-.5)*.4)-(.22+.3*h21(id)); float f=min(foam-v+.02, 9.); lay(in0(d)*in0(min(foam-v,max(bub,foam-.12-v))),vec3(1.5,1.55,1.6)); lay(in0(abs(v-foam)-.008)*in0(d),INK); lay(in0(abs(d)-.012),INK);
    o*=smoothstep(1.,.9,uK);`,

  // The air itself cracks.
  crack: /* glsl */ `
    vec2 p=vUv*2.-1.; float r=length(p); float a=atan(p.y,p.x); float reach=uK*1.25; float d=9.;
    for(int i=0;i<11;i++){ float f=float(i); float dir=f*.5712+h11(f+uSeed)*.5; float da=abs(mod(a-dir-(jagl(r*7.+f*13.)-.5)*.5+3.14159,6.28318)-3.14159); float ext=reach*(.5+.6*h11(f*7.+uSeed)); d=min(d,da*r-.0065*max(0.,1.-r/max(ext,.01))); }
    for(int i=1;i<4;i++){ float R=.2*float(i)+.05*jagl(a*3.+float(i)*9.); d=min(d,abs(r-R*(.9+.2*jagl(a*5.)))-.0035*step(R,reach)*step(.45,h11(floor(a*3.)+float(i)*3.+uSeed))); }
    lay(in0(d-.007),INK); lay(in0(d-.0015),mix(hue(),vec3(1.),.5)*1.2); lay(in0(d),vec3(1.5));`,

  // Another world, painted, all the way around. At first it is only ink that runs down the sky.
  domain: /* glsl */ `
    vec3 rd=normalize(vW-cameraPosition); vec3 F=normalize(vec3(uAxis.x,0.,uAxis.z)+vec3(0.,0.,1e-4)); vec3 R=vec3(F.z,0.,-F.x); float az=atan(dot(rd,R),dot(rd,F)); float el=asin(clamp(rd.y,-1.,1.));
    vec2 st=vec2(.5-az/3.14159,.3+el*.72); vec3 c=texture2D(uWorld,vec2(st.x,clamp(st.y,.004,.996))).rgb; float top=smoothstep(.86,1.05,st.y); vec3 zen=textureLod(uWorld,vec2(.5+st.x*.1,.97),6.).rgb; c=mix(c,zen,top);
    c+=c*smoothstep(.55,1.,max(c.r,max(c.g,c.b)))*.35;
    float ink=fb(vec2(az*5.,el*3.-1.))*.8+abs(az)*.16+max(el,0.)*.5; float show=uK*1.9-ink; c=mix(INK*.4,c,in0(-show)); c=mix(c,vec3(2.6),in0(abs(show-.02)-.012)*step(.02,uK)*step(uK,.98)); o=vec4(c,1.);`,

  // Its floor: still water that mirrors everything and answers every step.
  floor: /* glsl */ `
    vec2 g=vW.xz; vec4 at=uMirrorAt*vec4(vW,1.); float wave=0.; float t=uT;
    for(int i=0;i<2;i++){ vec4 s=uStand[i]; if(s.z<=0.) continue; float r=length(g-s.xy); float ring=fract(r*.42-t*.55); wave+=in0(abs(ring-.5)-.018)*smoothstep(7.,1.,r)*smoothstep(.3,.8,r); }
    vec2 mu=at.xy/at.w+vec2(sin(g.y*1.7+t*1.4)+wave*2.,cos(g.x*1.3+t))*.0035; vec3 m=min(texture2D(uMirror,mu).rgb,vec3(4.)); vec3 eye=normalize(cameraPosition-vW); float graze=pow(1.-max(eye.y,0.),2.);
    vec3 base=uColor; vec3 c=mix(base,m,(.35+.55*graze)*mix(1.,.6,step(.4,base.r))); c+=wave*mix(vec3(1.),m,.4)*.7; vec2 gl=vec2(g.x*.35,g.y*2.2); float glint=step(.93,vn(gl+vec2(t*.4,0.)))*step(.6,vn(gl*.21)); c+=glint*.22*(m+.25);
    o=vec4(c,1.)*step(length(g),uK*60.);`,
  ...MOVE_DRAW,
} as const;
export type Sheet = keyof typeof DRAW;

const VERTEX = /* glsl */ `
varying vec2 vUv; varying vec3 vPos; varying vec3 vW; varying vec3 vN; varying vec3 vV;
void main(){ vUv=uv; vPos=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 v=viewMatrix*w; vV=-v.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*v; }`;
/** The wave leans forward and curls over at the top. */
const WAVE_VERTEX = VERTEX.replace("vec4 w=", "float h=uv.y; vec3 q=position; q.z+=sin(h*2.6)*1.6+pow(h,4.)*2.6; q.y-=pow(h,6.)*.9; vec4 w=").replace("vec4(position,1.); vW", "vec4(q,1.); vW");

const live = new Map<Sheet, ShaderMaterial>();
/** The domain and its floor look the same way: setting one sets both. */
const axis = new Vector3(0, 0.25, -1).normalize();
/** Size of the picture in pixels, for windows into another world. */
export const view = { uView: { value: [1, 1] } };

/** Worlds by number: which painting, and the color of the water in it. */
export const WORLDS = [
  { picture: "world_void", water: "#0b0618", name: "Shrine of the last word" },
  { picture: "world_fire", water: "#2a0503", name: "The burning mouth" },
  { picture: "world_sea", water: "#04363f", name: "The sea that listens" },
  { picture: "world_grid", water: "#07051a", name: "Endless signal" },
  { picture: "world_light", water: "#f6efe0", name: "White silence" },
  { picture: "world_dark", water: "#070310", name: "A thousand eyes" },
] as const;

export function worldPicture(i: number): Texture {
  const t = picture(WORLDS[i]!.picture, false, true);
  t.wrapS = MirroredRepeatWrapping;
  return t;
}

/** Where a world ends because another one begins: a plane, and a burning line along it. Zero means everywhere. */
const WHOLE = new Vector4(0, 0, 0, 1);
const CUT = "float cut=dot(uCut.xyz,vW)+uCut.w; if(cut<0.) discard;";
const SEAM = "float far=length(vW-cameraPosition); float edge=(.05+.012*far)*(.7+.5*vn(vec2(vW.y*.4+vW.x*.7+vW.z*.7,uT*9.))); if(dot(uCut.xyz,uCut.xyz)>0.) o.rgb=mix(o.rgb,vec3(2.8),1.-smoothstep(edge*.5,edge,cut));";
const PAINTED: Sheet[] = ["domain", "rift", "portal"];

export function sheet(kind: Sheet, color = "#ffffff", side: Side = kind === "domain" ? BackSide : DoubleSide): ShaderMaterial {
  const extra = PAINTED.includes(kind) ? "uniform sampler2D uWorld;" : kind === "floor" ? "uniform sampler2D uMirror; uniform mat4 uMirrorAt; uniform vec4 uStand[2];" : "";
  return new ShaderMaterial({
    side,
    transparent: true,
    // Premultiplied, so a line of ink can cover light behind it.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthWrite: ["domain", "floor", "wave", "portal"].includes(kind),
    depthTest: !["slash", "cut", "crack", "lightning", "impact", "burst"].includes(kind),
    uniforms: {
      uColor: { value: new Color(color) }, uK: { value: 0 }, uT: { value: 0 }, uSeed: { value: Math.floor(Math.random() * 90) },
      uMode: { value: 0 }, uOut: { value: 1 }, uCut: { value: WHOLE }, uAxis: { value: kind === "domain" || kind === "floor" ? axis : new Vector3(0, 0.25, -1).normalize() },
      ...view, ...(PAINTED.includes(kind) ? { uWorld: { value: worldPicture(0) } } : {}), ...(kind === "floor" ? { ...reflection, ...standing } : {}),
    },
    vertexShader: kind === "wave" ? WAVE_VERTEX : VERTEX,
    fragmentShader: `${HEAD}${extra}\nvoid main(){ ${kind === "domain" || kind === "floor" ? CUT : ""} ${DRAW[kind]}\n ${kind === "domain" || kind === "floor" ? SEAM : ""} if(o.a<.004) discard; gl_FragColor=o; }`,
  });
}

/** One of each, kept for good, so the first power does not stutter while its shaders compile. */
export const warmSheets = (): ShaderMaterial[] => {
  for (const kind of Object.keys(DRAW) as Sheet[]) if (!live.has(kind)) live.set(kind, sheet(kind));
  return [...live.values()];
};
