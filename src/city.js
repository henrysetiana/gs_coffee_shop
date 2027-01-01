// Turns map.json into meshes. Geometry is merged per 400 m cell so off-screen parts are culled.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sketchMaterial } from './style.js';

const CELL = 400, key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const rand = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
export const pts = flat => { const o = []; for (let i = 0; i < flat.length; i += 2) o.push([flat[i] / 10, flat[i + 1] / 10]); return o; };
const pick = (a, r) => a[Math.floor(r * a.length) % a.length];

const WALL = [
  ['#f2e3c4', '#efd3ae', '#e9e2d0', '#d9dcc4', '#f0c9a4', '#cfd9d3', '#f5edda', '#e3c7b4'],
  ['#efe4cc', '#e6cfae', '#d8c3a5', '#f3ead9', '#c9cfc4', '#e2b792', '#b9a68c'],
  ['#efe2cb', '#e5cdb0', '#dcd6c6', '#e9d8c0'], ['#c9d3d0', '#d8d2c2', '#b8c6c8', '#e0d8c6'], ['#efdcbb', '#e8cfae'],
  ['#c4cbc6', '#b7c2c8', '#d5cdb9'], ['#f0dfb8', '#e8cfa6', '#dfe0cc'], ['#b9c0bf'], ['#d9574a', '#e8e2d2'], ['#eef0df', '#d8e6d4'],
  ['#f1e2bd', '#e9c68c', '#dd9560', '#f4ecd6', '#e6b478', '#efd9ae']].map(a => a.map(lin));
const TILE = ['#b3674c', '#a65b43', '#c07d5c', '#935546', '#80655a', '#726661', '#bb7b54', '#9d6a55'].map(lin);
const FLAT = ['#c9bfa9', '#b9b3a4', '#d2c8b2', '#a9a89e'].map(lin);
const AWN = ['#c8553d', '#e2a03f', '#2f6b6b', '#5b7a3d', '#efe6d0', '#7a3b2e'].map(lin);

class Buf {
  P = []; N = []; C = []; U = []; W = [];
  v(x, y, z, n, c, u, v, w) { this.P.push(x, y, z); this.N.push(...n); this.C.push(...c); this.U.push(u, v); this.W.push(...w); }
  tri(a, b, c, col, w, uv) {
    const n = new THREE.Vector3().subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a)).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...c), new THREE.Vector3(...a))).normalize();
    if (n.y < 0) { [b, c] = [c, b]; if (uv) uv = [uv[0], uv[2], uv[1]]; n.negate(); }
    [a, b, c].forEach((p, i) => this.v(...p, [n.x, n.y, n.z], col, uv ? uv[i][0] : p[0], uv ? uv[i][1] : p[2], w));
  }
  quad(a, b, c, d, col, w, uv) { this.tri(a, b, c, col, w, uv && [uv[0], uv[1], uv[2]]); this.tri(a, c, d, col, w, uv && [uv[0], uv[2], uv[3]]); }
  geo() {
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', F(this.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.N.map(x => x * 127)), 3, true));
    g.setAttribute('color', F(this.C, 3)); g.setAttribute('aUv', F(this.U, 2)); g.setAttribute('aWall', F(this.W, 4)); return g;
  }
}

// Generic trade names only, so no real shop or brand is copied.
const SIGNS = ['KOPI & ROTI', 'APOTEK', 'BAKMI', 'SALON', 'COFFEE', 'LAUNDRY', 'KLINIK GIGI', 'TOKO BUKU', 'KEDAI KOPI', 'OPTIK', 'BAKERY', 'NOTARIS', 'NASI UDUK', 'PET SHOP', 'ES KRIM', 'STUDIO FOTO'];
const SIGN_COL = [['#6b3f2a', '#f7ead0'], ['#2f6b6b', '#f7ead0'], ['#c8553d', '#fff3d8'], ['#f3e6c8', '#3b332b'], ['#3b332b', '#f0c05a'], ['#e2a03f', '#3b2a1c'], ['#4e6b3a', '#f7ead0'], ['#f3e6c8', '#a53f2b']];

/** One shophouse of an arcaded Mediterranean row: open arch and walkway below, arched windows and mouldings above. */
function arcadeUnit(B, b, i, p, wall, props) {
  const f = b.f, a = p[f], c = p[(f + 1) % 4], L = Math.hypot(c[0] - a[0], c[1] - a[1]), t = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], nr = [t[1], -t[0]];
  const H = b.h, g = H / b.l, trim = lin('#f8f0dc'), flat = [0, 0, 1, 19], at = (u, y, o) => [a[0] + t[0] * u + nr[0] * o, y, a[1] + t[1] * u + nr[1] * o];
  const face = (u0, u1, y0, y1, o, col, w) => B.quad(at(u0, y0, o), at(u1, y0, o), at(u1, y1, o), at(u0, y1, o), col, w, [[u0, y0], [u1, y0], [u1, y1], [u0, y1]]);
  const bar = (u0, u1, y0, y1, o, col) => { // moulding standing proud of the wall
    face(u0, u1, y0, y1, o, col, flat);
    for (const y of [y0, y1]) B.quad(at(u0, y, 0), at(u1, y, 0), at(u1, y, o), at(u0, y, o), col, flat);
    for (const u of [u0, u1]) B.quad(at(u, y0, 0), at(u, y1, 0), at(u, y1, o), at(u, y0, o), col, flat);
  };
  for (let k = 0; k < 4; k++) if (k !== f) { // back and party walls
    const q = p[k], r = p[(k + 1) % 4], l = Math.hypot(r[0] - q[0], r[1] - q[1]);
    B.quad([q[0], 0, q[1]], [r[0], 0, r[1]], [r[0], H, r[1]], [q[0], H, q[1]], wall, [l, H, b.l, 10], [[0, 0], [l, 0], [l, H], [0, H]]);
  }
  face(0, L, g, H, 0, wall, [L, H, b.l, 10.5]);
  // Ground floor: wall with an arched opening, and the shop window set back behind the walkway.
  const deep = -1.7, rx = L / 2 - .42, spring = 2.05, ry = 1.4, N = 14, arc = (k, e = 0) => { const q = Math.PI * k / N; return [L / 2 - Math.cos(q) * (rx + e), spring + Math.sin(q) * (ry + e)]; };
  face(0, L / 2 - rx, 0, spring, 0, wall, flat); face(L / 2 + rx, L, 0, spring, 0, wall, flat);
  const Q = (u, y, o) => at(u, y, o), top = k => k === 0 ? 0 : k === N ? L : arc(k)[0];
  for (let k = 0; k < N; k++) {
    const m = arc(k), n = arc(k + 1), M = arc(k, .3), E = arc(k + 1, .3);
    B.quad(Q(...m, 0), Q(...n, 0), Q(top(k + 1), g, 0), Q(top(k), g, 0), wall, flat);
    B.quad(Q(...m, .14), Q(...n, .14), Q(...E, .14), Q(...M, .14), trim, flat); B.quad(Q(...M, 0), Q(...E, 0), Q(...E, .14), Q(...M, .14), trim, flat);
    B.quad(Q(...m, .14), Q(...n, .14), Q(...n, deep), Q(...m, deep), trim, flat);
  }
  B.tri(Q(0, spring, 0), Q(...arc(0), 0), Q(0, g, 0), wall, flat); B.tri(Q(L, spring, 0), Q(...arc(N), 0), Q(L, g, 0), wall, flat);
  for (const u of [L / 2 - rx, L / 2 + rx]) B.quad(at(u, 0, 0), at(u, spring, 0), at(u, spring, deep), at(u, 0, deep), wall, flat);
  face(L / 2 - rx, L / 2 + rx, 0, g, deep, wall, [L, g, 1, 11.5]);
  bar(0, .46, spring - .16, spring + .1, .22, trim); bar(L - .46, L, spring - .16, spring + .1, .22, trim);
  bar(0, .46, 0, .45, .16, trim); bar(L - .46, L, 0, .45, .16, trim);
  bar(0, L, g - .14, g + .12, .36, trim); bar(0, L, 2 * g - .1, 2 * g + .06, .22, trim); bar(0, L, H - .38, H, .5, trim);
  bar(0, .22, g + .12, H - .38, .16, trim); bar(L - .22, L, g + .12, H - .38, .16, trim);
  // Clay-tile roof, ridge along the row.
  const bk = p[(f + 2) % 4], bl = p[(f + 3) % 4], mid = (q, r) => [(q[0] + r[0]) / 2, H + 2.5, (q[1] + r[1]) / 2], R1 = mid(c, bk), R0 = mid(a, bl), sl = Math.hypot(7.5, 2.5), tile = TILE[0], T = [0, 0, 1, 20];
  B.quad(at(0, H - .05, .6), at(L, H - .05, .6), R1, R0, tile, T, [[0, 0], [L, 0], [L, sl], [0, sl]]);
  B.quad([bk[0], H, bk[1]], [bl[0], H, bl[1]], R0, R1, tile, T, [[0, 0], [L, 0], [L, sl], [0, sl]]);
  B.tri(at(0, H, 0), [bl[0], H, bl[1]], [R0[0], R0[1] - .15, R0[2]], wall, flat); B.tri(at(L, H, 0), [bk[0], H, bk[1]], [R1[0], R1[1] - .15, R1[2]], wall, flat);
  const r = rand(i + .21), r2 = rand(i + .73);
  if (r < .82) { bar(.4, L - .4, g + .22, g + 1.02, .3, lin(SIGN_COL[Math.floor(r2 * 97) % SIGN_COL.length][0])); props.sign.push([at(.46, g + .27, .32), at(L - .46, g + .27, .32), at(L - .46, g + .97, .32), at(.46, g + .97, .32), nr, Math.floor(rand(i + .37) * SIGNS.length), Math.floor(r2 * 97) % SIGN_COL.length]); }
  if (r2 > .45) { const u = L * .8; bar(u - .4, u + .4, 2 * g + .12, 2 * g + .68, .42, lin('#e4e2d8')); } // air-conditioning unit
}

/** Painted shop signs: every name in every colour pair, on one canvas. */
function signMesh(list) {
  const cw = 256, ch = 50, cv = document.createElement('canvas'); cv.width = cw * SIGN_COL.length; cv.height = ch * SIGNS.length; const x = cv.getContext('2d');
  x.textAlign = 'center'; x.textBaseline = 'middle';
  SIGN_COL.forEach(([bg, fg], j) => SIGNS.forEach((n, k) => { x.fillStyle = bg; x.fillRect(j * cw, k * ch, cw, ch); x.fillStyle = fg; x.font = `bold ${n.length > 9 ? 27 : 33}px "Segoe Print", "Comic Sans MS", cursive`; x.fillText(n, (j + .5) * cw, (k + .54) * ch, cw - 22); }));
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const P = [], N = [], U = [];
  for (const [a, b, c, d, n, k, j] of list) { // seen from the street, the wall runs right to left
    const u0 = (j + .01) / SIGN_COL.length, u1 = (j + .99) / SIGN_COL.length, v0 = 1 - (k + .98) / SIGNS.length, v1 = 1 - (k + .02) / SIGNS.length;
    for (const [q, u, v] of [[b, u0, v0], [a, u1, v0], [d, u1, v1], [b, u0, v0], [d, u1, v1], [c, u0, v1]]) { P.push(...q); N.push(n[0], 0, n[1]); U.push(u, v); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  const m = new THREE.Mesh(g, sketchMaterial({ map, side: THREE.DoubleSide, hatch: .1 })); m.receiveShadow = true; return m;
}

/** Minimum-area bounding rectangle: centre, half sizes, long axis. */
function obb(p) {
  let best = null;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .5) return;
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9;
    for (const q of p) { const s = q[0] * u[0] + q[1] * u[1], t = -q[0] * u[1] + q[1] * u[0]; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    const A = (s1 - s0) * (t1 - t0); if (best && A >= best.A) return;
    const s = (s0 + s1) / 2, t = (t0 + t1) / 2; best = { A, c: [s * u[0] - t * u[1], s * u[1] + t * u[0]], l: (s1 - s0) / 2, w: (t1 - t0) / 2, u };
  });
  if (best && best.w > best.l) best = { ...best, l: best.w, w: best.l, u: [-best.u[1], best.u[0]] };
  return best;
}

function addBuilding(B, b, i, props) {
  const p = pts(b.p), n = p.length, r = rand(i), r2 = rand(i + .5), s = b.s, H = b.h, wall = pick(WALL[s], r);
  const A = Math.abs(THREE.ShapeUtils.area(p.map(q => new THREE.Vector2(...q)))), box = obb(p);
  if (!box) return;
  const at = (a, c, y) => [box.c[0] + box.u[0] * a - box.u[1] * c, y, box.c[1] + box.u[1] * a + box.u[0] * c];
  const hip = (s === 0 || s === 6 && H < 14 || s === 9) && A / box.A > .72 && box.w < 14, para = hip ? 0 : s === 5 ? .4 : s === 8 ? 0 : .9;
  if (s === 10) return arcadeUnit(B, b, i, p, wall, props);
  const y0 = s === 8 ? Math.max(3.5, H - .6) : 0;
  for (let k = 0; k < n; k++) {
    const a = p[k], c = p[(k + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]), nr = [(c[1] - a[1]) / L, 0, -(c[0] - a[0]) / L];
    const w = [L, H, b.l, (s === 8 ? 19 : s) + (k === b.f ? .5 : 0)], T = H + para;
    const V = (q, u, y) => B.v(q[0], y, q[1], nr, wall, u, y, w);
    V(c, L, y0); V(a, 0, y0); V(a, 0, T); V(c, L, y0); V(a, 0, T); V(c, L, T);
    if (s === 1 && k === b.f && L > 3 && r2 < .75) { // awning over the shopfront
      const o = 1.5, y = H / b.l * .92, m = .25 / L, e = [a[0] + (c[0] - a[0]) * m, a[1] + (c[1] - a[1]) * m], g = [c[0] - (c[0] - a[0]) * m, c[1] - (c[1] - a[1]) * m];
      B.quad([e[0], y, e[1]], [g[0], y, g[1]], [g[0] + nr[0] * o, y - .65, g[1] + nr[2] * o], [e[0] + nr[0] * o, y - .65, e[1] + nr[2] * o], pick(AWN, r2 * 7.3), [0, 0, 1, 19]);
    }
  }
  if (hip) {
    const col = s === 9 ? lin('#7fa38a') : pick(TILE, r2 * 3.7), o = .6, l = box.l + o, w = box.w + o, rh = Math.min(3.4, w * .62), rl = Math.max(0, l - w), y = H - .12, sl = Math.hypot(w, rh), t = [0, 0, 1, 20];
    const a = at(-l, -w, y), c = at(l, -w, y), d = at(l, w, y), e = at(-l, w, y), f = at(-rl, 0, y + rh), g = at(rl, 0, y + rh);
    B.quad(a, c, g, f, col, t, [[-l, 0], [l, 0], [rl, sl], [-rl, sl]]); B.quad(d, e, f, g, col, t, [[l, 0], [-l, 0], [-rl, sl], [rl, sl]]);
    B.tri(c, d, g, col, t, [[-w, 0], [w, 0], [0, sl]]); B.tri(e, a, f, col, t, [[w, 0], [-w, 0], [0, sl]]);
  } else {
    const v2 = p.map(q => new THREE.Vector2(...q)), col = s === 8 ? wall : pick(FLAT, r2);
    for (const [a, c, d] of THREE.ShapeUtils.triangulateShape(v2, [])) B.tri([p[a][0], H, p[a][1]], [p[c][0], H, p[c][1]], [p[d][0], H, p[d][1]], col, [0, 0, 1, 19]);
    if ((s === 2 || s === 3) && H > 24 || s === 4) { // lift house on big roofs
      const l = Math.min(box.l * .3, 9), w = Math.min(box.w * .35, 5), y = H + 3.6, q = [at(-l, -w, 0), at(l, -w, 0), at(l, w, 0), at(-l, w, 0)];
      if (A / box.A > .5) { q.forEach((a, k) => { const c = q[(k + 1) % 4], nx = c[2] - a[2], nz = a[0] - c[0], L = Math.hypot(nx, nz), nr = [nx / L, 0, nz / L], V = (z, yy) => B.v(z[0], yy, z[2], nr, wall, 0, yy, [0, 0, 1, 19]); V(c, H); V(a, H); V(a, y); V(c, H); V(a, y); V(c, y); }); B.quad([q[0][0], y, q[0][2]], [q[1][0], y, q[1][2]], [q[2][0], y, q[2][2]], [q[3][0], y, q[3][2]], pick(FLAT, r), [0, 0, 1, 19]); }
    }
  }
  if (s === 8) for (const [a, c] of [[-.8, -.7], [.8, -.7], [.8, .7], [-.8, .7]]) props.post.push([...at(box.l * a, box.w * c, 0), .16, y0]);
  if (s === 9) props.dome.push([...at(0, 0, H + (hip ? 1.2 : .3)), Math.max(1.6, Math.min(box.w * .42, 7))]);
  if ((s === 0 && r > .78 && box.w > 3 || s === 1 && r > .5) && !hip) props.tank.push([...at(box.l * .3, box.w * .2, H), 1]);
  else if (s === 0 && r > .9 && box.w > 4) props.tank.push([...at(box.l + .9, 0, H - 1.8), 0]);
}

function flatMesh(P, color, order, opts = {}) {
  for (let i = 0; i < P.length; i += 9) // make every triangle face up, otherwise it is lit from below
    if ((P[i + 5] - P[i + 2]) * (P[i + 6] - P[i]) - (P[i + 3] - P[i]) * (P[i + 8] - P[i + 2]) < 0) { [P[i + 3], P[i + 6]] = [P[i + 6], P[i + 3]]; [P[i + 5], P[i + 8]] = [P[i + 8], P[i + 5]]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const N = new Int8Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 127; g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true));
  const m = new THREE.Mesh(g, sketchMaterial({ color, depthTest: false, depthWrite: false, hatch: .1, ...opts })); m.renderOrder = order; m.receiveShadow = true; return m;
}
function ribbon(P, p, w) {
  const h = w / 2, T = (...a) => { for (const [x, z] of a) P.push(x, 0, z); };
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .05) continue;
    const nx = -(b[1] - a[1]) / L * h, nz = (b[0] - a[0]) / L * h, q = [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]];
    T(q[0], q[1], q[2]); T(q[0], q[2], q[3]);
  }
  for (const c of p) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, b = a + Math.PI / 4; T(c, [c[0] + Math.cos(a) * h, c[1] + Math.sin(a) * h], [c[0] + Math.cos(b) * h, c[1] + Math.sin(b) * h]); }
}

/** Ground is painted in layers (no depth test), so overlapping roads can never flicker. */
function buildGround(map, scene) {
  // Blank paper all around, with the city drawn on a disc in the middle.
  const F = 9000, disc = r => { const P = []; for (let i = 0; i < 128; i++) { const a = i / 64 * Math.PI, b = (i + 1) / 64 * Math.PI; P.push(0, 0, 0, Math.cos(a) * r, 0, Math.sin(a) * r, Math.cos(b) * r, 0, Math.sin(b) * r); } return P; };
  scene.add(flatMesh([-F, 0, -F, -F, 0, F, F, 0, F, -F, 0, -F, F, 0, F, F, 0, -F], '#e6dabd', -102, { depthTest: true, depthWrite: true, wash: .12, washScale: .01 }));
  scene.add(flatMesh(disc(map.radius + 9), '#3b332b', -101), flatMesh(disc(map.radius + 5), '#bcbf8e', -100, { wash: .3, washScale: .025 }));
  const COL = { paved: '#d6cbb2', dirt: '#cfb184', farm: '#bfc17a', grass: '#a9bf73', park: '#94b765', golf: '#8fb562', wood: '#7ba058', fairway: '#a8c96f', green: '#bcd884', sand: '#eedfb0', pitch: '#7fb07a', play: '#e0b27c', water: '#6fb0b5', pool: '#77cfd6' };
  const by = {}; const line = {};
  map.areas.forEach(a => {
    const p = pts(a.p), P = by[a.k] ||= []; for (const t of THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(...q)), [])) for (const i of t) P.push(p[i][0], 0, p[i][1]);
    if (/water|pool|pitch|sand|green|park/.test(a.k)) ribbon(line[a.k] ||= [], [...p, p[0]], a.k === 'water' ? 1.1 : .35);
  });
  Object.keys(COL).forEach((k, i) => { if (by[k]) scene.add(flatMesh(by[k], COL[k], -90 + i, { wash: /water/.test(k) ? .22 : .28, washScale: .045 })); if (line[k]) scene.add(flatMesh(line[k], k === 'water' ? '#3d6266' : '#5b5140', -90 + i + .5)); });
  const S = [[], []]; map.streams.forEach(s => { const p = pts(s.p); ribbon(S[0], p, s.w + 1.2); ribbon(S[1], p, s.w); });
  scene.add(flatMesh(S[0], '#3d6266', -75), flatMesh(S[1], COL.water, -74, { wash: .22, washScale: .045 }));

  const L = { ink: [], curb: [], curbInk: [], minor: [], major: [], foot: [], dash: [], edge: [] };
  for (const r of map.roads) {
    const p = pts(r.p);
    if (r.k === 2) { ribbon(L.foot, p, r.w); continue; }
    if (r.k === 0) { ribbon(L.curbInk, p, r.w + 5.3); ribbon(L.curb, p, r.w + 4.8); }
    ribbon(L.ink, p, r.w + .55); ribbon(r.k ? L.minor : L.major, p, r.w);
    if (r.k === 0 && r.w > 5.4) for (let i = 1, off = 0; i < p.length; i++) { // lane dashes
      const a = p[i - 1], b = p[i], D = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / D, uz = (b[1] - a[1]) / D, lanes = Math.max(2, Math.round(r.w / 3.3));
      for (let s = off; s + 3 < D; s += 8) for (let q = 1; q < lanes; q++) { const o = (q / lanes - .5) * r.w, A = [a[0] + ux * s - uz * o, a[1] + uz * s + ux * o], h = .09; const e = [A[0] + ux * 3, A[1] + uz * 3], nx = -uz * h, nz = ux * h; L.dash.push(A[0] + nx, 0, A[1] + nz, e[0] + nx, 0, e[1] + nz, e[0] - nx, 0, e[1] - nz, A[0] + nx, 0, A[1] + nz, e[0] - nx, 0, e[1] - nz, A[0] - nx, 0, A[1] - nz); }
    }
  }
  [['foot', '#dccaa4'], ['curbInk', '#6d604c'], ['curb', '#d9cbb0'], ['ink', '#3b332b'], ['minor', '#a29a8c'], ['major', '#87827a'], ['dash', '#f6ecd2']].forEach(([k, c], i) => scene.add(flatMesh(L[k], c, -60 + i, { wash: .2, washScale: .16 })));
}

function instanced(scene, geo, mat, items, place, shadow = true) {
  const cells = {}; items.forEach(t => (cells[key(t[0], t[2])] ||= []).push(t));
  const m = new THREE.Matrix4(), out = [];
  for (const l of Object.values(cells)) { const I = new THREE.InstancedMesh(geo, mat, l.length); l.forEach((t, i) => { place(t, m, i, I); I.setMatrixAt(i, m); }); I.castShadow = shadow; I.receiveShadow = true; I.computeBoundingSphere(); scene.add(I); out.push(I); }
  return out;
}
const paint = (g, h) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = lin(h), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const parts = (...l) => mergeGeometries(l.map(([g, h]) => paint(g, h)));
function blob(r, sy, x, y, z, k) { const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 1 + .16 * Math.sin(p.getX(i) * 3.1 + k) * Math.cos(p.getZ(i) * 2.7 + p.getY(i) * 2 + k); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * sy, p.getZ(i) * f); } const N = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); N.setXYZ(i, v.x, v.y, v.z); } return g.translate(x, y, z); }

function buildTrees(map, scene) {
  const trunk = (r, h, x = 0) => new THREE.CylinderGeometry(r * .7, r, h, 5).translate(x, h / 2, 0);
  const round = parts([trunk(.22, 2.6), '#7b5a3e'], [blob(1.9, .85, 0, 3.8, 0, 0), '#6f9a48'], [blob(1.25, .85, 1.1, 3.3, .5, 2), '#5f8a42'], [blob(1.15, .8, -.8, 4.7, -.4, 4), '#86ad55']);
  const tall = parts([trunk(.25, 4), '#7b5a3e'], [blob(1.7, 1.35, 0, 5.6, 0, 1), '#5d8846'], [blob(1.1, 1.1, .5, 7.5, .2, 3), '#74a04f']);
  const leaves = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, g = new THREE.BufferGeometry(), q = (r, y, s) => [Math.cos(a) * r - Math.sin(a) * s, y, Math.sin(a) * r + Math.cos(a) * s]; g.setAttribute('position', new THREE.Float32BufferAttribute([...q(0, 7, 0), ...q(1.3, 7.7, .42), ...q(1.3, 7.7, -.42), ...q(1.3, 7.7, .42), ...q(3, 6.5, 0), ...q(1.3, 7.7, -.42)], 3)); g.computeVertexNormals(); leaves.push([g, i % 2 ? '#7fa848' : '#66923f']); }
  const palm = parts([trunk(.2, 7), '#a08563'], ...leaves);
  const mat = sketchMaterial({ vertexColors: true, side: THREE.DoubleSide, wash: .3, washScale: .3 }), T = [[], [], []];
  for (let i = 0; i < map.trees.length; i += 4) T[map.trees[i + 2]].push([map.trees[i] / 10, 0, map.trees[i + 1] / 10, map.trees[i + 3] / 100]);
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  return [round, palm, tall].flatMap((g, k) => instanced(scene, g, mat, T[k], (t, m, i, I) => { m.compose(new THREE.Vector3(t[0], 0, t[2]), q.setFromAxisAngle(up, rand(t[0]) * 6.28), new THREE.Vector3(t[3], t[3] * (.85 + rand(t[2]) * .35), t[3])); const v = .86 + rand(t[0] + 3) * .28; I.setColorAt(i, c.setRGB(v * (.95 + rand(t[2] + 1) * .2), v, v * .95)); }));
}

export function buildCity(map, scene) {
  buildGround(map, scene);
  const cells = {}, props = { post: [], dome: [], tank: [], sign: [] };
  map.buildings.forEach((b, i) => addBuilding(cells[key(b.p[0] / 10, b.p[1] / 10)] ||= new Buf(), b, i, props));
  const mat = sketchMaterial({ facade: true, vertexColors: true, side: THREE.DoubleSide }); mat.shadowSide = THREE.DoubleSide;
  for (const k in cells) { const m = new THREE.Mesh(cells[k].geo(), mat); m.castShadow = m.receiveShadow = true; scene.add(m); }
  const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = new THREE.Quaternion(), vc = sketchMaterial({ vertexColors: true });
  instanced(scene, parts([new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, .5, 0), '#e8e2d2']), vc, props.post, (t, m) => m.compose(V(t[0], 0, t[2]), Q, V(t[3], t[4], t[3])));
  instanced(scene, parts([new THREE.SphereGeometry(1, 14, 8, 0, 6.283, 0, 1.75), '#4f9a86'], [new THREE.ConeGeometry(.07, .6, 5).translate(0, 1.25, 0), '#e2b23f']), vc, props.dome, (t, m) => m.compose(V(t[0], t[1], t[2]), Q, V(t[3], t[3], t[3])));
  instanced(scene, parts([new THREE.CylinderGeometry(.55, .55, 1.2, 9).translate(0, 1.5, 0), '#e58a34'], [new THREE.ConeGeometry(.56, .25, 9).translate(0, 2.2, 0), '#c96f24'], [new THREE.BoxGeometry(.8, .9, .8).translate(0, .45, 0), '#6d604c']), vc, props.tank, (t, m) => m.compose(V(t[0], t[1], t[2]), Q, V(1, 1, 1)));
  scene.add(signMesh(props.sign));
  const trees = buildTrees(map, scene);
  /** Hide the map's trees wherever covered(x, z) is true, for example under a car park. */
  return { clearTrees(covered) { for (const I of trees) { const a = I.instanceMatrix.array, o = I.userData.all ||= a.slice(); for (let i = 0; i < a.length; i += 16) { const k = covered(o[i + 12], o[i + 14]) ? 0 : 1; for (let j = 0; j < 12; j++) a[i + j] = o[i + j] * k; } I.instanceMatrix.needsUpdate = true; } } };
}
