// What drives on the road: cars and motorcycles from the library, repainted, with turning wheels, lamps, brake lights and indicators.
// Riders are people from the cast, posed once on their seat and then drawn as still figures, which costs very little.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bake, buildPart, fit, instance, library, palette, repaint } from './assets.js';
import { CAST } from './chibi.js';
import { sketchMaterial } from './style.js';

// Lamps: [half the distance between a pair (0 = one in the middle), height, z] for the front and the back, `s` = width, in metres. They sit on the bodywork, measured.
const CARS = {
  'compact-hatchback-386417': { W: 1.55, v: [9, 11.5], s: .15, head: [.53, .535, 1.49], tail: [.53, .59, -1.52], paints: ['#eeeae0', '#a8392c', '#c9ccc8', '#3c4450', '#3f6f94', '#d8a23a'] },
  'family-crossover-suv-42027f': { W: 1.72, v: [9, 11.5], s: .22, head: [.59, .765, 1.755], tail: [.62, .78, -1.755], paints: ['#f0ede4', '#4a4f57', '#8f9aa0', '#6e2f33', '#2f4f5e'] },
  'kei-van-211ed5': { W: 1.36, v: [7.5, 9.5], s: .15, head: [.5, .62, 1.24], tail: [.48, .5, -1.225], paints: ['#f5f6f7', '#7fb4c6', '#8fae6a', '#c4c9cc'] },
  'pickup-truck-a34bf2': { W: 1.5, v: [8, 10], s: .12, head: [.58, .6, 1.77], tail: [.45, .62, -1.765], paints: ['#eeeae2', '#3a3f47', '#7c4a3a', '#69abb1'] },
};
const BIKES = {
  'delivery-moped-1aa2ce': { W: .55, v: [8.5, 12], s: .1, head: [0, .735, .345], tail: [0, .49, -.72], paints: ['#b8412f', '#3f6f94', '#3a3a3c', '#e8e4da', '#d98aa0'] },
  'touring-motorcycle-3b1ad3': { W: .7, v: [9.5, 12.5], s: .1, head: [0, .74, .52], tail: [0, .41, -.91], paints: [null] },
};
const RIDERS = {
  'rider-office': { face: 'square', male: 1, wear: 'office', style: 'under', extras: ['helmBlack'], skin: '#e6b085', hair: '#3f3a48' }, 'rider-sma': { face: 'oval', male: 1, wear: 'sma', style: 'under', extras: ['pack', 'helmRed'], skin: '#d99e70', hair: '#3a2a2a' },
  'rider-hoodie': { face: 'pear', wear: 'hoodie', style: 'low', main: '#e59a9a', extras: ['helmPink'], skin: '#f6c9a2', hair: '#5b3f4c' }, 'rider-muslim': { face: 'round', wear: 'muslim', hijab: '#6f8fa8', main: '#e6e0f0', extras: ['helmWhite'], skin: '#f0c198', hair: '#3a2a2a' },
  'rider-casual': { face: 'square', male: 1, wear: 'casual', style: 'under', extras: ['helmBlue'], skin: '#cf9468', hair: '#4a3832' }, 'rider-batik': { face: 'oval', male: 1, wear: 'batik', style: 'under', extras: ['glasses', 'helmBlack'], skin: '#eab88c', hair: '#3a343e' },
};
for (const [id, d] of Object.entries(RIDERS)) CAST[id] = { title: 'Rider', hidden: true, iris: '#6b4630', rest: ['focused'], near: ['neutral'], ...d };
const OJOL = ['food-delivery-rider-base', 'ojol-f', 'ojol-hijab'], OTHERS = Object.keys(RIDERS);

const lampPaint = sketchMaterial({ vertexColors: true, wash: 0, hatch: 0, glow: [['#fff0b8', 'x'], ['#d9574a', 'x']] }), red = new THREE.MeshBasicMaterial({ color: '#ff5138' }), amber = new THREE.MeshBasicMaterial({ color: '#ffb02e' });
const block = (w, h, d, x, y, z, c) => { const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z); if (c) { const q = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([q.r, q.g, q.b], i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); } return g; };
const pair = ([x, y, z], w, h, out, c) => (x ? [-x, x] : [0]).map(X => block(w, h, .03, X, y, z + out, c));

/** Meshes of a model in a few still pieces: the body, and one for each axle (around its own middle). */
function pieces(root) {
  root.updateMatrixWorld(true); const body = new Map(), axles = []; const add = (m, mat, g) => m.has(mat) ? m.get(mat).push(g) : m.set(mat, [g]);
  const visit = (o, axle) => {
    if (!axle && /^wheel/i.test(o.name)) { const p = o.getWorldPosition(new THREE.Vector3()); axle = axles.find(a => Math.abs(a.z - p.z) < .15); if (!axle) axles.push(axle = { y: p.y, z: p.z, parts: new Map() }); }
    if (o.isMesh) add(axle ? axle.parts : body, o.material, bake(o, axle ? new THREE.Matrix4().makeTranslation(0, -axle.y, -axle.z).multiply(o.matrixWorld) : o.matrixWorld)); for (const c of o.children) visit(c, axle);
  }; visit(root, null);
  const join = m => [...m].map(([mat, l]) => [mergeGeometries(l), mat]); return { body: join(body), axles: axles.map(a => ({ y: a.y, z: a.z, r: a.y, parts: join(a.parts) })) };
}
/** Someone sitting on a motorcycle, as still geometry. */
async function seated(id, [x, y, z], ride) {
  const { obj, moods } = await instance(id), mixer = new THREE.AnimationMixer(obj); mixer.clipAction(ride).play(); mixer.update(0); moods[0]?.m.feel('focused', 9, 9); moods[0]?.m.update(.01); obj.updateMatrixWorld(true);
  const hip = obj.getObjectByName('Hips').getWorldPosition(new THREE.Vector3()), out = [], a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), move = new THREE.Vector3(x - hip.x, y + .06 - hip.y, z - hip.z);
  obj.traverse(o => { if (!o.isSkinnedMesh) return; o.skeleton.update(); const g = o.geometry.clone(), P = g.attributes.position, N = g.attributes.normal, p2 = new Float32Array(P.count * 3), n2 = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { a.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); b.copy(a).addScaledVector(n, .01); o.applyBoneTransform(i, a).applyMatrix4(o.matrixWorld); o.applyBoneTransform(i, b).applyMatrix4(o.matrixWorld); n.copy(b).sub(a).normalize(); a.add(move); p2.set([a.x, a.y, a.z], i * 3); n2.set([n.x, n.y, n.z], i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(p2, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n2, 3)); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); g.computeBoundingSphere(); out.push([g, o.material, o.castShadow]); });
  return out;
}

export async function createFleet() {
  for (const id of OTHERS) library.set(id, { id, title: 'Rider', cat: 'Hidden', size: [.8, 1.4, .4], rig: true });
  const clip = await fetch('/assets/clips/ride.json').then(r => r.json()), ride = new THREE.AnimationClip('ride', -1, Object.entries(clip.tracks).filter(([, v]) => v.length).map(([b, v]) => new THREE.QuaternionKeyframeTrack(b + '.quaternion', clip.times, v)));
  const made = new Map(), once = (k, f) => { if (!made.has(k)) made.set(k, f()); return made.get(k); };
  const model = (ref, paint, hide) => once([ref, paint, hide].join(), async () => { const colors = {}; if (paint) { const groups = await palette(ref), main = ref.startsWith('delivery') ? groups.find(g => g.includes('#3f8a5e')) : ref.startsWith('compact') ? groups.find(g => g.includes('#b58941')) : groups[0]; repaint(colors, main, paint); } return pieces(await buildPart({ k: 'model', ref, p: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1], colors, hide })); });
  /** `k` counts the vehicles, so that the mix is the same every time. */
  return async k => {
    const bike = k % 9 < 5, ojol = bike && k % 9 < 2, tour = bike && k % 18 === 13, ref = bike ? tour ? 'touring-motorcycle-3b1ad3' : 'delivery-moped-1aa2ce' : Object.keys(CARS)[[0, 1, 2, 0, 1, 0, 3, 1, 2][(k * 5 + (k / 9 | 0) * 2) % 9]], D = (bike ? BIKES : CARS)[ref];
    const paint = ojol ? null : D.paints[(k * 7 + (k / 9 | 0)) % D.paints.length], m = await model(ref, paint, bike ? ojol ? ['kickstand'] : ['cargo', 'kickstand'] : undefined), root = new THREE.Group(), sprung = new THREE.Group(); root.add(sprung); root.rotation.order = 'YXZ';
    const mesh = (g, mat, to, shadow = true) => { const o = new THREE.Mesh(g, mat); o.castShadow = shadow && !mat.transparent; o.receiveShadow = true; to.add(o); return o; };
    for (const [g, mat] of m.body) mesh(g, mat, sprung); const wheels = m.axles.map(a => { const w = new THREE.Group(); w.position.set(0, a.y, a.z); for (const [g, mat] of a.parts) mesh(g, mat, w); root.add(w); return { w, r: a.r }; });
    const s = D.s, lamp = (name, g, mat) => mesh(once('lamp' + name + ref, () => mergeGeometries(g())), mat, sprung, false);
    lamp('', () => [...pair(D.head, s, bike ? .08 : .11, .01, '#fff0b8'), ...pair(D.tail, s, .08, -.01, '#d9574a')], lampPaint);
    const brake = lamp('brake', () => pair(D.tail, s * 1.15, .1, -.02), red), blink = [-1, 1].map(q => lamp('sign' + q, () => [D.head, D.tail].map(([x, y, z], i) => block(.07, .07, .04, q * -(x ? x - s / 2 - .05 : .085), y - (i ? .0 : .02), z + (i ? -.015 : .0))), amber)); brake.visible = blink[0].visible = blink[1].visible = false; // 0 = left, 1 = right: the model looks along +z, so its left is +x
    if (bike) { const d = library.get(ref), f = fit(ref), [, sy, sz] = (d.seat || [0, .8, -.3]), id = ojol ? OJOL[k % 3] : OTHERS[k * 5 % OTHERS.length], on = async (who, dz, dy) => { for (const [g, mat, shadow] of await once([who, ref, dz].join(), () => seated(who, [0, sy + dy, sz + dz], ride))) mesh(g, mat, sprung, shadow); };
      const two = !ojol && !tour && k % 4 === 0; await on(id, two ? .06 : 0, 0); if (two) await on(OTHERS[(k * 5 + 2) % OTHERS.length], -.27, .03); } // some carry a passenger
    const box = new THREE.Box3().setFromObject(root), L = bike ? 1.5 : box.max.z - box.min.z; return { root, sprung, wheels, brake, blink, bike, L, W: D.W, v: D.v, front: D.head[2] };
  };
}
