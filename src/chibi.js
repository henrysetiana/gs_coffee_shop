// Semi-chibi people with painted anime faces. Bodies are modelled here in code and bound to the same 22 bones as the
// Polyfork rigs, so their walk, run, idle and riding animations all still fit. About 3.2 heads tall, 1.35 m.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MASK, sketchMaterial } from './style.js';
import { faceMaterial, faceSheet } from './face.js';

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

// ---------- head ----------
/** Value at t of a smooth line through [t, value] points. */
const along = (l, t) => { if (t >= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (t >= l[i][0]) { const a = l[i - 1], b = l[i], k = (a[0] - t) / (a[0] - b[0]); return a[1] + (b[1] - a[1]) * (k * k * (3 - 2 * k) * .35 + k * .65); } return l.at(-1)[1]; };
// Outline of the head by height (1 = crown, 0 = above the eyes, -1 = chin): seen from the front, the face from the side, the back of the skull.
const WIDE = [[0, 1], [-.15, .995], [-.3, .965], [-.45, .895], [-.6, .775], [-.72, .635], [-.82, .49], [-.9, .355], [-.96, .225], [-1, 0]];
const FACE = [[0, 1], [-.15, .985], [-.3, .99], [-.5, .985], [-.68, .945], [-.82, .86], [-.91, .73], [-.97, .5], [-1, 0]], BACK = [[0, 1], [-.2, .95], [-.4, .82], [-.58, .62], [-.72, .45], [-.86, .3], [-1, 0]];
const HW = .16, UP = .187, DOWN = .197, FRONT = .15, REAR = .18;
/** Point on the head: az 0 = face, pol 0 = crown, 180 = chin (degrees), off = metres above the skin. */
function head(az, pol, off = 0) {
  const a = az * RAD, v = Math.cos(pol * RAD), sn = Math.sin(a), cs = Math.cos(a), round = Math.sqrt(Math.max(0, 1 - v * v)), f = cs > 0;
  const w = v >= 0 ? round : along(WIDE, v), d = v >= 0 ? round : along(f ? FACE : BACK, v), nose = f ? .013 * Math.exp(-((sn / .13) ** 2) - ((v + .47) / .1) ** 2) : 0;
  return [(HW * w + off * round) * sn, CY + (v > 0 ? UP : DOWN) * v + off * v, ((f ? FRONT : REAR) * d + off * round) * (f ? cs ** .88 : cs) + nose];
}

// ---------- hair: big pointed locks that flow over the skull and then hang ----------
/** Where hair lies: over the skull down to pol 90, straight down below that (180 = 0.28 m under the temples). */
function drape(az, pol, off) { const a = az * RAD, p = Math.min(90, pol) * RAD, r = Math.sin(p), k = Math.max(0, pol - 90) / 90, z = Math.cos(a) > 0 ? FRONT : REAR, in_ = 1 - (.1 + .5 * sm(.15, -.7, Math.cos(a))) * k; return [(HW + off) * r * Math.sin(a) * in_, CY + (UP + off) * Math.cos(p) - .28 * k, (z + off) * r * Math.cos(a) * in_]; }
const polar = ([x, y, z]) => y < CY ? 90 + (CY - y) / .28 * 90 : Math.atan2(Math.hypot(x, z), y - CY) / RAD;
/** Hair colour: darker underneath, with the broken ring of light that anime hair has. */
const hairInk = base => { const b = col(base), hi = mix(b, [1, .78, .56], .25), lo = mix(b, [.09, .03, .15], .5); return (tone = 0, ring = 1) => p => { const a = Math.atan2(p[0], p[2]) / RAD, h = polar(p), q = h + Math.sin(a * .13 + tone * 40) * 5 + Math.sin(a * .55) * 3, k = sm(36, 40, q) * (1 - sm(46, 51, q)); const c = mix(b, tone > 0 ? hi : lo, Math.abs(tone)); return mix(mix(c, lo, sm(62, 150, h) * .55), hi, k * .9 * ring); }; };
let lockNo = 0;
/** A lock from (a0, p0) to (a1, p1). w = half width, lift = height above the skull [root, middle, tip], sway = sideways S-bend in degrees. */
function lock(B, ink, a0, p0, a1, p1, { w = .045, t = .019, lift = [.02, .04, .024], sway = 0, root = .5, N = 13 } = {}) {
  const P = [], V = THREE.Vector3; for (let i = 0; i <= N; i++) { const s = i / N, e = s * s * (3 - 2 * s) * .4 + s * .6, o = lift[0] * (1 - s) ** 2 + 2 * lift[1] * s * (1 - s) * 1.1 + lift[2] * s * s; P.push(new V(...drape(a0 + (a1 - a0) * e + Math.sin(s * Math.PI * 1.6) * sway, p0 + (p1 - p0) * s, o))); }
  const n = ++lockNo, tone = ((n * 7) % 5 - 2) * .05, T = new V(), O = new V(), S = new V(), c0 = new V(0, CY - .03, 0);
  return B.sheet(N + 1, 8, (s, c, r) => { const q = P[r]; T.subVectors(P[Math.min(N, r + 1)], P[Math.max(0, r - 1)]).normalize(); O.subVectors(q, c0); if (q.y < CY - .03) O.y *= .15; O.addScaledVector(T, -O.dot(T)).normalize(); S.crossVectors(T, O);
    const k = s < .42 ? root + (1 - root) * Math.sin(s / .42 * Math.PI / 2) : Math.sqrt(Math.max(0, 1 - ((s - .42) / .58) ** 2.1)) * (1 - .25 * (s - .42)), W = w * k, D = Math.min(t, W * .75), u = c * 2 * Math.PI, e = Math.cos(u) * W, h = Math.sin(u), d = (h > 0 ? h ** .8 : h * .35) * D; return [q.x + S.x * e + O.x * d, q.y + S.y * e + O.y * d, q.z + S.z * e + O.z * d]; }, ink(tone), 'Head');
}
/** Closed layer under the locks, so the scalp never shows. line(|az|) = how far down it reaches. */
function cap(B, ink, line, off = .016) { return B.sheet(14, 44, (r, c) => { const a = c * 360 - 180; return head(a, r * line(Math.abs(a)), off * (1 - .7 * r ** 5) + .003); }, ink(-.25), 'Head'); }
const hairline = (front, side, back) => a => a < 50 ? front + 6 * sm(15, 50, a) : a < 92 ? front + 6 + (side - front - 6) * sm(50, 92, a) : side + (back - side) * sm(100, 145, a);
const each = (l, f) => l.forEach(q => f(...q)), both = f => [-1, 1].forEach(f);
const HAIR = {
  /** Tousled student cut: crown at the back, uneven fringe, tips that flick out. */
  messy(B, k) { cap(B, k, hairline(50, 100, 140));
    each([[122, 126], [142, 143], [161, 156], [180, 151], [199, 158], [218, 142], [238, 127]], (a, p) => lock(B, k, a, 50, a + (a < 180 ? -4 : 4), p, { w: .043, lift: [.02, .032, .022] }));
    each([[112, 101], [134, 116], [157, 124], [181, 134], [204, 121], [227, 117], [248, 100]], (a, p, i) => lock(B, k, 180 + (a - 180) * .55, 14, a, p, { w: .052, lift: [.022, .054, .034], sway: a % 2 ? 5 : -4 }));
    both(s => { lock(B, k, 130 * s, 22, 92 * s, 101, { w: .046, lift: [.03, .05, .036], sway: 4 * s }); lock(B, k, 70 * s, 34, 76 * s, 124, { w: .025, lift: [.02, .026, .006] }); lock(B, k, 95 * s, 20, 66 * s, 99, { w: .038, lift: [.03, .05, .028], sway: -5 * s }); });
    each([[-20, -52, 95, .042, -4], [30, 48, 93, .04, 5], [-5, -31, 88, .045, 6], [22, 25, 85, .042, -5], [8, -5, 97, .043, 5]], (a, b, p, w, y) => lock(B, k, a, 17, b, p, { w, sway: y, lift: [.03, .05, .02] }));
    each([[120, 62, 62, .05], [-130, -74, 66, .05], [60, 16, 58, .052]], (a, b, p, h) => lock(B, k, a, 14, b, p, { w: .034, lift: [.03, h, .05] })); },
  /** Side parting, longer on top, short and tidy at the sides. */
  parted(B, k) { cap(B, k, hairline(47, 99, 142));
    for (let i = 0; i < 7; i++) lock(B, k, 180 + (i - 3) * 20, 62, 180 + (i - 3) * 19, [122, 142, 150, 157, 149, 143, 122][i], { w: .038, lift: [.018, .026, .008], sway: (i % 2) * 5 - 2 }); for (let i = 0; i < 6; i++) lock(B, k, 180 + (i - 2.5) * 14, 18, 180 + (i - 2.5) * 27, [104, 116, 127, 121, 118, 103][i], { w: .052, lift: [.02, .044, .016], sway: i % 2 ? 6 : -4 });
    both(s => { lock(B, k, 120 * s, 20, 97 * s, 97, { w: .05, lift: [.025, .04, .014] }); lock(B, k, 74 * s, 40, 78 * s, 112, { w: .022, lift: [.016, .02, .004] }); });
    each([[36, 70, 92, .038, 0], [34, 52, 80, .036, 3], [30, -66, 94, .046, 0], [28, -50, 84, .045, -5], [27, -30, 77, .044, -7], [26, -9, 71, .038, -8]], (a, b, p, w, y) => lock(B, k, a, 20, b, p, { w, sway: y, lift: [.03, .062, .02] })); lock(B, k, 24, 16, -38, 60, { w: .036, lift: [.035, .078, .05], sway: -8 }); },
  /** Short and spiky: tight at the sides and nape, tips standing off the forehead. */
  spiky(B, k) { cap(B, k, hairline(49, 98, 138), .012);
    for (let i = 0; i < 9; i++) { const a = 96 + i * 21, b = Math.abs(i - 4); lock(B, k, a, 44, a, 146 - b * b * 2.1 - (i % 2) * 5, { w: .038, t: .012, lift: [.014, .02, .006] }); } both(s => lock(B, k, 76 * s, 48, 80 * s, 113, { w: .021, t: .01, lift: [.01, .014, .003] }));
    each([[112, 78], [136, 92], [160, 86], [183, 97], [206, 88], [228, 93], [250, 79]], (a, p) => lock(B, k, 180 + (a - 180) * .5, 14, a, p, { w: .048, lift: [.024, .05, .052], sway: a % 2 ? 6 : -5 }));
    each([[-88, 76, .042, -4], [88, 74, .042, 4], [-64, 70, .04, 5], [66, 72, .04, -4], [-42, 76, .04, -6], [45, 71, .038, 6], [-20, 69, .038, 5], [24, 77, .04, -5], [2, 74, .038, 6]], (a, p, w, y) => lock(B, k, a * .7 + 8, 14, a, p, { w, sway: y, lift: [.03, .062, .046] })); },
  /** Chin-length bob with a soft parted fringe, curving in at the ends. */
  bob(B, k) { cap(B, k, hairline(49, 104, 128), .022);
    for (let i = 0; i < 9; i++) { const a = 100 + i * 20; lock(B, k, 180 + (a - 180) * .6, 30, a, [146, 151, 147, 155, 151, 156, 148, 151, 146][i], { w: .046, lift: [.025, .055, .02], sway: i % 2 ? 4 : -3 }); } for (let i = 0; i < 7; i++) { const a = 114 + i * 22; lock(B, k, 180 + (a - 180) * .5, 12, a, [122, 134, 127, 139, 129, 135, 121][i], { w: .055, lift: [.028, .066, .036], sway: i % 2 ? 6 : -5 }); }
    both(s => { lock(B, k, 60 * s, 16, 84 * s, 146, { w: .05, lift: [.03, .068, .004] }); lock(B, k, 40 * s, 18, 65 * s, 139, { w: .03, lift: [.03, .054, .008], sway: 4 * s }); });
    each([[16, 50, 97, .036, 3], [10, -52, 97, .038, -3], [14, 32, 88, .036, 4], [9, -33, 89, .04, -4], [12, -12, 85, .038, -5], [13, 12, 82, .032, 4]], (a, b, p, w, y) => lock(B, k, a, 15, b, p, { w, sway: y, lift: [.03, .05, .016] })); },
  /** High ponytail: hair drawn back to a tie, full fringe and two long strands by the face. */
  pony(B, k) { cap(B, k, hairline(49, 97, 134), .018);
    each([[38, 34], [62, 52], [84, 74], [104, 92], [128, 106], [154, 114]], (a, p) => both(s => lock(B, k, a * s, p, 177 * s, 62, { w: .037, t: .012, lift: [.004, .016, .045], root: .7 }))); B.sheet(9, 16, (r, c) => { const u = c * 2 * Math.PI, v = r * 2 * Math.PI, R = .032 + .015 * Math.cos(v); return [Math.cos(u) * R, 1.245 + Math.sin(u) * R * .8 + Math.sin(v) * .008, -.205 - Math.sin(v) * .015 + Math.sin(u) * .012]; }, '#d9574a', 'Head');
    each([[180, 170, .05, 0], [172, 150, .04, 5], [188, 156, .04, -5], [165, 128, .03, 8], [195, 132, .03, -8]], (a, p, w, y) => lock(B, k, a, 62, a + y * .4, p, { w, t: .032, lift: [.045, .2, .1], sway: y, root: .55 }));
    both(s => lock(B, k, 52 * s, 30, 68 * s, 152, { w: .019, lift: [.022, .036, .006], sway: 3 * s })); each([[-10, -50, 93, .038, -3], [12, 50, 92, .038, 3], [-6, -31, 87, .041, -3], [9, 31, 88, .04, 4], [2, 12, 84, .037, 3], [-2, -11, 90, .041, 4]], (a, b, p, w, y) => lock(B, k, a, 18, b, p, { w, sway: y, lift: [.028, .046, .016] })); },
  /** What shows under a helmet. */
  under(B, k) { cap(B, k, hairline(54, 99, 138), .008); for (let i = 0; i < 7; i++) lock(B, k, 114 + i * 22, 70, 114 + i * 22, [122, 138, 147, 154, 148, 137, 122][i], { w: .04, t: .012, lift: [.006, .012, .016] }); both(s => lock(B, k, 72 * s, 60, 76 * s, 118, { w: .024, t: .012, lift: [.006, .012, .004] })); each([[-34, 86], [-14, 90], [8, 84], [28, 88]], (a, p) => lock(B, k, a * .8, 55, a, p, { w: .032, t: .012, lift: [.008, .014, .012], sway: 3 })); },
};
function hijab(B, c) {
  const C = col(c), lo = mix(C, [.25, .08, .28], .42), fold = p => { const a = Math.atan2(p[0], p[2]); return .5 + .5 * Math.sin(a * 7 + p[1] * 26 + Math.sin(p[1] * 17) * 1.6); }, ink = p => mix(C, lo, sm(.72, .95, fold(p)) * .55 + sm(1.04, .86, p[1]) * .2);
  B.sheet(7, 40, (r, k) => hood(44 + r * 16, k, .004 + .004 * r), mix(lo, [1, .9, .85], .25).join() && shade(c, .38, '#4a2440'), 'Head'); // under-scarf
  B.sheet(18, 48, (r, k) => hood(51 + r * 129, k, .012 + .026 * sm(0, .22, r)), ink, 'Head');
  B.tube([[0, .985, -.005, .1, .1], [0, .945, 0, .1, .1], [0, .9, .005, .125, .113], [0, .84, .01, .162, .13], [0, .775, .012, .172, .14], [0, .763, .012, .158, .126]], 'y', ink, ([, y]) => [['Head', sm(.9, .97, y)], ['Spine2', 1 - sm(.9, .97, y)]], 36);
}
/** Cloth around the face: b = angle from the front of the face, k = way round (0-1). The opening is long enough to frame the chin. */
function hood(b, k, off) { const B = b * RAD, a = k * 2 * Math.PI, x = Math.sin(B) * Math.cos(a), y = Math.sin(B) * Math.sin(a), z = Math.cos(B), low = y < 0 ? 1 + .17 * sm(95, 45, b) : 1; return [(HW + off) * x * (y < 0 ? 1 - .12 * y * y : 1), CY - .004 + (UP + off) * y * low, ((z > 0 ? FRONT : REAR) + off) * z + (y < 0 ? .02 * y * y : 0)]; }

const shade = (h, t, to = '#3a1d3a') => '#' + new THREE.Color(h).lerp(new THREE.Color(to), t).getHexString();

// ---------- clothes ----------
const torso = (B, c, { wide = 1, low = .52, hem = 1, fine } = {}) => B.tube([[0, low, 0, .108 * wide * hem, .088 * hem], [0, low + .03, 0, .116 * wide * hem, .096 * hem], [0, .66, 0, .108 * wide, .092], [0, .76, 0, .106 * wide, .088], [0, .84, 0, .098 * wide, .078], [0, .88, -.002, .066, .058], [0, .905, -.003, .04, .042]], 'y', c, spine, fine ? 64 : 20, true, fine);
const sleeves = (B, c, { to = .36, r = .047, cuff, fine } = {}) => { for (const [S, s] of [['Left', 1], ['Right', -1]]) { B.tube([[.05 * s, .852, 0, .042, .048], [.1 * s, .856, 0, r, r + .002], [.18 * s, .857, 0, r, r], [Math.min(.25, to - .03) * s, .857, 0, r * .97, r * .97], [(to - .015) * s, .857, 0, r * 1.02, r * 1.02], [to * s, .857, 0, r * .86, r * .86]], 'x', c, arm(S), fine ? 32 : 12, true, fine); if (cuff) B.tube([[(to - .03) * s, .857, 0, r * 1.04, r * 1.04], [(to + .004) * s, .857, 0, r * .98, r * .98]], 'x', cuff, arm(S), 12); } };
const hands = (B, c, from = .3) => { for (const [S, s] of [['Left', 1], ['Right', -1]]) { B.tube([[(from - .04) * s, .857, 0, .03, .03], [.33 * s, .857, 0, .028, .028], [.375 * s, .857, 0, .026, .027]], 'x', c, arm(S), 10); B.ball([.405 * s, .855, .002], [.042, .03, .036], c, S + 'Hand'); B.ball([.392 * s, .852, .035], [.02, .016, .022], c, S + 'Hand', -.6 * s); } };
const legs = (B, c, { to = .07, r = .06, flare = 1 } = {}) => { for (const [S, s] of [['Left', 1], ['Right', -1]]) B.tube([[.05 * s, .585, 0, .05, .07], [.056 * s, .53, 0, .053, .072], [.061 * s, .42, 0, r, r + .006], [.062 * s, .32, 0, r * .92, r * .95], [.062 * s, Math.max(to + .06, .18), 0, r * .9 * flare, r * .93 * flare], [.062 * s, to, 0, r * .9 * flare, r * .93 * flare]].filter((q, i, l) => i < 3 || q[1] >= to && (i === l.length - 1 || q[1] > to)), 'y', c, leg(S), 14); };
const shoes = (B, c, sole = '#f7f1e3') => { for (const [S, s] of [['Left', 1], ['Right', -1]]) { B.ball([.064 * s, .052, .026], [.054, .05, .09], c, S + 'Foot', .12 * s, .012); B.ball([.064 * s, .016, .027], [.058, .02, .095], sole, S + 'Foot', .12 * s, 0); } };
const gown = (B, c, low, r) => B.tube([[0, .668, 0, .1, .086], [0, .664, 0, .117, .1], [0, .645, 0, .118, .101], [0, .6, 0, .123, .105], [0, (.6 + low) / 2, 0, (.12 + r) / 2, (.1 + r * .9) / 2], [0, low, 0, r, r * .9], [0, low + .01, 0, r * .9, r * .8]], 'y', c, skirt, 24);
const collar = (B, c) => { for (const s of [-1, 1]) B.box([.032 * s, .892, .045], [.03, .017, .018], c, 'Spine2'); };
const pack = (B, c, trim) => { B.box([0, .75, -.145], [.095, .115, .058], c, 'Spine2'); B.box([0, .705, -.2], [.068, .05, .016], trim, 'Spine2'); for (const s of [-1, 1]) B.tube([[.066 * s, .885, -.07, .014, .014], [.07 * s, .902, 0, .016, .014], [.072 * s, .84, .084, .016, .012], [.076 * s, .72, .09, .015, .012], [.085 * s, .66, .02, .013, .013]], 'y', trim, 'Spine2', 8); };

export const CAST = {
  'student-in-a-hoodie-7c8223': { skin: '#f6c9a2', hair: '#7a4a35', iris: '#8a5a2c', male: 1, rest: ['neutral', 'neutral', 'calm', 'focused', 'thinking'], near: ['smile'], make(B, d) { HAIR.messy(B, hairInk(d.hair)); legs(B, '#4d5b7c'); torso(B, '#f0a94a', { wide: 1.1, hem: 1.02 }); sleeves(B, '#f0a94a', { r: .05, cuff: '#d98a32' }); hands(B, d.skin, .34); shoes(B, '#d9574a');
    B.tube([[0, .525, 0, .121, .099], [0, .55, 0, .122, .1]], 'y', '#d98a32', spine, 20); B.sheet(9, 22, (r, c) => { const a = c * 2 * Math.PI, t = r * 2 * Math.PI, R = .074 + Math.cos(t) * .026; return [Math.sin(a) * R * 1.12, .895 + Math.sin(t) * .026 + Math.cos(a) * -.012, Math.cos(a) * R - .012]; }, '#d98a32', 'Spine2'); B.ball([0, .865, -.1], [.075, .055, .04], '#e39a3c', 'Spine2');
    B.box([0, .625, .093], [.062, .037, .014], '#e39a3c', 'Spine'); for (const s of [-1, 1]) B.tube([[.024 * s, .88, .077, .005, .005], [.027 * s, .8, .098, .005, .005]], 'y', '#fff4dc', 'Spine2', 6); } },
  'barista-505240': { skin: '#eab88c', hair: '#4d4358', iris: '#4f7a4a', male: 1, rest: ['focused', 'focused', 'neutral', 'thinking', 'talking', 'calm'], near: ['smile', 'happy', 'talking'], make(B, d) { HAIR.parted(B, hairInk(d.hair)); legs(B, '#54493f'); torso(B, '#fbf3e1'); sleeves(B, '#fbf3e1', { to: .25, cuff: '#eaddc2' }); hands(B, d.skin, .24); shoes(B, '#6b4532'); collar(B, '#fffaf0'); const g = '#3f7a5c';
    B.sheet(12, 15, (r, c) => { const y = .8 - r * .4, a = (c - .5) * 2 * (.75 + 1.05 * sm(.72, .64, y)), R = .008 + .02 * sm(.6, .4, y); return [Math.sin(a) * (.114 + R), y, Math.cos(a) * (.097 + R)]; }, g, skirt2, true); B.box([0, .575, .112], [.05, .03, .01], '#316149', 'Hips'); for (const s of [-1, 1]) B.tube([[.055 * s, .79, .09, .01, .008], [.06 * s, .87, .062, .01, .008], [.045 * s, .905, .0, .01, .01]], 'y', g, 'Spine2', 6); } },
  'cafe-customer-ca7e8e': { skin: '#fbd9bd', hair: '#b0623c', iris: '#3f7f8c', rest: ['calm', 'thinking', 'neutral', 'sleepy', 'happy'], near: ['surprised', 'smug', 'smile'], make(B, d) { HAIR.bob(B, hairInk(d.hair)); legs(B, '#f7e6cf', { r: .047 }); torso(B, '#fff6e6'); gown(B, '#d9765c', .36, .172); sleeves(B, '#8fb7ae', { to: .37, r: .05 }); hands(B, d.skin, .35); shoes(B, '#7a4a34', '#5a3526');
    B.sheet(12, 22, (r, c) => { const y = .9 - r * .36, a = .42 + .1 * r + c * (2 * Math.PI - .84 - .2 * r), R = .014 + .012 * r, w = y > .84 ? 1 - sm(.84, .92, y) * .5 : 1; return [Math.sin(a) * (.112 + R) * w, y, Math.cos(a) * (.094 + R) * w]; }, '#8fb7ae', spine, true); B.ball(drape(-52, 62, .058), [.022, .012, .016], '#f6d04d', 'Head', -.7); } },
  'food-delivery-rider-base': { skin: '#d99e70', hair: '#453d50', iris: '#6b4a2e', male: 1, brow: 9, rest: ['worried', 'annoyed', 'focused', 'neutral', 'yawn'], near: ['worried', 'talking'], make(B, d) { HAIR.under(B, hairInk(d.hair)); legs(B, '#3e4354'); torso(B, '#3f9a68', { wide: 1.08 }); sleeves(B, '#3f9a68', { r: .05, cuff: '#2c6f4b' }); hands(B, d.skin, .34); shoes(B, '#33313b'); B.tube([[0, .7, 0, .121, .101], [0, .735, 0, .121, .1]], 'y', '#f4efdd', spine, 20); B.tube([[0, .895, -.003, .056, .054], [0, .925, -.003, .05, .05]], 'y', '#2c6f4b', 'Spine2');
    B.sheet(13, 40, (r, c) => drape(c * 360 - 180, r * (64 + 40 * sm(45, 105, Math.abs(c * 360 - 180))), .042), p => Math.abs(p[0]) < .026 ? col('#f4efdd') : col('#37a06a'), 'Head'); B.sheet(5, 20, (r, c) => drape((c - .5) * 128, 61 + r * 5, .046 + r * .05), '#2c6f4b', 'Head', true); B.box([0, .76, -.2], [.15, .145, .105], '#e0523f', 'Spine2'); B.box([0, .8, -.305], [.1, .035, .006], '#fff4dc', 'Spine2'); } },
  'man-walking-base': { skin: '#e6b085', hair: '#5a4a48', iris: '#5b4634', male: 1, brow: 9, eye: 1.06, bare: 1, rest: ['neutral', 'annoyed', 'yawn', 'thinking', 'sleepy'], near: ['neutral', 'annoyed', 'surprised'], make(B, d) { HAIR.spiky(B, hairInk(d.hair)); legs(B, '#4a4038'); const a = col('#a5532f'), b = col('#f0c070'), c = col('#4b2b25'); const batik = p => { const body = Math.abs(p[0]) < .135, g = body ? Math.atan2(p[0], p[2]) * 6 : p[0] * 56, h = body ? p[1] * 56 : Math.atan2(p[1] - .84, p[2]) * 3, u = Math.sin(g + h) * Math.sin(g - h); return u > .45 ? b : u < -.6 ? c : a; }; // batik shirt
    torso(B, batik, { wide: 1.1, low: .5, fine: 12 }); sleeves(B, batik, { to: .22, r: .056, fine: 8 }); hands(B, d.skin, .2); shoes(B, '#3b2a22', '#241a16'); collar(B, '#a5532f'); } },
  'student-with-a-backpack-base': { skin: '#f3c49c', hair: '#5b3f4c', iris: '#a8613a', rest: ['annoyed', 'excited', 'smug', 'neutral', 'sad', 'happy'], near: ['shy'], make(B, d) { HAIR.pony(B, hairInk(d.hair)); legs(B, d.skin, { r: .045 }); legs(B, '#ffffff', { r: .047, to: .07 }); torso(B, '#fffdf4'); gown(B, '#8d96a8', .33, .178); sleeves(B, '#fffdf4', { to: .2, r: .052 }); hands(B, d.skin, .18); shoes(B, '#2e2c34'); collar(B, '#ffffff'); B.tube([[0, .885, .068, .014, .01], [0, .84, .09, .018, .009], [0, .74, .099, .022, .008], [0, .72, .099, .004, .004]], 'y', '#8d96a8', 'Spine2', 8); pack(B, '#e3a93d', '#b97f24'); } },
  'woman-with-shopping-bag-base': { skin: '#f0c198', hair: '#3a2a2a', iris: '#7a5236', bare: 1, rest: ['talking', 'calm', 'talking', 'worried', 'neutral'], near: ['smile', 'talking', 'surprised'], make(B, d) { hijab(B, '#d98fa0'); legs(B, '#6c6079', { r: .05 }); B.tube([[0, .5, 0, .125, .11], [0, .3, 0, .148, .132], [0, .1, 0, .165, .149], [0, .11, 0, .15, .135]], 'y', '#7d6f92', skirt, 24); torso(B, '#f4ddc8'); gown(B, '#f4ddc8', .37, .176); sleeves(B, '#f4ddc8', { r: .052 }); hands(B, d.skin, .34); shoes(B, '#b0654f'); B.box([.47, .855, 0], [.075, .065, .035], '#f2c14e', 'LeftHand'); B.box([.47, .855, .034], [.035, .03, .004], '#e0523f', 'LeftHand'); } },
};
function skirt2(p) { return p[1] > .58 ? spine(p) : skirt(p); }

const cloth = sketchMaterial({ vertexColors: true, side: THREE.DoubleSide, wash: 0, hatch: .05, figure: true });
// Coloured line art: a slightly larger dark copy of the body seen from the inside.
const line = new THREE.MeshBasicMaterial({ vertexColors: true, color: '#6b4440', side: THREE.BackSide });
line.onBeforeCompile = s => { s.uniforms.uMask = MASK; s.fragmentShader = 'uniform float uMask;\n' + s.fragmentShader; s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed+=normalize(objectNormal)*clamp(.0022-(modelViewMatrix*vec4(0.,1.,0.,1.)).z*.00095,.0035,.016);'); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight=mix(outgoingLight,vec3(.05,.025,.04),.45);\n#include <opaque_fragment>\n gl_FragColor.a=1.-.5*uMask;'); };

export function person(id) {
  const d = CAST[id], { root: hips, list } = skeleton(), B = new Body(); d.make(B, d);
  B.tube([[0, .87, -.004, .034, .034], [0, .93, 0, .031, .031], [0, .985, .005, .035, .035]], 'y', shade(d.skin, .12, '#b5533c'), ([, y]) => [['Neck', 1 - sm(.92, .97, y)], ['Head', sm(.92, .97, y)]], 10); if (id !== 'woman-with-shopping-bag-base') for (const s of [-1, 1]) B.ball([.163 * s, 1.073, -.008], [.017, .034, .024], d.skin, 'Head', .3 * s);
  const H = new Body().sheet(57, 64, (r, c) => head(c * 360 - 180, r * 180), '#ffffff', 'Head').geo(), P = H.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getZ(i) < -.02 ? .03 : .5 + P.getX(i) / .42; uv[i * 2 + 1] = .5 + (P.getY(i) - 1.1) / .42; } H.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const map = faceSheet(d);
  const out = new THREE.Group(), bones = new THREE.Skeleton(list), g = B.geo(); out.add(hips); hips.updateMatrixWorld(true); bones.calculateInverses();
  const add = (geo, mat, shadow) => { const m = new THREE.SkinnedMesh(geo, mat); m.bind(bones, new THREE.Matrix4()); m.castShadow = m.receiveShadow = shadow; m.frustumCulled = false; out.add(m); return m; };
  add(g, cloth, true); add(H, faceMaterial(map), true).name = 'face'; add(g, line, false).name = 'line'; add(H, line, false).name = 'line';
  return out;
}
