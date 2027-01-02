// Character viewer (http://localhost:5178/cast.html): everyone up close in the game's own style, and a mixer for trying
// any outfit, hair and extras together. Development only, not part of the built game.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { instance, loadLibrary, tryLook } from './assets.js';
import { CAST, WARDROBE } from './chibi.js';
import { MOODS } from './face.js';
import { inkPass, MASK, sketchMaterial, TIME } from './style.js';

const r = new THREE.WebGLRenderer(), PR = Math.min(2, devicePixelRatio); r.setPixelRatio(PR); r.shadowMap.enabled = true; document.body.prepend(r.domElement); r.setClearColor('#cfe3e6', 1);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .1, 100), sun = new THREE.DirectionalLight('#ffeed0', 2.45); scene.add(new THREE.HemisphereLight('#e2e9ff', '#ecd2b0', 1.75), sun, sun.target); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); sun.shadow.normalBias = .02;
const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2), sketchMaterial({ color: '#e6d8bb' })); floor.receiveShadow = true; scene.add(floor);
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType); const ink = inkPass(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ink), qs = new THREE.Scene(), qc = new THREE.Camera(), u = ink.uniforms; q.frustumCulled = false; qs.add(q); u.tC.value = rt.texture; u.tD.value = rt.depthTexture; u.px.value = PR; u.haze.value = 200;
const size = () => { const w = innerWidth, h = innerHeight; r.setSize(w, h); rt.setSize(w * PR, h * PR); u.res.value.set(w * PR, h * PR); cam.aspect = w / h; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();
const orbit = new OrbitControls(cam, r.domElement); orbit.enableDamping = true;

// Three rows of eight; the mixer's person stands in front on their own.
await loadLibrary(); const ids = Object.keys(CAST), people = await Promise.all(ids.map(id => instance(id))), ROW = 8, spot = i => [(i % ROW - (ROW - 1) / 2) * .66, -Math.floor(i / ROW) * 14];
people.forEach((n, i) => { const [x, z] = spot(i); n.obj.position.set(x, 0, z); scene.add(n.obj); });
let mood = null, mixed = null; const everyone = () => mixed ? [...people, mixed] : people;
const view = (x = 0, y = .72, d = 7.6, a = 0, z = 0) => { orbit.target.set(x, y, z); cam.position.set(x + Math.sin(a) * d, y + d * .05, z + Math.cos(a) * d); sun.target.position.set(x, 0, z); sun.position.set(x - 3, 5, z + 5); orbit.update(); }, row = (k, y = .68, d = Math.max(6.6, 11.6 / cam.aspect)) => view(0, y, d, 0, -14 * k), turn = a => everyone().forEach(p => p.obj.rotation.y = a);
const focus = i => { const [x, z] = spot(i); view(x, .95, 3, 0, z); };

const bar = document.getElementById('bar'), make = (tag, o, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; }, pick = (label, list, f) => { const s = make('select', { onchange: () => f(s.value) }, ...list.map(([v, t]) => new Option(t, v))); bar.append(make('label', {}, label + ' ', s)); return s; }, words = s => s[0].toUpperCase() + s.slice(1), gap = () => bar.append(make('hr', {}));
pick('Look at', [['r0', 'Row 1'], ['r1', 'Row 2'], ['r2', 'Row 3'], ...ids.map((id, i) => [i, CAST[id].title])], v => v[0] === 'r' ? row(+v[1]) : focus(+v));
pick('Mood', [['', 'Their own'], ...Object.keys(MOODS).map(m => [m, words(m)])], m => { mood = m || null; if (!mood) everyone().forEach(p => p.moods[0].m.until = 0); });
bar.append(make('button', { textContent: 'Turn', onclick: () => everyone().forEach(p => p.obj.rotation.y += Math.PI / 4) })); gap();
const NAMES = { sma: 'Student SMA', smp: 'Student SMP', ojol: 'Ojol', muslim: 'Koko / tunic', under: 'Short, for hats', low: 'Low tail, for hats', hijab: 'Hijab' }, opts = l => l.map(k => [k, NAMES[k] || words(k.replace(/([A-Z])/g, ' $1').toLowerCase())]);
const M = { face: 'oval', wear: 'hoodie', male: '', style: 'wavy', hair: '#5b3f4c', skin: '#f3c49c', extras: '', posture: 'upright' }; let job = Promise.resolve();
const mix = () => job = job.then(async () => { const old = mixed, d = { title: 'Trial', posture: M.posture, face: M.face, wear: M.wear, male: M.male ? 1 : 0, style: M.style === 'hijab' ? 'under' : M.style, hijab: M.style === 'hijab' ? '#d98fa0' : undefined, hair: M.hair, skin: M.skin, iris: '#7a5236', extras: M.extras ? [M.extras] : [], rest: ['neutral', 'smile', 'thinking', 'calm'], near: ['smile'] }; mixed = await tryLook(d); mixed.obj.position.set(0, 0, 8); if (old) { mixed.obj.rotation.y = old.obj.rotation.y; scene.remove(old.obj); old.obj.traverse(o => { if (o.name === 'face') o.material.map.dispose(); if (o.isMesh) o.geometry.dispose(); }); } scene.add(mixed.obj); view(0, .72, 4, 0, 8); });
const set = k => v => { M[k] = v; mix(); }, swatch = (label, k) => bar.append(make('label', {}, label + ' ', make('input', { type: 'color', value: M[k], onchange: e => set(k)(e.target.value) })));
bar.append(make('b', { textContent: 'Mixer' })); pick('Outfit', opts(WARDROBE.wear), set('wear')).value = M.wear; pick('Cut', [['', 'Female'], ['1', 'Male']], set('male')); pick('Face', opts(WARDROBE.face), set('face')).value = M.face; pick('Hair', opts(WARDROBE.style), set('style')).value = M.style; swatch('Hair colour', 'hair'); swatch('Skin', 'skin'); pick('Extra', [['', 'None'], ...opts(WARDROBE.extras)], set('extras')); pick('Posture', opts(WARDROBE.posture), set('posture'));

const frame = dt => { TIME.value += dt; orbit.update(); for (const p of everyone()) { p.mixers.forEach(m => m.update(dt)); if (mood) p.moods[0].m.feel(mood, .5, 9); p.moods[0].m.update(dt); } cam.updateMatrixWorld(); u.near.value = cam.near; u.far.value = cam.far; u.cam.value.copy(cam.position); u.iPV.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); r.setRenderTarget(rt); MASK.value = 1; r.render(scene, cam); MASK.value = 0; r.setRenderTarget(null); r.render(qs, qc); };
row(0); let last = performance.now(); r.setAnimationLoop(t => { const dt = Math.min(.05, Math.max(0, (t - last) / 1000)); last = t; frame(dt); });
window.cast = { view, row, focus, turn, people, frame, M, mix, get mixed() { return mixed; }, set mood(m) { mood = m; } };
