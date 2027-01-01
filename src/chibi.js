// Semi-chibi people with painted anime faces. Bodies are modelled here in code and bound to the same 22 bones as the
// Polyfork rigs, so their walk, run, idle and riding animations all still fit. About 3.2 heads tall, 1.35 m.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MASK, sketchMaterial } from './style.js';

// ---------- skeleton: bone -> [parent, x, y, z] standing with arms out ----------
const BONES = { Hips: [null, 0, .58, 0], Spine: ['Hips', 0, .64, 0], Spine1: ['Spine', 0, .71, 0], Spine2: ['Spine1', 0, .79, 0], Neck: ['Spine2', 0, .895, -.005], Head: ['Neck', 0, .935, 0] };
for (const [S, s] of [['Left', 1], ['Right', -1]]) Object.assign(BONES, {
  [S + 'Shoulder']: ['Spine2', .03 * s, .865, 0], [S + 'Arm']: [S + 'Shoulder', .095 * s, .858, 0], [S + 'ForeArm']: [S + 'Arm', .235 * s, .858, 0], [S + 'Hand']: [S + 'ForeArm', .365 * s, .858, 0],
  [S + 'UpLeg']: ['Hips', .06 * s, .565, 0], [S + 'Leg']: [S + 'UpLeg', .062 * s, .32, 0], [S + 'Foot']: [S + 'Leg', .062 * s, .08, -.005], [S + 'ToeBase']: [S + 'Foot', .062 * s, .03, .055] });
const NAMES = Object.keys(BONES), ID = Object.fromEntries(NAMES.map((n, i) => [n, i]));
function skeleton() {
  const b = {}; for (const n of NAMES) { const [p, x, y, z] = BONES[n], o = b[n] = new THREE.Bone(); o.name = n; if (p) { const q = BONES[p]; o.position.set(x - q[1], y - q[2], z - q[3]); b[p].add(o); } else o.position.set(x, y, z); }
  return { root: b.Hips, list: NAMES.map(n => b[n]) };
}
/** Short legs look best close together: turn thighs in a little, and feet back out by the same amount. */
function together(t) {
  const m = /^(Left|Right)(UpLeg|Foot)\./.exec(t.name); if (!m) return t; const a = (m[1] === 'Left' ? -1 : 1) * (m[2] === 'Foot' ? -1 : 1) * 7.5 * Math.PI / 180, k = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a), q = new THREE.Quaternion(), v = Float32Array.from(t.values);
  for (let i = 0; i < v.length; i += 4) q.fromArray(v, i).premultiply(k).toArray(v, i); return new THREE.QuaternionKeyframeTrack(t.name, t.times, v);
}
/** Fit a clip made for an adult rig: keep every rotation, and scale only the sway of the hips. */
export function fitClip(clip, hipsY) {
  const tracks = []; for (const t of clip.tracks) { if (t.name.endsWith('.quaternion')) tracks.push(together(t)); else if (t.name === 'Hips.position') { const v = Float32Array.from(t.values), k = .68; for (let i = 0; i < v.length; i += 3) { v[i] *= k; v[i + 1] = BONES.Hips[2] + (v[i + 1] - hipsY) * k; v[i + 2] *= k; } tracks.push(new THREE.VectorKeyframeTrack(t.name, t.times, v)); } }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

// ---------- modelling helpers ----------
const col = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const RAD = Math.PI / 180, CY = 1.12; // centre of the head
/** Smooth curve through rows of numbers. */
function curve(rows, k = 3) { const o = [], n = rows.length; for (let i = 0; i < n - 1; i++) for (let j = 0; j < k; j++) { const t = j / k, a = rows[Math.max(0, i - 1)], b = rows[i], c = rows[i + 1], d = rows[Math.min(n - 1, i + 2)]; o.push(b.map((_, q) => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); } o.push(rows.at(-1)); return o; }
class Body {
  parts = [];
  /** A sheet of rows x cols points, closed around its columns unless `open`. f(r, c) -> [x, y, z]; colour and bones may depend on the point. */
  sheet(rows, cols, f, color, bones, open = false) {
    const P = [], C = [], I = [], W = [], X = [], w = open ? cols : cols + 1, flat = typeof color === 'string' ? col(color) : null, at = (r, c) => r * cols + (open ? c : c % cols);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const p = f(r / (rows - 1), open ? c / (cols - 1) : c / cols, r); P.push(...p); C.push(...(flat || color(p, r / (rows - 1)))); const b = typeof bones === 'string' ? [[bones, 1]] : bones(p), s = b.reduce((q, [, v]) => q + v, 0) || 1; for (let i = 0; i < 4; i++) { X.push(ID[b[i]?.[0]] || 0); W.push((b[i]?.[1] || 0) / s); } }
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < w - 1; c++) I.push(at(r, c), at(r + 1, c), at(r, c + 1), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1));
    const m = [0, 1, 2].map(k => P.reduce((s, v, i) => i % 3 === k ? s + v : s, 0) / (P.length / 3)), v = [0, 1, 2].map(() => new THREE.Vector3()); let vol = 0;
    for (let i = 0; i < I.length; i += 3) { v.forEach((q, k) => q.fromArray(P, I[i + k] * 3).sub(new THREE.Vector3(...m))); vol += v[0].dot(v[1].cross(v[2])); }
    if (vol < 0) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; // outlines need every face to point outwards
    const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); F('position', P, 3); F('color', C, 3); F('skinWeight', W, 4); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(X), 4)); g.setIndex(I); g.computeVertexNormals(); this.parts.push(g); return this;
  }
  /** Tube along y or x through [centre x, y, z, radius a, radius b] rows, closed at both ends. */
  tube(rows, axis, color, bones, cols = 14, caps = true, fine = 3) {
    const q = curve(rows, fine); if (caps) { q.unshift([...q[0].slice(0, 3), 0, 0]); q.push([...q.at(-1).slice(0, 3), 0, 0]); }
    return this.sheet(q.length, cols, (_, c, r) => { const [x, y, z, a, b] = q[r], t = c * 2 * Math.PI; return axis === 'y' ? [x + Math.cos(t) * a, y, z + Math.sin(t) * b] : [x, y + Math.cos(t) * a, z + Math.sin(t) * b]; }, color, bones);
  }
  ball([x, y, z], [a, b, c], color, bones, turn = 0, flat = -9) { const C = Math.cos(turn), S = Math.sin(turn); return this.sheet(9, 14, (r, k) => { const p = r * Math.PI, t = k * 2 * Math.PI, X = Math.sin(p) * Math.cos(t) * a, Z = Math.sin(p) * Math.sin(t) * c; return [x + X * C + Z * S, Math.max(flat, y + Math.cos(p) * b), z - X * S + Z * C]; }, color, bones); }
  /** Soft-cornered box. */
  box([x, y, z], [a, b, c], color, bones) { const e = .35, s = (v, k) => Math.sign(v) * Math.abs(v) ** e * k; return this.sheet(11, 20, (r, k) => { const p = r * Math.PI, t = k * 2 * Math.PI; return [x + s(Math.sin(p), 1) * s(Math.cos(t), a), y + s(Math.cos(p), b), z + s(Math.sin(p), 1) * s(Math.sin(t), c)]; }, color, bones); }
  geo() { return mergeGeometries(this.parts); }
}
const spine = ([, y]) => { const k = [['Hips', .58], ['Spine', .66], ['Spine1', .74], ['Spine2', .82]]; if (y <= .58) return [['Hips', 1]]; for (let i = 0; i < 3; i++) if (y < k[i + 1][1]) { const t = (y - k[i][1]) / .08; return [[k[i][0], 1 - t], [k[i + 1][0], t]]; } return [['Spine2', 1]]; };
const leg = S => ([, y]) => { if (y > .5) { const t = sm(.5, .6, y); return [['Hips', t], [S + 'UpLeg', 1 - t]]; } const t = sm(.27, .37, y); return y < .12 ? [[S + 'Leg', sm(.06, .12, y)], [S + 'Foot', 1 - sm(.06, .12, y)]] : [[S + 'UpLeg', t], [S + 'Leg', 1 - t]]; };
const arm = S => ([X]) => { const x = Math.abs(X), e = sm(.2, .27, x), h = sm(.34, .385, x), s = 1 - sm(.06, .11, x); return [['Spine2', s * .6], [S + 'Arm', (1 - e) * (1 - s * .6)], [S + 'ForeArm', e * (1 - h)], [S + 'Hand', e * h]]; };
const skirt = ([x, y]) => { const t = sm(.56, .3, y) * .55, l = sm(-.06, .06, x); return [['Hips', 1 - t], ['LeftUpLeg', t * l], ['RightUpLeg', t * (1 - l)]]; };

// ---------- head and hair ----------
/** Point on the head: az 0 = face, pol 0 = crown (degrees), off = metres above the skin. */
function head(az, pol, off = 0) {
  const a = az * RAD, p = pol * RAD, x = Math.sin(p) * Math.sin(a), y = Math.cos(p), z = Math.sin(p) * Math.cos(a), t = Math.max(0, -y);
  const X = (.176 + off) * x * (1 + .05 * Math.sin(Math.PI * cl(t * 1.5)) - .2 * t ** 3), Y = (.184 + off) * y, Z = ((z > 0 ? .152 : .172) + off) * z + .03 * t * t;
  return [X, CY + Y, Z];
}
const polar = ([x, y, z]) => Math.atan2(Math.hypot(x, z), y - CY) / RAD;
/** Hair colour with the soft ring of light that anime hair has. */
const hairInk = base => { const b = col(base), hi = mix(b, [1, .8, .62], .3), lo = mix(b, [.1, .05, .16], .38); return p => { const a = Math.atan2(p[0], p[2]) / RAD, q = polar(p) + Math.sin(a * .21) * 4 + Math.sin(a * .47) * 2.5, ring = sm(33, 38, q) * (1 - sm(45, 51, q)); return mix(mix(b, lo, sm(75, 140, q) * .8), hi, ring * .85); }; };
/** One lock of hair along the head from pol p0 to p1, then hanging `drop` metres. */
function lock(B, color, az, p0, p1, { w = .05, t = .02, turn = 0, off = .026, drop = 0, flare = 0, tip = 0 } = {}) {
  const N = 10, path = []; for (let i = 0; i <= N; i++) { const s = i / N, k = drop ? Math.min(1, s * 1.8) : s, d = drop ? Math.max(0, s * 1.8 - 1) / .8 : 0, a = az + turn * s, q = head(a, p0 + (p1 - p0) * k, off + .008 * Math.sin(s * Math.PI) + tip * s * s); path.push([q[0] + Math.sin(a * RAD) * flare * d * d, q[1] - drop * d, q[2] + Math.cos(a * RAD) * flare * d * d, a * RAD]); }
  return B.sheet(N + 1, 7, (s, c, r) => { const [x, y, z, a] = path[r], W = w * Math.sqrt(Math.max(0, Math.sin(Math.PI * (.14 + .86 * s) ** .8))) * (1 - s * .35), T = Math.min(t, W * .8) * (1 - s * .5), u = c * 2 * Math.PI, e = Math.cos(u) * W, n = Math.sin(u) * T; return [x + Math.cos(a) * e + Math.sin(a) * n, y + n * .35, z - Math.sin(a) * e + Math.cos(a) * n]; }, color, 'Head');
}
/** Hair cap: covers the skull down to `line(az)` degrees. */
function cap(B, color, line, off = .02) { return B.sheet(13, 40, (r, c) => { const a = c * 360 - 180; return head(a, r * line(Math.abs(a)), off * (1 - .55 * r ** 4) + .004); }, color, 'Head'); }
const hairline = (side, back) => a => a < 55 ? 47 + 10 * sm(20, 55, a) : a < 100 ? 57 + (side - 57) * sm(55, 100, a) : side + (back - side) * sm(100, 150, a);
const HAIR = {
  messy(B, c) { cap(B, c, hairline(100, 122), .03); [[-58, 74, .05, 14], [-36, 78, .055, 12], [-14, 72, .05, 16], [6, 80, .052, -12], [27, 73, .055, -10], [50, 78, .05, -14]].forEach(([a, p, w, t]) => lock(B, c, a, 20, p, { w, turn: t })); for (const a of [-84, 84]) lock(B, c, a, 40, 108, { w: .045, tip: .004 }); for (let i = 0; i < 7; i++) lock(B, c, 112 + i * 22.6, 60, 128 + (i % 2) * 8, { w: .055, tip: .014 }); [[-30, 30], [60, -40], [160, 30], [-140, -25]].forEach(([a, t]) => lock(B, c, a, 4, 40, { w: .035, turn: t, off: .034, tip: .03 })); },
  neat(B, c) { cap(B, c, hairline(98, 118), .026); [[-50, 66, 30], [-28, 66, 34], [-4, 64, 34], [20, 64, 26], [44, 72, 14]].forEach(([a, p, t]) => lock(B, c, a - 14, 14, p, { w: .058, turn: t })); for (const a of [-86, 86]) lock(B, c, a, 45, 100, { w: .04 }); for (let i = 0; i < 6; i++) lock(B, c, 115 + i * 26, 60, 122, { w: .06 }); },
  bob(B, c) { cap(B, c, hairline(112, 126), .032); [[-46, 77, 6], [-26, 78, 4], [-7, 79, 2], [12, 78, -2], [31, 78, -5], [50, 77, -7]].forEach(([a, p, t]) => lock(B, c, a, 18, p, { w: .05, turn: t })); for (const s of [-1, 1]) { lock(B, c, 70 * s, 35, 100, { w: .05, drop: .07, flare: -.02 }); lock(B, c, 92 * s, 40, 100, { w: .06, drop: .085, flare: -.015 }); } for (let i = 0; i < 7; i++) lock(B, c, 112 + i * 22.6, 50, 102, { w: .07, drop: .09, flare: -.02, off: .03 }); },
  pony(B, c) { cap(B, c, hairline(98, 118), .028); [[-52, 76, 8], [-32, 74, 10], [-10, 77, 6], [12, 72, -8], [34, 76, -10], [54, 77, -6]].forEach(([a, p, t]) => lock(B, c, a, 18, p, { w: .05, turn: t })); for (const s of [-1, 1]) lock(B, c, 76 * s, 40, 100, { w: .038, drop: .09 }); B.ball([0, 1.235, -.185], [.035, .035, .03], '#d9574a', 'Head'); [[0, .07, 0], [-.05, .05, .012], [.05, .05, .012]].forEach(([x, w, z]) => B.tube([[x * .3, 1.25, -.19, w * .5, .03], [x, 1.24, -.27 + z, w, .05], [x * 1.3, 1.13, -.32 + z, w * 1.15, .055], [x * 1.2, 1.01, -.31 + z, w * .85, .045], [x * .6, .9, -.27 + z, .006, .006]], 'y', c, 'Head', 10)); },
  long(B, c) { cap(B, c, hairline(112, 126), .032); [[-56, 79, -8], [-36, 72, -16], [-16, 64, -20], [14, 64, 20], [34, 72, 16], [55, 79, 8]].forEach(([a, p, t]) => lock(B, c, a, 12, p, { w: .05, turn: t })); for (const s of [-1, 1]) { lock(B, c, 72 * s, 35, 100, { w: .045, drop: .17 }); lock(B, c, 95 * s, 40, 100, { w: .06, drop: .22 }); } for (let i = 0; i < 7; i++) lock(B, c, 112 + i * 22.6, 50, 100, { w: .075, drop: .26 + (i % 2) * .03, off: .03 }); },
};
function hijab(B, c) {
  const C = col(c), lo = mix(C, [.2, .1, .3], .3), ink = p => mix(C, lo, .5 + .5 * Math.sin(p[0] * 60 + p[1] * 34)  > .8 ? .55 : sm(1.05, .85, p[1]) * .35);
  B.sheet(15, 36, (r, k) => { const b = (47 + r * 133) * RAD, a = k * 2 * Math.PI, x = Math.sin(b) * Math.cos(a), y = Math.sin(b) * Math.sin(a), z = Math.cos(b), o = .03 * sm(0, .15, r) + .004; return [(.18 + o) * x, CY + (.19 + o) * y - .002, ((z > 0 ? .156 : .175) + o) * z + .03 * Math.max(0, -y) ** 2]; }, ink, 'Head');
  B.tube([[0, .99, .0, .1, .1], [0, .945, .005, .1, .1], [0, .9, .01, .125, .115], [0, .84, .012, .165, .13], [0, .775, .012, .172, .138], [0, .765, .012, .16, .125]], 'y', ink, ([, y]) => [['Head', sm(.9, .97, y)], ['Spine2', 1 - sm(.9, .97, y)]], 26);
}

// ---------- painted faces ----------
const shade = (h, t, to = '#3a1d3a') => '#' + new THREE.Color(h).lerp(new THREE.Color(to), t).getHexString();
function face(d) {
  const cv = document.createElement('canvas'), S = 2; cv.width = 1024 * S; cv.height = 512 * S; const x = cv.getContext('2d'), line = shade(d.hair || '#3a2a2a', .55, '#2a1420');
  for (const shut of [0, 1]) {
    x.setTransform(S, 0, 0, S, shut * 512 * S, 0); x.fillStyle = d.skin; x.fillRect(0, 0, 512, 512); x.lineCap = x.lineJoin = 'round';
    for (const s of [-1, 1]) { const g = x.createRadialGradient(256 + 118 * s, 342, 4, 256 + 118 * s, 342, 44); g.addColorStop(0, d.blush || '#f58e7c99'); g.addColorStop(1, '#f58e7c00'); x.fillStyle = g; x.fillRect(256 + 118 * s - 50, 292, 100, 100); x.strokeStyle = '#d9655a88'; x.lineWidth = 3; for (const k of [-12, 0, 12]) { x.beginPath(); x.moveTo(256 + 118 * s + k + 4, 335); x.lineTo(256 + 118 * s + k - 4, 348); x.stroke(); } }
    for (const s of [-1, 1]) {
      x.save(); x.translate(256 + 88 * s, 274); x.scale(s * (d.eye || 1.14), d.eye || 1.14);
      if (shut) { x.strokeStyle = line; x.lineWidth = 8; x.beginPath(); x.moveTo(-34, 8); x.quadraticCurveTo(0, 32, 38, 6); x.stroke(); x.lineWidth = 5; x.beginPath(); x.moveTo(34, 10); x.lineTo(46, 14); x.stroke(); }
      else {
        const eye = () => { x.beginPath(); x.moveTo(-34, 6); x.bezierCurveTo(-30, -40, 22, -54, 38, -8); x.bezierCurveTo(38, 22, 24, 40, 4, 41); x.bezierCurveTo(-18, 41, -31, 28, -34, 6); x.closePath(); };
        x.save(); eye(); x.clip(); x.fillStyle = '#fffaf3'; x.fillRect(-60, -60, 120, 120);
        const g = x.createLinearGradient(0, -38, 0, 40); g.addColorStop(0, shade(d.iris, .78, '#1d1026')); g.addColorStop(.45, shade(d.iris, .25, '#1d1026')); g.addColorStop(1, shade(d.iris, .45, '#ffe9c9')); x.fillStyle = g; x.beginPath(); x.ellipse(1, -1, 26, 39, 0, 0, 7); x.fill(); x.strokeStyle = shade(d.iris, .8, '#1d1026'); x.lineWidth = 3.5; x.stroke();
        x.fillStyle = shade(d.iris, .88, '#150a1c'); x.beginPath(); x.ellipse(1, 0, 10, 17, 0, 0, 7); x.fill(); x.fillStyle = '#ffffff55'; x.beginPath(); x.ellipse(2, 25, 15, 8, 0, 0, 7); x.fill();
        x.fillStyle = '#6a4a7a44'; x.fillRect(-60, -60, 120, 30); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(-9 * s, -15, 8.5, 11, .3, 0, 7); x.fill(); x.beginPath(); x.ellipse(11 * s, 17, 4.5, 5.5, 0, 0, 7); x.fill(); x.restore();
        x.fillStyle = line; x.beginPath(); x.moveTo(-38, 9); x.bezierCurveTo(-33, -47, 24, -64, 42, -14); x.lineTo(d.lash ? 56 : 48, d.lash ? -24 : -12); x.quadraticCurveTo(48, -4, 38, 0); x.bezierCurveTo(26, -42, -24, -36, -34, 9); x.closePath(); x.fill(); if (d.lash) { x.beginPath(); x.moveTo(40, -22); x.lineTo(54, -38); x.lineTo(46, -12); x.fill(); }
        x.strokeStyle = line; x.lineWidth = 3; x.beginPath(); x.moveTo(33, 20); x.quadraticCurveTo(24, 40, 4, 43); x.stroke(); x.globalAlpha = .45; x.lineWidth = 2.5; x.beginPath(); x.moveTo(-26, -42); x.quadraticCurveTo(4, -66, 34, -42); x.stroke(); x.globalAlpha = 1;
      }
      x.strokeStyle = line; x.lineWidth = d.brow || 6; x.beginPath(); x.moveTo(-28, -66 + (d.frown || 0)); x.quadraticCurveTo(6, -84, 38, -68); x.stroke(); x.restore();
    }
    x.fillStyle = '#c9705c'; x.beginPath(); x.ellipse(258, 332, 4, 3, 0, 0, 7); x.fill();
    x.strokeStyle = '#8c3a34'; x.lineWidth = 5.5; x.beginPath();
    if (d.mouth === 'open') { x.moveTo(234, 372); x.quadraticCurveTo(256, 378, 278, 372); x.quadraticCurveTo(272, 402, 256, 402); x.quadraticCurveTo(240, 402, 234, 372); x.fillStyle = '#b5443d'; x.fill(); x.stroke(); x.fillStyle = '#f59a8c'; x.beginPath(); x.ellipse(256, 396, 11, 6, 0, 0, 7); x.fill(); }
    else if (d.mouth === 'cat') { x.moveTo(234, 374); x.quadraticCurveTo(245, 388, 256, 375); x.quadraticCurveTo(267, 388, 278, 374); x.stroke(); } else { x.moveTo(236, 373); x.quadraticCurveTo(256, 390, 277, 372); x.stroke(); }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(.5, 1); t.anisotropy = 8; return t;
}

// ---------- clothes ----------
const torso = (B, c, { wide = 1, low = .52, hem = 1, fine } = {}) => B.tube([[0, low, 0, .108 * wide * hem, .088 * hem], [0, low + .03, 0, .116 * wide * hem, .096 * hem], [0, .66, 0, .108 * wide, .092], [0, .76, 0, .106 * wide, .088], [0, .84, 0, .098 * wide, .078], [0, .88, -.002, .066, .058], [0, .905, -.003, .04, .042]], 'y', c, spine, fine ? 64 : 20, true, fine);
const sleeves = (B, c, { to = .36, r = .047, cuff, fine } = {}) => { for (const [S, s] of [['Left', 1], ['Right', -1]]) { B.tube([[.05 * s, .852, 0, .042, .048], [.1 * s, .856, 0, r, r + .002], [.18 * s, .857, 0, r, r], [Math.min(.25, to - .03) * s, .857, 0, r * .97, r * .97], [(to - .015) * s, .857, 0, r * 1.02, r * 1.02], [to * s, .857, 0, r * .86, r * .86]], 'x', c, arm(S), fine ? 32 : 12, true, fine); if (cuff) B.tube([[(to - .03) * s, .857, 0, r * 1.04, r * 1.04], [(to + .004) * s, .857, 0, r * .98, r * .98]], 'x', cuff, arm(S), 12); } };
const hands = (B, c, from = .3) => { for (const [S, s] of [['Left', 1], ['Right', -1]]) { B.tube([[(from - .04) * s, .857, 0, .03, .03], [.33 * s, .857, 0, .028, .028], [.375 * s, .857, 0, .026, .027]], 'x', c, arm(S), 10); B.ball([.405 * s, .855, .002], [.042, .03, .036], c, S + 'Hand'); B.ball([.392 * s, .852, .035], [.02, .016, .022], c, S + 'Hand', -.6 * s); } };
const legs = (B, c, { to = .07, r = .06, flare = 1 } = {}) => { for (const [S, s] of [['Left', 1], ['Right', -1]]) B.tube([[.05 * s, .585, 0, .05, .07], [.058 * s, .53, 0, .063, .078], [.061 * s, .42, 0, r, r + .006], [.062 * s, .32, 0, r * .92, r * .95], [.062 * s, Math.max(to + .06, .18), 0, r * .9 * flare, r * .93 * flare], [.062 * s, to, 0, r * .9 * flare, r * .93 * flare]].filter((q, i, l) => i < 3 || q[1] >= to && (i === l.length - 1 || q[1] > to)), 'y', c, leg(S), 14); };
const shoes = (B, c, sole = '#f7f1e3') => { for (const [S, s] of [['Left', 1], ['Right', -1]]) { B.ball([.064 * s, .052, .026], [.054, .05, .09], c, S + 'Foot', .12 * s, .012); B.ball([.064 * s, .016, .027], [.058, .02, .095], sole, S + 'Foot', .12 * s, 0); } };
const gown = (B, c, low, r) => B.tube([[0, .66, 0, .106, .09], [0, .6, 0, .12, .102], [0, (.6 + low) / 2, 0, (.12 + r) / 2, (.1 + r * .9) / 2], [0, low, 0, r, r * .9], [0, low + .01, 0, r * .9, r * .8]], 'y', c, skirt, 24);
const collar = (B, c) => { for (const s of [-1, 1]) B.box([.032 * s, .892, .045], [.03, .017, .018], c, 'Spine2'); };
const pack = (B, c, trim) => { B.box([0, .75, -.145], [.095, .115, .058], c, 'Spine2'); B.box([0, .705, -.2], [.068, .05, .016], trim, 'Spine2'); for (const s of [-1, 1]) B.tube([[.066 * s, .885, -.07, .014, .014], [.07 * s, .902, 0, .016, .014], [.072 * s, .84, .084, .016, .012], [.076 * s, .72, .09, .015, .012], [.085 * s, .66, .02, .013, .013]], 'y', trim, 'Spine2', 8); };

export const CAST = {
  'student-in-a-hoodie-7c8223': { skin: '#f6c9a2', hair: '#7a4a35', iris: '#8a5a2c', mouth: 'smile', make(B, d) { HAIR.messy(B, hairInk(d.hair)); legs(B, '#4d5b7c'); torso(B, '#f0a94a', { wide: 1.1, hem: 1.02 }); sleeves(B, '#f0a94a', { r: .05, cuff: '#d98a32' }); hands(B, d.skin, .34); shoes(B, '#d9574a');
    B.tube([[0, .525, 0, .121, .099], [0, .55, 0, .122, .1]], 'y', '#d98a32', spine, 20); B.sheet(9, 22, (r, c) => { const a = c * 2 * Math.PI, t = r * 2 * Math.PI, R = .074 + Math.cos(t) * .026; return [Math.sin(a) * R * 1.12, .895 + Math.sin(t) * .026 + Math.cos(a) * -.012, Math.cos(a) * R - .012]; }, '#d98a32', 'Spine2'); B.ball([0, .865, -.1], [.075, .055, .04], '#e39a3c', 'Spine2');
    B.box([0, .625, .093], [.062, .037, .014], '#e39a3c', 'Spine'); for (const s of [-1, 1]) B.tube([[.024 * s, .88, .077, .005, .005], [.027 * s, .8, .098, .005, .005]], 'y', '#fff4dc', 'Spine2', 6); } },
  'barista-505240': { skin: '#eab88c', hair: '#4d4358', iris: '#4f7a4a', mouth: 'open', brow: 7, make(B, d) { HAIR.neat(B, hairInk(d.hair)); legs(B, '#54493f'); torso(B, '#fbf3e1'); sleeves(B, '#fbf3e1', { to: .25, cuff: '#eaddc2' }); hands(B, d.skin, .24); shoes(B, '#6b4532'); collar(B, '#fffaf0'); const g = '#3f7a5c';
    B.sheet(12, 15, (r, c) => { const y = .8 - r * .4, a = (c - .5) * 2 * (.75 + 1.05 * sm(.72, .64, y)), R = .008 + .02 * sm(.6, .4, y); return [Math.sin(a) * (.114 + R), y, Math.cos(a) * (.097 + R)]; }, g, skirt2, true); B.box([0, .575, .112], [.05, .03, .01], '#316149', 'Hips'); for (const s of [-1, 1]) B.tube([[.055 * s, .79, .09, .01, .008], [.06 * s, .87, .062, .01, .008], [.045 * s, .905, .0, .01, .01]], 'y', g, 'Spine2', 6);
    B.sheet(7, 30, (r, c) => { const q = head(c * 360 - 180, 48 + r * 12 + 10 * sm(60, 180, Math.abs(c * 360 - 180)), .04 + .01 * Math.sin(r * Math.PI)); return q; }, g, 'Head'); } },
  'cafe-customer-ca7e8e': { skin: '#fbd9bd', hair: '#b0623c', iris: '#3f7f8c', lash: 1, mouth: 'smile', make(B, d) { HAIR.bob(B, hairInk(d.hair)); legs(B, '#f7e6cf', { r: .047 }); torso(B, '#fff6e6'); gown(B, '#d9765c', .36, .172); sleeves(B, '#8fb7ae', { to: .37, r: .05 }); hands(B, d.skin, .35); shoes(B, '#7a4a34', '#5a3526');
    B.sheet(12, 22, (r, c) => { const y = .9 - r * .36, a = .42 + .1 * r + c * (2 * Math.PI - .84 - .2 * r), R = .014 + .012 * r, w = y > .84 ? 1 - sm(.84, .92, y) * .5 : 1; return [Math.sin(a) * (.112 + R) * w, y, Math.cos(a) * (.094 + R) * w]; }, '#8fb7ae', spine, true); B.ball([.14, 1.215, .085], [.02, .02, .012], '#f6d04d', 'Head'); } },
  'food-delivery-rider-base': { skin: '#d99e70', hair: '#453d50', iris: '#6b4a2e', mouth: 'smile', brow: 8, make(B, d) { HAIR.neat(B, hairInk(d.hair)); legs(B, '#3e4354'); torso(B, '#3f9a68', { wide: 1.08 }); sleeves(B, '#3f9a68', { r: .05, cuff: '#2c6f4b' }); hands(B, d.skin, .34); shoes(B, '#33313b'); B.tube([[0, .7, 0, .121, .101], [0, .735, 0, .121, .1]], 'y', '#f4efdd', spine, 20); B.tube([[0, .895, -.003, .056, .054], [0, .925, -.003, .05, .05]], 'y', '#2c6f4b', 'Spine2');
    B.sheet(12, 32, (r, c) => head(c * 360 - 180, r * (62 + 42 * sm(40, 110, Math.abs(c * 360 - 180))), .052), (p) => Math.abs(p[0]) < .03 ? col('#f4efdd') : col('#37a06a'), 'Head'); B.sheet(4, 14, (r, c) => { const q = head((c - .5) * 120, 60 + r * 4, .054 + r * .05); return q; }, '#2c6f4b', 'Head', true); B.box([0, .76, -.2], [.15, .145, .105], '#e0523f', 'Spine2'); B.box([0, .8, -.305], [.1, .035, .006], '#fff4dc', 'Spine2'); } },
  'man-walking-base': { skin: '#e6b085', hair: '#5a4a48', iris: '#5b4634', mouth: 'smile', brow: 8, eye: 1.02, make(B, d) { HAIR.neat(B, hairInk(d.hair)); legs(B, '#4a4038'); const a = col('#a5532f'), b = col('#f0c070'), c = col('#4b2b25'); const batik = p => { const u = Math.sin((p[0] + p[2]) * 52 + p[1] * 52) * Math.sin((p[0] + p[2]) * 52 - p[1] * 52); return u > .45 ? b : u < -.6 ? c : a; }; // batik shirt
    torso(B, batik, { wide: 1.1, low: .5, fine: 12 }); sleeves(B, batik, { to: .22, r: .056, fine: 8 }); hands(B, d.skin, .2); shoes(B, '#3b2a22', '#241a16'); collar(B, '#a5532f'); } },
  'student-with-a-backpack-base': { skin: '#f3c49c', hair: '#5b3f4c', iris: '#a8613a', lash: 1, mouth: 'cat', make(B, d) { HAIR.pony(B, hairInk(d.hair)); legs(B, d.skin, { r: .045 }); legs(B, '#ffffff', { r: .047, to: .07 }); torso(B, '#fffdf4'); gown(B, '#8d96a8', .33, .178); sleeves(B, '#fffdf4', { to: .2, r: .052 }); hands(B, d.skin, .18); shoes(B, '#2e2c34'); collar(B, '#ffffff'); B.tube([[0, .885, .068, .014, .01], [0, .84, .09, .018, .009], [0, .74, .099, .022, .008], [0, .72, .099, .004, .004]], 'y', '#8d96a8', 'Spine2', 8); pack(B, '#e3a93d', '#b97f24'); } },
  'woman-with-shopping-bag-base': { skin: '#f0c198', hair: '#3a2a2a', iris: '#7a5236', lash: 1, mouth: 'smile', make(B, d) { hijab(B, '#d98fa0'); legs(B, '#6c6079', { r: .05 }); B.tube([[0, .5, 0, .125, .11], [0, .3, 0, .148, .132], [0, .1, 0, .165, .149], [0, .11, 0, .15, .135]], 'y', '#7d6f92', skirt, 24); torso(B, '#f4ddc8'); gown(B, '#f4ddc8', .37, .176); sleeves(B, '#f4ddc8', { r: .052 }); hands(B, d.skin, .34); shoes(B, '#b0654f'); B.box([.47, .855, 0], [.075, .065, .035], '#f2c14e', 'LeftHand'); B.box([.47, .855, .034], [.035, .03, .004], '#e0523f', 'LeftHand'); } },
};
function skirt2(p) { return p[1] > .58 ? spine(p) : skirt(p); }

const faces = [], blinkAt = new Map();
/** Everyone blinks now and then. */
export function blink(t) { for (const f of faces) { let n = blinkAt.get(f) ?? t + Math.random() * 3; const d = t - n; if (d > .13) n = t + 1.8 + Math.random() * 3.5; blinkAt.set(f, n); f.offset.x = d > 0 && d <= .13 ? .5 : 0; } }

const cloth = sketchMaterial({ vertexColors: true, side: THREE.DoubleSide, wash: 0, hatch: .05, figure: true });
// Coloured line art: a slightly larger dark copy of the body seen from the inside.
const line = new THREE.MeshBasicMaterial({ vertexColors: true, color: '#6b4440', side: THREE.BackSide });
line.onBeforeCompile = s => { s.uniforms.uMask = MASK; s.fragmentShader = 'uniform float uMask;\n' + s.fragmentShader; s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed+=normalize(objectNormal)*clamp(.0022-(modelViewMatrix*vec4(0.,1.,0.,1.)).z*.00095,.0035,.016);'); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight=mix(outgoingLight,vec3(.05,.025,.04),.45);\n#include <opaque_fragment>\n gl_FragColor.a=1.-.5*uMask;'); };

export function person(id) {
  const d = CAST[id], { root: hips, list } = skeleton(), B = new Body(); d.make(B, d);
  B.tube([[0, .87, -.004, .034, .034], [0, .93, 0, .031, .031], [0, .985, .005, .035, .035]], 'y', shade(d.skin, .12, '#b5533c'), ([, y]) => [['Neck', 1 - sm(.92, .97, y)], ['Head', sm(.92, .97, y)]], 10); if (id !== 'woman-with-shopping-bag-base') for (const s of [-1, 1]) B.ball([.174 * s, 1.085, -.006], [.018, .034, .024], d.skin, 'Head', .3 * s);
  const H = new Body().sheet(33, 48, (r, c) => head(c * 360 - 180, r * 180), '#ffffff', 'Head').geo(), P = H.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getZ(i) < -.02 ? .03 : .5 + P.getX(i) / .42; uv[i * 2 + 1] = .5 + (P.getY(i) - 1.1) / .42; } H.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const map = face(d); faces.push(map);
  const out = new THREE.Group(), bones = new THREE.Skeleton(list), g = B.geo(); out.add(hips); hips.updateMatrixWorld(true); bones.calculateInverses();
  const add = (geo, mat, shadow) => { const m = new THREE.SkinnedMesh(geo, mat); m.bind(bones, new THREE.Matrix4()); m.castShadow = m.receiveShadow = shadow; m.frustumCulled = false; out.add(m); return m; };
  add(g, cloth, true); add(H, sketchMaterial({ map, wash: 0, hatch: 0, figure: true, soft: true }), true).name = 'face'; add(g, line, false).name = 'line'; add(H, line, false).name = 'line';
  return out;
}
