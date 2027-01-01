// Painted anime faces. Eyes and mouths are painted separately into one sheet per person and combined freely,
// so every mood can use any pair, and blinking or talking only swaps one half.
import * as THREE from 'three';
import { MASK, sketchMaterial } from './style.js';

const EYES = ['open', 'closed', 'happy', 'wide', 'soft', 'sad', 'annoyed', 'angry', 'sleepy', 'side', 'up', 'tears'];
const MOUTHS = ['flat', 'smile', 'grin', 'o', 'frown', 'wavy', 'teeth', 'pout', 'none', 'cat', 'tiny'];
/** mood: [eyes, mouth, blush 0-1, mark over the head, head tilt, head nod] */
export const MOODS = {
  neutral: ['open', 'flat', .12], calm: ['soft', 'tiny', .15], smile: ['open', 'smile', .35], happy: ['happy', 'grin', .6, 'note', .08], excited: ['wide', 'grin', .55, 'spark'], surprised: ['wide', 'o', .1, '!', 0, -.06], worried: ['sad', 'wavy', .1, 'sweat', -.05, .05], sad: ['sad', 'frown', .1, '', 0, .2], crying: ['tears', 'wavy', .5, '', 0, .14],
  annoyed: ['annoyed', 'pout', .1, 'dots', .06], angry: ['angry', 'teeth', .45, 'cross', 0, .08], sleepy: ['sleepy', 'tiny', .15, 'zz', .1, .16], yawn: ['sleepy', 'yawn', .2], shy: ['side', 'wavy', 1, '', -.1, .1], thinking: ['up', 'pout', .1, '?', .12, -.05], focused: ['soft', 'flat', .05, '', 0, .1], smug: ['soft', 'cat', .3, '', .08, -.05], talking: ['open', 'talk', .2],
};
const COLS = 4, ROWS = 3, CELL = 400, SPLIT = .352;
const shade = (h, t, to) => '#' + new THREE.Color(h).lerp(new THREE.Color(to), t).getHexString();

// Shape of each kind of eye: how far the top and bottom lids open, tilt, iris size and where it looks, and the brow.
const LID = { open: {}, wide: { top: 1.2, low: 1.1, iris: .8, brow: -17 }, soft: { top: .74, low: .92, brow: 2 }, sad: { top: .86, tilt: .17, brow: -6, slant: .42, look: [0, 4] }, annoyed: { top: .56, low: .88, tilt: -.07, brow: 12, slant: -.16 }, angry: { top: .8, low: .84, tilt: -.17, iris: .9, brow: 16, slant: -.46 }, sleepy: { top: .36, low: .86, brow: -3, slant: .1, look: [0, 7] }, side: { top: .84, look: [13, 5], fixed: 1, brow: -5, slant: .22 }, up: { top: 1, look: [9, -13], fixed: 1, brow: -7 }, tears: { top: .9, tilt: .17, brow: -4, slant: .48, tears: 1 } };
function eye(x, s, d, kind) {
  const line = d.line, girl = !d.male, W = girl ? 36 : 37, size = d.eye || (girl ? 1.2 : 1.14);
  x.save(); x.translate(256 + 84 * s, 272); x.scale(s * size, size); x.lineCap = x.lineJoin = 'round';
  const e = { top: 1, low: 1, tilt: 0, iris: 1, look: [0, 0], brow: 0, slant: 0, ...(LID[kind] || {}) };
  // brow
  const by = (girl ? -72 : -66) + e.brow + (kind === 'happy' ? -7 : 0), k = d.brow || (girl ? 5 : 8);
  x.save(); x.translate(4, by); x.rotate(e.slant); x.fillStyle = line; x.beginPath(); x.moveTo(-32, 4); x.quadraticCurveTo(0, -12 - k, 36, 2); x.quadraticCurveTo(2, -10 + k * .55, -32, 4 + k * .5); x.closePath(); x.fill(); x.restore();
  if (kind === 'closed' || kind === 'happy') {
    const up = kind === 'happy'; x.strokeStyle = line; x.lineWidth = girl ? 7.5 : 6.5; x.beginPath(); x.moveTo(-W + 2, up ? 14 : 8); x.quadraticCurveTo(2, up ? -34 : 30, W + 2, up ? 12 : 5); x.stroke();
    if (girl) { x.lineWidth = 4.5; x.beginPath(); x.moveTo(W, up ? 9 : 7); x.lineTo(W + 11, up ? 14 : 12); x.moveTo(W - 9, up ? -1 : 14); x.lineTo(W + 1, up ? -2 : 22); x.stroke(); }
    x.restore(); return;
  }
  x.rotate(e.tilt); const T = (girl ? 50 : 39) * e.top, B = (girl ? 38 : 32) * e.low, fl = e.top < .6; // heavy lids are flat on top
  const lid = () => { x.moveTo(-W, 7); fl ? x.bezierCurveTo(-W + 6, -T * .9, 14, -T * 1.15, W + 3, -T * .55) : x.bezierCurveTo(-W + 5, -T * .95, 18, -T * 1.35, W + 3, -T * .2); };
  const eyeball = () => { x.beginPath(); lid(); x.bezierCurveTo(W + 2, B * .5, 24, B, 3, B); x.bezierCurveTo(-18, B, -W + 3, B * .7, -W, 7); x.closePath(); };
  x.save(); eyeball(); x.clip(); x.fillStyle = '#fffaf5'; x.fillRect(-70, -80, 140, 160); x.fillStyle = '#8f7fb055'; x.beginPath(); lid(); x.lineTo(W + 3, -T * .2 + 14); x.bezierCurveTo(18, -T * 1.35 + 24, -W + 5, -T * .95 + 24, -W, 20); x.fill();
  const lx = e.look[0] * (e.fixed ? s : 1) + 1, ly = e.look[1] - 1, rx = (girl ? 24 : 21) * e.iris, ry = (girl ? 35 : 29) * e.iris, dark = shade(d.iris, .82, '#170c20');
  const g = x.createLinearGradient(0, ly - ry, 0, ly + ry); g.addColorStop(0, shade(d.iris, .72, '#170c20')); g.addColorStop(.42, shade(d.iris, .18, '#170c20')); g.addColorStop(1, shade(d.iris, .5, '#fff0cf'));
  x.fillStyle = g; x.beginPath(); x.ellipse(lx, ly, rx, ry, 0, 0, 7); x.fill(); x.strokeStyle = dark; x.lineWidth = 3.5; x.stroke(); x.fillStyle = dark; x.beginPath(); x.ellipse(lx, ly + 1, rx * .4, ry * .46, 0, 0, 7); x.fill();
  x.strokeStyle = shade(d.iris, .55, '#fff6df'); x.lineWidth = 3; x.globalAlpha = .7; x.beginPath(); x.ellipse(lx, ly + 2, rx * .68, ry * .72, 0, .35, 2.8); x.stroke(); x.globalAlpha = 1;
  x.fillStyle = '#fff'; x.beginPath(); x.ellipse(lx - 9 * s, ly - ry * .4, 7.5 * e.iris, 10 * e.iris, .25 * s, 0, 7); x.fill(); x.beginPath(); x.ellipse(lx + 9 * s, ly + ry * .45, 4, 5, 0, 0, 7); x.fill();
  if (e.tears) { x.fillStyle = '#dff4ffcc'; x.beginPath(); x.ellipse(2, B - 3, 30, 10, 0, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(-14, B - 7, 5, 4, 0, 0, 7); x.fill(); } x.restore();
  // upper lash line: thin at the nose, heavy at the outer corner
  const h = girl ? 10 : 7; x.fillStyle = line; x.beginPath(); lid(); if (girl) { x.lineTo(W + 15, -T * (fl ? .8 : .5) - 5); x.quadraticCurveTo(W + 9, -T * .2, W + 1, -T * .2 + 9); } else { x.lineTo(W + 8, -T * .2 + 1); x.lineTo(W + 1, -T * .2 + 8); }
  fl ? x.bezierCurveTo(14, -T * 1.15 + h, -W + 8, -T * .9 + h, -W, 7) : x.bezierCurveTo(18, -T * 1.35 + h * 1.45, -W + 8, -T * .95 + h, -W, 7); x.closePath(); x.fill(); x.strokeStyle = line; x.lineWidth = 2.5; x.stroke();
  x.globalAlpha = .8; x.lineWidth = 2.6; x.beginPath(); x.moveTo(W - 2, B * .42); x.quadraticCurveTo(25, B + 1, 4, B + 2); x.stroke(); x.globalAlpha = .4; x.lineWidth = 2.5; x.beginPath(); x.moveTo(-W + 10, -T - 2); x.quadraticCurveTo(8, -T * 1.1 - 15, W - 2, -T * .75 - 6); x.stroke(); x.globalAlpha = 1;
  x.restore();
}
function mouth(x, d, kind) {
  const ink = '#8a3530', Q = (a, ...c) => { x.beginPath(); x.moveTo(...a); for (const q of c) x.quadraticCurveTo(...q); }; x.save(); x.translate(256, 385); x.scale(1.28, 1.22); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = ink; x.lineWidth = 4.6;
  const open = (w, top, bot, tongue = .5) => { const shape = () => { x.beginPath(); x.moveTo(-w, top); x.quadraticCurveTo(0, top + 7, w, top); x.bezierCurveTo(w, bot * .7, w * .5, bot, 0, bot); x.bezierCurveTo(-w * .5, bot, -w, bot * .7, -w, top); x.closePath(); }; shape(); x.fillStyle = '#9c3438'; x.fill(); x.save(); x.clip(); x.fillStyle = '#f08a80'; x.beginPath(); x.ellipse(0, bot + 2, w * .62, (bot - top) * tongue, 0, 0, 7); x.fill(); x.fillStyle = '#fffaf3'; x.fillRect(-w * .7, top - 4, w * 1.4, 11); x.restore(); shape(); x.stroke(); };
  if (kind === 'flat') { Q([-15, 0], [0, 2, 15, 0]); x.stroke(); } else if (kind === 'smile') { Q([-21, -5], [0, 12, 21, -5]); x.stroke(); } else if (kind === 'grin') open(27, -10, 27);
  else if (kind === 'o') { x.beginPath(); x.ellipse(0, 4, 10, 14, 0, 0, 7); x.fillStyle = '#9c3438'; x.fill(); x.stroke(); } else if (kind === 'frown') { Q([-18, 7], [0, -9, 18, 7]); x.stroke(); } else if (kind === 'wavy') { Q([-21, 1], [-14, -8, -7, 0], [0, 8, 7, 0], [14, -8, 21, 1]); x.stroke(); }
  else if (kind === 'teeth') { x.beginPath(); x.moveTo(-23, 5); x.quadraticCurveTo(0, -13, 23, 5); x.quadraticCurveTo(22, 15, 15, 14); x.quadraticCurveTo(0, 7, -15, 14); x.quadraticCurveTo(-22, 15, -23, 5); x.closePath(); x.fillStyle = '#fffaf3'; x.fill(); x.stroke(); x.lineWidth = 2.5; for (const k of [-9, 0, 9]) { x.beginPath(); x.moveTo(k, -4); x.lineTo(k, 9); x.stroke(); } }
  else if (kind === 'pout') { Q([-9, 4], [3, -7, 17, 1]); x.stroke(); x.globalAlpha = .4; x.lineWidth = 3; Q([-3, 14], [4, 16, 10, 13]); x.stroke(); } else if (kind === 'cat') { Q([-22, -4], [-12, 11, 0, -2], [12, 11, 22, -4]); x.stroke(); } else if (kind === 'tiny') { Q([-9, -1], [0, 5, 9, -1]); x.stroke(); }
  x.restore();
}
/** The sheet of all eyes and mouths for one person. */
export function faceSheet(d) {
  const cv = document.createElement('canvas'), x = cv.getContext('2d'), k = CELL / 512; cv.width = CELL * COLS; cv.height = CELL * ROWS; x.fillStyle = d.skin; x.fillRect(0, 0, cv.width, cv.height); d = { ...d, line: shade(d.hair || '#3a2a2a', .62, '#1e0f1a') };
  for (let i = 0; i < COLS * ROWS; i++) {
    x.setTransform(k, 0, 0, k, (i % COLS) * CELL, Math.floor(i / COLS) * CELL); x.save(); x.beginPath(); x.rect(0, 0, 512, 512); x.clip();
    const g = x.createLinearGradient(0, 110, 0, 262); g.addColorStop(0, '#b0506a66'); g.addColorStop(.55, '#b0506a33'); g.addColorStop(1, '#b0506a00'); x.globalAlpha = d.bare ? .3 : 1; x.fillStyle = g; x.fillRect(0, 0, 512, 262); x.globalAlpha = 1; // shadow of the fringe
    for (const s of [-1, 1]) eye(x, s, d, EYES[i]);
    x.fillStyle = '#c0604e'; x.globalAlpha = .75; x.beginPath(); x.moveTo(254, 340); x.quadraticCurveTo(264, 345, 259, 349); x.quadraticCurveTo(252, 349, 254, 340); x.fill(); x.globalAlpha = 1; mouth(x, d, MOUTHS[i]); x.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// A mouth drawn by the graphics card, for talking and yawning: half width, opening, roundness (0 = lens, 1 = oval) and
// how far the corners turn up, all in the 512-pixel units of the face drawing. Any value in between works, so it moves smoothly.
const ink = h => 'vec3(' + new THREE.Color(h).toArray().map(v => v.toFixed(4)).join(',') + ')';
const LIPS = `uniform vec4 uLip;
  float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/max(dot(d,d),1e-4),0.,1.)); }
  vec2 lipsAt(float t){ float e=pow(max(0.,1.-t*t),mix(.85,.5,uLip.z)), c=uLip.w*(.5-t*t); return vec2(c-uLip.y*mix(.22,.34,uLip.z)*e, c+uLip.y*mix(.78,.66,uLip.z)*e); }
  vec3 lips(vec3 skin,vec2 p){ if(abs(p.x)>uLip.x+8.||p.y<-uLip.y-16.||p.y>uLip.y+16.) return skin;
    float d=1e3; vec2 a=vec2(-uLip.x,0.), ya=lipsAt(-1.); for(int i=1;i<=12;i++){ float t=-cos(float(i)*.2617994); vec2 y=lipsAt(t); float x=t*uLip.x; d=min(d,min(seg(p,vec2(a.x,ya.x),vec2(x,y.x)),seg(p,vec2(a.x,ya.y),vec2(x,y.y)))); a.x=x; ya=y; }
    float t=p.x/uLip.x, px=max(fwidth(p.x),.6); vec2 y=lipsAt(clamp(t,-1.,1.)); vec3 c=skin;
    if(abs(t)<1.&&p.y>y.x&&p.y<y.y){ c=${ink('#6b2230')}; vec2 q=(p-vec2(0.,uLip.w*.5+uLip.y*.74))/vec2(uLip.x*.74,max(uLip.y*.36,1.)); c=mix(c,${ink('#ee8a80')},smoothstep(1.08,.92,length(q))); float teeth=min(8.,uLip.y*.22)*(1.-.45*uLip.z); c=mix(c,${ink('#fffaf3')},smoothstep(.7,-.7,p.y-y.x-teeth)*smoothstep(8.,14.,uLip.y)*step(abs(t),.86)); }
    return mix(c,${ink('#8a3530')},smoothstep(2.5+px*.5,2.5-px*.5,d)); }
`;
const cell = i => new THREE.Vector2(i % COLS, ROWS - 1 - Math.floor(i / COLS));
/** Each person on the map has a face material of their own, so moods are independent. */
export function faceMaterial(map) {
  const m = sketchMaterial({ map, wash: 0, hatch: 0, figure: true, soft: true }), paint = m.onBeforeCompile, u = m.userData.face = { uEye: { value: cell(0) }, uMouth: { value: cell(0) }, uBlush: { value: .2 }, uLip: { value: new THREE.Vector4() } };
  m.onBeforeCompile = s => { paint(s); Object.assign(s.uniforms, u); s.fragmentShader = 'uniform vec2 uEye,uMouth; uniform float uBlush;\n' + LIPS + s.fragmentShader.replace('#include <map_fragment>', `{ vec2 k=vec2(${(1 / COLS).toFixed(5)},${(1 / ROWS).toFixed(5)}), gx=dFdx(vMapUv)*k, gy=dFdy(vMapUv)*k; vec2 c=vMapUv.y>${SPLIT}?uEye:uMouth; diffuseColor*=textureGrad(map,(c+clamp(vMapUv,.01,.99))*k,gx,gy);
    if(uLip.x>.5) diffuseColor.rgb=lips(diffuseColor.rgb,vec2(vMapUv.x-.5,.248-vMapUv.y)*512.);
    vec2 b=vec2(abs(vMapUv.x-.5)-.225,vMapUv.y-.335)*vec2(1.,1.5); float bl=exp(-dot(b,b)*420.); float st=smoothstep(.3,.1,abs(fract((vMapUv.x+vMapUv.y*.45)*46.)-.5))*smoothstep(.5,.8,bl)*step(.5,uBlush); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.90,.28,.24),bl*uBlush*.55+st*.3*uBlush); }`); };
  m.customProgramCacheKey = () => 'face-lips'; return m;
}

// ---------- small marks over the head, as in comics ----------
const MARKS = {
  '!': x => { x.beginPath(); x.moveTo(52, 16); x.lineTo(80, 16); x.lineTo(71, 78); x.lineTo(60, 78); x.closePath(); x.fill(); x.stroke(); x.beginPath(); x.arc(66, 102, 10, 0, 7); x.fill(); x.stroke(); }, '?': x => { x.font = 'bold 108px "Comic Sans MS",cursive'; x.strokeText('?', 36, 104); x.fillText('?', 36, 104); },
  note: x => { x.beginPath(); x.ellipse(46, 96, 17, 13, -.3, 0, 7); x.fill(); x.stroke(); x.fillRect(57, 22, 8, 74); x.strokeRect(57, 22, 8, 74); x.beginPath(); x.moveTo(65, 20); x.quadraticCurveTo(96, 34, 88, 64); x.quadraticCurveTo(84, 46, 65, 46); x.closePath(); x.fill(); x.stroke(); }, spark: x => { for (const [a, b, r] of [[48, 72, 34], [94, 36, 20]]) { x.beginPath(); for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4, k = i % 2 ? r * .28 : r; x.lineTo(a + Math.sin(q) * k, b - Math.cos(q) * k); } x.closePath(); x.fill(); x.stroke(); } },
  sweat: x => { x.beginPath(); x.moveTo(64, 14); x.bezierCurveTo(74, 46, 92, 62, 92, 84); x.arc(64, 84, 28, 0, Math.PI); x.bezierCurveTo(36, 62, 54, 46, 64, 14); x.fill(); x.stroke(); }, dots: x => { for (const k of [26, 64, 102]) { x.beginPath(); x.arc(k, 72, 11, 0, 7); x.fill(); x.stroke(); } },
  cross: x => { x.lineWidth = 13; x.strokeStyle = '#d8402f'; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { x.beginPath(); x.moveTo(64 + a * 12, 64 + b * 44); x.quadraticCurveTo(64 + a * 12, 64 + b * 12, 64 + a * 44, 64 + b * 12); x.stroke(); } }, zz: x => { x.font = 'bold 72px "Comic Sans MS",cursive'; x.strokeText('z', 20, 104); x.fillText('z', 20, 104); x.font = 'bold 50px "Comic Sans MS",cursive'; x.strokeText('z', 70, 58); x.fillText('z', 70, 58); },
};
const INK = { '!': '#f2b233', '?': '#5aa0c8', note: '#e5759a', spark: '#f7cf4a', sweat: '#8fd0ee', dots: '#8a84a0', zz: '#8f9fd8' }, markMats = {};
function markMaterial(k) {
  if (!markMats[k]) { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'); x.lineWidth = 7; x.lineJoin = x.lineCap = 'round'; x.strokeStyle = '#3b2a33'; x.fillStyle = INK[k] || '#d8402f'; MARKS[k](x); const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    const m = markMats[k] = new THREE.SpriteMaterial({ map, alphaTest: .5, transparent: false }); m.onBeforeCompile = s => { s.uniforms.uMask = MASK; s.fragmentShader = 'uniform float uMask;\n' + s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a=1.-.5*uMask;'); }; }
  return markMats[k];
}

// ---------- talking and yawning ----------
// Mouth shapes of speech: half width, opening, roundness.
const SOUNDS = { a: [18, 29, .5], e: [19, 20, .35], i: [20, 13, .25], o: [13, 24, .95], u: [9, 15, 1], m: [14, 0, .2] };
const ramp = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Speech as people do it: phrases of a few syllables, each opening and closing at its own length, then a pause for breath. */
function speech() {
  let left = Math.round(rnd(4, 9)), t = 0, len = .12, sound = SOUNDS.m, loud = 0; const want = [14, 0, .2];
  return dt => { if ((t += dt) >= len) { t = 0; if (left-- > 0) { sound = SOUNDS[one(['a', 'a', 'e', 'i', 'o', 'u', 'e', 'a', 'm'])]; len = rnd(.13, .24) * (left ? 1 : 1.6); loud = rnd(.55, 1) * (left ? 1 : .7); } else { sound = SOUNDS.m; len = rnd(.3, .95); left = Math.round(rnd(4, 11)); loud = 0; } }
    const k = Math.sin(Math.min(1, t / len) * Math.PI) ** .7; want[0] = sound[0]; want[1] = sound[1] * loud * (.25 + .75 * k); want[2] = sound[2]; return want; };
}
/** One yawn, about 4 seconds: [half width, opening, roundness], how closed the eyes are, and the head going back then down. */
function yawn(t) { const s = ramp(.25, 1.7, t) * (1 - ramp(2.75, 3.5, t)), small = .12 * ramp(0, .4, t) * (1 - ramp(3.3, 3.8, t)), o = Math.max(s, small); return { lip: [11 + 11 * s, 56 * o * (1 + .012 * Math.sin(t * 17) * s), .35 + .65 * Math.min(1, o * 2)], eyes: t > .75 && t < 3.35 ? 'closed' : 'sleepy', nod: -.2 * s + .1 * ramp(3, 3.8, t) * (1 - ramp(4.6, 5.6, t)), tilt: .05 * s }; }

// ---------- behaviour ----------
const Y = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), eu = new THREE.Euler(), rnd = (a, b) => a + Math.random() * (b - a), one = l => l[Math.floor(Math.random() * l.length)];
/** Feelings of one person. `who` = { rest: [moods they drift between], near: moods when you come close }. */
export function createMood(body, who) {
  let face, head; body.traverse(o => { if (o.name === 'face') face = o; else if (o.name === 'Head') head = o; }); if (!face || !head) return null;
  face.material = faceMaterial(face.material.map); const u = face.material.userData.face, mark = new THREE.Sprite(); mark.visible = false; mark.position.set(.2, .46, .04); head.add(mark);
  const me = { now: '', hold: 0, until: 0, turn: 0, tilt: 0, nod: 0, blink: rnd(.5, 4), t: 0, met: false, age: 9 }, lip = [12, 0, .2], pose = new THREE.Quaternion(), shown = new THREE.Quaternion(9); let moving = false, say = speech();
  /** Feel something for `time` seconds; nothing weaker may interrupt it. */
  me.feel = (mood, time = 3, strength = 1) => { if (!MOODS[mood] || me.t < me.until && strength < me.hold) return; if (mood !== me.now) { me.now = mood; me.age = 0; say = speech(); const k = MOODS[mood][3]; mark.visible = !!k; if (k) mark.material = markMaterial(k); } me.hold = strength; me.until = me.t + (mood === 'yawn' ? Math.max(time, 4.6) : time); };
  /** dt in seconds; look = angle to whoever they look at, or null. Call after the walk animation has posed the body. */
  me.update = (dt, look = null) => {
    me.t += dt; me.age += dt; if (me.t >= me.until) { me.hold = 0; me.feel(one(who.rest), rnd(3.5, 8), 0); }
    const [e, m, blush, , tilt = 0, nod = 0] = MOODS[me.now]; let ey = EYES.indexOf(e), mo = MOUTHS.indexOf(m), nodTo = nod, tiltTo = tilt, want = [12, 0, .2], curl = 3;
    if (m === 'talk') { want = say(dt); nodTo += .03 * Math.sin(me.t * 2.3) + want[1] * .0016; tiltTo += .045 * Math.sin(me.t * .9); moving = true; }
    else if (m === 'yawn') { const y = yawn(me.age % 9); want = y.lip; ey = EYES.indexOf(y.eyes); nodTo = y.nod; tiltTo = y.tilt; curl = 1; moving = true; }
    // Lips follow with a little inertia, and always close before another expression takes over.
    if (moving) { const f = 1 - Math.exp(-dt * (m === 'yawn' ? 14 : 22)); lip.forEach((v, i) => lip[i] += (want[i] - v) * f); if (!/talk|yawn/.test(m) && lip[1] < 1.2) moving = false; if (moving) mo = MOUTHS.indexOf('none'); }
    moving ? u.uLip.value.set(lip[0], lip[1], lip[2], curl) : u.uLip.value.set(0, 0, 0, 0);
    if ((me.blink -= dt) < 0) { if (me.blink < -.12) me.blink = rnd(1.6, 5); else if (!/closed|happy/.test(e)) ey = 1; }
    u.uEye.value.copy(cell(ey)); u.uMouth.value.copy(cell(mo)); u.uBlush.value += (blush - u.uBlush.value) * Math.min(1, dt * 4);
    const k = Math.min(1, dt * 5), to = look == null || Math.abs(look) > 2 ? 0 : Math.max(-1, Math.min(1, look)); me.turn += (to - me.turn) * k; me.tilt += (tiltTo - me.tilt) * k; me.nod += (nodTo - me.nod) * k; 
    if (head.quaternion.equals(shown)) head.quaternion.copy(pose); // the animation left the head alone: do not turn it twice
    pose.copy(head.quaternion); shown.copy(head.quaternion.premultiply(q.setFromEuler(eu.set(me.nod, me.turn, me.tilt, 'YXZ'))));
    if (mark.visible) { const a = Math.min(1, me.age * 6), s = .17 * a * (1 + .35 * Math.sin(a * Math.PI)); mark.scale.set(s, s, s); mark.position.y = .46 + .012 * Math.sin(me.t * 4); if (me.age > 2.6) mark.visible = false; }
  };
  /** React to the player at distance d, moving at speed v (m/s), in a vehicle or not. */
  me.meet = (d, v, riding) => { if (d < (riding ? 6 : 2.6) && v > (riding ? 4 : 4.5)) me.feel('surprised', 2.2, 3); else if (d < 2.8 && !me.met) { me.met = true; me.feel(one(who.near), 4, 2); } else if (d > 5) me.met = false; };
  me.feel(one(who.rest), rnd(1, 6), 0); return me;
}
