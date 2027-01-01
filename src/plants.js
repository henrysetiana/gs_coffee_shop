// Painted plants: leafy trees made of brush-dab leaves, grass tufts and small flowers.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sketchMaterial } from './style.js';

const rng = s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, C = h => new THREE.Color(h);
const LEAF = [['#2f6b5a', '#5a9a4c', '#a8cf58'], ['#2c6660', '#4f9257', '#94c566'], ['#3d7350', '#79a842', '#cfd95c']].map(a => a.map(C));
const tint = (g, h) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = C(h), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
/** A crown made of several round clumps, each covered in leaf-shaped dabs. */
function crown(clumps, tone, seed, n = 130, size = .42) {
  const R = rng(seed), P = [], N = [], K = [], d = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), f = new THREE.Vector3(), c = new THREE.Color(), [lo, mid, hi] = LEAF[tone], mass = new THREE.Vector3(); clumps.forEach(q => mass.add(new THREE.Vector3(q[0], q[1], q[2]))); mass.multiplyScalar(1 / clumps.length);
  const colour = (y, j) => { const v = Math.max(0, Math.min(1, y * .5 + .5 + j)); return v < .5 ? c.copy(lo).lerp(mid, v * 2) : c.copy(mid).lerp(hi, v * 2 - 1); }, out = [];
  for (const [x, y, z, r, sy = .85] of clumps) {
    const core = new THREE.IcosahedronGeometry(r * .9, 2), q = core.attributes.position, k = new Float32Array(q.count * 3); core.deleteAttribute('uv');
    for (let i = 0; i < q.count; i++) { d.fromBufferAttribute(q, i).normalize(); colour(d.y - .35, 0); k.set([c.r, c.g, c.b], i * 3); q.setXYZ(i, x + d.x * r * .9, y + d.y * r * .9 * sy, z + d.z * r * .9); core.attributes.normal.setXYZ(i, d.x, d.y, d.z); } core.setAttribute('color', new THREE.BufferAttribute(k, 3)); out.push(core);
    for (let i = 0; i < n; i++) {
      const h = 1 - 2 * (i + .5) / n, a = i * 2.39996 + R(); d.set(Math.cos(a) * Math.sqrt(1 - h * h), h, Math.sin(a) * Math.sqrt(1 - h * h)); const o = r * (.9 + R() * .2), cx = x + d.x * o, cy = y + d.y * o * sy, cz = z + d.z * o;
      f.copy(d).add(t.set(R() - .5, R() - .5, R() - .5).multiplyScalar(1.1)).normalize(); t.set(R() - .5, R() - .8, R() - .5).cross(f).normalize(); b.crossVectors(f, t); const L = size * (.7 + R() * .7), W = L * .55; colour(d.y, (R() - .5) * .5);
      const v = [[-L, 0], [-L * .1, W], [L, 0], [-L * .1, -W]].map(([u, w]) => [cx + t.x * u + b.x * w, cy + t.y * u + b.y * w, cz + t.z * u + b.z * w]); const m = [cx - mass.x, (cy - mass.y) * 1.2 + .4, cz - mass.z], ml = Math.hypot(...m) || 1;
      for (const j of [0, 1, 2, 0, 2, 3]) { P.push(...v[j]); N.push((m[0] / ml + d.x) / 2, (m[1] / ml + d.y) / 2, (m[2] / ml + d.z) / 2); K.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', K]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); return mergeGeometries([...out, g]);
}
const limb = (r0, r1, a, b) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), g = new THREE.CylinderGeometry(r1, r0, D.length(), 7).translate(0, D.length() / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize())); return tint(g.translate(...a), '#8a6248'); };
export const roundTree = () => mergeGeometries([limb(.24, .15, [0, 0, 0], [.05, 2.5, 0]), limb(.12, .06, [.04, 1.9, 0], [1, 3.1, .4]), limb(.11, .05, [.04, 2.2, 0], [-.9, 3.3, -.3]), crown([[0, 3.9, 0, 1.55], [1.15, 3.4, .5, 1.1], [-1.1, 3.5, -.4, 1.15], [.2, 4.8, -.3, 1.05], [-.3, 3.3, 1, 1]], 0, 11)]);
export const tallTree = () => mergeGeometries([limb(.25, .14, [0, 0, 0], [0, 4, 0]), limb(.1, .05, [0, 3, 0], [.8, 4.3, .2]), crown([[0, 4.6, 0, 1.35, 1], [.75, 5.4, .3, 1.05, 1], [-.65, 5.6, -.2, 1.1, 1], [.1, 6.7, 0, 1.1, 1.1], [0, 7.7, .1, .7, 1.1]], 1, 23)]);
/** Wide shade tree, used for the library's Broad Canopy Shade Tree. */
export const shadeTree = () => mergeGeometries([limb(.34, .24, [0, 0, 0], [.1, 3.2, 0]), limb(.2, .1, [.1, 3, 0], [2, 5.2, .6]), limb(.2, .1, [.1, 3.1, 0], [-1.8, 5.3, -.5]), limb(.16, .08, [.1, 3.2, 0], [.2, 5.4, -1.6]), crown([[0, 6.4, 0, 2, .75], [2, 5.8, .7, 1.5, .75], [-2, 5.9, -.5, 1.6, .75], [.3, 5.8, -1.8, 1.45, .75], [-.3, 5.7, 1.8, 1.45, .75], [.9, 7.2, -.2, 1.2, .8]], 2, 37, 150, .5)]);

const leaf = sketchMaterial({ vertexColors: true, side: THREE.DoubleSide, wash: .1, washScale: .3, hatch: .08, leaf: true, sway: .012 });
export const leafMaterial = leaf;
/** Grass tufts and flowers wherever free(x, z) allows. */
export function meadow(scene, focus, free) {
  const R = rng(5), blade = () => { const P = [], K = [], lo = C('#5d9a4a'), hi = C('#c3dc6c'); for (let i = 0; i < 7; i++) { const a = R() * 6.28, r = R() * .12, h = .14 + R() * .16, x = Math.cos(a) * r, z = Math.sin(a) * r, l = (R() - .5) * .16, w = .016; P.push(x - w, 0, z, x + w, 0, z, x + l, h, z + l * .6); K.push(lo.r, lo.g, lo.b, lo.r, lo.g, lo.b, hi.r, hi.g, hi.b); } return [P, K]; };
  const make = ([P, K]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); const N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g; };
  const flower = () => { const [P, K] = blade(), w = C('#ffffff'), y = C('#f2c14e'); for (let f = 0; f < 3; f++) { const x = (R() - .5) * .24, z = (R() - .5) * .24, h = .16 + R() * .12; for (let i = 0; i < 5; i++) { const a = i * 1.2566, b = a + .8; P.push(x, h, z, x + Math.cos(a) * .045, h + .015, z + Math.sin(a) * .045, x + Math.cos(b) * .045, h + .015, z + Math.sin(b) * .045); K.push(y.r, y.g, y.b, w.r, w.g, w.b, w.r, w.g, w.b); } } return [P, K]; };
  const mat = sketchMaterial({ vertexColors: true, side: THREE.DoubleSide, wash: 0, hatch: 0, leaf: true, sway: .12, depthWrite: false }), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (const [g, n, lo] of [[make(blade()), 7000, .8], [make(blade()), 7000, .9], [make(flower()), 500, 1]]) { const I = new THREE.InstancedMesh(g, mat, n); let k = 0; for (let i = 0; i < n * 2 && k < n; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * (focus.r - 1), x = focus.x + Math.cos(a) * r, z = focus.z + Math.sin(a) * r; if (!free(x, z)) continue; const c = lo * (.8 + R() * .9); I.setMatrixAt(k++, m.compose(p.set(x, 0, z), q.setFromAxisAngle(up, R() * 6.28), s.set(c, c, c))); } I.count = k; I.renderOrder = 5; I.receiveShadow = true; I.frustumCulled = false; scene.add(I); }
}
