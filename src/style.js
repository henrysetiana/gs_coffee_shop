// The hand-drawn look: facades, roofs, watercolour wash and hatching are drawn in shaders, no textures.
import * as THREE from 'three';

const steps = new THREE.DataTexture(new Uint8Array([120, 172, 228, 255]), 4, 1, THREE.RedFormat);
steps.minFilter = steps.magFilter = THREE.LinearFilter; steps.needsUpdate = true;

/** Shared by everything that moves: seconds since the start. */
export const TIME = { value: 0 };
/** 1 while the game view is drawn: people, plants and signs then mark themselves in the alpha channel for inkPass. 0 for thumbnails and the workshop. */
export const MASK = { value: 0 };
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

/** Painted material: soft toon light, watercolour pigment, violet shade and coloured-pencil strokes.
 *  figure = people (kept crisp, thin lines), leaf = plants (few lines), sway = moves in the wind, soft = faces (almost no shading). */
export function sketchMaterial({ facade = false, wash = .16, washScale = .12, hatch = .2, figure = false, leaf = false, sign = false, soft = false, sway = 0, ...params } = {}) {
  const m = new THREE.MeshToonMaterial({ gradientMap: steps, ...params });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = TIME; s.uniforms.uMask = MASK;
    s.vertexShader = (facade ? 'attribute vec4 aWall; attribute vec2 aUv; varying vec4 vWall; varying vec2 vF;' : '') + 'varying vec3 vWP; uniform float uTime;\n' + s.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${sway ? `{ vec3 o=position;
        #ifdef USE_INSTANCING
        o=(instanceMatrix*vec4(position,1.)).xyz;
        #endif
        transformed.xz+=vec2(sin(uTime*1.5+o.x*.7+o.z*.4),cos(uTime*1.2+o.z*.8))*position.y*${sway.toFixed(3)}; }` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wq=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        wq=instanceMatrix*wq;
        #endif
        vWP=(modelMatrix*wq).xyz; ${facade ? 'vWall=aWall; vF=aUv;' : ''}`);
    s.fragmentShader = (facade ? 'varying vec4 vWall; varying vec2 vF;' : '') + 'varying vec3 vWP; uniform float uMask;\n' + NOISE + (facade ? FACADE : '') + '\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${facade ? 'diffuseColor.rgb=facade(diffuseColor.rgb,vF,vWall,vWP);' : ''}
        ${wash ? `{ vec2 q=vWP.xz+vWP.y*vec2(.7,.45); float pg=fbm(q*${washScale.toFixed(3)}), run=fbm(vec2(q.x*1.9+q.y*1.3,vWP.y*.35+q.y*.4)); // washes, and streaks that ran down the page
          float edge=smoothstep(.045,0.,abs(pg-.5)); float k=(pg-.5)*${(wash * 2.2).toFixed(3)}+(run-.5)*${(wash * 1.3).toFixed(3)}-edge*${(wash * .3).toFixed(3)};
          diffuseColor.rgb*=1.+k; diffuseColor.rgb+=vec3(.05,0.,-.06)*k*diffuseColor.rgb*4.; }` : ''}`)
      .replace('#include <opaque_fragment>', `
        { float lum=dot(outgoingLight,vec3(.33))/max(dot(diffuseColor.rgb,vec3(.33)),.02), dark=1.-smoothstep(.5,.95,lum);
          ${soft ? 'outgoingLight=mix(outgoingLight,diffuseColor.rgb*1.06,.72); dark*=.35;' : ''}
          outgoingLight*=mix(vec3(1.03,1.,.95),vec3(.9,.9,1.16),dark);
          ${hatch ? `float q=dot(vWP,vec3(1.,1.25,.8))*(vViewPosition.z<14.?17.:vViewPosition.z<45.?8.:2.4), al=dot(vWP,vec3(.6,-.9,.9)); q+=vn(vWP.xz*.8+vWP.y)*1.6; float fq=fwidth(q);
          float ht=(1.-smoothstep(.16,.16+fq*1.3+.05,abs(fract(q)-.5)))*smoothstep(.3,.6,vn(vec2(floor(q)*3.7,al*1.6)))*(1.-smoothstep(.2,.6,fq));
          outgoingLight*=1.-ht*dark*${hatch.toFixed(3)}*vec3(1.35,1.2,.6);` : ''} }
        #include <opaque_fragment>
        ${figure ? 'gl_FragColor.a=1.-.5*uMask;' : leaf ? 'gl_FragColor.a=1.-.25*uMask;' : sign ? 'gl_FragColor.a=1.-.38*uMask;' : ''}`);
  };
  m.customProgramCacheKey = () => `sketch${facade}|${wash}|${washScale}|${hatch}|${figure}|${leaf}|${sign}|${soft}|${sway}`;
  return m;
}

/** Final pass: turns the render into a painting. Brush dabs (Kuwahara filter), coloured-pencil lines from depth, watercolour sky, pigment and paper. */
export function inkPass() {
  return new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tC: { value: null }, tD: { value: null }, res: { value: new THREE.Vector2() }, near: { value: 1 }, far: { value: 1 }, iPV: { value: new THREE.Matrix4() }, cam: { value: new THREE.Vector3() }, haze: { value: 4500 }, px: { value: 1 }, uTime: TIME, boil: { value: 1 }, frame: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: NOISE + /* glsl */`
    varying vec2 v; uniform sampler2D tC,tD; uniform vec2 res; uniform float near,far,haze,px,uTime,boil,frame; uniform mat4 iPV; uniform vec3 cam;
    float iz(vec2 p){ float d=texture2D(tD,p).x; return (far-d*(far-near))/(far*near); } // 1/z: affine on planes, so its 2nd difference is zero except at creases
    float edge(vec2 p,float w){ p=(floor(p*res)+.5)/res; float c=iz(p); vec2 ox=vec2(w/res.x,0.),oy=vec2(0.,w/res.y); return max(abs(iz(p+ox)+iz(p-ox)-2.*c),abs(iz(p+oy)+iz(p-oy)-2.*c))/c; }
    /** Smooth flat dabs with crisp borders, like gouache. */
    vec3 dabs(vec2 p){
      vec3 m[4]; vec3 s[4]; for(int i=0;i<4;i++){ m[i]=vec3(0.); s[i]=vec3(0.); } vec2 t=px/res;
      for(int y=-4;y<=4;y++) for(int x=-4;x<=4;x++){ vec3 c=sqrt(clamp(texture2D(tC,p+vec2(float(x),float(y))*t).rgb,0.,1.)), q=c*c;
        if(x<=0&&y<=0){m[0]+=c;s[0]+=q;} if(x>=0&&y<=0){m[1]+=c;s[1]+=q;} if(x>=0&&y>=0){m[2]+=c;s[2]+=q;} if(x<=0&&y>=0){m[3]+=c;s[3]+=q;} }
      vec3 o=vec3(0.); float W=0.; for(int i=0;i<4;i++){ vec3 a=m[i]/25.; float r=dot(abs(s[i]/25.-a*a),vec3(1.)); float w=1./(1e-7+r*r*r); o+=a*w; W+=w; } o/=W; return o*o; }
    vec3 sky(vec3 rd){
      float h=rd.y; vec3 c=mix(vec3(.80,.90,.90),vec3(.20,.50,.80),smoothstep(-.02,.55,h)); c=mix(c,vec3(1.,.86,.70),smoothstep(.2,.0,h)*.45);
      vec2 q=rd.xz/(max(h,0.)+.22); c*=.95+.13*fbm(q*3.+4.);
      if(h>0.){ q+=uTime*.002; float n=fbm(q*1.15+2.)+.28*fbm(q*4.2)-.05, cl=smoothstep(.56,.63,n); float lit=clamp((n-(fbm((q+vec2(-.16,.12))*1.15+2.)+.28*fbm((q+vec2(-.16,.12))*4.2)-.05))*3.4+.6,0.,1.);
        vec3 cc=mix(vec3(.62,.68,.84),vec3(1.,.97,.9),smoothstep(.15,.75,lit)); c=mix(c,cc,cl*smoothstep(.0,.1,h)); c=mix(c,vec3(.42,.52,.74),smoothstep(.016,0.,abs(n-.575))*.3*smoothstep(.02,.14,h)); }
      // Far-away tree lines and roofs, washed in with a big brush.
      float az=atan(rd.z,rd.x)*9.; for(int i=0;i<2;i++){ float k=float(i), H=mix(.062,.034,k)*(.55+.9*fbm(vec2(az*(1.+k*1.3)+k*31.,1.))+.25*vn(vec2(az*9.,k))); c=mix(c,mix(vec3(.55,.72,.74),vec3(.47,.66,.54),k)*(.92+.2*fbm(vec2(az*3.,h*60.))),smoothstep(H+.003,H-.003,h)*mix(.55,.8,k)); }
      return c; }
    void main(){
      vec2 t=px/res, g=v*res/px; float beat=floor(uTime*3.)*boil;
      vec2 w1=(vec2(vn(g*.05+beat*7.3),vn(g*.05+40.+beat*3.1))-.5)*t, w2=(vec2(vn(g*.035+90.+beat*5.7),vn(g*.035+140.))-.5)*t;
      vec4 raw=texture2D(tC,v); float leaf=smoothstep(.12,.0,abs(raw.a-.75)), sgn=smoothstep(.05,.0,abs(raw.a-.62)), fig=smoothstep(.8,.5,raw.a)*(1.-leaf)*(1.-sgn);
      vec2 j=(vec2(vn(g*.11),vn(g*.11+60.))-.5)*t*2.6; vec3 col=mix(dabs(v+j),raw.rgb,max(fig,sgn));
      float dRaw=texture2D(tD,v).x, z=1./iz(v), paper=vn(g*.85)*.5+vn(g*.36)*.5;
      // Two passes of a soft pencil that never quite follow each other.
      float pen=mix(mix(1.,.5,leaf),.0,fig), far1=mix(1.,.5,smoothstep(50.,300.,z))*mix(1.,.25,leaf*smoothstep(15.,70.,z));
      float zn=1./max(max(iz(v+t*vec2(3.,0.)),iz(v-t*vec2(3.,0.))),max(iz(v+t*vec2(0.,3.)),iz(v-t*vec2(0.,3.)))); // nearest thing around: no line where land meets sky
      float a=smoothstep(.0045,.02,edge(v+w1*2.4,max(1.,floor(px+.5)))), b=smoothstep(.007,.04,edge(v+w2*7.+t*1.1,max(1.,floor(px+.5))))*.7;
      float ink=max(a*(.72+.5*vn(g*.07)),b*vn(g*.05+9.))*far1*pen; ink*=.62+.55*smoothstep(.2,.6,paper);
      vec4 f=iPV*vec4(v*2.-1.,1.,1.); vec3 rd=normalize(f.xyz/f.w-cam);
      if(dRaw>=.999999&&raw.a>.9) col=sky(normalize(rd+vec3(w1.x,w1.y,0.)*2.)); else { float hz=1.-exp(-pow(z/haze,1.7)); col=mix(col,vec3(.80,.89,.80),hz*.9); }
      ink*=exp(-pow(min(z,zn)/haze,1.7));
      col=clamp(col,0.,1.); vec3 pencil=col*col*.16+vec3(.045,.025,.06); col=mix(col,pencil,clamp(ink,0.,.88));
      // Pigment: denser where the wash pooled and where the paper is rough.
      float d=1.+.55*(fbm(g*.011)-.5)+.42*(paper-.5)*(1.-.6*fig); col=clamp(col-(col-col*col)*(d-1.),0.,1.);
      float l=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l),col,1.16); col=mix(col,vec3(1.,.95,.86),.035); col*=.965+.07*paper;
      // Unpainted paper around the edge of the page.
      vec2 e=min(v,1.-v)*res/px; float m=min(e.x,e.y)+16.*(fbm(g*.022)-.5)+7.*(vn(g*.16)-.5), pg=smoothstep(3.,9.,m-13.*frame+6.); vec3 sheet=vec3(.93,.88,.78)*(.95+.09*paper);
      col=mix(sheet,col*mix(.86,1.,smoothstep(8.,22.,m-13.*frame+6.)),mix(1.,pg,frame));
      gl_FragColor=vec4(max(col,0.),1.);
      #include <colorspace_fragment>
    }`
  });
}
