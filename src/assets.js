// The asset library: Polyfork models, plus assets made in the workshop out of shapes, signs and recoloured models.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { sketchMaterial } from './style.js';
import { CAST, fitClip, person, sitClip } from './chibi.js';
import { createMood } from './face.js';
import { leafMaterial, shadeTree } from './plants.js';
import { stock } from './goods.js';
import { UPSTAIRS } from './plaza.js';

const DEV = import.meta.env.DEV, json = async (url, or) => { try { const r = await fetch(url, { cache: 'no-store' }); return r.ok && /json/.test(r.headers.get('content-type')) ? await r.json() : or; } catch { return or; } };
const post = async (path, data) => { const r = await fetch('/__studio/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }), o = await r.json(); if (!r.ok) throw new Error(o.error); return o; };
/** While developing, saves go to public/data. In a built game there is no server, so they stay in this browser. */
export const save = async (name, list) => DEV ? post('save/' + name, list) : localStorage.setItem('gs-' + name, JSON.stringify(list));
export const load = async (name, file) => (!DEV && JSON.parse(localStorage.getItem('gs-' + name) || 'null')) || json(file, []);

// Paint that shines: ceiling lamps, hanging bulbs, lit windows (plain glass by day), the head of the street light.
const GLOW = [['#fff3cf', 'x'], ['#ffe2a0', 'x'], ['#ffe0a0', 'y'], ['#f0c778', 'x', '#5f8f98'], ['#f0efee', 'x'], ['#f0f3f5', 'x'], ['#eaeded', 'x'], ['#fff4d1', 'y'], ['#fff4d3', 'x'], // the last two: ceiling panels of shops with opening hours, and of one that never closes
  ...['#f8f6e6', '#1f5fb8', '#f4c43a', '#d83236', '#d22f30', '#f6c538'].map(c => [c, 'x'])]; // the lit fronts of the minimarkets
// Lamps shine from the lamp itself, in a cone: where it is, reach in metres, colour, strength, direction, half angle in degrees.
// halo = glow around a bulb you can see, beam = faint cone in the air, cast = throws shadows.
const WARM = '#ffc98c', DOWN = [0, -1, 0], lamp = (at, r, col, power, dir, angle, more) => ({ at, r, col, power, dir, cos: Math.cos(angle * Math.PI / 180), ...more });
const CAFE = p => lamp([p[0], p[1] - .03, p[2]], 4.6, '#ffc080', 2.6, DOWN, 60, { halo: .6, cast: true, shop: 'kopi' });
const BULB = { '#ffe0a0': CAFE, '#fff3cf': p => lamp([p[0], p[1] - .02, p[2]], 5.6, WARM, 3, DOWN, 76, { halo: .45, cast: true }), '#ffe2a0': p => lamp([p[0], p[1] - .03, p[2]], 4.6, '#ffc080', 2.6, DOWN, 60, { halo: .6, cast: true, shop: 'kopi' }) };
const MODEL_LAMPS = {
  'avenue-street-light': [lamp([0, 9.79, 2.19], 19, '#ffd9a0', 6, DOWN, 54, { halo: .6, beam: 1, cast: true })],
  'kyoto-drinks-vending-machine': [lamp([0, 1.15, .42], 3.6, '#dcecff', 2.2, [0, -.25, 1], 80)],
  'mumbai-vada-pav-cart': [lamp([.1, 1.86, .1], 3.4, WARM, 2.2, DOWN, 72)], 'manila-fish-ball-cart': [lamp([0, 1.66, 0], 3.4, WARM, 2.2, DOWN, 72)],
  'coffee-kiosk': [lamp([0, 2.8, 1.4], 5, WARM, 2.8, DOWN, 75)], 'campus-coffee-kiosk': [lamp([0, 2.25, .9], 4, WARM, 2.6, DOWN, 75)], 'food-truck': [lamp([1.9, 2.4, 0], 4, WARM, 2.4, [.5, -1, 0], 75)], 'bus-stop-shelter': [lamp([0, 2.3, .1], 4.8, '#e8f2ff', 2.6, DOWN, 75, { cast: true })],
};
const ALWAYS = /^(toserba|biru|merah)$/; // shops that never close
function lampsIn(id, parts, box) {
  const out = [], f = fit(id), m = Object.keys(MODEL_LAMPS).find(n => id.startsWith(n)); if (m) for (const l of MODEL_LAMPS[m]) out.push({ ...l, at: l.at.map((v, i) => v * f[i]) });
  parts?.forEach(p => { const b = SHAPES[p.k] && BULB[p.color]; if (b) out.push(b(p.p)); });
  // A shop: its room is lit evenly from the ceiling, and light falls out through the front.
  const shop = /^my-ruko-(\w+)/.exec(id)?.[1]; if (shop && shop !== 'sewa') {
    const w = (box.max.x - box.min.x) / 2, back = parts.find(p => p.n === 'Dinding dalam')?.p[2] ?? -6, hours = ALWAYS.test(shop) ? 'always' : shop, col = ALWAYS.test(shop) ? '#fff1da' : '#ffe0b4';
    out.push({ at: [0, 2.1, back / 2 - .05], r: Math.hypot(w, back / 2), col, power: 3.4, room: [w - .05, 1.95, -back / 2 - .02], shop: hours });
    if (parts.some(p => UPPER.test(p.n))) { const deep = 11.86 + back; out.push({ at: [0, 2.1, back - deep / 2], r: 4, col: '#fff0d6', power: 3, room: [w - .05, 1.95, deep / 2 - .03], shop: hours, seen: 11 }, { at: [0, 5.7, -6], r: 6, col, power: 3.2, room: [w - .08, 1.55, 5.85], shop: hours, seen: 60 }); } // the back room, and upstairs
    for (const x of w > 4 ? [-w / 2, w / 2] : [0]) out.push(lamp([x, 1.9, -.25], 9, '#ffdcae', 7, [0, -.45, 1], 78, { shop: hours }));
  }
  return out;
}
// Indexed by [see-through][both sides], as each model asks for.
const MAT = [{ wash: .13, washScale: .35, hatch: .2 }, { wash: 0, hatch: 0, transparent: true, opacity: .3, depthWrite: false }].map(o => [THREE.FrontSide, THREE.DoubleSide].map(side => sketchMaterial({ vertexColors: true, side, glow: GLOW, ...o })));
const kind = m => [+(m.transparent || m.opacity < 1), +(m.side === THREE.DoubleSide)];
const hex = (r, g, b) => '#' + new THREE.Color(r, g, b).getHexString();

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
/** Move every shade of a group by the same amount as its main colour, so light and dark edges survive a repaint. */
export function repaint(colors, group, to) { const a = rgb(group[0]), b = rgb(to); for (const c of group) colors[c] = '#' + rgb(c).map((x, i) => Math.max(0, Math.min(255, x + b[i] - a[i])).toString(16).padStart(2, '0')).join(''); }

// The people are about 1.35 m tall with short legs, so things made for real adults are made smaller to suit them.
const FIT = Object.entries({
  .7: 'cafe-counter espresso-machine coffee-grinder shop-coffee-roaster metal-trash-can roll-out-wheelie-bin',
  .77: 'mop-bucket-trolley maintenance-bucket wastepaper-bin locker-bank-17 floor-houseplant cafe-parasol chalkboard-menu-board manila-fish-ball-cart mumbai-vada-pav-cart kyoto-drinks-vending-machine site-traffic-cone fire-hydrant flower-planter concrete-sphere-bollard bus-stop-shelter cafe-wall-sconce',
  .8: 'city-bicycle delivery-moped touring-motorcycle cairo-tuk-tuk compact-hatchback family-crossover-suv food-truck kei-van pickup-truck',
  '.9 .77': 'toilet-2ed task-chair', '.85 .72': 'vanity-basin-unit mirror-cabinet towel-rail', '.85 .8': 'office-desk coffee-table',
  '.95 .76': 'sofa-9c lounge-sofa bar-stool bistro-chair cafe-table-set takeaway-coffee-cup campus-bench granite-plaza-bench', // wide and low: short legs, big heads
}).flatMap(([k, names]) => names.split(' ').map(n => [n, k.split(' ').map(Number)]));
/** How much a library model is made smaller, as [x, y, z] (1 = as it came). */
export const fit = id => { const [w, h = w] = FIT.find(([n]) => id?.startsWith(n))?.[1] || [1]; return [w, h, w]; };
// Places to sit, in the model's own space: [x, height of the seat, z, direction to face in radians, 1 = not for customers].
const SEATS = { 'toilet-2ed': [[0, .45, .06, 0, 1]], 'task-chair': [[0, .42, .05, 0, 1]], 'sofa-9c': [[-.42, .42, .1, 0], [.42, .42, .1, 0]], 'lounge-sofa': [[-.55, .53, .1, 0], [0, .53, .1, 0], [.55, .53, .1, 0]], 'cafe-table-set': [[.59, .45, 0, -Math.PI / 2], [-.59, .45, 0, Math.PI / 2], [0, .45, .59, Math.PI]], 'bistro-chair': [[0, .45, .06, 0]], 'bar-stool': [[0, .6, 0, 0]], 'campus-bench': [[-.62, .45, .04, 0], [.66, .45, .04, 0]], 'granite-plaza-bench': [[-.75, .45, .04, 0], [0, .45, .04, 0], [.75, .45, .04, 0]] };
function seatsIn(root) {
  const out = [], p = new THREE.Vector3(), d = new THREE.Vector3();
  root.traverse(o => { const id = o.userData.model, k = id && Object.keys(SEATS).find(n => id.startsWith(n)); if (!k) return; const f = fit(id);
    for (const [x, y, z, a, own] of SEATS[k]) { p.set(x * f[0], y * f[1], z * f[2]).applyMatrix4(o.matrixWorld); d.set(Math.sin(a), 0, Math.cos(a)).transformDirection(o.matrixWorld); out.push([p.x, p.y, p.z, Math.atan2(d.x, d.z), own]); } });
  return out;
}

export const library = new Map();
export async function loadLibrary() {
  const [base, mine] = await Promise.all([json('/assets/library.json', []), load('assets', '/data/my-assets.json')]);
  for (const a of base) library.set(a.id, { ...a, size: a.size?.map((v, i) => +(v * fit(a.id)[i]).toFixed(2)), seat: a.seat?.map((v, i) => v * fit(a.id)[i]) }); for (const [id, d] of Object.entries(CAST)) library.set(id, { cat: 'People', size: [.8, 1.4, .4], rig: true, ...library.get(id), id, title: d.title }); for (const a of mine) library.set(a.id, { ...a, mine: true });
}
/** Someone with any mix of outfit, hair and extras; each call replaces the last. */
export async function tryLook(look) { CAST.trial = look; library.set('trial', { id: 'trial', title: 'Trial', cat: 'People', rig: true }); files.delete('trial'); cache.delete('trial'); const n = await instance('trial'); library.delete('trial'); return n; }
const saveMine = () => save('assets', [...library.values()].filter(a => a.mine).map(({ mine, ...a }) => a));
export async function saveAsset(def) { library.set(def.id, { ...def, mine: true }); cache.delete(def.id); await saveMine(); }
export async function deleteAsset(id) { if (!library.get(id)?.mine) return; library.delete(id); cache.delete(id); await saveMine(); }
export async function addPolyfork(id) { const a = await post('polyfork', { id }); library.set(a.id, a); return a; }

// ---------- models ----------
const loader = new GLTFLoader(), files = new Map(), clips = new Map();
export const clipsOf = id => clips.get(id) || [];
/** The movements of a person in a posture of your choice instead of their own. */
export const movesIn = (id, slouch) => CAST[id] ? sets[slouch ? 'slouch' : 'upright'] : clipsOf(id);

/** Plain float copy of a mesh in its parent's space, so parts with different storage can be merged. */
export function bake(mesh, m) {
  let g = mesh.geometry; if (g.index) g = g.toNonIndexed();
  const out = new THREE.BufferGeometry(), n = g.attributes.position.count;
  for (const k of ['position', 'normal', 'color']) { const s = g.attributes[k], a = new Float32Array(n * 3); for (let i = 0; i < n; i++) s ? a.set([s.getX(i), s.getY(i), s.getZ(i)], i * 3) : a.fill(1, i * 3, i * 3 + 3); out.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
  out.applyMatrix4(m);
  if (m.determinant() < 0) for (const a of Object.values(out.attributes)) for (let i = 0; i < n; i += 3) for (let c = 0; c < 3; c++) { const t = a.array[i * 3 + 3 + c]; a.array[i * 3 + 3 + c] = a.array[i * 3 + 6 + c]; a.array[i * 3 + 6 + c] = t; }
  return out;
}
// Library models that this project draws itself.
const DRAWN = { 'broad-canopy-shade-tree-e7c4a2': () => { const g = new THREE.Group(), m = new THREE.Mesh(shadeTree(), leafMaterial); m.castShadow = m.receiveShadow = true; g.add(m); return g; } };
let moves, sets; // two sets of movements, one per posture, serve all drawn people
const movement = () => moves ||= Promise.all([loader.loadAsync('/assets/polyfork/student-in-a-hoodie-7c8223.glb'), json('/assets/clips/driving.json')]).then(([g, drive]) => { const set = slouch => { const all = g.animations.map(c => fitClip(c, g.scene.getObjectByName('Hips').position.y, slouch)), idle = all.find(c => c.name === 'Idle'); return [...all, sitClip(idle, drive), sitClip(idle, drive, true)]; }; return sets = { upright: set(false), slouch: set(true) }; });
function model(id) {
  if (!files.has(id)) { const p = (async () => {
    if (CAST[id]) { clips.set(id, (await movement())[CAST[id].posture === 'slouch' ? 'slouch' : 'upright']); const o = person(id); o.userData = { model: id }; return o; }
    if (DRAWN[id]) return DRAWN[id]();
    const def = library.get(id), gltf = await loader.loadAsync(`/assets/polyfork/${id}.glb`), root = new THREE.Group(); root.add(gltf.scene); gltf.scene.scale.multiply(new THREE.Vector3(...fit(id))); root.updateMatrixWorld(true);
    let out = root;
    if (def.rig || def.drive) root.traverse(o => { if (o.isMesh) { const [see, both] = kind(o.material); o.material = MAT[see][both]; o.castShadow = !see; o.receiveShadow = true; if (o.isSkinnedMesh && !o.boundingSphere) o.frustumCulled = false; } });
    else { // still objects become a few meshes
      out = new THREE.Group(); const set = [[], [], [], []]; root.traverse(o => { if (o.isMesh) { const [see, both] = kind(o.material); set[see * 2 + both].push(bake(o, o.matrixWorld)); } });
      set.forEach((l, i) => { if (!l.length) return; const m = new THREE.Mesh(mergeGeometries(l), MAT[i >> 1][i & 1]); m.castShadow = i < 2; m.receiveShadow = true; out.add(m); });
    }
    if (gltf.animations.length && def.rig) clips.set(id, gltf.animations);
    out.userData = { model: id }; return out;
  })(); files.set(id, p); p.catch(() => files.delete(id)); }
  return files.get(id);
}
/** Colours used by a model, most used first, with near-identical shades grouped: [[main, shade, shade…], …]. */
export async function palette(id) {
  const n = new Map(); (await model(id)).traverse(o => { const c = o.isMesh && o.geometry.attributes.color; if (c) for (let i = 0; i < c.count; i += 1) { const k = hex(c.getX(i), c.getY(i), c.getZ(i)); n.set(k, (n.get(k) || 0) + 1); } });
  const out = []; for (const [c] of [...n].sort((a, b) => b[1] - a[1])) { const v = rgb(c), g = out.find(g => Math.hypot(...rgb(g[0]).map((x, i) => x - v[i])) < 34); g ? g.push(c) : out.push([c]); } return out;
}
function recolour(root, colors) {
  const to = Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, new THREE.Color(v)]));
  root.traverse(o => { const c = o.isMesh && o.geometry.attributes.color; if (!c) return; const a = new Float32Array(c.count * 3);
    for (let i = 0; i < c.count; i++) { const r = c.getX(i), g = c.getY(i), b = c.getZ(i), t = to[hex(r, g, b)]; a.set(t ? [t.r, t.g, t.b] : [r, g, b], i * 3); }
    o.geometry = o.geometry.clone(); o.geometry.setAttribute('color', new THREE.BufferAttribute(a, 3)); });
}

// ---------- workshop parts ----------
const wedge = () => { const s = new THREE.Shape([[-.5, 0], [.5, 0], [0, 1]].map(p => new THREE.Vector2(...p))); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5); };
/** Unit shapes standing on the ground, so size is simply width, height, depth in metres. */
export const SHAPES = {
  box: ['Box', () => new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0)], cylinder: ['Cylinder', () => new THREE.CylinderGeometry(.5, .5, 1, 16).translate(0, .5, 0)],
  cone: ['Cone', () => new THREE.ConeGeometry(.5, 1, 16).translate(0, .5, 0)], ball: ['Ball', () => new THREE.SphereGeometry(.5, 16, 10).translate(0, .5, 0)],
  roof: ['Roof', wedge], pyramid: ['Pyramid', () => new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, .5, 0)],
};
function shape(g, color, see) { const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); const m = new THREE.Mesh(g, MAT[+!!see][+!see]); m.castShadow = !see; m.receiveShadow = true; return m; }
function sign(p) {
  const cv = document.createElement('canvas'), k = Math.max(.1, p.s[0] / Math.max(.05, p.s[1])); cv.height = 128; cv.width = Math.min(2048, Math.max(32, Math.round(128 * k))); const x = cv.getContext('2d');
  x.fillStyle = p.color; x.fillRect(0, 0, cv.width, 128); x.fillStyle = p.ink || '#fff5e0'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'bold 78px "Segoe Print","Comic Sans MS",cursive'; x.fillText(p.text || '', cv.width / 2, 68, cv.width - 20);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  // A painted board with the lettering on the front and the back.
  const g = new THREE.Group(), face = new THREE.PlaneGeometry(1, 1).translate(0, .5, .502), back = new THREE.PlaneGeometry(1, 1).translate(0, .5, .502).rotateY(Math.PI);
  g.add(shape(SHAPES.box[1](), p.color), new THREE.Mesh(mergeGeometries([face, back]), sketchMaterial({ map, hatch: .05, wash: .05, sign: true }))); return g;
}
export async function buildPart(p) {
  let o;
  if (p.k === 'model') { o = cloneRig(await model(p.ref)); if (p.hide) p.hide.map(n => o.getObjectByName(n)).forEach(x => x?.removeFromParent()); if (p.colors && Object.keys(p.colors).length) recolour(o, p.colors); const g = new THREE.Group(); g.add(o); o = g; }
  else if (p.k === 'sign') o = sign(p);
  else if (p.k === 'goods') { o = new THREE.Mesh(stock(p), MAT[0][1]); o.castShadow = o.receiveShadow = true; }
  else o = shape(SHAPES[p.k][1](), p.color, p.glass);
  o.position.set(...p.p); o.rotation.set(...p.r.map(THREE.MathUtils.degToRad)); o.scale.set(...p.s); return o;
}

// ---------- templates and instances ----------
// Parts of a building with a special job, known by their name: stairs, the floor upstairs, and doors that stand open.
const STEP = /^Belakang: anak tangga/, UPPER = /^Atas: lantai/, LEAF = /daun pintu/;
const cache = new Map(), isWheel = o => /^wheel/i.test(o.name) && !/^wheel/i.test(o.parent?.name || ''), isSteer = o => /^steer/i.test(o.name);
/** Shapes never move on their own, so all of them in one asset are drawn as one mesh (two with glass). */
export function joinShapes(root, parts) {
  const set = [[], []]; [...root.children].forEach((o, i) => { if (o.isMesh && (SHAPES[parts[i].k] || parts[i].k === 'goods')) { set[+!!parts[i].glass].push(bake(o, o.matrixWorld)); o.removeFromParent(); } });
  set.forEach((l, i) => { if (!l.length) return; const m = new THREE.Mesh(mergeGeometries(l), MAT[i][+!i]); m.castShadow = !i; m.receiveShadow = true; root.add(m); });
}
/** What a walker or a car bumps into: everything between shin and head height, not the crown of a tree. `base`: height of the floor they stand on. */
function footprint(root, base = 0) {
  const b = [1e9, -1e9, 1e9, -1e9], v = [0, 1, 2].map(() => new THREE.Vector3());
  root.traverse(o => { if (!o.isMesh) return; if (o.isSkinnedMesh) { const c = o.getWorldPosition(v[0]); b[0] = Math.min(b[0], c.x - .3); b[1] = Math.max(b[1], c.x + .3); b[2] = Math.min(b[2], c.z - .3); b[3] = Math.max(b[3], c.z + .3); return; }
    const g = o.geometry, P = g.attributes.position, I = g.index, n = I ? I.count : P.count;
    for (let i = 0; i < n; i += 3) { v.forEach((q, k) => q.fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(o.matrixWorld)); const lo = Math.min(v[0].y, v[1].y, v[2].y), hi = Math.max(v[0].y, v[1].y, v[2].y); if (hi < base + .3 || lo > base + 1.6) continue; for (const q of v) { b[0] = Math.min(b[0], q.x); b[1] = Math.max(b[1], q.x); b[2] = Math.min(b[2], q.z); b[3] = Math.max(b[3], q.z); } } });
  return b[0] > b[1] ? null : [...b, base];
}
export function template(id) {
  if (!cache.has(id)) { const p = (async () => {
    const def = library.get(id); if (!def) throw new Error('No asset called ' + id);
    const root = new THREE.Group();
    if (def.parts) for (const o of await Promise.all(def.parts.map(buildPart))) root.add(o); else root.add(cloneRig(await model(id)));
    root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(root), wheels = []; root.traverse(o => { if (isWheel(o)) wheels.push(o.getWorldPosition(new THREE.Vector3())); });
    const src = def.drive ? def : library.get(def.parts?.find(p => p.k === 'model' && library.get(p.ref)?.drive)?.ref), zs = wheels.map(w => w.z);
    // Assets made of parts collide part by part, so people can walk in through a door. Low flat boxes are floors to stand on.
    let walls = [], floors = [], rooms = [], steps = []; const each = def.parts ? root.children : [root];
    const name = i => def.parts?.[i].n || '', upper = def.parts?.some(p => UPPER.test(p.n));
    if (def.solid !== false) { const hard = each.filter((_, i) => def.parts?.[i].k !== 'goods' && !STEP.test(name(i)) && !UPPER.test(name(i)) && !LEAF.test(name(i))); walls = (upper ? [0, UPSTAIRS] : [0]).flatMap(y => hard.map(o => footprint(o, y))).filter(Boolean); }
    if (def.parts) each.forEach((o, i) => { const p = def.parts[i], b = new THREE.Box3().setFromObject(o), r = [b.min.x, b.max.x, b.min.z, b.max.z, b.min.y, b.max.y]; if (STEP.test(name(i))) steps.push(r); if (STEP.test(name(i)) || UPPER.test(name(i)) || p.k === 'box' && !p.r[0] && !p.r[2] && !(p.r[1] % 90) && b.max.y <= .3 && b.max.x - b.min.x > .3 && b.max.z - b.min.z > .3) floors.push(r); if (STEP.test(name(i)) || b.max.y <= .3) return; if (SHAPES[p.k] && !p.glass && b.max.y > 2 && b.max.x - b.min.x + b.max.z - b.min.z > 2) rooms.push(r); });
    if (def.parts) { joinShapes(root, def.parts); root.updateMatrixWorld(true); }
    const foot = walls.length ? [0, 1, 2, 3].map(i => Math[i % 2 ? 'max' : 'min'](...walls.map(w => w[i]))) : null;
    return { root, box, foot, walls, floors, rooms, steps, seats: seatsIn(root), lamps: lampsIn(id, def.parts, box), reach: Math.hypot(Math.max(-box.min.x, box.max.x), Math.max(-box.min.z, box.max.z)), drive: src && wheels.length > 1 ? { kind: src.drive, seat: src.seat, top: src.top, base: Math.max(.8, Math.max(...zs) - Math.min(...zs)), radius: Math.max(.15, wheels[0].y) } : null };
  })(); cache.set(id, p); p.catch(() => cache.delete(id)); }
  return cache.get(id);
}
export async function instance(id) {
  const t = await template(id), obj = cloneRig(t.root), wheels = [], steers = [], mixers = [], moods = [];
  obj.rotation.order = 'YXZ';
  obj.traverse(o => { if (isWheel(o)) wheels.push(o); else if (isSteer(o)) steers.push({ o, q: o.quaternion.clone() }); const c = o.userData.model && clips.get(o.userData.model); if (CAST[o.userData.model]) { const m = createMood(o, CAST[o.userData.model]); m.update(0); moods.push({ m, o }); } if (c) { const m = new THREE.AnimationMixer(o); m.clipAction(THREE.AnimationClip.findByName(c, 'Idle') || c[0]).play(); m.update(Math.random() * 2); mixers.push(m); } });
  return { ...t, obj, wheels, steers, mixers, moods };
}

/** Switch a placed person between 'Idle', 'Sit' and 'Rest'. */
export function setPose(mixers, name) { for (const m of mixers) { const c = THREE.AnimationClip.findByName(clipsOf(m.getRoot().userData.model), name); if (!c) continue; m.stopAllAction(); m.clipAction(c).play(); m.update(Math.random() * 2); } }

// ---------- thumbnails ----------
let studio; const shots = new Map(); let line = Promise.resolve();
export const dropShot = id => shots.delete(id);
export function thumbnail(id) {
  if (!shots.has(id)) { const p = line = line.catch(() => {}).then(async () => {
    if (!studio) { const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setSize(168, 168, false); const s = new THREE.Scene(), l = new THREE.DirectionalLight('#ffe9c4', 2.5); l.position.set(-.5, .9, .8); s.add(new THREE.HemisphereLight('#e6ecff', '#ecd3b4', 1.9), l); studio = { r, s, c: new THREE.PerspectiveCamera(28, 1, .05, 500) }; }
    const { obj, box } = await instance(id), { r, s, c } = studio, m = box.getCenter(new THREE.Vector3()), d = box.getSize(new THREE.Vector3()).length() * 1.9 + .1;
    c.position.set(m.x + d * .55, m.y + d * .4, m.z + d * .75); c.lookAt(m); s.add(obj); r.render(s, c); s.remove(obj); obj.traverse(o => { if (o.name === 'face') o.material.map.dispose(); }); return r.domElement.toDataURL('image/webp', .85);
  }); shots.set(id, p); p.catch(() => shots.delete(id)); }
  return shots.get(id);
}
