// The hand-drawn look: facades, roofs, watercolour wash and hatching are drawn in shaders, no textures.
import * as THREE from 'three';

const steps = new THREE.DataTexture(new Uint8Array([120, 172, 228, 255]), 4, 1, THREE.RedFormat);
steps.minFilter = steps.magFilter = THREE.LinearFilter; steps.needsUpdate = true;

/** Shared by everything that moves: seconds since the start. */
export const TIME = { value: 0 };
/** 1 while the game view is drawn: people, plants and signs then mark themselves in the alpha channel for inkPass. 0 for thumbnails and the workshop. */
export const MASK = { value: 0 };
/** The light of the moment, set by sky.js. `lights`: lamps, shops, signs, and the share of windows that are lit. */
export const LIT = { level: { value: 1 }, ambient: { value: new THREE.Color(1, 1, 1) }, lights: { value: new THREE.Vector4() }, wet: { value: 0 }, rain: { value: 0 }, mirror: { value: new THREE.Color(1, 1, 1) } };
// Smooth noise is read from a picture of random numbers: the graphics card blends the four corners itself, far cheaper than working them out for every pixel.
const NS = 512, fr = v => v - Math.floor(v), cell = (x, y) => { let a = fr(x * .1031), b = fr(y * .1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
const grains = new THREE.DataTexture(Uint16Array.from({ length: NS * NS }, (_, i) => THREE.DataUtils.toHalfFloat(cell(i % NS, Math.floor(i / NS)))), NS, NS, THREE.RedFormat, THREE.HalfFloatType);
grains.minFilter = grains.magFilter = THREE.LinearFilter; grains.wrapS = grains.wrapT = THREE.RepeatWrapping; grains.needsUpdate = true;
/** Every shader that includes NOISE needs this as its uniform `uGrains`. */
export const GRAINS = { value: grains };
export const NOISE = /* glsl */`
uniform sampler2D uGrains;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return textureLod(uGrains,(i+f+.5)/512.,0.).r; }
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
    if(!door){ float on=(st>10.5||st>.5&&st<1.5&&fl<.5&&front)?uLit.y:step(h21(vec2(ci*1.7+seed,fl*5.3+seed)),uLit.w); gLit=on*aa(win,0.,fw)*(1.-.75*aa(abs(f.x),.028,fw)*near)*(.62+.3*clamp(f.y/fh,0.,1.)); gCol=mix(vec3(1.,.6,.24),vec3(1.,.82,.5),h21(vec2(ci+seed,fl))); }
    c=mix(c,g,aa(win,0.,fw)); c=mix(c,vec3(.97,.94,.86),aa(abs(win-.1),.055,fw)*near*.75);
    c=mix(c,INK,aa(abs(win),frame*.8,fw)*mix(.35,.95,near));
    if(!door) c=mix(c,INK,step(win,0.)*aa(abs(f.x),.028,fw)*near*.8); }
  if(fl>.5&&st!=5.) c=mix(c,INK,aa(f.y,.035,fw)*.4);
  c*=mix(.8,1.,smoothstep(0.,1.3,uv.y+.5*vn(wp.xz*.8))); // grime pooling at the base
  return c;
}`;

/** Painted material: soft toon light, watercolour pigment, violet shade and coloured-pencil strokes.
 *  glow = [[colour, which of LIT.lights, colour when off]…]: paint that shines when that light is on.
 *  figure = people (kept crisp, thin lines), leaf = plants (few lines), sway = moves in the wind, soft = faces (almost no shading). */
export function sketchMaterial({ facade = false, wash = .16, washScale = .12, hatch = .2, figure = false, leaf = false, sign = false, soft = false, sway = 0, glow = null, ...params } = {}) {
  const m = new THREE.MeshToonMaterial({ gradientMap: steps, ...params });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uGrains: GRAINS, uTime: TIME, uMask: MASK, uLevel: LIT.level, uAmb: LIT.ambient, uLit: LIT.lights, uWet: LIT.wet, uRain: LIT.rain, uMirror: LIT.mirror });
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
    s.fragmentShader = (facade ? 'varying vec4 vWall; varying vec2 vF;' : '') + 'varying vec3 vWP; uniform float uMask,uLevel,uWet,uRain,uTime; uniform vec3 uAmb,uMirror; uniform vec4 uLit; float gLit=0.; vec3 gCol=vec3(1.,.8,.5);\n' + NOISE + (facade ? FACADE : '') + '\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${(glow || []).map(([hex, k, off]) => { const v = h => { const c = new THREE.Color(h); return `vec3(${[c.r, c.g, c.b].map(x => x.toFixed(4))})`; }; return `if(distance(diffuseColor.rgb,${v(hex)})<.006){ gLit=uLit.${k}*.95; gCol=${v(hex)}*1.1; ${off ? `diffuseColor.rgb=mix(diffuseColor.rgb,${v(off)},uMask*(1.-gLit));` : ''} }`; }).join('\n')}
        ${facade ? 'diffuseColor.rgb=facade(diffuseColor.rgb,vF,vWall,vWP);' : ''}
        ${wash ? `{ vec2 q=vWP.xz+vWP.y*vec2(.7,.45); float pg=fbm(q*${washScale.toFixed(3)}), run=fbm(vec2(q.x*1.9+q.y*1.3,vWP.y*.35+q.y*.4)); // washes, and streaks that ran down the page
          float edge=smoothstep(.045,0.,abs(pg-.5)); float k=(pg-.5)*${(wash * 2.2).toFixed(3)}+(run-.5)*${(wash * 1.3).toFixed(3)}-edge*${(wash * .3).toFixed(3)};
          diffuseColor.rgb*=1.+k; diffuseColor.rgb+=vec3(.05,0.,-.06)*k*diffuseColor.rgb*4.; }` : ''}`)
      .replace('#include <opaque_fragment>', `
        { float lum=dot(outgoingLight,vec3(.33))/max(dot(diffuseColor.rgb,vec3(.33)),.02)/mix(1.,uLevel,uMask), dark=1.-smoothstep(.5,.95,lum);
          ${soft ? `float sunny=1.; // is this face out in the light? Things within half a metre, such as its own hair, do not count
          #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          if(receiveShadow){ vec4 sc=vDirectionalShadowCoord[0]; sc.z-=.5/3550.*sc.w; sunny=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,1.,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,sc); }
          #endif
          vec3 flat0=mix(diffuseColor.rgb*mix(vec3(1.08,1.24,1.62),vec3(.96,1.02,1.16),uLevel)*min(1.,dot(reflectedLight.indirectDiffuse,vec3(.37))/max(dot(diffuseColor.rgb,vec3(.333)),.02)),diffuseColor.rgb*1.06*mix(vec3(1.),uAmb,uMask),mix(1.,sunny,uMask));
          outgoingLight=mix(outgoingLight,flat0,.72); dark*=.35;` : ''}
          outgoingLight*=mix(vec3(1.03,1.,.95),vec3(.9,.9,1.16),dark);
          ${hatch ? `float q=dot(vWP,vec3(1.,1.25,.8))*(vViewPosition.z<14.?17.:vViewPosition.z<45.?8.:2.4), al=dot(vWP,vec3(.6,-.9,.9)); q+=vn(vWP.xz*.8+vWP.y)*1.6; float fq=fwidth(q);
          float ht=(1.-smoothstep(.16,.16+fq*1.3+.05,abs(fract(q)-.5)))*smoothstep(.3,.6,vn(vec2(floor(q)*3.7,al*1.6)))*(1.-smoothstep(.2,.6,fq));
          outgoingLight*=1.-ht*dark*${hatch.toFixed(3)}*vec3(1.35,1.2,.6);` : ''}
          ${sign ? 'outgoingLight=max(outgoingLight,diffuseColor.rgb*uLit.z*uMask*.9);' : ''}
          ${figure || leaf || sign ? '' : `if(uWet*uMask>.01&&vWP.y<.12){ // rain darkens the ground, and fills the dips in paving
            float up=step(.9,inverseTransformDirection(normal,viewMatrix).y)*uWet, hue=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));
            float pool=up*smoothstep(.5,.56,fbm(vWP.xz*.33+3.))*smoothstep(.22,.1,hue); outgoingLight*=1.-.3*up;
            vec2 rc=floor(vWP.xz*1.6), rf=fract(vWP.xz*1.6)-.5; float rh=h21(rc), ra=fract(uTime*(.8+rh*.5)+rh*7.), rd=abs(length(rf-(vec2(h21(rc+7.),h21(rc+13.))-.5)*.4)-ra*.3);
            outgoingLight=mix(outgoingLight,uMirror*(.82+.2*vn(vWP.xz*1.7)),pool*.6); outgoingLight+=uMirror*(1.-smoothstep(.008,.03,rd))*(1.-ra)*uRain*up*(.25+.5*pool); }`}
          outgoingLight=mix(outgoingLight,gCol,gLit*uMask); }
        #include <opaque_fragment>
        ${figure ? 'gl_FragColor.a=1.-.5*uMask;' : leaf ? 'gl_FragColor.a=1.-.25*uMask;' : sign ? 'gl_FragColor.a=1.-.38*uMask;' : ''}`);
  };
  m.customProgramCacheKey = () => `sketch${facade}|${wash}|${washScale}|${hatch}|${figure}|${leaf}|${sign}|${soft}|${sway}|${glow || ''}`;
  return m;
}

/** Final pass: turns the render into a painting. Brush dabs (Kuwahara filter), coloured-pencil lines from depth, watercolour sky, pigment and paper. */
export function inkPass() {
  return new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { uGrains: GRAINS, tC: { value: null }, tD: { value: null }, res: { value: new THREE.Vector2() }, near: { value: 1 }, far: { value: 1 }, iPV: { value: new THREE.Matrix4() }, cam: { value: new THREE.Vector3() }, haze: { value: 4500 }, px: { value: 1 }, uTime: TIME, boil: { value: 1 }, frame: { value: 0 },
      ...Object.fromEntries(Object.entries({ uZen: '#7cbce7', uHor: '#e7f3f3', uGlow: '#ffeedb', uCloud: '#fffcf3', uShade: '#ced7ec', uHaze: '#e7f2e7' }).map(([k, v]) => [k, { value: new THREE.Color(v) }])), uSun: { value: new THREE.Vector3(-.5, .7, .4) }, uMoon: { value: new THREE.Vector3(0, -1, 0) }, uLevel: { value: 1 }, uNight: { value: 0 }, uWet: LIT.wet, uEdge: { value: .56 }, uRain: { value: 0 }, uHeat: { value: 0 }, uWin: { value: 0 },
      lampN: { value: 0 }, lampP: { value: Array.from({ length: 28 }, () => new THREE.Vector4()) }, lampC: { value: Array.from({ length: 28 }, () => new THREE.Vector4()) }, lampD: { value: Array.from({ length: 28 }, () => new THREE.Vector4()) }, lampE: { value: Array.from({ length: 28 }, () => new THREE.Vector4()) }, lampM: { value: Array.from({ length: 6 }, () => new THREE.Matrix4()) }, tL: { value: null }, shade: { value: 1 }, uPen: { value: 1 }, uDabs: { value: 1 }, uPaper: { value: 1 }, uClouds: { value: 0 } },
    vertexShader: 'varying vec2 v0; void main(){ v0=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: NOISE + /* glsl */`
    varying vec2 v0; uniform sampler2D tC,tD; uniform vec2 res; uniform float near,far,haze,px,uTime,boil,frame; uniform mat4 iPV; uniform vec3 cam,uZen,uHor,uGlow,uCloud,uShade,uHaze,uSun,uMoon; uniform float uWet,uLevel,uNight,uEdge,uRain,uHeat,uWin; uniform int lampN; uniform vec4 lampP[28],lampC[28],lampD[28],lampE[28]; uniform mat4 lampM[6]; uniform highp sampler2D tL; uniform float shade,uPen,uDabs,uPaper,uClouds;
    float iz(vec2 p){ float d=textureLod(tD,p,0.).x; return (far-d*(far-near))/(far*near); } // 1/z: affine on planes, so its 2nd difference is zero except at creases
    vec3 at3(vec2 p){ vec4 f=iPV*vec4(p*2.-1.,1.,1.); return cam+(f.xyz/f.w-cam)/(iz(p)*far); } // the point in the world behind a pixel
    /** How much of a lamp reaches p: 8 soft samples in its tile of the shadow picture. */
    float lampShadow(int k,vec3 p,float turn){ vec4 q=lampM[k]*vec4(p,1.); if(q.w<=0.) return 1.; vec3 c=q.xyz/q.w*.5+.5; if(min(c.x,c.y)<.012||max(c.x,c.y)>.988||c.z>1.) return 1.;
      vec2 o=vec2(mod(float(k),3.),floor(float(k)/3.)); float s=0.; for(int i=0;i<8;i++){ float a=float(i)*2.4+turn, r=.0062*sqrt((float(i)+.4)/8.); s+=step(c.z,textureLod(tL,(o+clamp(c.xy+vec2(cos(a),sin(a))*r,.004,.996))/vec2(3.,2.),0.).x); }
      return s/8.; }
    float edge(vec2 p,float w){ p=(floor(p*res)+.5)/res; float c=iz(p); vec2 ox=vec2(w/res.x,0.),oy=vec2(0.,w/res.y); return max(abs(iz(p+ox)+iz(p-ox)-2.*c),abs(iz(p+oy)+iz(p-oy)-2.*c))/c; }
    /** Smooth flat dabs with crisp borders, like gouache. Every other pixel, as on a chessboard, looks the same as all of them. */
    vec3 dabs(vec2 p){
      vec3 m[4]; vec3 s[4]; for(int i=0;i<4;i++){ m[i]=vec3(0.); s[i]=vec3(0.); } vec2 t=px/res;
      for(int y=-4;y<=4;y++) for(int x=-4+((y+4)&1);x<=4;x+=2){ vec3 c=sqrt(clamp(textureLod(tC,p+vec2(float(x),float(y))*t,0.).rgb,0.,1.)), q=c*c;
        if(x<=0&&y<=0){m[0]+=c;s[0]+=q;} if(x>=0&&y<=0){m[1]+=c;s[1]+=q;} if(x>=0&&y>=0){m[2]+=c;s[2]+=q;} if(x<=0&&y>=0){m[3]+=c;s[3]+=q;} }
      vec3 o=vec3(0.); float W=0.; for(int i=0;i<4;i++){ vec3 a=m[i]/13.; float r=dot(abs(s[i]/13.-a*a),vec3(1.)); float w=1./(1e-7+r*r*r); o+=a*w; W+=w; } o/=W; return o*o; }
    vec3 sky(vec3 rd){
      float h=rd.y, beat=floor(uTime*3.)*boil, sa=dot(rd,uSun), ma=dot(rd,uMoon); vec3 c=mix(uHor,uZen,smoothstep(-.02,.55,h)); c=mix(c,uGlow,smoothstep(.3,.0,h)*(.4+.55*pow(max(sa,0.),4.)*(1.-.6*smoothstep(.2,.6,uSun.y))));
      vec2 q=rd.xz/(max(h,0.)+.22); c*=.95+.13*fbm(q*3.+4.);
      if(uNight>.01&&h>0.){ // stars: small dabs, a few of them twinkling
        for(int i=0;i<2;i++){ float k=float(i); vec2 s=vec2(atan(rd.z,rd.x)*(15.+k*11.)*sqrt(1.-h*h),asin(h)*(15.+k*11.)), id=floor(s), f=fract(s)-.5; float r=h21(id+k*40.); vec2 o=(vec2(h21(id+9.),h21(id+21.))-.5)*.6; float d=length(f-o), sz=(.035+.06*fract(r*57.))*(.8+.35*sin(uTime*1.7+r*90.)*boil); c+=vec3(1.,.95,.8)*step(.62,r)*smoothstep(sz,sz*.35,d)*uNight*smoothstep(.02,.2,h); } }
      if(ma>.9){ // the moon, with a soft ring and a few craters
        vec3 X=normalize(cross(uMoon,vec3(0.,1.,0.))), Y=cross(X,uMoon); vec2 m=vec2(dot(rd,X),dot(rd,Y)); float d=length(m)+.0012*(vn(vec2(atan(m.y,m.x)*3.,beat))-.5), R=.05, s=uNight*.9+.1;
        c+=vec3(.5,.6,.95)*.34*s*exp(-max(d-R,0.)*13.); float w=smoothstep(R+.002,R-.002,d); vec3 mc=vec3(1.,.95,.78)*(.86+.2*fbm(m*60.)); mc=mix(mc,vec3(.74,.72,.72),.55*smoothstep(.5,.62,vn(m*75.+3.))); mc*=mix(.55,1.,smoothstep(-.02,.012,R*.95-length(m-vec2(.016,.01)))); c=mix(c,mc,w*s); }
      float up=smoothstep(-.1,.02,uSun.y);
      if(sa>.3&&up>0.){ // the sun: a flat painted disc, a pencil ring that never sits still, and light around it
        vec3 X=normalize(cross(uSun,vec3(0.,1.,0.))), Y=cross(X,uSun); vec2 m=vec2(dot(rd,X),dot(rd,Y)); float an=atan(m.y,m.x), d=length(m), low=1.-smoothstep(.05,.5,uSun.y), R=.055+.02*low+.012*uHeat, wob=.004*(vn(vec2(an*2.5+20.,beat))-.5); vec3 sc=mix(vec3(1.,.9,.5),vec3(1.,.42,.16),low);
        c+=mix(vec3(1.,.9,.6),vec3(1.,.45,.2),low)*up*(.5*exp(-max(d-R,0.)*9.)+uHeat*.35*exp(-d*3.)); float ray=smoothstep(.35,.1,abs(fract(an*12./6.2832+.5)-.5)+.12*vn(vec2(an*9.,beat)))*smoothstep(R*1.28,R*1.4,d)*smoothstep(R*(1.9+uHeat*.5),R*1.6,d); c=mix(c,sc*1.05,ray*.75*up);
        c=mix(c,mix(sc,vec3(1.,.97,.8),.55*smoothstep(R,0.,d)*(1.-low)),smoothstep(R+.002,R-.002,d+wob)*up); c=mix(c,sc*vec3(.85,.55,.4),smoothstep(.0032,.0012,abs(d+wob*1.6-R))*.7*up); }
      if(h>0.){ q+=uTime*.002*(1.+3.*uRain); float n=fbm(q*1.15+2.)+.28*fbm(q*4.2)-.05, ed=uEdge+smoothstep(.42,.56,uEdge)*.4*max(smoothstep(.93,.992,sa)*step(0.,uSun.y),smoothstep(.95,.994,ma)*uNight), cl=smoothstep(ed,ed+.07,n); float lit=clamp((n-(fbm((q+vec2(-.16,.12))*1.15+2.)+.28*fbm((q+vec2(-.16,.12))*4.2)-.05))*3.4+.6,0.,1.);
        vec3 cc=mix(uShade,uCloud,smoothstep(.15,.75,lit)); cc+=uGlow*.3*pow(max(sa,0.),6.)*(1.-uNight)*(1.-.8*uRain); c=mix(c,cc,cl*smoothstep(.0,.1,h)*mix(1.,.8,uNight)); c=mix(c,uShade*vec3(.68,.74,.84),smoothstep(.016,0.,abs(n-ed-.015))*.3*smoothstep(.02,.14,h)); }
      // Far-away tree lines and roofs, washed in with a big brush. At night a few windows shine there.
      float az=atan(rd.z,rd.x)*9.; for(int i=0;i<2;i++){ float k=float(i), H=mix(.062,.034,k)*(.55+.9*fbm(vec2(az*(1.+k*1.3)+k*31.,1.))+.25*vn(vec2(az*9.,k))), in1=smoothstep(H+.003,H-.003,h); c=mix(c,mix(vec3(.55,.72,.74),vec3(.47,.66,.54),k)*(.92+.2*fbm(vec2(az*3.,h*60.)))*mix(uHaze,vec3(1.),uLevel*uLevel),in1*mix(.55,.8,k));
        vec2 s=vec2(az*26.,h*330.), id=floor(s); c+=vec3(1.,.66,.28)*in1*uWin*step(.93,h21(id+k*17.))*smoothstep(.34,.2,length(fract(s)-.5))*.7; }
      return c; }
    void main(){
      vec2 vUv0=v0; if(uHeat>.01&&boil>.5){ float far0=smoothstep(14.,70.,1./iz(v0)); vUv0.x+=sin(v0.y*res.y/px*.22+uTime*5.)*far0*uHeat*.9*px/res.x; } // air trembling over hot ground
      vec2 t=px/res, v=vUv0, g=v*res/px; float beat=floor(uTime*3.)*boil;
      vec2 w1=(vec2(vn(g*.05+beat*7.3),vn(g*.05+40.+beat*3.1))-.5)*t, w2=(vec2(vn(g*.035+90.+beat*5.7),vn(g*.035+140.))-.5)*t;
      vec4 raw=textureLod(tC,v,0.); float leaf=smoothstep(.12,.0,abs(raw.a-.75)), sgn=smoothstep(.05,.0,abs(raw.a-.62)), fig=smoothstep(.8,.5,raw.a)*(1.-leaf)*(1.-sgn);
      vec2 j=(vec2(vn(g*.11),vn(g*.11+60.))-.5)*t*2.6; vec3 col=clamp(raw.rgb,0.,1.); float dRaw=textureLod(tD,v,0.).x, crisp=max(fig,sgn);
      if(uDabs>.5){ if(crisp>.999||dRaw>=.999999) col=raw.rgb; else col=mix(dabs(v+j),raw.rgb,crisp); } // the sky and people are not dabbed, so skip the work there
      float z=1./iz(v), paper=vn(g*.85)*.5+vn(g*.36)*.5;
      // Two passes of a soft pencil that never quite follow each other.
      float pen=mix(mix(1.,.5,leaf),.0,fig), far1=mix(1.,.5,smoothstep(50.,300.,z))*mix(1.,.25,leaf*smoothstep(15.,70.,z));
      float zn=1./max(max(iz(v+t*vec2(3.,0.)),iz(v-t*vec2(3.,0.))),max(iz(v+t*vec2(0.,3.)),iz(v-t*vec2(0.,3.)))); // nearest thing around: no line where land meets sky
      float a=smoothstep(.0045,.02,edge(v+w1*2.4,max(1.,floor(px+.5)))), b=smoothstep(.007,.04,edge(v+w2*7.+t*1.1,max(1.,floor(px+.5))))*.7;
      float ink=max(a*(.72+.5*vn(g*.07)),b*vn(g*.05+9.))*far1*pen*uPen; ink*=.62+.55*smoothstep(.2,.6,paper);
      vec4 f=iPV*vec4(v*2.-1.,1.,1.); vec3 rd=normalize(f.xyz/f.w-cam);
      bool air=dRaw>=.999999; vec3 wp=air?cam+rd*1e5:at3(v), halo=vec3(0.), N=vec3(0.,1.,0.); float dist=length(wp-cam), turn=h21(gl_FragCoord.xy)*6.283;
      if(!air&&(lampN>0||shade>0.&&z<45.)){ // which way the surface faces, from its neighbours; the closer neighbour on each side avoids outlines
        vec2 e=1./res; vec3 l=at3(v-vec2(e.x,0.)), r=at3(v+vec2(e.x,0.)), d=at3(v-vec2(0.,e.y)), u=at3(v+vec2(0.,e.y)); vec3 dx=dot(l-wp,l-wp)<dot(r-wp,r-wp)?wp-l:r-wp, dy=dot(d-wp,d-wp)<dot(u-wp,u-wp)?wp-d:u-wp; N=normalize(cross(dx,dy)+vec3(0.,1e-9,0.)); }
      if(shade>0.&&!air&&z<45.){ // soft shade where things touch: under cars, tables and feet
        float occ=0., R=clamp(.34*res.y/(z*1.15),3.,90.*px); for(int i=0;i<7;i++){ float a=float(i)*2.4+turn, r=R*sqrt((float(i)+.5)/7.); vec3 o=at3(v+vec2(cos(a),sin(a))*r/res)-wp; float m=dot(o,o); occ+=max(0.,dot(o,N)-.02-.002*z)/(sqrt(m)+.03)*smoothstep(.75,.2,sqrt(m)); }
        occ=clamp(occ/7.*1.7,0.,1.)*smoothstep(45.,25.,z)*(1.-.75*fig)*(1.-.6*leaf); col*=1.-occ*.62*shade*vec3(1.,.96,.8); }
      if(uClouds>0.&&!air){ float in0=0.; for(int i=0;i<28;i++){ if(i>=lampN) break; if(lampE[i].z>.5){ vec4 D=lampD[i]; vec3 e=lampP[i].xyz-wp; float cs=cos(D.w), sn=sin(D.w); vec3 b=abs(vec3(-e.x*cs+e.z*sn,-e.y,-e.x*sn-e.z*cs))-D.xyz; in0=max(in0,step(max(b.x,max(b.y,b.z)),.05)); } } // shadows of clouds, but not inside the shops
        col*=1.-(1.-in0)*uClouds*.34*smoothstep(.5,.6,fbm(wp.xz*.021+vec2(uTime*.022,uTime*.009)))*vec3(1.,.92,.72); }
      if(lampN>0){ vec3 lit=vec3(0.); float rough=.1*(vn(wp.xz*2.3+wp.y)-.5);
        for(int i=0;i<28;i++){ if(i>=lampN) break; vec3 L=lampP[i].xyz, c=lampC[i].rgb, e=L-wp; float R=lampP[i].w, d=length(e); vec4 D=lampD[i], E=lampE[i];
          if(E.z>.5){ // a lit room: even light from the ceiling, a little dimmer in the corners
            if(!air){ float cs=cos(D.w), sn=sin(D.w); vec3 q=vec3(-e.x*cs+e.z*sn,-e.y,-e.x*sn-e.z*cs), b=abs(q)-D.xyz; float in1=1.-smoothstep(-.06,.06,max(b.x,max(b.y,b.z))); vec2 k=q.xz/D.xz; lit+=c*in1*(.52+.34*max(N.y,0.)+.14*(1.-abs(N.y)))*(1.-.3*dot(k,k)*.5)*1.25; }
            continue; }
          if(!air&&d<R){ vec3 l=e/max(d,.001); float cone=smoothstep(D.w,mix(D.w,1.,.85),dot(-l,D.xyz)); if(cone>.002){ float q=d/R, fall=(1.-q*q*q*q); fall*=fall/(1.+7.*q*q); float nl=mix(clamp((dot(N,l)+.15)/1.15,0.,1.),.7,.65*fig+.5*leaf), k=cone*fall*nl;
            if(E.x>=0.&&k>.004) k*=mix(1.,lampShadow(int(E.x+.5),wp+N*.035+l*.03,turn),.94*E.w); lit+=c*k*(1.+rough); } }
          if(lampC[i].w>0.){ vec3 p=L-cam; float s=dot(p,rd), m=dot(p,p)-s*s, w=.11+.009*s+.14*uRain; if(s>0.&&s<dist+.4) halo+=c*lampC[i].w*(exp(-m/(w*w))*.42+exp(-m/(w*w*10.))*.07);
            if(E.y>0.){ float ax=dot(rd,D.xyz), t=dot(p,D.xyz), den=max(1.-ax*ax,.02), sv=max((dot(p,rd)-ax*t)/den,0.); sv=min(sv,dist); vec3 g3=rd*sv-p; float hh=dot(g3,D.xyz), rr=length(g3-D.xyz*hh); if(hh>0.) halo+=c*E.y*(.013+.008*uRain)*(1.-smoothstep(0.,hh*.75+.22,rr))*(1.-smoothstep(0.,9.5,hh)); } // the cone itself, just visible in the air
            if(uWet>.01&&!air&&abs(wp.y)<.12){ p.y=-L.y-cam.y; s=dot(p,rd); vec3 o=p-rd*s; if(s>0.) halo+=c*lampC[i].w*exp(-(dot(o.xz,o.xz)+o.y*o.y*.035)/(.05+.0009*s*s))*.6*uWet*smoothstep(.3,.62,vn(wp.xz*vec2(3.1,3.7)+uTime*.6)); } } } // lamps mirrored in the wet street
        lit/=1.+.25*max(lit.r,max(lit.g,lit.b)); col*=1.+lit*(1.-.75*sgn)*(2.8/max(uLevel,.3))*mix(vec3(1.),vec3(1.16,1.07,.68),uNight); float hi=max(col.r,max(col.g,col.b)); col*=hi>.6?(.6+.4*(1.-exp(-(hi-.6)*2.5)))/hi:1.; }
      if(air){ vec3 s=sky(normalize(rd+vec3(w1.x,w1.y,0.)*2.)); col=mix(s,raw.rgb,clamp((1.-raw.a)*1.1,0.,1.)*step(raw.a,.97)); } else { float hz=1.-exp(-pow(z/haze,1.7)); col=mix(col,uHaze,hz*.9); }
      col+=halo*(1.-.4*fig);
      if(uRain>.01){ float a=g.x+g.y*.09, k=vn(vec2(a*.5,g.y*.018+uTime*9.)), b=vn(vec2(a*.23+50.,g.y*.01+uTime*6.5)); float s=(smoothstep(.72,.86,k)*.6+smoothstep(.74,.86,b)*.5)*uRain*smoothstep(7.,30.,air?60.:z); col=mix(col,uHaze*1.12+.03,s*.34); } // rain further away
      col*=mix(vec3(1.),vec3(1.06,1.,.9),uHeat);
      ink*=exp(-pow(min(z,zn)/haze,1.7));
      col=clamp(col,0.,1.); vec3 pencil=col*col*.16+vec3(.045,.025,.06)*mix(.12,1.,uLevel); col=mix(col,pencil,clamp(ink,0.,.88));
      // Pigment: denser where the wash pooled and where the paper is rough.
      float d=1.+uPaper*(.55*(fbm(g*.011)-.5)+.42*(paper-.5)*(1.-.6*fig)); col=clamp(col-(col-col*col)*(d-1.),0.,1.);
      float l=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l),col,1.16); col=mix(col,vec3(1.,.95,.86),.035); col*=mix(1.,.965+.07*paper,uPaper);
      // Unpainted paper around the edge of the page.
      vec2 e=min(v,1.-v)*res/px; float m=min(e.x,e.y)+16.*(fbm(g*.022)-.5)+7.*(vn(g*.16)-.5), pg=smoothstep(3.,9.,m-13.*frame+6.); vec3 sheet=vec3(.93,.88,.78)*(.95+.09*paper);
      col=mix(sheet,col*mix(.86,1.,smoothstep(8.,22.,m-13.*frame+6.)),mix(1.,pg,frame));
      gl_FragColor=vec4(max(col,0.),1.);
      #include <colorspace_fragment>
    }`
  });
}
