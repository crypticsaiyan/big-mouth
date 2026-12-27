/** Drawings for the real fighting moves, in the language of sheets.ts. */
export const MOVE_DRAW = {
  // A single white exposure with a cool halo. The core clears before the rim.
  glare: /* glsl */ `
    vec2 p=vUv*2.-1.; float r=length(p), k=uK; vec2 q=abs(p);
    float flare=1.-smoothstep(.0,.83,k), core=flare*.31;
    float crossRay=min(q.x+q.y*.043,q.y+q.x*.021);
    float rays=(1.-smoothstep(.0,.042*flare+.002,crossRay))*(1.-smoothstep(.45,1.,r));
    float glow=1.-smoothstep(.0,.8,r);
    float ring=abs(r-(.13+.73*(1.-pow(1.-k,3.))));
    o=vec4(hue()*vec3(.65,.84,1.),.65)*glow*flare;
    lay(in0(ring-.018*(1.-k)),hue()*vec3(1.25,1.8,2.));
    lay(max(rays,1.-smoothstep(core,core+.1,r)),hue()*3.); o*=1.-smoothstep(.4,1.,k);`,

  // A low, broken bank of vapour. A bright lip keeps the edge clear on patterned floors.
  vapour: /* glsl */ `
    vec2 p=vUv*2.-1.; float t=twos(); float r=length(p), a=atan(p.y,p.x);
    float edge=r-.80+.075*sin(7.*a+t*5.)+.045*sin(11.*a-t*6.);
    float pool=1.-smoothstep(-.22,.06,edge);
    float curl=vn(p*4.+vec2(t,-t))*.5+vn(p*7.-t)*.25;
    o=vec4(hue()*(.12+curl),1.)*pool*(.36+.42*curl);
    lay(in0(abs(edge)-.028),hue()*1.45);
    lay(in0(abs(edge+.095)-.012)*smoothstep(.38,.52,curl),vec3(1.55)); o*=uOut;`,

  // Pixel skulls rise beside the cloud, leaving the face and name tag clear.
  skull: /* glsl */ `
    vec2 p=floor((vUv-.5)*14.)+.5; float x=abs(p.x), y=p.y;
    float d=max(max(x-5.,abs(y-1.)-4.),x+abs(y-1.)-7.);
    d=min(d,max(x-3.,abs(y+3.)-2.));
    float eye=max(abs(x-2.)-1.,abs(y-.5)-1.);
    float gap=min(max(abs(x-1.5)-.5,y+4.),max(x-1.,abs(y+1.5)-.5));
    lay(step(d,1.),vec3(.025,.075,.015)); lay(step(d,0.),hue()*1.4);
    lay(step(d,-1.),mix(hue(),vec3(1.),.55)*1.4);
    lay(step(d,0.)*step(min(eye,gap),0.),vec3(.025,.075,.015)); o*=uOut;`,

  // A ball of fire that flies to the right. uMode is how much of its tail the lens can see.
  comet: /* glsl */ `
    vec2 p=(vUv*2.-1.)*vec2(1.6,1.6); float t=frame(); float cx=.72*uMode, reach=.35+1.75*uMode; vec3 C=hue();
    float s=clamp((cx-p.x)/reach,0.,1.6); float y=p.y+(vn(vec2(p.x*2.4+uT*9.,uSeed))-.5)*.75*s*s; float a=atan(y,p.x-cx);
    float lick=(vn(vec2(p.x*4.6+uT*17.,y*4.+t))-.35)*.46*(.25+s)+.07*sin(a*7.+t*2.3); float w=.60*pow(max(1.-s/1.02,0.),.62);
    float d=p.x<cx?mix(length(vec2(p.x-cx,y))-.60,abs(y)-w,smoothstep(0.,.3,s)):length(vec2(p.x-cx,y))-.60; d-=lick*step(.02,w); d=s>1.05?1.:d; d+=(1.-uOut)*.9;
    lay(in0(d-.05),INK); lay(in0(d),C*C*.85+C*.12); lay(in0(d+.13+.10*s),C*1.35); lay(in0(d+.26+.22*s),mix(C,vec3(1.,.95,.7),.55)*1.8); lay(in0(d+.40+.4*s),vec3(2.7));`,

  // A blade of air: thick in the middle, torn on the inside.
  crescent: /* glsl */ `
    vec2 p=vUv*2.-1.; float t=frame(); float outer=length(p-vec2(0.,-.12))-.98; float a=atan(p.x,p.y+.5); float torn=(vn(vec2(a*9.,t*1.9))-.4)*.24+(vn(vec2(a*26.,t*2.7))-.5)*.08;
    float inner=.92-length(p-vec2(0.,-.55))-torn; float d=max(outer,inner); d=p.y<-.42?1.:d; d+=(1.-uOut)*.3; inked(d,.035,.09,.17);
    // Threads it pulls behind itself.
    for(int i=0;i<5;i++){ float f=float(i); float x=(h11(f+t)-.5)*1.5; float top=.25-.5*x*x; float l=max(abs(p.x-x)-.008,max(p.y-top,top-.5*h11(f*3.+t)-p.y)); lay(in0(l),hue()*1.5); }`,

  // A funnel of wind on a cone. Stripes climb around it.
  twister: /* glsl */ `
    float y=vUv.y; float face=abs(dot(normalize(vN),normalize(vV))); float t=twos(); float grow=smoothstep(0.,.2,uK)*uOut; vec3 C=hue();
    float turn=vUv.x*3.+y*5.2-t*2.6+(vn(vec2(y*7.,t*3.))-.5)*.4; float band=fract(turn), id=floor(turn); float torn=(h11(floor(y*22.)+frame())-.5)*.22;
    float d=.14+torn-face; d=max(d,(y-grow*1.05)*2.); d=max(d,(.30-band)*.32*step(.08,y)); lay(in0(d-.07),INK); lay(in0(d),C*.42); lay(in0(d)*step(.48,band),C*.85); lay(in0(d)*step(.66,band),mix(C,vec3(1.),.35)*1.15); lay(in0(d)*step(.88,band),vec3(1.9));
    float fast=fract(vUv.x*3.+y*1.1-t*4.2); lay(in0(d+.1)*step(.955,fast),vec3(2.4));
    o*=1.-.68*smoothstep(.28,.85,face)*(1.-smoothstep(.32,.72,y));`,

  // A bubble that nothing gets through: light on the rim, a honeycomb where it is hit.
  bubble: /* glsl */ `
    float rim=1.-abs(dot(normalize(vN),normalize(vV))); vec3 C=hue(); float open=min(1.,uK*5.); float wipe=in0(vUv.y-open*1.05); vec2 g=vec2(vUv.x*26.,vUv.y*15.); g.x+=.5*mod(floor(g.y),2.); vec2 q=abs(fract(g)-.5); float hex=max(q.x*.87+q.y*.5,q.y)-.40;
    float run=fract(vUv.y*1.2-uT*.9); float glow=smoothstep(.75,1.,run)+uMode; o=vec4(C*.10,.10); o=mix(o,vec4(C*.75,.6),(1.-in0(hex))*(.16+.7*glow)); lay(in0(.55+.05*sin(vUv.x*60.+uT*9.)-rim)*.45,C*.9); lay(in0(.74-rim),C*1.4); lay(in0(.88-rim),vec3(2.4)); o*=wipe*uOut; lay(in0(abs(vUv.y-open*1.05)-.012)*step(open,.99),vec3(2.6));`,

  // Fire, water or frost pressed through a cone. It runs from the hands to the far end.
  spray: /* glsl */ `
    float face=abs(dot(normalize(vN),normalize(vV))); float y=vUv.y; float t=twos(); float x=abs(vUv.x*2.-1.); vec3 C=hue();
    float lick=vn(vec2(x*7.,y*4.6-t*13.))*.7+vn(vec2(x*17.,y*10.-t*21.))*.35; float tail=(1.-uOut)*1.3; float d=max(.10+lick*.75*y-face,(y+lick*.42*min(1.,uK*2.)-1.22*min(1.,uK*4.)+.02)*1.2); d=max(d,(tail-y-lick*.3)*step(.001,tail));
    lay(in0(d-.06),INK); lay(in0(d),C*C*.85+C*.12); lay(in0(d+.20+.1*y),C*1.3); lay(in0(d+.42+.18*y),mix(C,vec3(1.,.95,.75),.5)*1.75); lay(in0(d+.62+.35*y),vec3(2.6));`,

  // What an explosion leaves on the floor.
  scorch: /* glsl */ `
    vec2 p=vUv*2.-1.; float r=length(p), a=atan(p.y,p.x); float arms=.62+.30*pow(jagl((a+3.14159)*3.5),1.5)+.10*(vn(p*9.+uSeed)-.5); float d=r-arms*min(1.,uK*9.); float m=in0(d)*uOut; vec3 C=hue();
    o=vec4(vec3(.018,.014,.022),1.)*m*(.55+.4*in0(d+.25)); float vein=abs(jagl(r*9.+floor(a*3.)*7.)-.5+ (fract(a*1.6)-.5)*1.2)*r; float hot=in0(vein-.028*(1.-uK))*in0(d+.12)*(1.-uK); o=mix(o,vec4(C*2.2,1.)*uOut,hot);`,

  // The floor tears open along a line. uMode is its length in meters.
  fissure: /* glsl */ `
    float s=vUv.y*uMode; float x=(vUv.x*2.-1.); float mid=(jagl(s*1.25)-.5)*.62+(jagl(s*3.4+40.)-.5)*.24; float run=uK*1.12-vUv.y; float w=.24*(.45+jagl(s*2.2+9.))*smoothstep(0.,.10,run)*uOut; vec3 C=hue();
    float d=abs(x-mid)-w; for(int i=0;i<2;i++){ float side=i==0?1.:-1.; float c=floor(s*.8+.5*float(i)); float b=fract(s*.8+.5*float(i)); float br=mid+side*b*.75; d=min(d,abs(x-br)-.075*(1.-b)*step(.35,h11(c+side*3.+uSeed))*smoothstep(0.,.2,run)*uOut); }
    if(w<.004) d=1.; lay(in0(d-.13),INK); lay(in0(d-.06),C*1.5); lay(in0(d-.015),vec3(2.2)); lay(in0(d),vec3(.05,.02,.03)+C*.18);`,
} as const;
