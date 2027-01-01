// Small moving things: steam, splashes, falling leaves, moths round the lamps, hearts. Each can be switched off in Settings.
import * as THREE from 'three';
import { LIT, TIME } from './style.js';
import { at, sd } from './plaza.js';

const N = 420, rnd = (a, b) => a + Math.random() * (b - a);
/** Shapes drawn with a formula on a small square: 0 soft puff, 1 drop, 2 heart, 3 leaf, 4 letter z, 5 dot of light, 6 petal. */
const FRAG = /* glsl */`
  varying vec2 vU; varying vec4 vC; varying float vK; uniform vec3 uAmb;
  void main(){ vec2 p=vU*2.-1.; float a=0.; vec3 c=vC.rgb; int k=int(vK+.5);
    if(k==0){ float r=length(p); a=smoothstep(1.,.1,r)*.9; a*=.75+.25*sin(p.x*5.+p.y*3.); }
    else if(k==1){ a=smoothstep(1.,.75,length(p*vec2(1.3,1.))); c+=.25*smoothstep(.5,.2,length(p-vec2(-.25,.3))); }
    else if(k==2){ vec2 q=p*1.15; q.y-=sqrt(abs(q.x))*.55-.18; a=smoothstep(.86,.78,length(q)); c=mix(c,vec3(1.),.55*smoothstep(.22,.12,length(p-vec2(-.34,.34)))); }
    else if(k==3){ float w=.5*(1.-p.y*p.y); a=smoothstep(w,w-.1,abs(p.x)); c*=1.-.35*smoothstep(.07,.03,abs(p.x)); }
    else if(k==4){ float l=max(step(abs(abs(p.y)-.6),.14)*step(abs(p.x),.6),step(abs(p.x-p.y*.9),.17)*step(abs(p.y),.6)); a=l; }
    else if(k==5){ a=smoothstep(1.,.2,length(p)); }
    else { a=smoothstep(.95,.8,length(p*vec2(1.5,1.))); c*=.9+.15*p.y; }
    if(a*vC.a<.01) discard; gl_FragColor=vec4(c*(k==5||k==2||k==4?vec3(1.):uAmb),a*vC.a); }`;
export function createFx({ scene, camera, world, weather, clock, cars, people, me }) {
  const geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); geo.index = q.index; geo.setAttribute('position', q.attributes.position); geo.setAttribute('uv', q.attributes.uv);
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), col = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), kind = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); for (const a of [pos, col, kind]) a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aPos', pos); geo.setAttribute('aCol', col); geo.setAttribute('aKind', kind);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uAmb: LIT.ambient }, fragmentShader: FRAG, vertexShader: 'attribute vec4 aPos,aCol; attribute vec2 aKind; varying vec2 vU; varying vec4 vC; varying float vK; void main(){ vU=uv; vC=aCol; vK=aKind.x; float c=cos(aKind.y),s=sin(aKind.y); vec2 p=mat2(c,s,-s,c)*position.xy*aPos.w; gl_Position=projectionMatrix*(viewMatrix*vec4(aPos.xyz,1.)+vec4(p,0.,0.)); }' })); mesh.frustumCulled = false; mesh.renderOrder = 15; scene.add(mesh);
  const live = [], C = h => new THREE.Color(h), WHITE = C('#ffffff'), HEART = C('#e8506a'), DROP = C('#cfe0ee'), LEAF = ['#7f9a3a', '#a5a83e', '#c98f3a', '#b5682f'].map(C), MOTH = C('#ffe6b0'), DUST = C('#d9cbb0');
  const on = { steam: true, splash: true, leaves: true, moths: true };
  const add = o => { if (live.length >= N) live.shift(); live.push({ t: 0, vx: 0, vy: 0, vz: 0, r: 0, vr: 0, g: 0, a: 1, grow: 0, drag: 0, ...o }); };
  let sources = [], look = 1e9, acc = {}; const every = (k, dt, per) => { acc[k] = (acc[k] || 0) + dt * per; const n = Math.floor(acc[k]); acc[k] -= n; return n; }, near = (x, z, r) => Math.hypot(x - camera.position.x, z - camera.position.z) < r;
  const STEAM = [[/^espresso-machine/, [0, .5, 0], .7], [/^manila-fish-ball/, [.34, .8, .1], 1.6], [/^mumbai/, [0, .95, .1], 1], [/^my-ruko-bakmi/, [-.35, 1.3, -7.25], 2.4], [/^my-ruko-merah/, [-1.65, 1.35, -8.85], .6], [/^my-ruko-biru/, [-3.45, 1.35, -2.2], .6]];
  function find() { sources = []; for (const it of world.items) { const s = it.obj && STEAM.find(s => s[0].test(it.a)); if (s) { const o = it.obj, [x, y, z] = s[1], c = Math.cos(o.rotation.y), n = Math.sin(o.rotation.y); sources.push({ x: o.position.x + x * c + z * n, y: o.position.y + y, z: o.position.z + z * c - x * n, rate: s[2], shop: /ruko-bakmi/.test(it.a) }); } } }
  const puff = (x, y, z, s = .07) => add({ k: 0, x: x + rnd(-.04, .04), y, z: z + rnd(-.04, .04), s: s * 1.5, life: rnd(1.4, 2.3), vy: rnd(.16, .28), vx: rnd(-.03, .03), vz: rnd(-.03, .03), grow: .15, c: WHITE, a: .62, r: rnd(0, 6), vr: rnd(-.5, .5) });
  const fx = {
    on, mesh, live,
    heart: (x, y, z) => add({ k: 2, x, y, z, s: rnd(.07, .11), life: 1.3, vy: .35, vx: rnd(-.08, .08), vz: rnd(-.08, .08), c: HEART, r: rnd(-.25, .25) }), zzz: (x, y, z) => add({ k: 4, x, y, z, s: .05, life: 2.2, vy: .16, vx: .05, grow: .025, c: C('#6b7fb0'), a: .9 }),
    puff, splash(x, z, v = 1, n = 6) { if (!on.splash) return; for (let i = 0; i < n; i++) add({ k: 1, x: x + rnd(-.1, .1), y: .05, z: z + rnd(-.1, .1), s: rnd(.018, .04) * (.7 + v * .3), life: rnd(.3, .6), vx: rnd(-.8, .8) * v, vz: rnd(-.8, .8) * v, vy: rnd(.9, 1.9) * Math.sqrt(v), g: 7, c: DROP, a: .8 }); },
    dust(x, z) { add({ k: 0, x, y: .06, z, s: .1, life: .7, vy: .1, vx: rnd(-.2, .2), vz: rnd(-.2, .2), grow: .25, c: DUST, a: .35 }); },
    update(dt) {
      if ((look += dt) > 4) { look = 0; find(); } const rain = weather.mix.rain, wet = weather.wet, h = clock.hour;
      if (on.steam) { for (const s of sources) if (near(s.x, s.z, 26) && !(s.shop && (h < 9 || h > 21.5)) && Math.random() < dt * s.rate * 3) puff(s.x, s.y, s.z); for (const p of people.all) if (p.hold.LeftHand?.userData.hot && near(p.x, p.z, 12) && Math.random() < dt * 2.2) { const o = p.hold.LeftHand.getWorldPosition(new THREE.Vector3()); puff(o.x, o.y + .12, o.z, .035); } }
      if (on.leaves && rain < .5) for (let n = every('leaf', dt, 1.1); n > 0; n--) { const X = camera.position.x + rnd(-16, 16), Z = camera.position.z + rnd(-16, 16); if (world.roof(X, Z) === 0) add({ k: 3, x: X, y: rnd(3, 6), z: Z, s: rnd(.06, .1), life: rnd(6, 10), vy: -rnd(.35, .6), sway: rnd(0, 6), c: LEAF[Math.floor(rnd(0, 4))], r: rnd(0, 6), vr: rnd(-1.6, 1.6) }); }
      if (on.splash && wet > .35) { for (const c of cars) if (c.go > .5 && c.x !== undefined && near(c.x, c.z, 40) && Math.random() < dt * 22) { const s = Math.random() < .5 ? 1 : -1, fx0 = -Math.sin(c.a), fz0 = -Math.cos(c.a), X = c.x + fz0 * s * .75 - fx0 * .9, Z = c.z - fx0 * s * .75 - fz0 * .9; for (let i = 0; i < 4; i++) add({ k: i ? 1 : 0, x: X, y: .1, z: Z, s: i ? rnd(.03, .07) : .25, life: rnd(.35, .7), vx: fz0 * s * rnd(.6, 2.2) + fx0 * 2, vz: -fx0 * s * rnd(.6, 2.2) + fz0 * 2, vy: i ? rnd(.8, 2) : .5, g: i ? 7 : 0, grow: i ? 0 : .8, c: DROP, a: i ? .75 : .3 }); }
        if (me.shown && !me.on && me.v > 1 && me.y < .1 && world.roof(me.x, me.z) === 0 && every('foot', dt, me.v * .9)) fx.splash(me.x, me.z, me.v > 3.6 ? 1.3 : .6, me.v > 3.6 ? 8 : 4); if (me.shown && me.on && Math.abs(me.v) > 4) for (let n = every('wheel', dt, 20); n > 0; n--) fx.splash(me.x - Math.sin(me.h) * .8, me.z - Math.cos(me.h) * .8, 1.5, 3);
        for (const p of people.all) if (p.v > 2.2 && p.roof === 0 && near(p.x, p.z, 20) && Math.random() < dt * 5) fx.splash(p.x, p.z, .9, 5); }
      if (on.moths && (h > 18.6 || h < 5) && rain < .3) for (const [s, d] of [[7.5, 18.5], [27.5, 18.5]]) { const [x, z] = at(s, d); if (near(x, z, 40) && Math.random() < dt * 2) add({ k: 5, x, y: 9.2, z, s: rnd(.04, .07), life: rnd(3, 6), orbit: [x, rnd(8.6, 9.6), z, rnd(.3, 1.1), rnd(2, 5), rnd(0, 6)], c: MOTH, a: .9 }); }
      let n = 0; for (let i = live.length - 1; i >= 0; i--) { const o = live[i]; o.t += dt; if (o.t > o.life) { live.splice(i, 1); continue; } }
      for (const o of live) { o.vy -= o.g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.r += o.vr * dt; o.s += o.grow * dt; if (o.sway !== undefined) { o.x += Math.sin(o.t * 1.7 + o.sway) * .5 * dt; o.z += Math.cos(o.t * 1.3 + o.sway) * .4 * dt; if (o.y < .06) { o.y = .06; o.vy = 0; o.vr = 0; o.sway = undefined; } } if (o.orbit) { const [x, y, z, R, w, p] = o.orbit; o.x = x + Math.cos(o.t * w + p) * R; o.z = z + Math.sin(o.t * w * 1.3 + p) * R; o.y = y + Math.sin(o.t * w * 1.7) * .3; }
        if (o.g && o.y < .02) o.y = .02; const k = o.t / o.life, a = o.a * Math.min(1, k * 7) * Math.min(1, (1 - k) * 3); pos.setXYZW(n, o.x, o.y, o.z, o.s); col.setXYZW(n, o.c.r, o.c.g, o.c.b, a); kind.setXY(n, o.k, o.r); n++; }
      geo.instanceCount = n; mesh.visible = n > 0; pos.needsUpdate = col.needsUpdate = kind.needsUpdate = true;
    },
  };
  return fx;
}
