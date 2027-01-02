// Camera effects and filters, laid over the finished drawing. Everything here can be switched on and off in Settings.
// When none is on, this whole step is skipped and costs nothing.
import * as THREE from 'three';
import { GRAINS, NOISE } from './style.js';

/** Colour looks; the number is used in the shader. */
export const LOOKS = { none: ['None', 0], golden: ['Golden hour', 1], film: ['Old film', 2], pastel: ['Pastel', 3], vivid: ['Vivid anime', 4], comic: ['Comic print', 5], sketch: ['Pencil sketch', 6], sepia: ['Sepia photo', 7], cool: ['Cool blue', 8], dream: ['Dreamy', 9] };
const VERT = 'varying vec2 v0; void main(){ v0=uv; gl_Position=vec4(position.xy,0.,1.); }';
export function createPost(renderer, ink) {
  const K = ink.uniforms, U = n => K[n], amount = Object.fromEntries(['dof', 'bloom', 'rays', 'flare', 'reflect', 'mist', 'rim', 'vignette', 'grain', 'fringe', 'rush', 'bars', 'look', 'flash'].map(k => [k, { value: 0 }]));
  const a = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }), b1 = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }), b2 = b1.clone(), b3 = b1.clone(), b4 = b1.clone();
  const scene = new THREE.Scene(), cam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  const pass = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(scene, cam); }, small = frag => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: VERT, fragmentShader: 'varying vec2 v0; uniform sampler2D t; uniform vec2 d;\n' + frag });
  const bright = small('void main(){ vec3 c=vec3(0.); for(int y=0;y<2;y++) for(int x=0;x<2;x++){ vec3 s=texture2D(t,v0+(vec2(float(x),float(y))-.5)*d*2.).rgb; float l=max(s.r,max(s.g,s.b)); c+=s*smoothstep(.72,1.,l); } gl_FragColor=vec4(c*.25,1.); }');
  const blur = small('void main(){ vec3 c=texture2D(t,v0).rgb*.204; c+=(texture2D(t,v0+d*1.41).rgb+texture2D(t,v0-d*1.41).rgb)*.304; c+=(texture2D(t,v0+d*3.3).rgb+texture2D(t,v0-d*3.3).rgb)*.094; gl_FragColor=vec4(c,1.); }');
  const main = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: VERT,
    uniforms: { uGrains: GRAINS, tI: { value: a.texture }, tB: { value: b2.texture }, tB2: { value: b4.texture }, tC: U('tC'), tD: U('tD'), res: U('res'), near: U('near'), far: U('far'), iPV: U('iPV'), PV: { value: new THREE.Matrix4() }, cam: U('cam'), px: U('px'), uTime: U('uTime'), uSun: U('uSun'), uMoon: U('uMoon'), uHaze: U('uHaze'), uGlow: U('uGlow'), uLevel: U('uLevel'), uNight: U('uNight'), uWet: U('uWet'), uRain: U('uRain'), sunAt: { value: new THREE.Vector4() }, focus: { value: 4 }, speed: { value: 0 }, morning: { value: 0 }, ...Object.fromEntries(Object.entries(amount).map(([k, v]) => ['k' + k, v])) },
    fragmentShader: NOISE + /* glsl */`
    varying vec2 v0; uniform sampler2D tI,tB,tB2,tC,tD; uniform vec2 res; uniform float near,far,px,uTime,uLevel,uNight,uWet,uRain,focus,speed,morning,kdof,kbloom,krays,kflare,kreflect,kmist,krim,kvignette,kgrain,kfringe,krush,kbars,klook,kflash; uniform mat4 iPV,PV; uniform vec3 cam,uSun,uMoon,uHaze,uGlow; uniform vec4 sunAt;
    float iz(vec2 p){ float d=textureLod(tD,p,0.).x; return (far-d*(far-near))/(far*near); }
    vec3 at3(vec2 p){ vec4 f=iPV*vec4(p*2.-1.,1.,1.); return cam+(f.xyz/f.w-cam)/(iz(p)*far); }
    vec3 pic(vec2 p){ if(kfringe<=0.) return textureLod(tI,p,0.).rgb; vec2 o=(p-.5)*dot(p-.5,p-.5)*.02*kfringe; return vec3(textureLod(tI,p+o,0.).r,textureLod(tI,p,0.).g,textureLod(tI,p-o,0.).b); }
    float away(float z){ return clamp((abs(1./z-1./focus)*focus-.18)*1.15,0.,1.); } // how far out of focus
    void main(){
      vec2 v=v0, t=px/res; vec3 col=pic(v); float d0=textureLod(tD,v,0.).x, z=1./iz(v), turn=h21(gl_FragCoord.xy+fract(uTime)*17.)*6.283; bool air=d0>=.999999; vec3 wp=air?cam:at3(v);
      if(kdof>0.){ // blur by distance: 22 samples in a spiral, each counting only as far as it is blurred itself
        float R=away(z)*9.*kdof; vec3 s=col; float w=1.; for(int i=1;i<22;i++){ float r=sqrt(float(i)/22.)*9.*kdof, an=float(i)*2.4+turn*.15; vec2 q=v+vec2(cos(an),sin(an))*r*t; float zq=1./iz(q), c=away(zq)*9.*kdof; if(zq>z) c=min(c,R); float k=smoothstep(r-1.,r+1.,c); s+=pic(q)*k; w+=k; } col=s/w; }
      if(krush>0.&&speed>.01){ vec2 o=(v-vec2(.5,.52)); float e=smoothstep(.12,.7,length(o*vec2(res.x/res.y,1.))); vec3 s=col; for(int i=1;i<9;i++) s+=pic(v-o*e*speed*krush*.13*(float(i)+h21(gl_FragCoord.xy)-.5)/8.); col=s/9.; }
      // Wet ground mirrors what stands behind it: follow the mirrored ray until it meets something in the picture.
      if(kreflect>0.&&uWet>.05&&!air&&wp.y<.17&&wp.y>-.3&&z<70.){ vec2 e=1./res; vec3 N=normalize(cross(at3(v+vec2(e.x,0.))-wp,at3(v+vec2(0.,e.y))-wp));
        if(abs(N.y)>.96){ vec3 rd=normalize(wp-cam), r=reflect(rd,normalize(vec3((vn(wp.xz*5.+uTime*.4)-.5)*.035,1.,(vn(wp.zx*5.3-uTime*.37)-.5)*.035))); float pool=smoothstep(.49,.57,fbm(wp.xz*.33+3.)), s=.18*(1.+.4*h21(gl_FragCoord.xy)), fr=pow(1.-max(-rd.y,0.),3.); vec3 hit=vec3(0.); float got=0.;
          for(int i=0;i<30;i++){ vec3 p=wp+r*s; vec4 q=PV*vec4(p,1.); if(q.w<=0.) break; vec2 u=q.xy/q.w*.5+.5; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) break; float zs=1./iz(u), dz=q.w-zs; if(dz>0.&&dz<.25+s*.3){ hit=textureLod(tI,u,0.).rgb; got=smoothstep(0.,.08,min(min(u.x,1.-u.x),min(u.y,1.-u.y)))*(1.-float(i)/34.); break; } s*=1.21; }
          if(wp.y<.12||wp.y<.17) col=mix(col,hit*mix(.82,1.,pool),got*uWet*kreflect*clamp(mix(.1,.72,pool)+fr*.3,0.,.85)); } }
      if(kmist>0.&&morning>.01){ float k=air?.25*smoothstep(.12,0.,normalize((iPV*vec4(v*2.-1.,1.,1.)).xyz/(iPV*vec4(v*2.-1.,1.,1.)).w-cam).y):(1.-exp(-max(z-6.,0.)*.028))*exp(-max(wp.y-.4,0.)*.34)*(.72+.56*fbm(wp.xz*.07+uTime*.03)); col=mix(col,uHaze*1.02,clamp(k*morning*kmist,0.,.85)); }
      if(krim>0.&&!air){ float fig=step(abs(textureLod(tC,v,0.).a-.5),.06); if(fig>0.){ vec2 dir=normalize(sunAt.xy-v+vec2(0.,.35)+1e-4); float open=0.; for(int i=1;i<4;i++) open+=step(z+.35,1./iz(v+dir*float(i)*1.6*t*clamp(5./z,.5,2.2)))/3.; col+=mix(uGlow,vec3(.55,.68,1.),uNight)*open*.34*krim*uLevel*(1.-uRain*.7); } }
      if(krays>0.&&sunAt.z>0.){ vec2 o=(sunAt.xy-v)/26.; float s=0.; vec2 q=v+o*h21(gl_FragCoord.xy); for(int i=0;i<26;i++){ if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) s+=step(.999999,textureLod(tD,q,0.).x)*(1.-float(i)/30.); q+=o; } float l=length((sunAt.xy-v)*vec2(res.x/res.y,1.)); col+=uGlow*s/26.*exp(-l*1.7)*.62*krays*sunAt.z; }
      if(kbloom>0.) col+=(textureLod(tB,v,0.).rgb*.5+textureLod(tB2,v,0.).rgb*.62)*kbloom*mix(.42,1.05,uNight);
      if(kflare>0.&&sunAt.w>0.){ vec2 A=vec2(res.x/res.y,1.), c=vec2(.5), dir=c-sunAt.xy; for(int i=0;i<5;i++){ float f=float(i)*.42+.35, R=.03+.035*h21(vec2(float(i),3.)); float d=length((v-(sunAt.xy+dir*f))*A); col+=mix(vec3(1.,.75,.4),vec3(.5,.9,.8),h21(vec2(float(i),9.)))*(smoothstep(R,R*.86,d)*.06+smoothstep(.006,0.,abs(d-R))*.07)*kflare*sunAt.w; } }
      if(kflash>0.) col=mix(col,vec3(.9,.94,1.),kflash*(air?.5:.16));
      // Looks.
      float l=dot(col,vec3(.3,.59,.11)); int look=int(klook+.5);
      if(look==1) col=mix(col,col*vec3(1.16,1.,.72)+vec3(.04,.015,0.),.8); else if(look==2){ col=mix(vec3(l),col,.72); col=pow(col,vec3(.92))*vec3(1.04,.98,.84)+vec3(.02,.025,.045); } else if(look==3){ col=mix(vec3(l),col,.72); col=mix(col,vec3(1.,.95,.96),.24); } else if(look==4){ col=mix(vec3(l),col,1.42); col=mix(col,col*col*(3.-2.*col),.42); }
      else if(look==5){ float s0=sqrt(clamp(l,0.,1.)), s1=(floor(s0*5.)+.5)/5.; vec3 q=clamp(col*(s1*s1)/max(l,.004),0.,1.1); q=mix(vec3(dot(q,vec3(.33))),q,1.28); vec2 g=mat2(.707,-.707,.707,.707)*gl_FragCoord.xy/(px*4.6); float dt=length(fract(g)-.5), s=sqrt(clamp(1.-sqrt(l)*1.18,0.,1.))*.72; col=mix(q,q*vec3(.5,.45,.62),smoothstep(s+.07,s-.07,dt)*.75); }
      else if(look==6){ float h=1.-smoothstep(.02,.62,l), g1=abs(fract((gl_FragCoord.x+gl_FragCoord.y)/(px*5.))-.5)*2., g2=abs(fract((gl_FragCoord.x-gl_FragCoord.y)/(px*6.))-.5)*2.; float s=smoothstep(.22,.8,sqrt(l)); s=s*.88+.1; s-=step(.5,h)*smoothstep(.45,.1,g1)*.16+step(.72,h)*smoothstep(.45,.1,g2)*.16; col=mix(vec3(.022,.018,.028),vec3(.95,.9,.8),clamp(s,0.,1.)); }
      else if(look==7) col=mix(vec3(l)*vec3(1.12,.94,.68)+vec3(.05,.025,0.),col,.12); else if(look==8) col=mix(vec3(l),col,.86)*vec3(.84,.97,1.2); else if(look==9){ vec3 s=textureLod(tB2,v,0.).rgb; col=1.-(1.-col)*(1.-s*.5); col=mix(col,vec3(1.,.9,.95),.1); }
      if(kvignette>0.){ vec2 q=(v-.5)*vec2(1.05,1.); col*=1.-smoothstep(.16,.62,dot(q,q)*1.35)*.48*kvignette; }
      if(kgrain>0.) col+=(h21(gl_FragCoord.xy/px+fract(floor(uTime*18.)*.137)*91.)-.5)*.05*kgrain*(1.2-l);
      if(kbars>0.) col*=step(.105,min(v.y,1.-v.y));
      gl_FragColor=vec4(max(col,0.),1.);
      #include <colorspace_fragment>
    }` });
  const s4 = new THREE.Vector4(), v3 = new THREE.Vector3(); let W = 4, H = 4;
  return {
    amount, uniforms: main.uniforms, get on() { return Object.values(amount).some(u => u.value > 0); },
    resize(w, h) { W = w; H = h; a.setSize(w, h); b1.setSize(w >> 2, h >> 2); b2.setSize(w >> 2, h >> 2); b3.setSize(w >> 3, h >> 3); b4.setSize(w >> 3, h >> 3); },
    /** Where the drawing goes first. */
    target: a,
    render(camera, { focus, speed, morning }) {
      const u = main.uniforms; u.PV.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); u.focus.value = focus; u.speed.value = speed; u.morning.value = morning;
      // The sun on the screen: x, y, how strong the rays are, and whether it is really in view.
      const sun = K.uSun.value; v3.copy(camera.position).addScaledVector(sun, 1000); s4.set(v3.x, v3.y, v3.z, 1).applyMatrix4(u.PV.value); const x = s4.x / s4.w * .5 + .5, y = s4.y / s4.w * .5 + .5, out = Math.max(Math.abs(x - .5), Math.abs(y - .5)), up = Math.max(0, Math.min(1, (sun.y + .03) * 12)), clear = Math.max(0, 1 - K.uRain.value) * Math.max(0, Math.min(1, (K.uEdge.value - .3) * 5)), front = s4.w > 0;
      u.sunAt.value.set(front ? x : 1 - x, front ? y : 1.5, front ? up * clear * Math.max(0, 1.3 - out) : 0, front && out < .5 ? up * clear : 0);
      if (amount.bloom.value > 0 || amount.look.value === 9) { bright.uniforms.t.value = a.texture; bright.uniforms.d.value.set(1 / W, 1 / H); pass(bright, b1); const go = (from, to, x, y) => { blur.uniforms.t.value = from.texture; blur.uniforms.d.value.set(x, y); pass(blur, to); }; go(b1, b2, 4 / W, 0); go(b2, b1, 0, 4 / H); go(b1, b3, 8 / W, 0); go(b3, b4, 0, 8 / H); go(b4, b3, 20 / W, 0); go(b3, b4, 0, 20 / H); go(b1, b2, 4 / W, 4 / H); }
      pass(main, null);
    },
  };
}
