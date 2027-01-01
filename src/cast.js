// Character viewer (http://localhost:5178/cast.html): everyone up close, in the game's own style. Development only, not part of the built game.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { instance, loadLibrary } from './assets.js';
import { CAST } from './chibi.js';
import { MOODS } from './face.js';
import { inkPass, MASK, sketchMaterial, TIME } from './style.js';

const r = new THREE.WebGLRenderer(), PR = Math.min(2, devicePixelRatio); r.setPixelRatio(PR); r.shadowMap.enabled = true; document.body.prepend(r.domElement); r.setClearColor('#cfe3e6', 1);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .1, 100), sun = new THREE.DirectionalLight('#ffeed0', 2.45); scene.add(new THREE.HemisphereLight('#e2e9ff', '#ecd2b0', 1.75), sun, sun.target); sun.position.set(-3, 5, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); sun.shadow.normalBias = .02;
const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48).rotateX(-Math.PI / 2), sketchMaterial({ color: '#e6d8bb' })); floor.receiveShadow = true; scene.add(floor);
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType); const ink = inkPass(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ink), qs = new THREE.Scene(), qc = new THREE.Camera(), u = ink.uniforms; q.frustumCulled = false; qs.add(q); u.tC.value = rt.texture; u.tD.value = rt.depthTexture; u.px.value = PR; u.haze.value = 200;
const size = () => { const w = innerWidth, h = innerHeight; r.setSize(w, h); rt.setSize(w * PR, h * PR); u.res.value.set(w * PR, h * PR); cam.aspect = w / h; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();
const orbit = new OrbitControls(cam, r.domElement); orbit.enableDamping = true;
await loadLibrary(); const ids = Object.keys(CAST), people = []; for (const [i, id] of ids.entries()) { const n = await instance(id); n.obj.position.x = (i - 3) * .62; scene.add(n.obj); people.push(n); }
let mood = null; const view = (x = 0, y = .72, d = 7.6, a = 0) => { orbit.target.set(x, y, 0); cam.position.set(x + Math.sin(a) * d, y + d * .06, Math.cos(a) * d); orbit.update(); }, turn = a => people.forEach(p => p.obj.rotation.y = a); view();
const bar = document.getElementById('bar'), button = (t, f, toggle) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { f(); if (toggle) for (const o of bar.children) if (o.dataset.mood) o.setAttribute('aria-pressed', o === b); }; if (toggle) { b.dataset.mood = 1; b.setAttribute('aria-pressed', t === 'own mood'); } bar.append(b); };
button('everyone', () => view()); ids.forEach((id, i) => button(['student', 'barista', 'customer', 'rider', 'man', 'schoolgirl', 'hijab'][i] || id, () => view((i - 3) * .62, 1.08, 2.3))); button('turn', () => people.forEach(p => p.obj.rotation.y += Math.PI / 4)); button('own mood', () => { mood = null; people.forEach(p => p.moods[0].m.until = 0); }, true); Object.keys(MOODS).forEach(m => button(m, () => mood = m, true));
const frame = dt => { TIME.value += dt; orbit.update(); for (const p of people) { p.mixers.forEach(m => m.update(dt)); if (mood) p.moods[0].m.feel(mood, .5, 9); p.moods[0].m.update(dt); } cam.updateMatrixWorld(); u.near.value = cam.near; u.far.value = cam.far; u.cam.value.copy(cam.position); u.iPV.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); r.setRenderTarget(rt); MASK.value = 1; r.render(scene, cam); MASK.value = 0; r.setRenderTarget(null); r.render(qs, qc); };
let last = performance.now(); r.setAnimationLoop(t => { const dt = Math.min(.05, Math.max(0, (t - last) / 1000)); last = t; frame(dt); });
window.cast = { view, turn, people, frame, set mood(m) { mood = m; } };
