// Street cats and sparrows. Cats stroll, sit, wash, nap and run from running feet or rain; press E next to one to pet it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sketchMaterial } from './style.js';
import { tint } from './props.js';
import { at, sd, way } from './plaza.js';

const mat = sketchMaterial({ vertexColors: true, wash: .05, hatch: .1, side: THREE.DoubleSide }), rnd = (a, b) => a + Math.random() * (b - a), one = l => l[Math.floor(Math.random() * l.length)], turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, k);
const egg = (x, y, z, a, b, c, n = 18) => new THREE.SphereGeometry(1, n, Math.round(n * .7)).scale(a, b, c).translate(x, y, z);
function mesh(list) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = m.receiveShadow = true; return m; }
/** Colour each corner of a shape by where it is. */
function paint(g, f) { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); const P = g.attributes.position, a = new Float32Array(P.count * 3), c = new THREE.Color(); for (let i = 0; i < P.count; i++) { c.set(f(P.getX(i), P.getY(i), P.getZ(i))); a.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }

// Coats: [name, colour of a spot on the body, colour on the head, paws, tail].
const COATS = [
  { name: 'Oyen', base: '#e8943a', dark: '#c26a22', light: '#fff1d8', tabby: 1, eye: '#7a9a3a' }, { name: 'Belang', base: '#f6efe0', dark: '#e08a36', light: '#fffaf0', patch: '#4a4048', eye: '#c98a2c' },
  { name: 'Abu', base: '#9a9fa8', dark: '#70757f', light: '#eceef0', tabby: 1, eye: '#d9b23a' }, { name: 'Hitam', base: '#3a363f', dark: '#2c2930', light: '#3a363f', eye: '#e3c23a' },
  { name: 'Putih', base: '#f8f3e8', dark: '#efe4d0', light: '#fffdf6', eye: '#6aa3c0' }, { name: 'Telon', base: '#f4ead8', dark: '#3f3840', light: '#fffaf0', patch: '#d9863a', eye: '#8a9a3a' },
];
const coat = (c, seed) => (x, y, z) => { if (c.tabby) { if (y < .125 && Math.abs(x) < .06) return c.light; return Math.sin(z * 62 + Math.abs(x) * 18) > .45 && y > .15 ? c.dark : c.base; } if (c.patch) { const n = Math.sin(x * 31 + seed) + Math.sin(z * 23 + seed * 2.3) + Math.sin(y * 27 + seed * 1.7); return n > 1.1 ? c.patch : n < -1.1 ? c.dark : c.base; } return c.base; };
function makeCat(c, n) {
  const skin = coat(c, n * 1.9 + 1), root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), legs = [], tail = []; root.add(body); root.userData.cat = true;
  body.position.y = .17; body.add(mesh([paint(egg(0, 0, .0, .078, .078, .15), (x, y, z) => skin(x, y + .17, z)), paint(egg(0, .012, .1, .07, .07, .075), (x, y, z) => skin(x, y + .17, z))]));
  head.position.set(0, .085, .16); body.add(head); const face = (x, y, z) => c.tabby ? z > .045 && y < -.005 ? c.light : Math.abs(x) < .05 && y > .035 && Math.sin(x * 190) > .2 ? c.dark : c.base : c.patch ? x > .012 && y > -.01 ? c.patch : x < -.03 && y > .01 ? c.dark : c.base : c.base;
  const ear = s => paint(new THREE.ConeGeometry(.032, .062, 4).rotateY(Math.PI / 4).scale(1, 1, .55).rotateZ(-.28 * s).translate(.05 * s, .082, 0), () => c.patch ? s > 0 ? c.patch : c.dark : c.tabby ? c.dark : c.base), inner = s => tint(new THREE.ConeGeometry(.018, .04, 3).scale(1, 1, .4).rotateZ(-.28 * s).translate(.049 * s, .078, .012), '#e8a6a0');
  head.add(mesh([paint(egg(0, 0, 0, .092, .076, .078, 22), face), ear(1), ear(-1), inner(1), inner(-1), paint(egg(.017, -.024, .068, .024, .018, .018), () => c.light), paint(egg(-.017, -.024, .068, .024, .018, .018), () => c.light), tint(egg(0, -.01, .086, .0085, .006, .005, 8), '#d97a78'), ...[1, -1].flatMap(s => [0, 1].map(i => tint(new THREE.BoxGeometry(.05, .0018, .0018).rotateZ((i ? -.16 : .12) * s).translate(.062 * s, -.022 - i * .007, .066), c.name === 'Hitam' ? '#8a8590' : '#8a7a70')))]));
  const eyes = new THREE.Group(); eyes.position.set(0, .006, .069); head.add(eyes); eyes.add(mesh([1, -1].flatMap(s => [tint(egg(.037 * s, 0, 0, .017, .019, .01, 12), c.eye), tint(egg(.037 * s, 0, .006, .008, .015, .006, 10), '#1c1820'), tint(egg(.041 * s, .007, .0115, .004, .004, .003, 6), '#ffffff')])));
  const shut = mesh([1, -1].map(s => tint(new THREE.TorusGeometry(.014, .0025, 4, 10, Math.PI).rotateZ(Math.PI).translate(.037 * s, 0, .008), '#3a2c30'))); shut.position.copy(eyes.position); shut.visible = false; head.add(shut);
  for (const [x, z] of [[.042, .095], [-.042, .095], [.046, -.085], [-.046, -.085]]) { const l = new THREE.Group(); l.position.set(x, -.03, z); l.add(mesh([paint(new THREE.CapsuleGeometry(.0235, .085, 3, 8).translate(0, -.06, 0), () => c.dark === '#3f3840' ? c.base : c.base), tint(egg(0, -.123, .01, .026, .017, .034, 10), c.light)])); body.add(l); legs.push(l); }
  let p = body, k = [0, .03, -.145]; for (let i = 0; i < 4; i++) { const t = new THREE.Group(); t.position.set(...k); t.add(mesh([tint(new THREE.CapsuleGeometry(.017 - i * .0015, .05, 3, 8).rotateX(Math.PI / 2).translate(0, 0, -.03), i % 2 || i === 3 ? c.dark : c.base)])); p.add(t); tail.push(t); p = t; k = [0, 0, -.058]; }
  return { root, body, head, eyes, shut, legs, tail, name: c.name };
}
/** Joint angles of each pose: how high the body is, its tilt, the legs, the head and the tail. */
const POSE = { stand: { y: .17, tilt: 0, legs: [0, 0, 0, 0], head: [0, .085, .16, 0], tail: [.9, .35, .2, .1] }, sit: { y: .155, tilt: -.85, legs: [.85, .85, -.55, -.55], head: [0, .09, .135, .85], tail: [-.3, -.3, -.2, 0] }, nap: { y: .075, tilt: 0, legs: [-1.5, -1.5, 1.5, 1.5], head: [.02, .02, .17, .35], tail: [0, 0, 0, 0] }, wash: { y: .155, tilt: -.85, legs: [-1.15, .85, -.55, -.55], head: [.02, .075, .145, 1.15], tail: [-.3, -.3, -.2, 0] } };

export function createCritters({ scene, world, people, weather, clock, me, camera, fx }) {
  const nav = people.nav, root = new THREE.Group(); scene.add(root);
  const HOMES = [[28.1, 1], [21.9, 11.6], [7.4, 1.1], [33, 12.4], [-4.3, 4.8], [14.6, 15.9]];
  const cats = COATS.map((c, i) => { const q = makeCat(c, i), [s, d] = HOMES[i], [x, z] = at(s, d); root.add(q.root); const size = [1.25, 1.1, 1.2, 1.15, 1.05, 1.1][i]; q.root.scale.setScalar(size); return Object.assign(q, { home: [s, d], x, z, y: world.floorAt(x, z, .3), h: rnd(0, 6), v: 0, pose: one(['sit', 'nap']), mix: { ...structuredClone(POSE.sit) }, left: rnd(3, 20), path: [], t: rnd(0, 9), calm: 0, love: 0, size }); });
  const settle = c => { const night = clock.hour > 21 || clock.hour < 5, hot = clock.hour > 11 && clock.hour < 15; c.pose = Math.random() < (night ? .5 : hot ? .6 : .25) ? 'nap' : one(['sit', 'sit', 'wash', 'stand']); c.left = { nap: rnd(25, 80), sit: rnd(6, 22), wash: rnd(4, 9), stand: rnd(2, 5) }[c.pose]; };
  function goTo(c, s, d, run) { const p = nav.ready && nav.path(sd(c.x, c.z), [s, d], Math.random()); if (!p) return settle(c); c.path = p.map(q => at(...q)); c.run = run; c.pose = 'walk'; }
  const api = {
    cats, root,
    /** The cat within reach of a point, if any. */
    close(x, z, r = 1.1) { let best = null, b = r; for (const c of cats) { const d = Math.hypot(c.x - x, c.z - z); if (d < b) { b = d; best = c; } } return best; },
    pet(c) { c.love = 3.2; c.path = []; c.pose = c.pose === 'nap' ? 'nap' : 'sit'; c.left = rnd(8, 16); c.calm = 30; api.onMeow?.(c, true); },
    update(dt) {
      const rain = weather.mix.rain > .35;
      for (const c of cats) {
        c.t += dt; c.calm = Math.max(0, c.calm - dt); c.love = Math.max(0, c.love - dt); const D = Math.hypot(camera.position.x - c.x, camera.position.z - c.z);
        if (me.shown) { const dx = c.x - me.x, dz = c.z - me.z, d = Math.hypot(dx, dz); if (!c.calm && (me.on ? d < 5 && Math.abs(me.v) > 2 : d < 2.6 && me.v > 3.6) && !c.run) { const [s, e] = sd(c.x + dx / (d || 1) * 6, c.z + dz / (d || 1) * 6); goTo(c, Math.max(-5, Math.min(40, s)), Math.max(.4, Math.min(17, e)), true); api.onMeow?.(c); } }
        if (rain && !c.dry && world.roof(c.x, c.z) === 0) { c.dry = true; goTo(c, Math.max(-1.5, Math.min(36.5, c.home[0] + rnd(-2, 2))), rnd(.3, 1), true); } if (!rain) c.dry = false;
        if (c.pose === 'walk') {
          const q = c.path[0]; if (!q) { c.run = false; c.v = 0; settle(c); } else { const dx = q[0] - c.x, dz = q[1] - c.z, d = Math.hypot(dx, dz); if (d < .15) c.path.shift(); else { const want = c.run ? 3.4 : .75; c.v += (want - c.v) * Math.min(1, dt * 5); c.h = turn(c.h, Math.atan2(dx, dz), dt * 8); c.x += Math.sin(c.h) * c.v * dt; c.z += Math.cos(c.h) * c.v * dt; } if ((c.lost = (c.lost || 0) + dt) > 40) { c.path = []; c.lost = 0; } }
        } else { c.v = 0; c.lost = 0; if ((c.left -= dt) < 0) { if (Math.random() < .55 && !rain) { const [s, d] = c.home; goTo(c, Math.max(-5.5, Math.min(40.5, s + rnd(-9, 9))), Math.max(.35, Math.min(17, d + rnd(-6, 6)))); } else settle(c); if (Math.random() < .25) api.onMeow?.(c); } }
        if (D > 90) { c.root.visible = false; continue; } c.root.visible = true;
        c.y += Math.max(-2 * dt, Math.min(2 * dt, world.floorAt(c.x, c.z, c.y + .05) - c.y)); c.root.position.set(c.x, c.y, c.z); c.root.rotation.y = c.h;
        // Blend towards the pose; legs swing in diagonal pairs when walking.
        const to = POSE[c.pose] || POSE.stand, m = c.mix, k = Math.min(1, dt * 6), ph = c.t * (c.run ? 17 : 9), sw = c.pose === 'walk' ? c.run ? .85 : .5 : 0, mv = (a, b) => a + (b - a) * k; m.y = mv(m.y, to.y); m.tilt = mv(m.tilt, to.tilt); m.legs = m.legs.map((v, i) => mv(v, to.legs[i])); m.head = m.head.map((v, i) => mv(v, to.head[i])); m.tail = m.tail.map((v, i) => mv(v, to.tail[i]));
        c.body.position.y = m.y + (sw ? Math.abs(Math.sin(ph)) * .008 : Math.sin(c.t * 2) * .0015); c.body.rotation.x = m.tilt; c.legs.forEach((l, i) => l.rotation.x = m.legs[i] + sw * Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)));
        c.head.position.set(m.head[0], m.head[1], m.head[2]); let look = 0; if (me.shown && c.pose !== 'walk') { const a = Math.atan2(me.x - c.x, me.z - c.z) - c.h, d = Math.hypot(me.x - c.x, me.z - c.z); if (d < 4.5) look = Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)))); } c.look = (c.look || 0) + (look - (c.look || 0)) * k;
        c.head.rotation.set(m.head[3] + (c.pose === 'wash' ? Math.sin(c.t * 7) * .12 : 0) - (c.love > 0 ? .15 : 0), c.pose === 'nap' ? .5 : c.look, c.love > 0 ? Math.sin(c.t * 3) * .18 : 0, 'YXZ'); if (c.pose === 'wash') c.legs[0].rotation.x += Math.sin(c.t * 7) * .15;
        const closed = c.pose === 'nap' || c.pose === 'wash' || c.love > 0 || c.t % 4.3 < .13; c.eyes.visible = !closed; c.shut.visible = closed;
        c.tail.forEach((t, i) => { t.rotation.x = m.tail[i]; t.rotation.y = c.pose === 'nap' ? .75 : c.pose === 'sit' || c.pose === 'wash' ? (i ? .4 : .2) + Math.sin(c.t * 1.6 + i) * .12 : Math.sin(c.t * 2.2 - i * .7) * .22; });
        if (c.love > 0 && fx && Math.random() < dt * 3) fx.heart(c.x + rnd(-.1, .1), c.y + .42, c.z + rnd(-.1, .1)); if (c.pose === 'nap' && fx && D < 14 && Math.random() < dt * .5) fx.zzz(c.x, c.y + .3, c.z);
      }
      birds(dt, rain);
    },
  };

  // ---------- sparrows: peck on the paving, fly off together when someone comes near ----------
  const wing = s => { const g = new THREE.Group(); g.add(mesh([tint(new THREE.BoxGeometry(.06, .006, .05).translate(.03 * s, 0, 0), '#8a5f40'), tint(new THREE.BoxGeometry(.03, .005, .035).translate(.07 * s, 0, -.006), '#5a4034')])); g.position.set(.02 * s, .055, 0); return g; };
  const flock = Array.from({ length: 7 }, () => { const o = new THREE.Group(), b = mesh([tint(egg(0, .045, 0, .028, .028, .042, 10), '#a87a54'), tint(egg(0, .036, .012, .022, .02, .03, 8), '#efe0c4'), tint(egg(0, .075, .034, .021, .02, .021, 10), '#7a4a34'), tint(new THREE.ConeGeometry(.006, .018, 5).rotateX(Math.PI / 2).translate(0, .073, .062), '#4a4038'), tint(new THREE.BoxGeometry(.016, .006, .05).translate(0, .045, -.055), '#6b4836')]), w = [wing(1), wing(-1)]; o.add(b, ...w); o.scale.setScalar(1.35); root.add(o); return { o, w, x: 0, y: 0, z: 0, h: 0, t: rnd(0, 9), hop: 0 }; });
  const SPOTS = [[16, 11.5], [26, 11], [6, 11.5], [34, 9], [-3.5, 6.5], [20, 29], [3, 8.5]]; let spot = null, up = 0, rest = 0;
  function land() { spot = one(SPOTS.filter(s => s !== spot && Math.hypot(...at(...s).map((v, i) => v - (i ? me.z : me.x))) > 7)); up = 0; flock.forEach(b => { [b.tx, b.tz] = at(spot[0] + rnd(-1.4, 1.4), spot[1] + rnd(-1, 1)); b.fx = b.x; b.fz = b.z; b.k = -rnd(0, .25); }); } land(); flock.forEach(b => { b.x = b.tx; b.z = b.tz; b.k = 1; });
  function birds(dt, rain) {
    const night = clock.hour < 5.6 || clock.hour > 18.2, off = night || rain; if (off && up <= 0 && spot) { spot = null; flock.forEach(b => { b.fx = b.x; b.fz = b.z; b.tx = b.x + rnd(-30, 30); b.tz = b.z + rnd(-30, 30); b.k = -rnd(0, .3); b.away = true; }); } if (!off && !spot) { flock.forEach(b => { b.away = false; b.x += rnd(-9, 9); }); land(); }
    if (spot && (rest -= dt) < 0) { rest = .3; const scare = [...(me.shown ? [me] : []), ...people.all, ...cats].some(p => flock.some(b => b.k >= 1 && Math.hypot(p.x - b.x, p.z - b.z) < (p === me ? 2.4 : 1.1))) ; if (scare && flock.every(b => b.k >= 1)) { land(); api.onBirds?.(flock[0]); } }
    for (const b of flock) { b.t += dt;
      if (b.k < 1) { b.k = Math.min(1, b.k + dt / (b.away ? 5 : 2.6)); const k = Math.max(0, b.k), e = k * k * (3 - 2 * k); b.x = b.fx + (b.tx - b.fx) * e; b.z = b.fz + (b.tz - b.fz) * e; b.y = b.away ? e * 26 : Math.sin(k * Math.PI) * 4.2; if (k > 0) b.h = Math.atan2(b.tx - b.fx, b.tz - b.fz); const f = Math.sin(b.t * 42) * 1.1; b.w[0].rotation.z = f; b.w[1].rotation.z = -f; b.o.rotation.x = 0; if (b.k >= 1) b.y = 0; }
      else if (!b.away) { b.w[0].rotation.z = -1.25; b.w[1].rotation.z = 1.25; b.w[0].rotation.y = .9; b.w[1].rotation.y = -.9; b.hop -= dt; if (b.hop < -.3) { b.hop = rnd(.3, 1.8); b.h += rnd(-1.4, 1.4); } if (b.hop < 0) { b.x += Math.sin(b.h) * .35 * dt; b.z += Math.cos(b.h) * .35 * dt; b.y = Math.sin(-b.hop / .3 * Math.PI) * .05; b.o.rotation.x = 0; } else { b.y = 0; b.o.rotation.x = Math.sin(b.t * 9) > .3 ? .7 : 0; } }
      b.o.visible = !(b.away && b.k >= 1); b.o.position.set(b.x, .045 + b.y, b.z); b.o.rotation.y = b.h; }
  }
  return api;
}
