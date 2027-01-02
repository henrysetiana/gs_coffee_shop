import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { buildCity, pts } from './city.js';
import { traffic } from './traffic.js';
import { inkPass, MASK, TIME } from './style.js';
import { crop, FOCUS } from './focus.js';
import { meadow } from './plants.js';
import { instance, library, loadLibrary } from './assets.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createBuilder } from './build.js';
import { clockView, createClock } from './clock.js';
import { createSky, createWeather } from './sky.js';
import { createRain } from './rain.js';
import { createLampShadows } from './shadows.js';
import { createPeople } from './people.js';
import { createCritters } from './critters.js';
import { createFx } from './fx.js';
import { createPost, LOOKS } from './post.js';
import { createSettings } from './settings.js';
import { createAudio } from './audio.js';
import { createCafe } from './cafe.js';
import { createDoors } from './doors.js';

const $ = id => document.getElementById(id);
const res = await fetch('/data/map.json');
if (!res.ok) { $('load').textContent = 'Map data missing – run: npm run map:fetch, then npm run map:build'; throw new Error('map.json missing'); }
const map = crop(await res.json());
await new Promise(r => setTimeout(r, 30));

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
let PR = Math.min(devicePixelRatio, 1.5); renderer.setPixelRatio(PR);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement); renderer.setClearColor('#cfe3e6', 1);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 1, 9000);

const city = buildCity(map, scene);
const saved = (() => { try { return JSON.parse(localStorage.getItem('gs-clock')) || {}; } catch { return {}; } })(), clock = createClock(saved), weather = createWeather(clock, saved.weather);
const remember = () => localStorage.setItem('gs-clock', JSON.stringify({ t: clock.minutes, weather: weather.saved })); setInterval(remember, 5000); addEventListener('pagehide', remember);
await loadLibrary();
const world = await createWorld(scene);
const street = await traffic(map, scene, { world, clock, weather });
const clearTrees = () => city.clearTrees(world.covers); clearTrees();

// ---------- render target + ink pass ----------
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
const ink = inkPass(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ink), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
ink.uniforms.tC.value = rt.texture; ink.uniforms.tD.value = rt.depthTexture; ink.uniforms.px.value = PR; const post = createPost(renderer, ink), settings = createSettings();
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h); renderer.setPixelRatio(PR); rt.setSize(w * PR, h * PR); post.resize(Math.round(w * PR), Math.round(h * PR)); ink.uniforms.res.value.set(w * PR, h * PR); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ---------- collision for walking ----------
const grid = new Map(), GC = 40;
for (const b of map.buildings) { if (b.s === 8) continue; const p = pts(b.p); p.h = b.h; const xs = p.map(q => q[0]), zs = p.map(q => q[1]); for (let i = Math.floor(Math.min(...xs) / GC); i <= Math.floor(Math.max(...xs) / GC); i++) for (let j = Math.floor(Math.min(...zs) / GC); j <= Math.floor(Math.max(...zs) / GC); j++) { const k = `${i},${j}`; grid.has(k) ? grid.get(k).push(p) : grid.set(k, [p]); } }
const hit = (x, z) => (grid.get(`${Math.floor(x / GC)},${Math.floor(z / GC)}`) || []).find(p => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; });
const contains = (p, x, z) => hit(x, z) === p, solid = (x, z) => !!hit(x, z);
/** At street level a name shows only when no other building stands in front of it. */
function inSight(l) { const { x, z } = camera.position, D = Math.hypot(l.x - x, l.z - z); for (let s = 2; s < D; s += 3) { const p = hit(x + (l.x - x) * s / D, z + (l.z - z) * s / D); if (p) return contains(p, l.x, l.z); } return true; }
const blocked = (x, z, r = .5) => solid(x + r, z) || solid(x - r, z) || solid(x, z + r) || solid(x, z - r);
function nearestStreet(x, z) { let best = [x, z], d = 1e9; for (const r of map.roads) if (r.k === 0) for (let i = 0; i < r.p.length; i += 2) { const X = r.p[i] / 10, Z = r.p[i + 1] / 10, D = Math.hypot(X - x, Z - z); if (D < d && !blocked(X, Z)) { d = D; best = [X, Z]; } } return best; }

// Grass and flowers, except on roads, paving and buildings.
const paved = map.areas.filter(a => /paved|water|pool|pitch|dirt|play/.test(a.k)).map(a => pts(a.p)), segs = map.roads.flatMap(r => { const p = pts(r.p); return p.slice(1).map((b, i) => [p[i], b, r.w / 2 + (r.k === 0 ? 2.7 : .5)]); });
const onRoad = (x, z) => segs.some(([a, b, w]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < w; });

// ---------- places ----------
const within = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const centre = b => { const p = pts(b.p); return [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]; };
const SPOTS = ['Ruko Alicante', 'Jetz Stadium', 'Esa 8', 'Maggiore Square', 'Upper Ground', 'South78', 'Situ Cihuni', 'Matera Community Club', 'Summarecon Mall Serpong', 'Scientia Square Park', '(Building C) New Media Tower', 'Scientia Digital Center', 'Pradita University', 'Atria Residences', 'Plaza Summarecon', 'Hotel Ibis Gading Serpong', 'Pasar Modern Paramount', 'Carstenz Mall', 'Hotel Episode', 'Herald Tower', 'Golf Club', 'Situ Kelapa Dua', 'Sinpasa', 'Menara Matahari', 'Gereja Katolik Santa Perawan Maria', 'Mitra 10 Gading Serpong'];
const NICE = { '(Building C) New Media Tower': 'Universitas Multimedia Nusantara', 'Herald Tower': 'The Springs towers' };
// Own scenes come first; `from` is the side to look from.
const places = [{ n: 'Ruko Serpong', x: 128, z: 28, y: 17, from: [-.78, -.5], dist: 75 }];
for (const n of SPOTS) { const b = map.buildings.find(b => b.n === n), a = !b && map.areas.find(a => a.n === n); if (b || a) { let [x, z] = centre(b || a);
  if (a && /^Ruko/.test(n)) [x, z] = map.buildings.filter(q => q.s === 1 || q.s === 10).map(centre).filter(c => within(pts(a.p), ...c)).sort((p, q) => Math.hypot(p[0] - x, p[1] - z) - Math.hypot(q[0] - x, q[1] - z))[0] || [x, z]; // curved blocks: use the closest shophouse inside the block, not the empty middle
  places.push({ n: NICE[n] || n, x, z, y: (b?.h || 4) + 6 }); } }
const cafes = map.pois.map(p => ({ n: '☕ ' + p.n, x: p.x, z: p.z, y: 9, cafe: true }));
const labels = [...places, ...cafes].map(p => { const el = document.createElement('div'); el.className = 'lb' + (p.cafe ? ' cafe' : ''); el.textContent = p.n; $('labels').append(el); return { ...p, el }; });
$('go').innerHTML = '<option value="">Go to…</option>'; places.forEach((p, i) => $('go').add(new Option(p.n, i)));

const grassy = (x, z) => !solid(x, z) && !onRoad(x, z) && !paved.some(p => within(p, x, z)) && !world.covers(x, z); meadow(scene, FOCUS, grassy);

// ---------- cameras ----------
const orbit = new MapControls(camera, renderer.domElement); Object.assign(orbit, { enableDamping: true, dampingFactor: .08, maxPolarAngle: 1.5, minDistance: 15, maxDistance: 330, zoomToCursor: true });
let walking = false, held = null; const keys = {}, letGo = () => { for (const k in keys) keys[k] = false; held = null; }, keep = (x, z) => { const X = x - map.cx, Z = z - map.cz, k = Math.min(1, (map.radius - 8) / (Math.hypot(X, Z) || 1)); return [map.cx + X * k, map.cz + Z * k]; };
function look(x, z, dist = 330, from = [-.45, .8]) { orbit.target.set(x, 0, z); camera.position.set(x + dist * from[0], dist * .6, z + dist * from[1]); orbit.update(); }
const crowd = []; // people who are walking about
const me = await createPlayer({ crowd, scene, camera, world, solid, heightAt: (x, z) => hit(x, z)?.h || 0, keep, keys, cars: street.cars, clock });
const shadows = createLampShadows({ renderer, scene, ink, roots: () => [world.root, me.root, people.root, critters.root, world.doors?.root].filter(Boolean) }); renderer.shadowMap.autoUpdate = false; let drawn = 0;
const people = await createPeople({ scene, world, cars: street.cars, clock, weather, me, camera, crowd });
const fx = createFx({ scene, camera, world, weather, clock, cars: street.cars, people, me }), critters = createCritters({ scene, world, people, weather, clock, me, camera, fx });
const audio = createAudio({ settings, camera, me, cars: street.cars, people, critters, weather, clock, world, grassy });
const doors = world.doors = await createDoors({ scene, world, people, me, clock, audio });
street.onHorn = c => audio.play.horn?.(c);
const cafe = people.cafe = createCafe({ me, people, clock, audio });
const sky = createSky({ camera, shadows, scene, ink, renderer, clock, weather, world, cars: street.cars, me }), { sun, dir: SUN } = sky, showClock = clockView(clock, weather), rain = createRain(scene, (x, z) => Math.max(world.roof(x, z), hit(x, z)?.h || 0)), drop = new THREE.Color();
settings.onChange(s => {
  me.posture(s.slouch);
  for (const k of ['bloom', 'rays', 'rim', 'reflect', 'mist', 'dof', 'vignette', 'rush', 'flare', 'fringe', 'grain', 'bars']) post.amount[k].value = s[k] ? 1 : 0; post.amount.look.value = LOOKS[s.look][1]; for (const k in fx.on) fx.on[k] = s[k]; $('fps').hidden = !s.fps;
  const u = ink.uniforms; u.uPen.value = +s.pencil; u.uDabs.value = s.dabs ? 1 : 0; u.uPaper.value = +s.paper; u.boil.value = +s.boil;
  if (s.quality === settings.was) return; settings.was = s.quality; const [pr, size, samples, shade] = { low: [.7, 1024, 0, 0], medium: [1, 2048, 4, 1], high: [1.5, 4096, 4, 1] }[s.quality];
  PR = Math.min(devicePixelRatio, 1.5, pr); u.px.value = PR; u.shade.value = shade; if (rt.samples !== samples) { rt.samples = samples; rt.dispose(); } if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; } resize();
});
const MAP_HELP = 'Drag to move · right-drag to turn · scroll to zoom';
function setWalk(on, x = orbit.target.x, z = orbit.target.z) {
  letGo(); cafe.stop(); if (on) build.close(); walking = on; orbit.enabled = !on; $('mode').textContent = on ? 'Fly over map' : 'Play'; $('hud').hidden = !on;
  if (on) { if (me.on) me.leave(); // Start next to a vehicle if one is parked close by, otherwise on the nearest street.
    const near = world.items.filter(i => i.drive).map(i => ({ i, d: Math.hypot(i.x - x, i.z - z) })).sort((a, b) => a.d - b.d)[0], v = near?.d < 90 && near.i, p = v ? [v.x + 1.6, v.z - 1.6] : blocked(x, z) ? nearestStreet(x, z) : [x, z], to = v ? [v.x, v.z] : [x, z];
    me.show(true, ...p, Math.hypot(to[0] - p[0], to[1] - p[1]) > 1 ? Math.atan2(to[0] - p[0], to[1] - p[1]) : 0); } else { const { x, z } = me; me.show(false); look(x, z, 160); $('help').textContent = MAP_HELP; }
  camera.fov = on ? 58 : 45; camera.updateProjectionMatrix();
}
const cat = () => walking && !me.on && !me.seat && !me.chair && !me.near ? critters.close(me.x, me.z) : null;
const say = (id, t) => { const el = $(id); if (el.textContent !== t) el.textContent = t; };
function hud() {
  const it = me.on, name = i => library.get(i.a)?.title || 'vehicle';
  say('speed', it ? `${Math.round(Math.abs(me.v) * 3.6)} km/h` : ''); say('prompt', cafe.on ? '' : cafe.near ? 'E – work behind the counter' : it ? Math.abs(me.v) < 4 ? `E – get off the ${name(it)}` : '' : me.seat ? 'E – stand up · 10 min pass' : me.chair ? 'E – sit down' : me.near ? `E – ride the ${name(me.near)}` : cat() ? `E – pet ${cat().name} the cat` : doors.notice);
  say('help', cafe.on ? '1–9 add · Space stops the timer · Enter serves · E stops working' : it ? 'W S to drive · A D to steer · Space to brake · drag to look · V first person' : 'W A S D walk · Shift run · Space jump · 1–9 faces · C posture · drag to look · V first person');
}
const build = createBuilder({ clearTrees, scene, camera, orbit, dom: renderer.domElement, world, me, blocked, onOpen: () => { clock.begin('build', 'Building'); people.hold(true); if (walking) { setWalk(false); look(me.x, me.z, 38); } }, onClose: () => { clock.cancel('build'); people.hold(false); $('help').textContent = MAP_HELP; } });
$('mode').onclick = e => { setWalk(!walking); e.target.blur(); };
$('go').onchange = e => { const p = places[e.target.value]; if (p) walking ? setWalk(true, p.x, p.z) : look(p.x, p.z, p.dist, p.from); e.target.value = ''; e.target.blur(); };
$('names').onclick = e => { const h = $('labels').toggleAttribute('hidden'); e.target.textContent = h ? 'Show names' : 'Hide names'; e.target.setAttribute('aria-pressed', !h); e.target.blur(); };
const FEEL = Object.fromEntries(['smile', 'happy', 'surprised', 'sad', 'angry', 'shy', 'thinking', 'smug', 'crying'].map((m, i) => ['Digit' + (i + 1), m]));
const typing = e => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
addEventListener('keydown', e => {
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; keys[e.code] = true; if (!e.repeat) held = { code: e.code, n: 0, quiet: 0 }; else if (held?.code === e.code) { held.n++; held.quiet = 0; } if (!e.repeat) { if (e.code === 'KeyO') settings.toggle(); else if (e.code === 'KeyH') document.body.classList.toggle('clean'); else if (e.code === 'KeyP') photo(); } if (e.code === 'Escape' && settings.open) settings.toggle(false); if (!walking) return;
  if (/^(Space|Arrow|Backspace)/.test(e.code)) e.preventDefault(); if (e.repeat) return;
  if (cafe.on && cafe.key(e.code)) { e.preventDefault(); return; }
  if (e.code === 'KeyE' && cafe.near) cafe.start(); else if (e.code === 'KeyE') { const c = cat(); if (c) { critters.pet(c); me.feel('happy'); } else me.use(); } else if (e.code === 'Space') me.jump(); else if (e.code === 'KeyV') me.view(); else if (e.code === 'KeyC') settings.apply({ slouch: !settings.slouch }); else if (FEEL[e.code]) me.feel(FEEL[e.code]);
}); addEventListener('keyup', e => { keys[e.code] = false; held = null; });
// A release can get lost when something else takes the keyboard (a list, a menu, another tab or window), so let go of everything then.
addEventListener('blur', letGo); addEventListener('contextmenu', letGo); document.addEventListener('visibilitychange', letGo); addEventListener('focusin', e => { if (typing(e)) letGo(); });
renderer.domElement.addEventListener('pointermove', e => { if (walking && e.buttons) me.look(e.movementX, e.movementY); });
renderer.domElement.addEventListener('wheel', e => { if (walking) me.zoom(e.deltaY); }, { passive: true });

/** Save what you see as a picture, without buttons. */
function photo() { render(); renderer.domElement.toBlob(b => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: `ruko-serpong-${Date.now()}.png` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }); document.body.animate([{ filter: 'brightness(1.6)' }, { filter: 'none' }], 250); }
$('settings-open').onclick = e => { settings.toggle(); e.target.blur(); };

function step(dt) {
  if (held && held.n > 2 && (held.quiet += dt) > .8) { keys[held.code] = false; held = null; } // a held key repeats itself; once it falls silent it was released
  if (walking) {
    me.update(dt); hud(); if (settings.sway) { const t = TIME.value, k = .006 + Math.min(.012, Math.abs(me.v) * .0016); camera.rotation.x += k * (Math.sin(t * .9) + .5 * Math.sin(t * 2.3 + 1)); camera.rotation.y += k * (Math.sin(t * .7 + 2) + .5 * Math.sin(t * 1.9)); camera.rotation.z += k * .6 * Math.sin(t * .8 + 4); }
  } else { orbit.update(); const t = orbit.target, [kx, kz] = keep(t.x, t.z), cx = kx - t.x, cz = kz - t.z; t.x += cx; t.z += cz; t.y = 0; camera.position.x += cx; camera.position.z += cz; camera.position.y = Math.max(4, camera.position.y); }
  const alt = camera.position.y; camera.near = walking ? .2 : Math.max(1, alt * .06); camera.far = walking ? 4000 : 9000; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  clock.update(dt); weather.update(dt, sky.snap); sky.update(dt, camera.position, sky.snap); if (Math.abs(clock.minutes - lastMinute) > 45) { people.jump(); doors.jump(); street.jump(); } lastMinute = clock.minutes; sky.snap = false; showClock();
  // Shadow box follows the view, snapped to texels so edges do not crawl.
  const dir = camera.getWorldDirection(new THREE.Vector3()), R = walking ? 80 : Math.min(1500, Math.max(150, camera.position.distanceTo(orbit.target) * 1.15)), c = walking ? new THREE.Vector3(me.x, 0, me.z).addScaledVector(dir, 45) : orbit.target.clone();
  const tx = R * 2 / sun.shadow.mapSize.x * 8; c.set(Math.round(c.x / tx) * tx, 0, Math.round(c.z / tx) * tx); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(SUN, 1500);
  const sc = sun.shadow.camera; if (sc.right !== R) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 50; sc.far = 3600; sun.shadow.bias = -Math.max(.05, R * .0012) / 3550; sun.shadow.normalBias = Math.max(.03, R * .0007); sc.updateProjectionMatrix(); }
  rain.update(dt, camera.position, dir, weather.mix.rain, drop.copy(sky.colors.haze).multiplyScalar(1.25).addScalar(.05));
  street.step(dt, walking ? me : null, people.crossing); world.update(dt, camera.position, walking ? me : null); people.update(dt); doors.update(dt); critters.update(dt); cafe.update(dt); fx.update(dt); flash(dt); audio.update(dt); build.update();
}
/** Lightning: one soft pulse, sometimes two, and thunder a moment later. */
let storm = 6, pulse = 0; function flash(dt) { pulse = Math.max(0, pulse - dt * 1.9); if (settings.flash && weather.mix.rain > .7 && (storm -= dt) < 0) { storm = 9 + Math.random() * 22; pulse = .8; audio.play.thunder(.5 + Math.random() * 2); } post.amount.flash.value = settings.flash ? pulse * pulse : 0; }
const v3 = new THREE.Vector3();
function drawLabels() {
  const used = [], max = walking ? 350 : 2600;
  for (const l of labels) { const d = Math.hypot(l.x - camera.position.x, l.y - camera.position.y, l.z - camera.position.z); v3.set(l.x, walking ? Math.min(l.y, 14) : l.y, l.z).project(camera); const X = (v3.x + 1) / 2 * innerWidth, Y = (1 - v3.y) / 2 * innerHeight; const w = l.w ||= l.el.offsetWidth; let ok = v3.z < 1 && v3.z > -1 && d < (l.cafe ? max * .55 : max) && (!walking || inSight(l)) && !used.some(u => Math.abs(u[0] - X) < (u[2] + w) / 2 + 4 && Math.abs(u[1] - Y) < 28); if (ok) used.push([X, Y, w]); l.el.style.visibility = ok ? '' : 'hidden'; if (ok) l.el.style.transform = `translate(${X - w / 2}px,${Y - 26}px)`; }
}
function render() {
  const u = ink.uniforms; u.near.value = camera.near; u.far.value = camera.far; u.haze.value = (walking ? 210 : 420 + camera.position.y * 3) * weather.mix.far; u.frame.value = settings.page ? walking ? .55 : 1 : 0; u.uClouds.value = settings.clouds && clock.hour > 5.5 && clock.hour < 18 ? Math.max(0, weather.mix.sun - .2) * Math.min(1, sun.intensity / 1.5) : 0; u.cam.value.copy(camera.position); u.iPV.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
  renderer.shadowMap.needsUpdate = drawn++ % 2 === 0; // the sun's shadows follow every other frame, lamps take turns
  renderer.setRenderTarget(rt); MASK.value = 1; renderer.render(scene, camera); MASK.value = 0; stats = { ...renderer.info.render }; shadows.render(2, last); const more = post.on; renderer.setRenderTarget(more ? post.target : null); renderer.render(qs, qc);
  if (more) { const h = clock.hour; post.render(camera, { focus: walking ? me.eye ? 5 : Math.max(1.6, me.dist) : camera.position.distanceTo(orbit.target), speed: walking ? Math.max(0, Math.min(1, (Math.abs(me.v) - 4.2) / 14)) : 0, morning: Math.max(0, 1 - Math.abs(h - 6.3) / 1.9) * (1 - weather.mix.rain) * (1 - weather.mix.heat) }); } drawLabels();
}
let lastMinute = clock.minutes, stats = {}, last = performance.now(), frames = 0, since = last;
const start = places[0] || { x: 0, z: 0 }; look(start.x, start.z, start.dist || 380, start.from); $('help').textContent = MAP_HELP;
$('labels').style.cssText = ''; document.head.append(Object.assign(document.createElement('style'), { textContent: '#labels[hidden]{display:none}' }));
renderer.setAnimationLoop(t => { const real = Math.min(1, (t - last) / 1000), dt = Math.min(.05, real); last = t; frames++; if (t - since > 500) { const f = Math.round(frames * 1000 / (t - since)); frames = 0; since = t; say('fps', f + ' fps'); $('fps').dataset.slow = f < 30; }
  if (real > dt) clock.update(real - dt); // the clock keeps real time even when drawing is slow
  TIME.value = t / 1000; step(Math.max(0, dt)); render(); });
$('load').remove();
if (import.meta.env.DEV) window.game = { ink, keys, clock, weather, sky, look, setWalk, camera, orbit, places, frame: (n = 1) => { const a = performance.now(); for (let i = 0; i < n; i++) { step(.016); render(); } renderer.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4)); return { ms: (performance.now() - a) / n, ...stats }; }, turn: (y, p = 0) => { me.yaw = y; me.pitch = p; }, blocked, keys, me, world, people, critters, fx, audio, cafe, doors, settings, post, build, library, instance, TIME, cars: street.cars, street, nearestStreet, step };
