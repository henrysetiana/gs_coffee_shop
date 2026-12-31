// The hand-drawn look: facades, roofs, watercolour wash and hatching are drawn in shaders, no textures.
import * as THREE from 'three';

const steps = new THREE.DataTexture(new Uint8Array([95, 150, 215, 255]), 4, 1, THREE.RedFormat);
steps.minFilter = steps.magFilter = THREE.LinearFilter; steps.needsUpdate = true;

export const NOISE = /* glsl */`
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.55+vn(p*2.13+7.)*.29+vn(p*4.7+19.)*.16; }`;

const FACADE = /* glsl */`
const vec3 INK=vec3(.075,.05,.04);
float aa(float d,float w,float f){ return 1.-smoothstep(w-f*.5,w+f*.8,d); }
// Distance to a rectangle outline / inside mask
float sdBox(vec2 p,vec2 b){ vec2 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); }
vec3 facade(vec3 base,vec2 uv,vec4 w,vec3 wp){
  float len=w.x,H=w.y,lv=max(w.z,1.),st=floor(w.w+.01); bool front=fract(w.w+.01)>.3;
  float fw=max(fwidth(uv.x),fwidth(uv.y))+1e-4;
  float seed=floor(base.r*91.+base.g*53.+base.b*17.);
  vec2 u=uv+(vec2(vn(wp.xz*1.7+wp.y),vn(wp.zx*1.9+wp.y*1.3))-.5)*(st>9.5&&st<12.?.045:.11);   // wobbly pen
  float near=1.-smoothstep(.12,.7,fw);
  vec3 c=base;
  if(st>19.5){ // 20 tiled roof: rows of clay tiles
    float row=u.y/.42, col=u.x/.36+.5*mod(floor(row),2.);
    float tone=h21(vec2(floor(col),floor(row))+seed); c*=mix(1.,.86+.26*tone,near);
    float y=fract(row), x=fract(col)-.5; float d=abs(y-.15-1.1*x*x)*.42;
    return mix(c,INK,aa(d,.018,fw)*near*.55); }
  if(st>18.5) return c*(.94+.12*vn(wp.xz*.6)); // 19 flat roof
  if(st>8.5&&st<9.5&&H<0.) return c;
  float fh=H/lv, fl=floor(u.y/fh); vec2 f=vec2(0.,fract(u.y/fh)*fh);
  if(uv.y>H) return mix(c*1.04,INK,aa(abs(u.y-H-.08),.05,fw)*.6);
  float bay=st<.5?3.2:st<1.5?4.4:st<2.5?3.4:st<3.5?2.2:st<4.5?9.:st<5.5?7.:st<6.5?3.4:st<9.5?2.4:4.5;
  float n=max(1.,floor(len/bay+.35)); bay=len/n; float ci=floor(u.x/bay); f.x=u.x-(ci+.5)*bay;
  float r=h21(vec2(ci+seed,fl*3.+seed));
  vec3 glass=mix(vec3(.23,.42,.5),vec3(.5,.68,.7),clamp(f.y/fh+.3*sin(u.x*1.3+u.y*1.1),0.,1.)); if(r>.86) glass=vec3(.95,.72,.36);
  float win=1e3; float frame=.05; vec2 b; bool door=false;
  if(len<1.6) { }
  else if(st<.5){ b=vec2(min(.72,bay*.3),.62); float cy=fh*.55; if(front&&fl<.5&&ci==floor(n*.5)){ b=vec2(.5,1.05); cy=1.05; door=true; } win=sdBox(f-vec2(0.,cy),b); }
  else if(st<1.5){
    if(fl<.5&&front){ b=vec2(bay*.42,fh*.36); win=sdBox(f-vec2(0.,fh*.4),b); glass=mix(glass,vec3(.98,.82,.52),.55*step(.35,r)); }
    else if(fl<1.5&&front&&f.y<1.15){ float k=h21(vec2(ci,seed)); vec3 sg=k<.2?vec3(.8,.24,.18):k<.4?vec3(.95,.66,.2):k<.6?vec3(.17,.42,.45):k<.8?vec3(.96,.92,.82):vec3(.3,.47,.27);
      float d=sdBox(f-vec2(0.,.55),vec2(bay*.46,.45)); c=mix(c,sg,aa(d,0.,fw)); c=mix(c,INK,aa(abs(d),.045,fw)*.85);
      float scr=step(abs(f.x),bay*.3)*aa(abs(f.y-.55+.13*sin(f.x*9.+k*20.)),.05,fw)*near; return mix(c,k>.6&&k<.8?INK:vec3(1.,.97,.88),scr); }
    else { b=vec2(bay*.34,fh*.27); win=sdBox(f-vec2(0.,fh*.56),b); } }
  else if(st<2.5){ b=vec2(bay*.32,fh*.32); win=sdBox(f-vec2(0.,fh*.52),b); if(mod(ci,2.)<.5){ float rail=step(f.y,1.)*step(abs(f.x),bay*.42); c=mix(c,c*.72,rail); c=mix(c,INK,rail*aa(abs(fract(f.x/.28)-.5)*.28,.02,fw)*near*.7);} }
  else if(st<3.5){ b=vec2(bay*.46,fh*.36); win=sdBox(f-vec2(0.,fh*.55),b); }
  else if(st<4.5){ if(fl<.5){ b=vec2(bay*.45,fh*.34); win=sdBox(f-vec2(0.,fh*.4),b);} else { float pn=h21(vec2(ci,fl)+seed); vec3 pc=pn<.25?vec3(.83,.33,.24):pn<.5?vec3(.95,.72,.32):pn<.75?vec3(.3,.55,.58):c; float d=sdBox(f-vec2(0.,fh*.5),vec2(bay*.4,fh*.36)); c=mix(c,pc,aa(d,0.,fw)*.85); c=mix(c,INK,aa(abs(d),.07,fw)*.7);} }
  else if(st<5.5){ c=mix(c,INK,aa(abs(fract(u.x/.9)-.5)*.9,.02,fw)*near*.3); if(front&&fl<.5){ b=vec2(bay*.3,min(1.9,fh*.42)); win=sdBox(f-vec2(0.,b.y),b); glass=vec3(.55,.56,.52);} }
  else if(st<6.5){ b=vec2(bay*.33,fh*.25); win=sdBox(f-vec2(0.,fh*.56),b); }
  else if(st<7.5){ // perforated metal skin
    float lo=abs(fract(u.y/1.1+.12*sin(u.x*.35))-.5)*1.1; c=mix(c,vec3(.2,.27,.31),aa(lo,.2,fw)*.9); return c; }
  else if(st>10.5){ // 11 shop window behind an arcade: glass, door on one side
    vec2 q=vec2(u.x-len*.5,u.y); float dx=len*.24; float dw=sdBox(q-vec2(-dx,1.2),vec2(.55,1.2)), gw=sdBox(q-vec2(dx*.55,1.45),vec2(len*.27,1.1));
    win=min(dw,gw); glass=mix(vec3(.7,1.,1.),vec3(3.,2.3,1.25),step(.3,h21(vec2(floor(wp.x/4.),floor(wp.z/4.))))*(.55+.45*vn(uv*1.6))); c*=.82; f.x=dw<gw?q.x+dx:mod(q.x-dx*.55+.55,1.1)-.55; }
  else if(st>9.5){ // 10 Mediterranean shophouse, upper floors
    if(!front){ if(len>8.) return c*mix(.8,1.,smoothstep(0.,1.3,uv.y)); b=vec2(.6,.6); win=sdBox(f-vec2(0.,fh*.55),b); }
    else { float hw,sp,lo; vec2 q=f;
      if(fl<1.5){ q.x=abs(f.x)-bay*.215; hw=bay*.165; lo=1.3; sp=2.45; }
      else { q.x=f.x-bay*.255*clamp(floor(f.x/(bay*.255)+.5),-1.,1.); hw=bay*.095; lo=1.15; sp=2.75;
        if(f.y<.92&&f.y>.1){ float a=mod(f.x,.5)-.25; vec2 k=vec2(a,f.y-.42); float d=k.y>0.?length(k)-.17:abs(a)-.17; c=mix(vec3(.97,.93,.83),base*.8,aa(d,0.,fw)*near); c=mix(c,INK,aa(abs(d),.02,fw)*near*.7); } }
      q.y-=sp; win=q.y>0.?length(q)-hw:max(abs(q.x)-hw,lo-sp-q.y);
      c=mix(c,vec3(.98,.95,.86),aa(win-.2,0.,fw)); c=mix(c,INK,aa(abs(win-.2),.02,fw)*near*.6);
      if(fl<1.5){ float m=length(f-vec2(0.,3.35)); c=mix(c,vec3(.95,.9,.78),aa(m-.24,0.,fw)); c=mix(c,INK,(aa(abs(m-.24),.025,fw)+aa(abs(m-.12),.018,fw))*near*.7); }
      if(win<0.&&q.y>0.) f.x=abs(fract(atan(q.y,q.x)/.785+.5)-.5)*length(q)*.785; else f.x=q.x; } }
  else if(st>8.5){ b=vec2(bay*.24,fh*.3); vec2 q=f-vec2(0.,fh*.45); win=sdBox(q,b); if(q.y>b.y*.4) win=length(q-vec2(0.,b.y*.4))-b.x; }
  if(win<1e2){
    vec3 g=door?vec3(.45,.26,.15):glass; if(!door){ float sh=aa(abs(f.x*.8-f.y+fh*.45),.09,fw); g=mix(g,vec3(.93,.96,.9),sh*.55*near); }
    c=mix(c,g,aa(win,0.,fw)); c=mix(c,vec3(.97,.94,.86),aa(abs(win-.1),.055,fw)*near*.75);
    c=mix(c,INK,aa(abs(win),frame*.8,fw)*mix(.35,.95,near));
    if(!door) c=mix(c,INK,step(win,0.)*aa(abs(f.x),.028,fw)*near*.8); }
  if(fl>.5&&st!=5.) c=mix(c,INK,aa(f.y,.035,fw)*.4);
  c*=mix(.8,1.,smoothstep(0.,1.3,uv.y+.5*vn(wp.xz*.8))); // grime pooling at the base
  return c;
}`;

/** Toon-shaded material with watercolour pigment and ink hatching in the shade. */
export function sketchMaterial({ facade = false, wash = .16, washScale = .12, hatch = .24, ...params } = {}) {
  const m = new THREE.MeshToonMaterial({ gradientMap: steps, ...params });
  m.onBeforeCompile = s => {
    s.vertexShader = (facade ? 'attribute vec4 aWall; attribute vec2 aUv; varying vec4 vWall; varying vec2 vF;' : '') + 'varying vec3 vWP;\n' + s.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wq=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        wq=instanceMatrix*wq;
        #endif
        vWP=(modelMatrix*wq).xyz; ${facade ? 'vWall=aWall; vF=aUv;' : ''}`);
    s.fragmentShader = (facade ? 'varying vec4 vWall; varying vec2 vF;' : '') + 'varying vec3 vWP;\n' + NOISE + (facade ? FACADE : '') + '\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${facade ? 'diffuseColor.rgb=facade(diffuseColor.rgb,vF,vWall,vWP);' : ''}
        { vec2 q=vWP.xz+vWP.y*vec2(.7,.45); float pg=fbm(q*${washScale.toFixed(3)}); float edge=smoothstep(.05,0.,abs(pg-.5));
          diffuseColor.rgb*=1.+(pg-.5)*${(wash * 2).toFixed(3)}-edge*${(wash * .25).toFixed(3)}; }`)
      .replace('#include <opaque_fragment>', `
        { float lum=dot(outgoingLight,vec3(.33))/max(dot(diffuseColor.rgb,vec3(.33)),.02);
          float q=dot(vWP,vec3(1.,1.25,.8))*(vViewPosition.z<45.?6.:2.1)+vn(vWP.xz*.9)*1.1; float fq=fwidth(q);
          float ht=(1.-smoothstep(.1,.1+fq*1.4+.03,abs(fract(q)-.5)))*(1.-smoothstep(.15,.55,fq));
          outgoingLight*=1.-ht*${hatch.toFixed(3)}*(1.-smoothstep(.5,.85,lum)); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `sketch${facade}|${wash}|${washScale}|${hatch}`;
  return m;
}

/** Final pass: ink outlines from depth, painted sky, haze and paper grain. */
export function inkPass() {
  return new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tC: { value: null }, tD: { value: null }, res: { value: new THREE.Vector2() }, near: { value: 1 }, far: { value: 1 }, iPV: { value: new THREE.Matrix4() }, cam: { value: new THREE.Vector3() }, haze: { value: 4500 }, px: { value: 1 } },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: NOISE + /* glsl */`
    varying vec2 v; uniform sampler2D tC,tD; uniform vec2 res; uniform float near,far,haze,px; uniform mat4 iPV; uniform vec3 cam;
    float iz(vec2 p){ float d=texture2D(tD,p).x; return (far-d*(far-near))/(far*near); } // 1/z: affine on planes, so its 2nd difference is zero except at creases
    void main(){
      vec2 t=px/res, g=v*res/px;
      vec2 wob=(vec2(vn(g*.045),vn(g*.045+40.))-.5)*2.6*t;
      // Whole-pixel samples: uneven spacing would draw false creases on distant ground.
      vec2 p=(floor((v+wob)*res)+.5)/res; float c=iz(p), e=0.;
      float w=max(1.,floor(px+.5));
      vec2 ox=vec2(w/res.x,0.), oy=vec2(0.,w/res.y);
      e=max(abs(iz(p+ox)+iz(p-ox)-2.*c),abs(iz(p+oy)+iz(p-oy)-2.*c))/c;
      float z=1./c;
      float ink=smoothstep(.006,.03,e)*mix(1.,.3,smoothstep(150.,2200.,z));
      ink*=.72+.4*vn(g*.09);
      vec3 col=texture2D(tC,v+wob*.35).rgb;
      vec4 f=iPV*vec4(v*2.-1.,1.,1.); vec3 rd=normalize(f.xyz/f.w-cam);
      vec3 sky=mix(vec3(.93,.84,.66),vec3(.36,.66,.78),smoothstep(-.02,.42,rd.y));
      if(rd.y>.01){ vec2 q=rd.xz/(rd.y+.12)*1.5; float n=fbm(q*1.4); float cl=smoothstep(.5,.56,n); sky=mix(sky,mix(vec3(.82,.83,.8),vec3(1.,.97,.9),smoothstep(.5,.68,n)),cl*smoothstep(.01,.12,rd.y)); sky=mix(sky,vec3(.2,.2,.22),smoothstep(.012,.0,abs(n-.51))*.28*smoothstep(.04,.16,rd.y)); }
      float dRaw=texture2D(tD,v).x;
      if(dRaw>=.999999) col=sky; else { float hz=1.-exp(-pow(1./iz(v)/haze,1.6)); col=mix(col,vec3(.86,.82,.7),hz*.85); ink*=1.-hz; }
      col=mix(col,vec3(.075,.05,.04),clamp(ink,0.,.92));
      float grain=vn(g*.9)*.5+vn(g*.37)*.5; col*=.95+.1*grain;
      float l=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l),col,1.12);
      col*=1.-.16*pow(length(v-.5)*1.3,3.);
      gl_FragColor=vec4(max(col,0.),1.);
      #include <colorspace_fragment>
    }`
  });
}
