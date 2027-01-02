// Semi-chibi people with painted anime faces. Bodies are modelled here in code and bound to the same 22 bones as the
// Polyfork rigs, so their walk, run, idle and riding animations all still fit. About 3.2 heads tall, 1.35 m.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LIT, MASK, sketchMaterial } from './style.js';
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
/** How far each part leans forward on average, in degrees. The adult clips poke the neck out and bend the knees, which looks like crouching under a big head. */
const LEAN = {
  Idle: { Spine: 0, Spine1: 0, Spine2: 1, Neck: 2, Head: 0, LeftUpLeg: -7, LeftLeg: 2, RightUpLeg: 2, RightLeg: 7 },
  Walk: { Spine: 2, Spine1: 2, Spine2: 3, Neck: 4, Head: 1 },
  Run: { Spine: 9, Spine1: 10, Spine2: 12, Neck: 12, Head: 5 } };
/** Straighten a clip: turn each part back to its LEAN, while arms and feet keep the direction they had. */
function upright(name, tracks) {
  const lean = LEAN[name]; if (!lean) return tracks;
  const X = new THREE.Vector3(1, 0, 0), by = Object.fromEntries(tracks.map(t => [t.name, t])), reads = {}, turns = {}, up = new THREE.Vector3();
  const local = (b, t) => { const k = by[b + '.quaternion']; return k ? new THREE.Quaternion().fromArray((reads[b] ||= k.createInterpolant()).evaluate(t)) : new THREE.Quaternion(); };
  const whole = (b, t) => b ? whole(BONES[b][0], t).multiply(local(b, t)) : new THREE.Quaternion();
  for (const b in lean) { const ts = by[b + '.quaternion'].times; let sum = 0; for (const t of ts) { up.set(0, 1, 0); up.applyQuaternion(whole(b, t)); sum += Math.atan2(up.z, up.y); } turns[b] = new THREE.Quaternion().setFromAxisAngle(X, lean[b] * RAD - sum / ts.length); }
  const still = new THREE.Quaternion(), turnOf = b => turns[b] || still, ankle = (S, t, q) => { let y = 0; for (const [b, c] of [[S + 'UpLeg', S + 'Leg'], [S + 'Leg', S + 'Foot']]) { up.set(...[1, 2, 3].map(i => BONES[c][i] - BONES[b][i])).applyQuaternion(whole(b, t)); if (q) up.applyQuaternion(turnOf(b)); y += up.y; } return y; };
  return tracks.map(t => {
    const [b, kind] = t.name.split('.'), v = Float32Array.from(t.values);
    if (kind === 'position') { if (lean.LeftLeg !== undefined) t.times.forEach((x, i) => { v[i * 3 + 1] += (ankle('Left', x) - ankle('Left', x, 1) + ankle('Right', x) - ankle('Right', x, 1)) / 2; }); return new THREE.VectorKeyframeTrack(t.name, t.times, v); } // straighter legs are longer
    const p = BONES[b]?.[0]; if (!p || (!turns[b] && !turns[p])) return t;
    t.times.forEach((x, i) => whole(p, x).invert().multiply(turnOf(p).clone().invert()).multiply(turnOf(b)).multiply(whole(b, x)).toArray(v, i * 4)); return new THREE.QuaternionKeyframeTrack(t.name, t.times, v);
  });
}
/** Fit a clip made for an adult rig: keep every rotation, and scale only the sway of the hips. Then stand up straight, unless this is for someone who slouches. */
export function fitClip(clip, hipsY, slouch = false) {
  const tracks = []; for (const t of clip.tracks) { if (t.name.endsWith('.quaternion')) tracks.push(together(t)); else if (t.name === 'Hips.position') { const v = Float32Array.from(t.values), k = .68; for (let i = 0; i < v.length; i += 3) { v[i] *= k; v[i + 1] = BONES.Hips[2] + (v[i + 1] - hipsY) * k; v[i + 2] *= k; } tracks.push(new THREE.VectorKeyframeTrack(t.name, t.times, v)); } }
  return new THREE.AnimationClip(clip.name, clip.duration, slouch ? tracks : upright(clip.name, tracks));
}

/** Height of the hip joint when standing, and how far it stays above a seat. */
export const SIT = { hip: .565, above: .055 };
/** Arms that end with the hands flat on the thighs: two straight pieces that meet at an elbow pointing out and back. */
function lap(S, s) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), turned = (along, up) => { const x = along.clone().normalize().multiplyScalar(s), z = x.clone().cross(up).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)); };
  const from = V(...BONES[S + 'Arm'].slice(1)), wrist = V(.078 * s, .688, .135), a = .14, b = .13, to = wrist.clone().sub(from), d = to.length(), k = (a * a - b * b + d * d) / (2 * d), n = to.divideScalar(d), pole = V(.75 * s, 0, -.65); pole.addScaledVector(n, -pole.dot(n)).normalize();
  const elbow = from.clone().addScaledVector(n, k).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - k * k))), A = turned(elbow.clone().sub(from), V(s, .2, 0)), B = turned(wrist.clone().sub(elbow), V(.7 * s, .5, .5)), H = turned(V(-.12 * s, -.12, 1), V(0, 1, 0));
  return { [S + 'Shoulder']: new THREE.Quaternion(), [S + 'Arm']: A, [S + 'ForeArm']: A.clone().invert().multiply(B), [S + 'Hand']: B.clone().invert().multiply(H) };
}
/** Sitting upright on a chair: the breathing of the idle movement, with bent legs and the hands in front ('Sit', at a table) or on the lap ('Rest'). */
export function sitClip(idle, drive, rest = false) {
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), fixed = { Hips: new THREE.Quaternion() }, Q = (x, y = 0) => new THREE.Quaternion().setFromAxisAngle(Y, y * RAD).multiply(new THREE.Quaternion().setFromAxisAngle(X, x * RAD));
  for (const [S, s] of [['Left', 1], ['Right', -1]]) { fixed[S + 'UpLeg'] = Q(-84, 5 * s); fixed[S + 'Leg'] = Q(80); fixed[S + 'Foot'] = Q(4); if (rest) Object.assign(fixed, lap(S, s)); else for (const b of ['Arm', 'ForeArm', 'Hand']) fixed[S + b] = new THREE.Quaternion().fromArray(drive.tracks[S + b]); }
  const tracks = idle.tracks.filter(t => t.name.endsWith('.quaternion') && !fixed[t.name.split('.')[0]]);
  for (const [b, q] of Object.entries(fixed)) tracks.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', [0, idle.duration], [...q.toArray(), ...q.toArray()]));
  tracks.push(new THREE.VectorKeyframeTrack('Hips.position', [0, idle.duration], [...BONES.Hips.slice(1), ...BONES.Hips.slice(1)]));
  return new THREE.AnimationClip(rest ? 'Rest' : 'Sit', idle.duration, tracks);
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
// Real face shapes, simplified. wide = half width from the temples (0) over the cheekbones (-.25) and jaw (-.7) to the chin (-1);
// down = length of the lower face; chin = how flat and far forward the chin is. The skull above stays the same, so all hair and hats fit.
const SHAPES = {
  oval: { down: .197, chin: 0, wide: [[0, 1], [-.15, .995], [-.3, .965], [-.45, .895], [-.6, .775], [-.72, .635], [-.82, .49], [-.9, .355], [-.96, .225], [-1, 0]] },
  round: { down: .174, chin: -.3, wide: [[0, 1], [-.15, 1.03], [-.3, 1.045], [-.45, 1.02], [-.6, .94], [-.72, .835], [-.82, .71], [-.9, .56], [-.96, .38], [-1, 0]] },
  square: { down: .199, chin: 1, wide: [[0, 1], [-.15, .985], [-.3, .97], [-.45, .955], [-.58, .935], [-.68, .895], [-.755, .81], [-.83, .67], [-.9, .535], [-.95, .43], [-.985, .31], [-1, 0]] },
  pear: { down: .189, chin: .1, wide: [[0, .94], [-.15, .955], [-.3, 1], [-.45, 1.045], [-.58, 1.04], [-.7, .96], [-.8, .815], [-.88, .635], [-.95, .41], [-1, 0]] },
};
let shape = SHAPES.oval; // of the person being built
const FACE = [[0, 1], [-.15, .985], [-.3, .99], [-.5, .985], [-.68, .945], [-.82, .86], [-.91, .73], [-.97, .5], [-1, 0]], BACK = [[0, 1], [-.2, .95], [-.4, .82], [-.58, .62], [-.72, .45], [-.86, .3], [-1, 0]];
const HW = .16, UP = .187, FRONT = .15, REAR = .18;
/** Point on the head: az 0 = face, pol 0 = crown, 180 = chin (degrees), off = metres above the skin. */
function head(az, pol, off = 0) {
  const a = az * RAD, v = Math.cos(pol * RAD), sn = Math.sin(a), cs = Math.cos(a), round = Math.sqrt(Math.max(0, 1 - v * v)), f = cs > 0;
  const w = v >= 0 ? round : along(shape.wide, v), d = v >= 0 ? round : along(f ? FACE : BACK, v), nose = f ? .013 * Math.exp(-((sn / .13) ** 2) - ((v + .47) / .1) ** 2) : 0;
  const chin = f ? .016 * shape.chin * sm(-.62, -.88, v) * cs * cs : 0;
  return [(HW * w + off * round) * sn, CY + (v > 0 ? UP : shape.down) * v + off * v, ((f ? FRONT : REAR) * d + off * round) * (f ? cs ** .88 : cs) + nose + chin * Math.min(1, d * 1.4)];
}

/** Keep a point of something worn at least `gap` metres outside the cheeks, jaw and chin, whatever the face shape. */
function outside([x, y, z], gap) {
  const v = (y - CY) / shape.down; if (v > 0 || v < -1) return [x, y, z]; const f = z > 0, W = HW * along(shape.wide, v) + gap, D = (f ? FRONT : REAR) * along(f ? FACE : BACK, v) + gap + (f ? .016 * Math.max(0, shape.chin) * sm(-.62, -.88, v) : 0), n = Math.hypot(x / W, z / D), k = n < 1 && n > .05 ? 1 / n : 1; return [x * k, y, z * k];
}

// ---------- hair: big pointed locks that flow over the skull and then hang ----------
/** Where hair lies: over the skull down to pol 90, straight down below that (180 = 0.28 m under the temples). */
function drape(az, pol, off, hug = 1) { const a = az * RAD, p = Math.min(90, pol) * RAD, r = Math.sin(p), k = Math.max(0, pol - 90) / 90, z = Math.cos(a) > 0 ? FRONT : REAR, in_ = 1 - (.1 + .5 * hug * sm(.15, -.7, Math.cos(a))) * Math.min(1, k); return [(HW + off) * r * Math.sin(a) * in_, CY + (UP + off) * Math.cos(p) - .28 * k, (z + off) * r * Math.cos(a) * in_]; }
const polar = ([x, y, z]) => y < CY ? 90 + (CY - y) / .28 * 90 : Math.atan2(Math.hypot(x, z), y - CY) / RAD;
/** Hair colour: darker underneath, with the broken ring of light that anime hair has. */
const hairInk = base => { const b = col(base), hi = mix(b, [1, .78, .56], .25), lo = mix(b, [.09, .03, .15], .5); return (tone = 0, ring = 1) => p => { const a = Math.atan2(p[0], p[2]) / RAD, h = polar(p), q = h + Math.sin(a * .13 + tone * 40) * 5 + Math.sin(a * .55) * 3, k = sm(36, 40, q) * (1 - sm(46, 51, q)); const c = mix(b, tone > 0 ? hi : lo, Math.abs(tone)); return mix(mix(c, lo, sm(62, 150, h) * .55), hi, k * .9 * ring); }; };
let lockNo = 0;
/** A lock from (a0, p0) to (a1, p1). w = half width, lift = height above the skull [root, middle, tip], sway = sideways S-bend in degrees. */
function lock(B, ink, a0, p0, a1, p1, { w = .045, t = .019, lift = [.02, .04, .024], sway = 0, root = .5, N = 13, hug = 1, bone = 'Head' } = {}) {
  const P = [], V = THREE.Vector3; for (let i = 0; i <= N; i++) { const s = i / N, e = s * s * (3 - 2 * s) * .4 + s * .6, o = lift[0] * (1 - s) ** 2 + 2 * lift[1] * s * (1 - s) * 1.1 + lift[2] * s * s; P.push(new V(...drape(a0 + (a1 - a0) * e + Math.sin(s * Math.PI * 1.6) * sway, p0 + (p1 - p0) * s, o, hug))); }
  const n = ++lockNo, tone = ((n * 7) % 5 - 2) * .05, T = new V(), O = new V(), S = new V(), c0 = new V(0, CY - .03, 0);
  return B.sheet(N + 1, 8, (s, c, r) => { const q = P[r]; T.subVectors(P[Math.min(N, r + 1)], P[Math.max(0, r - 1)]).normalize(); O.subVectors(q, c0); if (q.y < CY - .03) O.y *= .15; O.addScaledVector(T, -O.dot(T)).normalize(); S.crossVectors(T, O);
    const k = s < .42 ? root + (1 - root) * Math.sin(s / .42 * Math.PI / 2) : Math.sqrt(Math.max(0, 1 - ((s - .42) / .58) ** 2.1)) * (1 - .25 * (s - .42)), W = w * k, D = Math.min(t, W * .75), u = c * 2 * Math.PI, e = Math.cos(u) * W, h = Math.sin(u), d = (h > 0 ? h ** .8 : h * .35) * D; return [q.x + S.x * e + O.x * d, q.y + S.y * e + O.y * d, q.z + S.z * e + O.z * d]; }, ink(tone), bone);
}
/** Long hair rests on the back, so turning the head does not swing all of it. */
const loose = ([, y]) => [['Head', sm(.68, .98, y)], ['Spine2', 1 - sm(.68, .98, y)]];
/** A gathered tail through 3D points: grooved like a brush, or plaited when `braid` = number of turns. */
function tail(B, ink, pts, { w = .05, braid = 0, bone = loose } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), R = braid ? 44 : 20, T = new THREE.Vector3(), S = new THREE.Vector3(), O = new THREE.Vector3(), X = new THREE.Vector3(1, 0, .2).normalize();
  return B.sheet(R, 20, (s, k) => { const q = c.getPoint(s), u = k * 2 * Math.PI; c.getTangent(s, T); O.crossVectors(T, X).normalize(); S.crossVectors(O, T); const r = braid ? w * (.62 + .38 * Math.abs(Math.sin(s * braid * Math.PI + (Math.cos(u) > 0 ? 0 : Math.PI / 2)))) * (s > .93 ? (1 - s) / .07 : 1) : w * (s < .3 ? .45 + .55 * Math.sin(s / .3 * Math.PI / 2) : Math.sqrt(Math.max(0, 1 - ((s - .3) / .7) ** 2.2))) * (1 + .1 * Math.cos(u * 5 + s * 3)); return [q.x + (S.x * Math.cos(u) + O.x * Math.sin(u)) * r, q.y + (S.y * Math.cos(u) + O.y * Math.sin(u)) * r, q.z + (S.z * Math.cos(u) + O.z * Math.sin(u)) * r]; }, ink(0, .3), bone);
}
const tie = (B, p, c, r = .03) => B.ball(p, [r, r * .8, r], c, 'Head');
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
  bob(B, k, d) { if (d.clip) B.ball(drape(-52, 62, .058), [.022, .012, .016], d.clip, 'Head', -.7); cap(B, k, hairline(49, 104, 128), .022);
    for (let i = 0; i < 9; i++) { const a = 100 + i * 20; lock(B, k, 180 + (a - 180) * .6, 30, a, [146, 151, 147, 155, 151, 156, 148, 151, 146][i], { w: .046, lift: [.025, .055, .02], sway: i % 2 ? 4 : -3 }); } for (let i = 0; i < 7; i++) { const a = 114 + i * 22; lock(B, k, 180 + (a - 180) * .5, 12, a, [122, 134, 127, 139, 129, 135, 121][i], { w: .055, lift: [.028, .066, .036], sway: i % 2 ? 6 : -5 }); }
    both(s => { lock(B, k, 60 * s, 16, 84 * s, 146, { w: .05, lift: [.03, .068, .004] }); lock(B, k, 40 * s, 18, 65 * s, 139, { w: .03, lift: [.03, .054, .008], sway: 4 * s }); });
    each([[16, 50, 97, .036, 3], [10, -52, 97, .038, -3], [14, 32, 88, .036, 4], [9, -33, 89, .04, -4], [12, -12, 85, .038, -5], [13, 12, 82, .032, 4]], (a, b, p, w, y) => lock(B, k, a, 15, b, p, { w, sway: y, lift: [.03, .05, .016] })); },
  /** High ponytail: hair drawn back to a tie, full fringe and two long strands by the face. */
  pony(B, k, d) { cap(B, k, hairline(49, 97, 134), .018);
    each([[38, 34], [62, 52], [84, 74], [104, 92], [128, 106], [154, 114]], (a, p) => both(s => lock(B, k, a * s, p, 177 * s, 62, { w: .037, t: .012, lift: [.004, .016, .045], root: .7 }))); B.sheet(9, 16, (r, c) => { const u = c * 2 * Math.PI, v = r * 2 * Math.PI, R = .032 + .015 * Math.cos(v); return [Math.cos(u) * R, 1.245 + Math.sin(u) * R * .8 + Math.sin(v) * .008, -.205 - Math.sin(v) * .015 + Math.sin(u) * .012]; }, d.clip || '#d9574a', 'Head');
    each([[180, 170, .05, 0], [172, 150, .04, 5], [188, 156, .04, -5], [165, 128, .03, 8], [195, 132, .03, -8]], (a, p, w, y) => lock(B, k, a, 62, a + y * .4, p, { w, t: .032, lift: [.045, .2, .1], sway: y, root: .55 }));
    both(s => lock(B, k, 52 * s, 30, 68 * s, 152, { w: .019, lift: [.022, .036, .006], sway: 3 * s })); each([[-10, -50, 93, .038, -3], [12, 50, 92, .038, 3], [-6, -31, 87, .041, -3], [9, 31, 88, .04, 4], [2, 12, 84, .037, 3], [-2, -11, 90, .041, 4]], (a, b, p, w, y) => lock(B, k, a, 18, b, p, { w, sway: y, lift: [.028, .046, .016] })); },
  /** What shows under a helmet. */
  under(B, k) { cap(B, k, hairline(54, 99, 138), .008); for (let i = 0; i < 7; i++) lock(B, k, 114 + i * 22, 70, 114 + i * 22, [122, 138, 147, 154, 148, 137, 122][i], { w: .04, t: .012, lift: [.006, .012, .016] }); both(s => lock(B, k, 72 * s, 60, 76 * s, 118, { w: .024, t: .012, lift: [.006, .012, .004] })); each([[-34, 86], [-14, 90], [8, 84], [28, 88]], (a, p) => lock(B, k, a * .8, 55, a, p, { w: .032, t: .012, lift: [.008, .014, .012], sway: 3 })); },
  /** Parted in the middle, falling to both sides like curtains; a little long at the neck. */
  curtain(B, k) { cap(B, k, hairline(46, 100, 146));
    for (let i = 0; i < 7; i++) lock(B, k, 180 + (i - 3) * 20, 58, 180 + (i - 3) * 19, [130, 152, 163, 170, 162, 153, 130][i], { w: .041, lift: [.018, .03, .016], sway: (i % 2) * 7 - 3 }); for (let i = 0; i < 6; i++) lock(B, k, 180 + (i - 2.5) * 12, 14, 180 + (i - 2.5) * 27, [110, 124, 135, 130, 126, 109][i], { w: .054, lift: [.02, .05, .02], sway: i % 2 ? 6 : -5 });
    both(s => { lock(B, k, 120 * s, 18, 94 * s, 112, { w: .05, lift: [.026, .048, .02] }); each([[7, 74, 118, .036, 5], [6, 60, 104, .04, 8], [5, 44, 93, .038, 10], [5, 29, 78, .03, 9]], (a, b, p, w, y) => lock(B, k, a * s, 20, b * s, p, { w, sway: y * s, lift: [.024, .062, .024] })); }); },
  /** A cloud of curls. */
  curly(B, k) { cap(B, k, hairline(48, 100, 138), .034); const g = 137.5;
    for (let i = 0; i < 74; i++) { const a = (i * g) % 360 - 180, p = 8 + 128 * Math.sqrt((i + .5) / 74) ** 1.25, A = Math.abs(a), low = hairline(62, 104, 136)(A); if (p > low) continue; const q = drape(a, p, .03 + .009 * ((i * 7) % 3)), r = .047 + .007 * ((i * 5) % 3); B.ball(q, [r, r * .9, r], k(((i * 3) % 5 - 2) * .04, .7), 'Head', i); }
    each([[-40, 52], [-20, 54], [0, 52], [20, 54], [40, 52], [-62, 66], [62, 66]], (a, p) => B.ball(drape(a, p, .032), [.045, .04, .04], k((a % 3) * .03, .6), 'Head', a));
    each([[-46, 74], [-28, 70], [-10, 75], [9, 70], [27, 76], [45, 71]], (a, p) => B.ball(drape(a, p, .026), [.034, .031, .028], k((a % 3) * .04, .5), 'Head', a)); },
  /** Very short, faded at the sides. */
  crew(B, k) { cap(B, k, hairline(46, 96, 132), .01); for (let i = 0; i < 9; i++) each([[-1, 24], [0, 44]], (o, p0) => { const a = (i - 4) * 17; lock(B, k, a + (o ? 0 : 6), p0 - 16, a + (o ? 0 : 6), p0 + 12, { w: .03, t: .014, lift: [.012, .03, .03], root: .8, N: 7 }); }); for (let i = 0; i < 8; i++) lock(B, k, 100 + i * 23, 26, 100 + i * 23, 84, { w: .05, t: .012, lift: [.012, .022, .008], N: 8 }); },
  /** Combed back into a small knot. */
  knot(B, k, d) { cap(B, k, hairline(47, 97, 136), .016); each([[8, 53], [25, 54], [42, 57], [60, 66], [80, 82], [104, 98], [130, 110], [156, 118]], (a, p) => both(s => lock(B, k, a * s, p, 176 * s, 66, { w: .036, t: .013, lift: [.006, .034, .036], root: .75 }))); B.ball([0, 1.2, -.232], [.05, .047, .042], k(.1, .4), 'Head'); tie(B, [0, 1.195, -.198], d.clip || '#3b3540', .036); each([[24, 46, 88, .016], [20, 34, 74, .013], [-26, -50, 84, .014]], (a, b, p, w) => lock(B, k, a, 34, b, p, { w, t: .01, lift: [.03, .06, .02], sway: a > 0 ? 7 : -7 })); },
  /** Long and straight, with a full fringe. */
  long(B, k) { const L = { hug: .3, bone: loose, t: .022, N: 18 }; cap(B, k, hairline(49, 104, 140), .022);
    for (let i = 0; i < 9; i++) { const a = 104 + i * 19; lock(B, k, 180 + (a - 180) * .5, 30, a, [206, 226, 234, 243, 240, 246, 232, 227, 205][i], { ...L, w: .055, lift: [.025, .05, .02], sway: i % 2 ? 4 : -4 }); } for (let i = 0; i < 6; i++) lock(B, k, 180 + (i - 2.5) * 16, 12, 180 + (i - 2.5) * 27, [176, 196, 210, 204, 198, 178][i], { ...L, w: .058, lift: [.028, .062, .034], sway: i % 2 ? 5 : -5 });
    both(s => { lock(B, k, 50 * s, 16, 82 * s, 196, { ...L, w: .045, lift: [.03, .06, .012] }); lock(B, k, 42 * s, 22, 66 * s, 150, { w: .026, lift: [.028, .048, .01], sway: 3 * s }); });
    each([[-12, -50, 94, .037, -3], [12, 50, 94, .037, 3], [-9, -32, 89, .04, -3], [9, 32, 90, .039, 3], [-3, -12, 86, .038, -3], [3, 11, 88, .038, 3]], (a, b, p, w, y) => lock(B, k, a, 16, b, p, { w, sway: y, lift: [.03, .05, .016] })); },
  /** Two high tails at the sides. */
  twin(B, k, d) { cap(B, k, hairline(49, 97, 134), .018);
    both(s => { each([[40, 36], [62, 56], [124, 112], [146, 118], [168, 112], [172, 78], [166, 46], [150, 22]], (a, p) => lock(B, k, a * s, p, 97 * s, 58, { w: .037, t: .012, lift: [.004, .018, .036], root: .7 })); tie(B, drape(97 * s, 57, .046), d.clip || '#e0708a', .034); const q = drape(97 * s, 57, .07); each([[0, 0, .05], [.02, -.03, .036]], (x, z, w) => tail(B, k, [q, [q[0] + (.055 + x) * s, q[1] + .01, q[2] + z], [q[0] + (.085 + x) * s, q[1] - .13, q[2] + z * 1.4], [q[0] + (.05 + x) * s, q[1] - .3, q[2] + z + .01], [q[0] + (.075 + x) * s, q[1] - .4 + x * 3, q[2] + z + .02]], { w, bone: 'Head' })); lock(B, k, 50 * s, 28, 68 * s, 148, { w: .021, lift: [.022, .036, .006], sway: 3 * s }); });
    each([[-8, -48, 92, .038, -3], [8, 48, 92, .038, 3], [-5, -28, 87, .04, -4], [5, 28, 88, .04, 4], [0, -8, 91, .038, 3], [2, 12, 84, .034, -3]], (a, b, p, w, y) => lock(B, k, a, 17, b, p, { w, sway: y, lift: [.028, .046, .016] })); },
  /** Side-swept fringe and one plait over the shoulder. */
  braid(B, k, d) { cap(B, k, hairline(48, 100, 140), .02); each([[-170, 150], [-150, 146], [-128, 138], [170, 152], [150, 154], [128, 150]], (a, p) => lock(B, k, a * .5 + (a < 0 ? -80 : 80), 20, a < 0 ? -180 + (180 + a) * .6 : a * .9, p, { w: .052, lift: [.022, .05, .018], sway: 4 }));
    both(s => lock(B, k, 110 * s, 18, 104 * s, 124, { w: .054, lift: [.026, .05, .014] })); tail(B, k, [[.07, .975, -.13], [.125, .95, -.07], [.135, .9, .035], [.105, .82, .105], [.1, .72, .12], [.1, .64, .125]], { w: .038, braid: 6, bone: ([, y]) => [['Head', sm(.9, .99, y)], ['Spine2', 1 - sm(.9, .99, y)]] }); B.ball([.1, .665, .122], [.024, .014, .024], d.clip || '#e3a93d', 'Spine2');
    each([[28, 64, 116, .034, 4], [26, 50, 96, .036, 4], [22, -70, 126, .03, -3], [22, -52, 94, .038, -4], [20, -33, 86, .038, -5], [20, -12, 80, .038, -6], [22, 18, 78, .034, 5]], (a, b, p, w, y) => lock(B, k, a, 18, b, p, { w, sway: y, lift: [.03, .056, .018] })); },
  /** Round bun on top, wispy fringe. */
  bun(B, k, d) { cap(B, k, hairline(48, 97, 134), .018); each([[24, 46], [42, 48], [62, 56], [84, 78], [106, 98], [130, 110], [156, 118]], (a, p) => both(s => lock(B, k, a * s, p, 170 * s, 24, { w: .037, t: .012, lift: [.004, .018, .04], root: .7 }))); B.ball([0, 1.375, -.055], [.078, .066, .074], k(.06, 0), 'Head'); for (let i = 0; i < 5; i++) { const a = i * 1.256; B.ball([Math.sin(a) * .04, 1.38 + Math.cos(i * 2) * .014, -.055 + Math.cos(a) * .04], [.046, .042, .046], k((i % 3 - 1) * .08, 0), 'Head', a); } B.tube([[0, 1.318, -.05, .056, .054], [0, 1.332, -.052, .056, .054]], 'y', d.clip || '#d9574a', 'Head', 16);
    both(s => lock(B, k, 44 * s, 32, 70 * s, 146, { w: .018, lift: [.018, .034, .006], sway: 4 * s })); each([[4, 46, 88, .03, 6], [-4, -46, 88, .03, -6], [3, 27, 80, .03, 5], [-3, -27, 81, .03, -5], [0, 6, 76, .026, 4]], (a, b, p, w, y) => lock(B, k, a, 26, b, p, { w, sway: y, lift: [.02, .046, .014] })); },
  /** Shoulder length, loose waves. */
  wavy(B, k) { const L = { hug: .5, bone: loose, N: 20 }; cap(B, k, hairline(49, 104, 140), .024);
    for (let i = 0; i < 9; i++) { const a = 102 + i * 19.5; lock(B, k, 180 + (a - 180) * .5, 28, a, [172, 184, 178, 190, 183, 191, 179, 185, 171][i], { ...L, w: .056, t: .026, lift: [.025, .05, .05], sway: i % 2 ? 11 : -11 }); } for (let i = 0; i < 7; i++) lock(B, k, 180 + (i - 3) * 14, 12, 180 + (i - 3) * 25, [140, 156, 150, 164, 152, 158, 141][i], { ...L, w: .056, t: .026, lift: [.028, .07, .058], sway: i % 2 ? -12 : 12 });
    both(s => { lock(B, k, 46 * s, 16, 80 * s, 176, { ...L, w: .046, t: .026, lift: [.03, .068, .03], sway: 9 * s }); lock(B, k, 34 * s, 20, 64 * s, 138, { w: .03, lift: [.028, .054, .02], sway: 8 * s }); });
    each([[-16, 44, 97, .036, 9], [-17, 28, 86, .04, 9], [-18, 8, 77, .038, 8], [-20, -50, 99, .038, -8], [-20, -36, 86, .036, -6]], (a, b, p, w, y) => lock(B, k, a, 17, b, p, { w, sway: y, lift: [.03, .06, .024] })); },
  /** Low tail that fits under a helmet or a cap. */
  low(B, k, d) { HAIR.under(B, k); both(s => lock(B, k, 62 * s, 60, 70 * s, 146, { w: .02, t: .012, lift: [.006, .014, .006], sway: 3 * s })); tie(B, [0, .985, -.135], d.clip || '#e3a93d', .028); tail(B, k, [[0, .985, -.13], [.005, .955, -.185], [.01, .86, -.2], [0, .74, -.17], [.012, .66, -.185]], { w: .046 }); },
};
function hijab(B, c) {
  const C = col(c), lo = mix(C, [.25, .08, .28], .42), fold = p => { const a = Math.atan2(p[0], p[2]); return .5 + .5 * Math.sin(a * 7 + p[1] * 26 + Math.sin(p[1] * 17) * 1.6); }, ink = p => mix(C, lo, sm(.72, .95, fold(p)) * .55 + sm(1.04, .86, p[1]) * .2);
  B.sheet(7, 40, (r, k) => hood(44 + r * 16, k, .004 + .004 * r), mix(lo, [1, .9, .85], .25).join() && shade(c, .38, '#4a2440'), 'Head'); // under-scarf
  B.sheet(18, 48, (r, k) => hood(51 + r * 129, k, .012 + .026 * sm(0, .22, r)), ink, 'Head');
  B.tube([[0, .985, -.005, .1, .1], [0, .945, 0, .1, .1], [0, .9, .005, .125, .113], [0, .84, .01, .162, .13], [0, .775, .012, .172, .14], [0, .763, .012, .158, .126]], 'y', ink, ([, y]) => [['Head', sm(.9, .97, y)], ['Spine2', 1 - sm(.9, .97, y)]], 36);
}
/** Cloth around the face: b = angle from the front of the face, k = way round (0-1). The opening is long enough to frame the chin. */
function hood(b, k, off) { const B = b * RAD, a = k * 2 * Math.PI, x = Math.sin(B) * Math.cos(a), y = Math.sin(B) * Math.sin(a), z = Math.cos(B), low = y < 0 ? 1 + .17 * sm(95, 45, b) : 1; return outside([(HW + off) * x * (y < 0 ? 1 - .12 * y * y : 1), CY - .004 + (UP + off) * y * low * (y < 0 ? Math.max(1, shape.down / .197) : 1), ((z > 0 ? FRONT : REAR) + off) * z + (y < 0 ? .02 * y * y : 0)], off * .7 + .002); }

const shade = (h, t, to = '#3a1d3a') => '#' + new THREE.Color(h).lerp(new THREE.Color(to), t).getHexString();

// ---------- clothes ----------
const torso = (B, c, { wide = 1, low = .52, hem = 1, waist = 1, fine } = {}) => B.tube([[0, low, 0, .108 * wide * hem, .088 * hem], [0, low + .03, 0, .116 * wide * hem, .096 * hem], [0, .66, 0, .108 * wide * waist, .092 * waist], [0, .76, 0, .106 * wide * (waist + 1) / 2, .088], [0, .84, 0, .098 * wide, .078], [0, .88, -.002, .066, .058], [0, .905, -.003, .04, .042]], 'y', c, spine, fine ? 64 : 20, true, fine);
const sleeves = (B, c, { to = .36, r = .047, cuff, fine } = {}) => { for (const [S, s] of [['Left', 1], ['Right', -1]]) { B.tube([[.05 * s, .852, 0, .042, .048], [.1 * s, .856, 0, r, r + .002], [.18 * s, .857, 0, r, r], [Math.min(.25, to - .03) * s, .857, 0, r * .97, r * .97], [(to - .015) * s, .857, 0, r * 1.02, r * 1.02], [to * s, .857, 0, r * .86, r * .86]], 'x', c, arm(S), fine ? 32 : 12, true, fine); if (cuff) B.tube([[(to - .03) * s, .857, 0, r * 1.04, r * 1.04], [(to + .004) * s, .857, 0, r * .98, r * .98]], 'x', cuff, arm(S), 12); } };
const hands = (B, c, from = .3) => { for (const [S, s] of [['Left', 1], ['Right', -1]]) { B.tube([[(from - .04) * s, .857, 0, .03, .03], [.33 * s, .857, 0, .028, .028], [.375 * s, .857, 0, .026, .027]], 'x', c, arm(S), 10); B.ball([.405 * s, .855, .002], [.042, .03, .036], c, S + 'Hand'); B.ball([.392 * s, .852, .035], [.02, .016, .022], c, S + 'Hand', -.6 * s); } };
const legs = (B, c, { to = .07, r = .06, flare = 1 } = {}) => { for (const [S, s] of [['Left', 1], ['Right', -1]]) B.tube([[.05 * s, .585, 0, .05, .07], [.056 * s, .53, 0, .053, .072], [.061 * s, .42, 0, r, r + .006], [.062 * s, .32, 0, r * .92, r * .95], [.062 * s, Math.max(to + .06, .18), 0, r * .9 * flare, r * .93 * flare], [.062 * s, to, 0, r * .9 * flare, r * .93 * flare]].filter((q, i, l) => i < 3 || q[1] >= to && (i === l.length - 1 || q[1] > to)), 'y', c, leg(S), 14); };
const shoes = (B, c, sole = '#f7f1e3') => { for (const [S, s] of [['Left', 1], ['Right', -1]]) { B.ball([.064 * s, .052, .026], [.054, .05, .09], c, S + 'Foot', .12 * s, .012); B.ball([.064 * s, .016, .027], [.058, .02, .095], sole, S + 'Foot', .12 * s, 0); } };
const gown = (B, c, low, r) => B.tube([[0, .668, 0, .1, .086], [0, .664, 0, .117, .1], [0, .645, 0, .118, .101], [0, .6, 0, .123, .105], [0, (.6 + low) / 2, 0, (.12 + r) / 2, (.1 + r * .9) / 2], [0, low, 0, r, r * .9], [0, low + .01, 0, r * .9, r * .8]], 'y', c, skirt, 24);
const collar = (B, c) => { for (const s of [-1, 1]) B.box([.032 * s, .892, .045], [.03, .017, .018], c, 'Spine2'); };
const pack = (B, c, trim) => { B.box([0, .75, -.145], [.095, .115, .058], c, 'Spine2'); B.box([0, .705, -.2], [.068, .05, .016], trim, 'Spine2'); for (const s of [-1, 1]) B.tube([[.066 * s, .885, -.07, .014, .014], [.07 * s, .902, 0, .016, .014], [.072 * s, .84, .084, .016, .012], [.076 * s, .72, .09, .015, .012], [.085 * s, .66, .02, .013, .013]], 'y', trim, 'Spine2', 8); };

/** Pleated skirt. */
const pleats = (B, c, low, r) => { const C = col(c), lo = mix(C, [.1, .05, .2], .35), n = 14; B.tube([[0, .672, 0, .1, .088], [0, .668, 0, .119, .102], [0, .635, 0, .12, .103], [0, .63, 0, .11, .095]], 'y', shade(c, .2), skirt, 24); B.sheet(10, n * 6, (t, k) => { const u = k * 2 * Math.PI, R = .114 + (r - .114) * t ** .8, w = 1 + .1 * t * Math.abs(Math.cos(u * n / 2)); return [Math.sin(u) * R * w, .652 - (.652 - low) * t, Math.cos(u) * R * .9 * w]; }, p => mix(lo, C, sm(.05, .6, Math.abs(Math.cos(Math.atan2(p[0], p[2] / .9) * n / 2)))), skirt); };
const longSkirt = (B, c, r = .165, fine) => B.tube([[0, .6, 0, .116, .1], [0, .5, 0, .127, .112], [0, .3, 0, r * .9, r * .81], [0, .1, 0, r, r * .9], [0, .11, 0, r * .9, r * .82]], 'y', c, skirt, fine ? 72 : 24, true, fine);
/** Open front: cardigan, blazer or shirt worn over another. */
const openTop = (B, c, low = .54, gap = .42, { edge, fat = 0 } = {}) => B.sheet(fat ? 30 : 14, fat ? 64 : 26, (r, k) => { const y = .9 - r * (.9 - low), a = gap + .1 * r + k * (2 * Math.PI - 2 * gap - .2 * r), R = .014 + .012 * r, w = y > .84 ? 1 - sm(.84, .92, y) * .5 : 1; return [Math.sin(a) * (.112 + R) * w, y, Math.cos(a) * (.094 + R) * w]; }, edge ? p => Math.abs(p[0]) < .058 && p[2] > 0 && p[1] < .87 ? col(edge) : col(c) : c, spine, true);
const apron = (B, c, pocket) => { B.sheet(12, 15, (r, k) => { const y = .8 - r * .4, a = (k - .5) * 2 * (.75 + 1.05 * sm(.72, .64, y)), R = .008 + .036 * sm(.62, .44, y); return [Math.sin(a) * (.114 + R), y, Math.cos(a) * (.097 + R)]; }, c, p => p[1] > .58 ? spine(p) : skirt(p), true); B.box([0, .575, .112], [.05, .03, .01], pocket, 'Hips'); for (const s of [-1, 1]) B.tube([[.055 * s, .79, .09, .01, .008], [.06 * s, .87, .062, .01, .008], [.045 * s, .905, .0, .01, .01]], 'y', c, 'Spine2', 6); };
const hood2 = (B, c, lining) => { B.sheet(9, 22, (r, k) => { const a = k * 2 * Math.PI, t = r * 2 * Math.PI, R = .074 + Math.cos(t) * .026; return [Math.sin(a) * R * 1.12, .895 + Math.sin(t) * .026 - Math.cos(a) * .012, Math.cos(a) * R - .012]; }, lining, 'Spine2'); B.ball([0, .865, -.1], [.075, .055, .04], c, 'Spine2'); for (const s of [-1, 1]) B.tube([[.024 * s, .88, .077, .005, .005], [.027 * s, .8, .098, .005, .005]], 'y', '#fff4dc', 'Spine2', 6); };
const necktie = (B, c, low = .72) => B.tube([[0, .885, .068, .014, .01], [0, .84, .09, .016, .009], [0, low + .03, .099, .021, .008], [0, low, .099, .004, .004]], 'y', c, 'Spine2', 8);
const bow = (B, c) => { for (const s of [-1, 1]) B.ball([.024 * s, .872, .078], [.024, .016, .012], c, 'Spine2', .2 * s); B.ball([0, .872, .084], [.01, .01, .01], c, 'Spine2'); };
const buttons = (B, c, list = [.82, .76, .7, .64]) => { for (const y of list) B.ball([0, y, y > .8 ? .091 : .1], [.007, .007, .005], c, y > .7 ? 'Spine2' : 'Spine'); };
const lanyard = (B, c) => { for (const s of [-1, 1]) B.tube([[.045 * s, .895, .03, .006, .005], [.034 * s, .83, .095, .006, .005], [.004 * s, .735, .108, .006, .005]], 'y', c, 'Spine2', 6); B.box([0, .705, .11], [.024, .031, .005], '#fffaf0', 'Spine1'); B.box([0, .712, .114], [.012, .013, .003], '#7aa0c4', 'Spine1'); };
/** Small bag worn across the body. */
const sling = (B, c, trim) => { const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24 * 2 * Math.PI, h = .5 + .5 * Math.cos(u); pts.push([.07 - .2 * (1 - h) + .012 * Math.sin(u), .9 - .29 * (1 - h), Math.sin(u) * (.07 + .05 * Math.sin(Math.min(Math.PI, Math.acos(2 * h - 1))))]); } const q = new THREE.CatmullRomCurve3(pts.slice(0, 24).map(p => new THREE.Vector3(...p)), true); B.sheet(40, 6, (r, k) => { const p = q.getPoint(r * .999), u = k * 2 * Math.PI, s = p.z < 0 ? -1 : 1; return [p.x + Math.cos(u) * .009, p.y + Math.cos(u) * .006, p.z + Math.sin(u) * .006 + s * .006]; }, trim, spine); B.box([-.135, .595, .03], [.03, .05, .062], c, 'Hips'); B.box([-.158, .612, .03], [.012, .028, .05], trim, 'Hips'); };
const tote = (B, c, mark) => { B.box([.47, .855, 0], [.075, .065, .035], c, 'LeftHand'); B.box([.47, .855, .034], [.035, .03, .004], mark, 'LeftHand'); };
const helmet = (B, c, stripe, peak) => { B.sheet(13, 56, (r, k) => drape(k * 360 - 180, r * (64 + 40 * sm(45, 105, Math.abs(k * 360 - 180))), .046), p => Math.abs(p[0]) < .022 ? col(stripe) : col(c), 'Head'); B.sheet(5, 20, (r, k) => drape((k - .5) * 128, 61 + r * 5, .05 + r * .05), peak, 'Head', true); };
const baseballCap = (B, c, peak) => { B.sheet(12, 40, (r, k) => drape(k * 360 - 180, r * (62 + 14 * sm(60, 140, Math.abs(k * 360 - 180))), .04), c, 'Head'); B.ball([0, CY + UP + .04, 0], [.012, .008, .012], peak, 'Head'); B.sheet(6, 22, (r, k) => { const a = (k - .5) * 116, p = drape(a, 60, .042); return [p[0] * (1 + .1 * r), p[1] + .012 * r - .035 * r * (1 - Math.cos(a * RAD)), p[2] + .12 * r * Math.cos(a * RAD * .8)]; }, peak, 'Head', true); };
const strawHat = (B, c, band) => { B.sheet(10, 40, (r, k) => drape(k * 360 - 180, r * 58, .07), c, 'Head'); B.sheet(4, 40, (r, k) => drape(k * 360 - 180, 48 + r * 10, .075), band, 'Head'); B.sheet(7, 48, (r, k) => { const a = k * 360 - 180, p = drape(a, 57, .066), R = 1 + .62 * r; return [p[0] * R, p[1] - .035 * r * r + .012 * Math.sin(k * 6 * Math.PI) * r, p[2] * R]; }, c, 'Head'); };
/** Black felt cap worn with a koko shirt. */
const peci = (B, c) => B.tube([[0, 1.2, -.006, .162, .178], [0, 1.212, -.006, .17, .186], [0, 1.338, -.012, .156, .172], [0, 1.35, -.012, .144, .16]], 'y', c, 'Head', 32);
const glasses = (B, c) => { const z = x => .164 - 3.3 * x * x; for (const s of [-1, 1]) { B.sheet(28, 6, (r, k) => { const a = r * 2 * Math.PI, u = k * 2 * Math.PI, R = .046 + Math.cos(u) * .0018, x = .068 * s + Math.cos(a) * R * 1.06; return [x, 1.086 + Math.sin(a) * R, z(x) + Math.sin(u) * .0018]; }, c, 'Head'); B.sheet(6, 6, (r, k) => { const u = k * 2 * Math.PI, e = [.117 * s, 1.096, z(.117)], f = [.164 * s, 1.1, -.01]; return outside([e[0] + (f[0] - e[0]) * r ** .6, e[1] + (f[1] - e[1]) * r + Math.cos(u) * .004, e[2] + (f[2] - e[2]) * r + Math.sin(u) * .003], .006 + Math.sin(u) * .003); }, c, 'Head'); } B.tube([[-.022, 1.09, .164, .0036, .0036], [0, 1.094, .168, .0036, .0036], [.022, 1.09, .164, .0036, .0036]], 'x', c, 'Head', 6); };

// ---------- patterns ----------
const around = p => Math.atan2(p[0], p[2]), onBody = p => Math.abs(p[0]) < .135;
/** Two directions across the cloth that run the same way on body and sleeves. */
const weave = (p, n = 56) => onBody(p) ? [around(p) * n / 9.3, p[1] * n] : [p[0] * n, Math.atan2(p[1] - .84, p[2]) * 3];
const batik = (a, b, c) => { const A = col(a), D = col(b), E = col(c); return p => { const [g, h] = weave(p), u = Math.sin(g + h) * Math.sin(g - h); return u > .45 ? D : u < -.6 ? E : A; }; };
/** Diagonal waves with dots between, as in parang batik. */
const parang = (a, b, c) => { const A = col(a), D = col(b), E = col(c); return p => { const [g, h] = weave(p, 50), u = Math.sin((g + h) * .9 + 1.1 * Math.sin((g - h) * 1.1)), v = Math.cos((g - h) * 1.6); return u > .35 ? (u > .8 && v > .3 ? E : D) : u < -.75 && v > .2 ? D : A; }; };
const plaid = (a, b, c) => { const A = col(a), D = col(b), E = col(c); return p => { const [g, h] = weave(p, 46), x = Math.sin(g) > .55, y = Math.sin(h) > .55; return x && y ? E : x || y ? D : A; }; };
const stripes = (a, b, n = 90) => { const A = col(a), D = col(b); return p => Math.sin((onBody(p) ? p[1] : p[0]) * n) > .25 ? D : A; };
const blooms = (a, b, c) => { const A = col(a), D = col(b), E = col(c); return p => { const [g, h] = weave(p, 44), u = Math.sin(g) * Math.sin(h + Math.sin(g * .5) * 2), v = Math.sin(g * 1.7 + 2) * Math.sin(h * 1.4 + 1); return u > .72 ? D : v > .78 ? E : A; }; };

// ---------- outfits: f = female cut. Every outfit works for both, and with any hair, hat or scarf ----------
const slim = { waist: .88, wide: .96 }, wideTop = { wide: 1.08 };
const socks = (B, c, top = .25) => { for (const [S, s] of [['Left', 1], ['Right', -1]]) B.tube([[.062 * s, top, 0, .05, .053], [.062 * s, top - .02, 0, .047, .05], [.062 * s, .07, 0, .045, .048]], 'y', c, leg(S), 14); };
/** Skin under short sleeves and skirts. */
const bare = (B, d) => { legs(B, d.skin, { r: .045 }); };
/** School uniform: white shirt, lower half in the colour of the school (grey = SMA, navy = SMP). */
const school = c => (B, d, f) => {
  const cover = f && d.hijab; torso(B, '#fffdf4', f ? slim : {}); sleeves(B, '#fffdf4', { to: cover ? .36 : .2, r: .052 }); hands(B, d.skin, cover ? .34 : .18); collar(B, '#ffffff'); shoes(B, '#2e2c34'); B.box([.056, .79, .088], [.021, .022, .006], '#efe9d8', 'Spine2'); B.box([.056, .815, .094], [.009, .009, .003], '#e3a93d', 'Spine2'); if (!cover) necktie(B, c);
  if (cover) { legs(B, '#ffffff', { r: .05 }); longSkirt(B, c, .155); } else if (f) { bare(B, d); socks(B, '#ffffff'); pleats(B, c, .34, .172); } else { legs(B, c); B.tube([[0, .548, 0, .119, .099], [0, .572, 0, .119, .099]], 'y', '#2e2c34', 'Hips', 24); B.box([0, .56, .1], [.016, .014, .005], '#d8c27a', 'Hips'); }
};
/** Each outfit: (body, person, female?) */
const OUTFITS = {
  sma: school('#8d96a8'), smp: school('#3c4f86'),
  hoodie(B, d, f) { const c = d.main || (f ? '#b9a2d8' : '#f0a94a'), t = shade(c, .22, '#8a3a2a'); torso(B, c, { wide: 1.1, hem: f ? 1.1 : 1.05, low: f ? .5 : .52 }); sleeves(B, c, { r: .05, cuff: t }); hands(B, d.skin, .34); hood2(B, c, t); B.box([0, .625, .093], [.062, .037, .014], shade(c, .1, '#8a3a2a'), 'Spine');
    if (f) { legs(B, '#4a4658', { r: .047 }); B.tube([[0, .505, 0, .134, .107], [0, .53, 0, .134, .107]], 'y', t, spine, 20); shoes(B, '#fff6ea', '#e59ab0'); } else { legs(B, '#4d5b7c'); B.tube([[0, .525, 0, .126, .104], [0, .55, 0, .127, .104]], 'y', t, spine, 20); shoes(B, '#d9574a'); } },
  barista(B, d, f) { const c = d.main || (f ? '#8a5638' : '#3f7a5c'); if (f) { torso(B, stripes('#fff8ea', '#5a6f9c'), { ...slim, fine: 12 }); sleeves(B, stripes('#fff8ea', '#5a6f9c'), { to: .3, fine: 10 }); hands(B, d.skin, .28); legs(B, '#4b5470', { r: .054 }); B.ball([0, .893, .062], [.05, .02, .025], '#d9574a', 'Spine2'); B.ball([.01, .865, .088], [.018, .024, .008], '#d9574a', 'Spine2'); shoes(B, '#f3ead8', '#c9a27a'); } else { torso(B, '#fbf3e1'); sleeves(B, '#fbf3e1', { to: .25, cuff: '#eaddc2' }); hands(B, d.skin, .24); legs(B, '#54493f'); collar(B, '#fffaf0'); shoes(B, '#6b4532'); } apron(B, c, shade(c, .3)); },
  /** Staff of a shop: polo shirt in the colour of the chain with a bright band, or a white coat. */
  polo(B, d, f) { const c = col(d.main || '#2f6bb8'), b = col(d.low || '#f2c23a'), e = col(d.trim || '#d8382c'), top = p => p[1] > .76 && p[1] < .79 ? b : p[1] > .742 && p[1] <= .76 ? e : c; torso(B, top, { ...(f ? slim : { wide: 1.04 }), fine: 14 }); sleeves(B, p => Math.abs(p[0]) > .182 ? b : c, { to: d.hijab ? .36 : .21, r: .053, fine: 10 }); hands(B, d.skin, d.hijab ? .34 : .19); collar(B, d.low || '#f2c23a'); B.box([.05, .8, .09], [.02, .012, .004], '#fffaf0', 'Spine2'); legs(B, '#3a3f55', { r: f ? .054 : .06 }); shoes(B, '#2e2c34'); if (d.apron) apron(B, d.apron, d.low || '#f2c23a'); },
  /** Online motorbike taxi and food rider: green and black jacket with pale reflective lines. */
  ojol(B, d, f) { const g = col('#3f9a68'), k = col('#2f3138'), w = col('#eef0dc'); const top = p => p[1] > .806 ? k : p[1] > .785 ? w : p[1] < .56 ? k : Math.abs(around(p)) > 1.3 && Math.abs(around(p)) < 1.85 ? k : g, arms = p => { const x = Math.abs(p[0]); return x < .17 ? k : x < .187 ? w : x > .315 ? k : g; };
    torso(B, top, { wide: f ? 1.02 : 1.1, waist: f ? .93 : 1, fine: 14 }); sleeves(B, arms, { r: f ? .049 : .052, fine: 14 }); hands(B, '#3a3c44', .34); B.tube([[0, .89, -.003, .058, .056], [0, .925, -.003, .051, .051]], 'y', '#2f3138', 'Spine2'); B.tube([[0, .9, .05, .004, .004], [0, .84, .088, .004, .004], [0, .72, .103, .004, .004], [0, .57, .102, .004, .004]], 'y', '#eef0dc', spine, 6); B.box([.05, .745, .097], [.022, .016, .006], '#eef0dc', 'Spine2');
    if (f && d.hijab) { legs(B, '#3a3f4f', { flare: 1.12 }); } else legs(B, f ? '#46506e' : '#3e4354', { r: f ? .054 : .06 }); shoes(B, f ? '#e9e3d6' : '#33313b', f ? '#3f9a68' : undefined); helmet(B, '#37a06a', '#f4efdd', '#2a2d33'); if (d.box) { B.box([0, .76, -.2], [.15, .145, .105], '#3f9a68', 'Spine2'); B.box([0, .8, -.305], [.1, .035, .006], '#f4efdd', 'Spine2'); } else sling(B, '#2f3138', '#55606a'); },
  casual(B, d, f) { if (f) { bare(B, d); legs(B, '#f7e6cf', { r: .047 }); torso(B, '#fff6e6', slim); gown(B, '#d9765c', .36, .172); sleeves(B, '#8fb7ae', { to: .37, r: .05 }); hands(B, d.skin, .35); openTop(B, '#8fb7ae'); shoes(B, '#7a4a34', '#5a3526'); } else { const c = plaid('#b8574a', '#7a3340', '#4a2438'); legs(B, '#5f7aa0'); torso(B, '#fdf7ea'); openTop(B, c, .5, .46, { fat: 1 }); sleeves(B, c, { to: .27, r: .053, fine: 10 }); hands(B, d.skin, .25); collar(B, '#b8574a'); shoes(B, '#f4eee0', '#c9574a'); } },
  batik(B, d, f) { if (f) { const c = parang('#7a3f5c', '#f0c98a', '#b0604a'); bare(B, d); torso(B, c, { ...slim, fine: 12 }); B.tube([[0, .672, 0, .104, .09], [0, .664, 0, .119, .102], [0, .6, 0, .124, .106], [0, .47, 0, .152, .135], [0, .32, 0, .176, .156], [0, .33, 0, .16, .14]], 'y', c, skirt, 72, true, 12); B.tube([[0, .645, 0, .114, .1], [0, .68, 0, .113, .099]], 'y', '#f0c98a', spine, 24); sleeves(B, c, { to: .17, r: .057, fine: 8 }); hands(B, d.skin, .15); collar(B, '#f0c98a'); shoes(B, '#a5532f', '#6a3222'); } else { const c = batik('#a5532f', '#f0c070', '#4b2b25'); legs(B, '#4a4038'); torso(B, c, { wide: 1.1, low: .5, fine: 12 }); sleeves(B, c, { to: .22, r: .056, fine: 8 }); hands(B, d.skin, .2); collar(B, '#a5532f'); buttons(B, '#4b2b25'); shoes(B, '#3b2a22', '#241a16'); } },
  office(B, d, f) { if (f) { const c = '#4f5f80'; legs(B, d.skin, { r: .045 }); torso(B, '#fff6ee', slim); bow(B, '#d9899a'); B.tube([[0, .668, 0, .108, .093], [0, .6, 0, .122, .104], [0, .48, 0, .132, .112], [0, .34, 0, .122, .106], [0, .35, 0, .11, .096]], 'y', c, skirt, 24); openTop(B, c, .56, .5); sleeves(B, c, { to: .35, r: .047 }); hands(B, d.skin, .33); shoes(B, '#2f2a38', '#2f2a38'); } else { torso(B, '#dbe8f4', wideTop); sleeves(B, '#dbe8f4', { to: .27, r: .05, cuff: '#c5d6e6' }); hands(B, d.skin, .25); legs(B, '#3d4356'); collar(B, '#eef5fb'); necktie(B, '#b04a4f', .65); B.tube([[0, .545, 0, .124, .1], [0, .572, 0, .124, .1]], 'y', '#3a2a26', 'Hips', 24); shoes(B, '#3a2a26', '#201816'); } lanyard(B, f ? '#e3a93d' : '#3f7a9c'); },
  sport(B, d, f) { if (f) { const c = '#e5788f'; torso(B, p => Math.abs(around(p)) > 1.25 && Math.abs(around(p)) < 1.9 ? col('#fff6ee') : col(c), { ...slim, fine: 6 }); sleeves(B, p => p[1] > .895 ? col('#fff6ee') : col(c), { to: .35, r: .047, fine: 4 }); hands(B, d.skin, .33); B.tube([[0, .89, -.003, .054, .052], [0, .925, -.003, .046, .047]], 'y', '#fff6ee', 'Spine2'); B.tube([[0, .9, .05, .004, .004], [0, .84, .085, .004, .004], [0, .55, .1, .004, .004]], 'y', '#fff6ee', spine, 6); legs(B, '#3d3a52', { r: .049 }); shoes(B, '#8fd0c8', '#fffaf0'); } else { const c = '#3f6fb0'; torso(B, p => p[1] > .7 && p[1] < .745 ? col('#fff6ee') : col(c), { ...wideTop, low: .49, fine: 12 }); sleeves(B, c, { to: .2, r: .055, cuff: '#fff6ee' }); hands(B, d.skin, .18); legs(B, d.skin, { r: .047 }); legs(B, '#2f4470', { to: .33, r: .068 }); socks(B, '#fff6ee', .2); shoes(B, '#f0a23c', '#fffaf0'); } },
  /** Modest wear: long tunic with a scarf; koko shirt, sarong and peci. */
  muslim(B, d, f) { if (f) { const c = d.main || '#f4ddc8'; legs(B, '#6c6079', { r: .05 }); longSkirt(B, d.low || '#7d6f92'); torso(B, c); gown(B, c, .37, .176); sleeves(B, c, { r: .052 }); hands(B, d.skin, .34); shoes(B, '#b0654f'); } else { const c = '#eef3ea'; legs(B, d.skin, { r: .04 }); longSkirt(B, plaid('#5a7f6c', '#3c5a58', '#e8d9a8'), .15, 12); torso(B, c, { wide: 1, low: .47, hem: 1.38 }); sleeves(B, c, { r: .05, cuff: '#9fb89a' }); hands(B, d.skin, .34); B.tube([[0, .893, -.003, .054, .052], [0, .918, -.003, .047, .048]], 'y', '#9fb89a', 'Spine2'); B.tube([[0, .88, .068, .016, .007], [0, .82, .093, .016, .007], [0, .68, .103, .016, .006]], 'y', '#9fb89a', spine, 8); shoes(B, '#7a4a34', '#5a3526'); } },
  holiday(B, d, f) { if (f) { const c = blooms('#fff0c4', '#e8788a', '#7fb08a'); bare(B, d); torso(B, c, { ...slim, fine: 10 }); B.tube([[0, .672, 0, .104, .09], [0, .664, 0, .118, .101], [0, .6, 0, .126, .108], [0, .45, 0, .165, .146], [0, .3, 0, .2, .178], [0, .31, 0, .18, .16]], 'y', c, skirt, 72, true, 10); B.tube([[0, .648, 0, .112, .098], [0, .674, 0, .111, .097]], 'y', '#e8788a', spine, 24); sleeves(B, c, { to: .13, r: .056, fine: 6 }); hands(B, d.skin, .12); shoes(B, '#e0b27a', '#a5713f'); } else { const c = blooms('#3f93a0', '#fff0c4', '#f0a050'); torso(B, c, { wide: 1.12, low: .49, hem: 1.03, fine: 12 }); sleeves(B, c, { to: .2, r: .058, fine: 8 }); hands(B, d.skin, .18); collar(B, '#3f93a0'); buttons(B, '#fff0c4'); legs(B, d.skin, { r: .047 }); legs(B, '#e6d3a8', { to: .31, r: .067 }); shoes(B, '#8a5a3c', '#5a3526'); } },
};
const EXTRAS = { pack: B => pack(B, '#e3a93d', '#b97f24'), packBlue: B => pack(B, '#4f7fa8', '#345a80'), packPink: B => pack(B, '#e59ab0', '#b9657f'), tote: B => tote(B, '#f2c14e', '#e0523f'), sling: B => sling(B, '#7a4a34', '#a5713f'), glasses: B => glasses(B, '#3b2a33'), cap: B => baseballCap(B, '#d9574a', '#a53a36'), straw: B => strawHat(B, '#ecd08c', '#d9574a'), peci: B => peci(B, '#2c2a33'),
  helmBlack: B => helmet(B, '#33363d', '#c9ccc8', '#22242a'), helmWhite: B => helmet(B, '#f0ece0', '#c8553d', '#4a4d55'), helmRed: B => helmet(B, '#c2402f', '#f4efdd', '#2a2d33'), helmBlue: B => helmet(B, '#3f6f94', '#f4efdd', '#2a2d33'), helmPink: B => helmet(B, '#e59ab0', '#fff6ee', '#6b4a58') };

/** Everyone in the library. wear + face + style + extras + posture can be combined freely; try combinations on /cast.html. posture: 'slouch' hunches forward with bent knees; left out, they stand upright. */
export const CAST = {
  'student-in-a-hoodie-7c8223': { title: 'Hoodie, male', face: 'oval', male: 1, wear: 'hoodie', style: 'messy', skin: '#f6c9a2', hair: '#7a4a35', iris: '#8a5a2c', rest: ['neutral', 'neutral', 'calm', 'focused', 'thinking'], near: ['smile'] },
  'hoodie-f': { title: 'Hoodie, female', face: 'oval', wear: 'hoodie', style: 'twin', clip: '#f0c04a', skin: '#f9d3b4', hair: '#4b4a6a', iris: '#7a5aa8', rest: ['smug', 'happy', 'neutral', 'excited', 'annoyed'], near: ['excited', 'smug'] },
  'sma-m': { posture: 'slouch', title: 'Student SMA, male', face: 'oval', male: 1, wear: 'sma', style: 'curtain', extras: ['packBlue'], skin: '#e6b085', hair: '#3f3a48', iris: '#6b4a2e', rest: ['sleepy', 'neutral', 'yawn', 'smug', 'talking'], near: ['neutral', 'surprised'] },
  'student-with-a-backpack-base': { title: 'Student SMA, female', face: 'oval', wear: 'sma', style: 'pony', extras: ['pack'], skin: '#f3c49c', hair: '#5b3f4c', iris: '#a8613a', rest: ['annoyed', 'excited', 'smug', 'neutral', 'sad', 'happy'], near: ['shy'] },
  'sma-hijab': { title: 'Student SMA, hijab', face: 'round', wear: 'sma', hijab: '#f6f3ea', extras: ['packPink'], skin: '#eab88c', hair: '#3a2a2a', iris: '#6b4630', rest: ['focused', 'calm', 'thinking', 'talking'], near: ['smile', 'shy'] },
  'smp-m': { title: 'Student SMP, male', face: 'round', male: 1, size: .92, wear: 'smp', style: 'crew', extras: ['pack'], skin: '#d99e70', hair: '#3c3540', iris: '#5b4634', rest: ['excited', 'happy', 'thinking', 'neutral'], near: ['excited', 'surprised'] },
  'smp-f': { posture: 'slouch', title: 'Student SMP, female', face: 'pear', size: .92, wear: 'smp', style: 'braid', extras: ['glasses', 'packPink'], skin: '#f6c9a2', hair: '#6a4436', iris: '#5f7f4a', rest: ['focused', 'shy', 'thinking', 'worried', 'neutral'], near: ['shy', 'surprised'] },
  'food-delivery-rider-base': { posture: 'slouch', title: 'Ojol rider, male', face: 'square', male: 1, brow: 9, wear: 'ojol', style: 'under', box: 1, skin: '#d99e70', hair: '#453d50', iris: '#6b4a2e', rest: ['worried', 'annoyed', 'focused', 'neutral', 'yawn'], near: ['worried', 'talking'] },
  'ojol-f': { title: 'Ojol rider, female', face: 'pear', wear: 'ojol', style: 'low', clip: '#f0c04a', skin: '#eab88c', hair: '#5a3a34', iris: '#8a5a2c', rest: ['focused', 'smile', 'neutral', 'talking', 'thinking'], near: ['smile', 'happy'] },
  'ojol-hijab': { title: 'Ojol rider, hijab', face: 'round', wear: 'ojol', hijab: '#4a4f5e', box: 1, skin: '#f0c198', hair: '#3a2a2a', iris: '#5b4634', rest: ['calm', 'focused', 'worried', 'neutral'], near: ['smile', 'talking'] },
  'barista-505240': { title: 'Barista, male', face: 'square', male: 1, wear: 'barista', style: 'parted', skin: '#eab88c', hair: '#4d4358', iris: '#4f7a4a', rest: ['focused', 'focused', 'neutral', 'thinking', 'talking', 'calm'], near: ['smile', 'happy', 'talking'] },
  'barista-f': { title: 'Barista, female', face: 'round', wear: 'barista', style: 'bun', clip: '#d9574a', skin: '#f6cba8', hair: '#8a5236', iris: '#8a5a2c', rest: ['focused', 'smile', 'calm', 'talking', 'thinking'], near: ['happy', 'smile', 'talking'] },
  'casual-m': { title: 'Casual, male', face: 'pear', male: 1, size: 1.04, wear: 'casual', style: 'curly', skin: '#d6a075', hair: '#4a3832', iris: '#6b4a2e', rest: ['calm', 'happy', 'neutral', 'thinking'], near: ['happy', 'smile'] },
  'cafe-customer-ca7e8e': { title: 'Casual, female', face: 'oval', wear: 'casual', style: 'bob', clip: '#f6d04d', skin: '#fbd9bd', hair: '#b0623c', iris: '#3f7f8c', rest: ['calm', 'thinking', 'neutral', 'sleepy', 'happy'], near: ['surprised', 'smug', 'smile'] },
  'man-walking-base': { title: 'Batik, male', face: 'square', male: 1, brow: 9, eye: 1.06, bare: 1, size: 1.04, wear: 'batik', style: 'spiky', skin: '#e6b085', hair: '#5a4a48', iris: '#5b4634', rest: ['neutral', 'annoyed', 'yawn', 'thinking', 'sleepy'], near: ['neutral', 'annoyed', 'surprised'] },
  'batik-f': { title: 'Batik, female', face: 'pear', size: 1.02, wear: 'batik', style: 'wavy', extras: ['sling'], skin: '#eab88c', hair: '#54362f', iris: '#7a5236', rest: ['calm', 'smile', 'neutral', 'thinking'], near: ['smile', 'talking'] },
  'office-m': { posture: 'slouch', title: 'Office, male', face: 'square', male: 1, bare: 1, size: 1.05, wear: 'office', style: 'knot', extras: ['glasses'], skin: '#f3c49c', hair: '#3f3c4a', iris: '#4f6a80', rest: ['worried', 'sleepy', 'focused', 'annoyed', 'yawn'], near: ['neutral', 'worried'] },
  'office-f': { title: 'Office, female', face: 'oval', size: 1.02, wear: 'office', style: 'long', skin: '#fbd9bd', hair: '#463a4c', iris: '#6a5a8c', rest: ['neutral', 'annoyed', 'focused', 'thinking', 'talking'], near: ['neutral', 'smile'] },
  'sport-m': { title: 'Sport, male', face: 'square', male: 1, wear: 'sport', style: 'under', extras: ['cap'], skin: '#cf9468', hair: '#3c3540', iris: '#5b4634', rest: ['excited', 'focused', 'happy', 'neutral'], near: ['happy', 'excited'] },
  'sport-f': { title: 'Sport, female', face: 'square', wear: 'sport', style: 'pony', clip: '#8fd0c8', skin: '#e3ab80', hair: '#3f3644', iris: '#4f7a6a', rest: ['focused', 'excited', 'neutral', 'smile'], near: ['happy', 'surprised'] },
  'muslim-m': { title: 'Koko and sarong, male', face: 'round', male: 1, bare: 1, size: 1.03, wear: 'muslim', style: 'under', extras: ['peci'], skin: '#d99e70', hair: '#3a343e', iris: '#5b4634', rest: ['calm', 'calm', 'neutral', 'thinking', 'smile'], near: ['smile', 'happy'] },
  'woman-with-shopping-bag-base': { title: 'Tunic and hijab, female', face: 'oval', wear: 'muslim', hijab: '#d98fa0', extras: ['tote'], skin: '#f0c198', hair: '#3a2a2a', iris: '#7a5236', rest: ['talking', 'calm', 'talking', 'worried', 'neutral'], near: ['smile', 'talking', 'surprised'] },
  'kasir-biru': { title: 'Shop assistant, blue, female', face: 'round', wear: 'polo', main: '#2f6bb8', low: '#f2c23a', trim: '#d8382c', hijab: '#2b4f8a', skin: '#eab88c', hair: '#3a2a2a', iris: '#6b4630', rest: ['smile', 'calm', 'focused', 'neutral', 'talking'], near: ['smile', 'happy', 'talking'] },
  'kopi-biru': { title: 'Coffee corner, blue, male', face: 'oval', male: 1, wear: 'polo', main: '#3a3d48', low: '#f2c23a', trim: '#2f6bb8', apron: '#2b4f8a', style: 'parted', extras: ['glasses'], skin: '#e6b085', hair: '#3f3a48', iris: '#6b4a2e', rest: ['focused', 'calm', 'smile', 'thinking'], near: ['smile', 'talking'] },
  'kasir-merah': { title: 'Shop assistant, red, male', face: 'pear', male: 1, wear: 'polo', main: '#d03a30', low: '#f2c23a', trim: '#2f6bb8', style: 'crew', skin: '#d99e70', hair: '#3c3540', iris: '#5b4634', rest: ['smile', 'neutral', 'sleepy', 'focused'], near: ['smile', 'happy', 'talking'] },
  'kopi-merah': { title: 'Coffee corner, red, female', face: 'oval', wear: 'polo', main: '#6b4636', low: '#f2c23a', trim: '#d03a30', apron: '#a8332a', style: 'bun', clip: '#f2c23a', skin: '#f3c49c', hair: '#54362f', iris: '#8a5a2c', rest: ['focused', 'smile', 'calm', 'talking'], near: ['happy', 'smile'] },
  'koki': { title: 'Noodle cook, male', face: 'square', male: 1, wear: 'polo', main: '#f4f0e2', low: '#c8553d', trim: '#f4f0e2', apron: '#c8553d', style: 'under', skin: '#cf9468', hair: '#4a3f48', iris: '#5b4634', rest: ['focused', 'happy', 'smile', 'neutral'], near: ['happy', 'talking'] },
  'laundry-f': { title: 'Laundry assistant, female', face: 'round', wear: 'polo', main: '#57a39a', low: '#f4f4ec', trim: '#f4f4ec', style: 'pony', skin: '#e6b085', hair: '#4a3832', iris: '#6b4630', rest: ['calm', 'neutral', 'sleepy', 'smile'], near: ['smile', 'talking'] },
  'fotokopi-m': { posture: 'slouch', title: 'Copy shop assistant, male', face: 'oval', male: 1, wear: 'polo', main: '#e2a03f', low: '#4a443c', trim: '#f4f4ec', style: 'messy', extras: ['glasses'], skin: '#eab88c', hair: '#3a343e', iris: '#5b4634', rest: ['neutral', 'thinking', 'yawn', 'focused'], near: ['neutral', 'smile'] },
  'dokter-gigi': { title: 'Dentist, hijab', face: 'oval', wear: 'polo', main: '#f4f8f6', low: '#8fd0c8', trim: '#f4f8f6', hijab: '#8fc8c0', extras: ['glasses'], skin: '#f3c49c', hair: '#3a2a2a', iris: '#4f7a6a', rest: ['calm', 'smile', 'focused', 'talking'], near: ['smile', 'happy', 'talking'] },
  'holiday-m': { title: 'Holiday, male', face: 'oval', male: 1, wear: 'holiday', style: 'curtain', extras: ['sling'], skin: '#eab88c', hair: '#a5683c', iris: '#3f7f8c', rest: ['happy', 'calm', 'smug', 'excited'], near: ['happy', 'smug'] },
  'holiday-f': { title: 'Holiday, female', face: 'round', wear: 'holiday', style: 'long', extras: ['straw'], skin: '#f9d3b4', hair: '#8a5438', iris: '#4f8a5c', rest: ['happy', 'excited', 'calm', 'thinking'], near: ['excited', 'happy'] },
};
/** What the mixer on /cast.html can choose from. */
export const WARDROBE = { wear: Object.keys(OUTFITS), face: Object.keys(SHAPES), style: [...Object.keys(HAIR), 'hijab'], extras: Object.keys(EXTRAS), posture: ['upright', 'slouch'] };

const cloth = sketchMaterial({ vertexColors: true, side: THREE.DoubleSide, wash: 0, hatch: .05, figure: true });
// Coloured line art: a slightly larger dark copy of the body seen from the inside.
const line = new THREE.MeshBasicMaterial({ vertexColors: true, color: '#6b4440', side: THREE.BackSide });
line.onBeforeCompile = s => { s.uniforms.uMask = MASK; s.uniforms.uAmb = LIT.ambient; s.fragmentShader = 'uniform float uMask; uniform vec3 uAmb;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight*=mix(vec3(1.),uAmb,uMask);\n#include <opaque_fragment>'); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#if !defined(USE_SKINNING) && !defined(USE_ENVMAP)\n vec3 objectNormal=normal; // still figures, such as riders in traffic\n#endif\n transformed+=normalize(objectNormal)*clamp(.0022-(modelViewMatrix*vec4(0.,1.,0.,1.)).z*.00095,.0035,.016);'); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight=mix(outgoingLight,vec3(.05,.025,.04),.45);\n#include <opaque_fragment>\n gl_FragColor.a=1.-.5*uMask;'); };

/** Under a helmet, cap or peci only flat styles fit, so others are swapped for one that does. */
const underHat = d => (d.wear === 'ojol' || d.extras?.some(e => /^(cap|peci|helm)/.test(e))) && !/under|low/.test(d.style) ? (d.male ? 'under' : 'low') : d.style;
export function person(id) {
  const d = CAST[id]; shape = SHAPES[d.face] || SHAPES.oval; const { root: hips, list } = skeleton(), B = new Body(); d.hijab ? hijab(B, d.hijab) : HAIR[underHat(d)](B, hairInk(d.hair), d); OUTFITS[d.wear](B, d, !d.male); for (const e of d.extras || []) EXTRAS[e](B, d);
  B.tube([[0, .87, -.004, .034, .034], [0, .93, 0, .031, .031], [0, .985, .005, .035, .035]], 'y', shade(d.skin, .12, '#b5533c'), ([, y]) => [['Neck', 1 - sm(.92, .97, y)], ['Head', sm(.92, .97, y)]], 10); if (!d.hijab) for (const s of [-1, 1]) B.ball([.163 * s, 1.073, -.008], [.017, .034, .024], d.skin, 'Head', .3 * s);
  const H = new Body().sheet(57, 64, (r, c) => head(c * 360 - 180, r * 180), '#ffffff', 'Head').geo(), P = H.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getZ(i) < -.02 ? .03 : .5 + P.getX(i) / .42; uv[i * 2 + 1] = .5 + ((y => y < CY ? CY + (y - CY) * .197 / shape.down : y)(P.getY(i)) - 1.1) / .42; } H.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const map = faceSheet({ ...d, bare: d.bare || d.hijab || /curtain|crew|knot|curly/.test(d.style) });
  const out = new THREE.Group().add(hips), bones = new THREE.Skeleton(list), g = B.geo(); hips.updateMatrixWorld(true); bones.calculateInverses();
  const add = (geo, mat, shadow) => { const m = new THREE.SkinnedMesh(geo, mat); m.bind(bones, new THREE.Matrix4()); m.castShadow = m.receiveShadow = shadow; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .8, 0), 1.8); /* roomy enough for every pose, so people out of view are skipped */ out.add(m); return m; };
  add(g, cloth, true); add(H, faceMaterial(map), true).name = 'face'; add(g, line, false).name = 'line'; add(H, line, false).name = 'line'; out.scale.setScalar(d.size || 1);
  return out;
}
