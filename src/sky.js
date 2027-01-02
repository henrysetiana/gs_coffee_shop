// Day, night and weather: where the sun and moon are, the colours of sky and light, and every lamp on the map.
import * as THREE from 'three';
import { LIT } from './style.js';
import { SHOPS } from './plaza.js';

const C = h => new THREE.Color(h), mix = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Hour: colours of the sky (top, horizon, glow near the sun), clouds (lit, shaded), haze, sunlight, light from above and below, and how bright it all is.
const KEY = ['zen', 'hor', 'glow', 'cloud', 'shade', 'haze', 'sun', 'above', 'below'], N = ['#0c1538', '#26366a', '#2b3a70', '#46548a', '#1d2853', '#27355f', '#ff9a58', '#8fa4f0', '#5c5f9c'], D = ['#7cbce7', '#e7f3f3', '#ffeedb', '#fffcf3', '#ced7ec', '#e7f2e7', '#ffeed0', '#e2e9ff', '#ecd2b0'];
const HOURS = [
  [0, N, 0, .56, .32], [4.9, N, 0, .56, .32],
  [5.7, ['#3a4c8c', '#e8a894', '#ffb27a', '#f2b4a4', '#6f6ea2', '#9a95ba', '#ff9a58', '#b8b0e4', '#a08c98'], .2, 1, .55],
  [6.6, ['#73a4de', '#ffdfb6', '#ffc37d', '#ffe9d0', '#b9add0', '#eadfcc', '#ffc389', '#e4dcf4', '#e8c8a8'], 1.7, 1.45, .85],
  [8.5, D, 2.45, 1.75, 1], [15, D, 2.45, 1.75, 1],
  [16.7, ['#74a9d8', '#ffe4b6', '#ffcb80', '#fff0d0', '#c8b8d2', '#f2e6ca', '#ffd08a', '#ece2f0', '#ecc8a0'], 2.3, 1.6, .95],
  [17.7, ['#556db4', '#ffa673', '#ff8450', '#ffb98f', '#8f6fa8', '#dea892', '#ff9a58', '#d8bfe0', '#d8a088'], 1.5, 1.25, .72],
  [18.5, ['#28346f', '#9a6a9e', '#e0705f', '#8f6f9f', '#3d3d74', '#665a8e', '#ff9a58', '#a49cdc', '#806a94'], 0, .92, .46],
  [19.4, N, 0, .56, .32], [24, N, 0, .56, .32],
].map(([h, c, sun, sky, level]) => ({ h, c: c.map(C), sun, sky, level }));

/** `edge`: how little noise it takes to make a cloud. `grey`: how much colour the sky loses. */
export const WEATHER = {
  sunny: { title: 'Sunny', edge: .58, grey: 0, dim: 1, sun: 1, sky: 1, rain: 0, heat: 0, far: 1, deg: 0 },
  hot: { title: 'Hot', edge: .68, grey: 0, dim: 1, sun: 1.14, sky: 1.04, rain: 0, heat: 1, far: 1, deg: 4 },
  cloudy: { title: 'Cloudy', edge: .3, grey: .6, dim: .94, sun: .2, sky: .98, rain: 0, heat: 0, far: .8, deg: -2 },
  rain: { title: 'Rain', edge: .14, grey: .85, dim: .74, sun: .03, sky: .86, rain: 1, heat: 0, far: .5, deg: -5 },
};
const PARTS = ['edge', 'grey', 'dim', 'sun', 'sky', 'rain', 'heat', 'far'];

export function createWeather(clock, saved = {}) {
  let now = WEATHER[saved.now] ? saved.now : 'sunny', auto = saved.auto !== false, until = Number.isFinite(saved.until) ? saved.until : clock.minutes + 120, next = null, wet = now === 'rain' ? 1 : 0, last = clock.minutes;
  const s = Object.fromEntries(PARTS.map(k => [k, WEATHER[now][k]]));
  function change() {
    const h = until / 60 % 24, day = h > 6 && h < 17, w = { sunny: 4, hot: h > 9 && h < 15 ? 3 : 0, cloudy: 2.5, rain: h > 12 && h < 19 ? 3 : 1.2 }; w[now] = 0;
    let to = next; if (!to) { let r = Math.random() * Object.values(w).reduce((a, b) => a + b); for (const k in w) if ((r -= w[k]) <= 0) { to = k; break; } to ||= 'sunny'; } next = null;
    if (to === 'rain' && now !== 'cloudy') { next = 'rain'; to = 'cloudy'; until += 30; } else until += to === 'rain' ? 60 + Math.random() * 90 : day ? 90 + Math.random() * 120 : 150 + Math.random() * 150; // clouds gather before it rains
    now = to;
  }
  const weather = {
    kinds: WEATHER, mix: s, get now() { return now; }, get auto() { return auto; }, set auto(v) { auto = v; until = clock.minutes + 90; next = null; }, get wet() { return wet; }, get saved() { return { now, auto, until }; },
    set(k) { if (WEATHER[k]) { now = k; auto = false; next = null; } },
    degrees: h => Math.round(25 + 7 * Math.max(0, Math.sin((h - 7) / 12 * Math.PI)) + (h > 7 && h < 18 || WEATHER[now].deg < 0 ? WEATHER[now].deg : 0)),
    update(dt, snap) {
      if (auto && clock.minutes > until + 600) until = clock.minutes; if (auto) for (let i = 0; i < 9 && clock.minutes >= until; i++) change();
      const k = snap ? 1 : Math.min(1, dt / 2.2); for (const p of PARTS) s[p] += (WEATHER[now][p] - s[p]) * k;
      const m = clock.minutes - last; last = clock.minutes; wet = snap ? s.rain : cl(wet + dt * .16 * s.rain - (s.rain < .3 ? Math.max(0, m) / 80 : 0)); // the ground dries in a bit over an hour
    },
  };
  return weather;
}

/** Shops have their lights on while they are open, and a little before and after. Ceiling panels (LIT.lights.y) follow the café, the only closed shop you can look into. */
const lit = (k, h) => !SHOPS[k] || h > SHOPS[k].hours[0] - .25 && h < SHOPS[k].hours[1] + .25, TAU = Math.PI * 2, MAX = 28;
const head = (r, power, angle, more) => ({ r, col: '#fff0cc', power, dir: [0, -.13, .99], cos: Math.cos(angle * Math.PI / 180), ...more }), CAR = head(20, 6, 30), BIKE = head(16, 5, 26, { halo: .35 });
export function createSky({ camera, scene, ink, renderer, clock, weather, world, cars, me, shadows }) {
  const above = new THREE.HemisphereLight('#fff', '#fff', 1), sun = new THREE.DirectionalLight('#fff', 1), dir = new THREE.Vector3(), c = Object.fromEntries(KEY.map(k => [k, new THREE.Color()])), g = new THREE.Color(), MOON = C('#b4c6ff'), HOT = C('#ffe3a8');
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 2.4; sun.shadow.intensity = .86; scene.add(above, sun, sun.target);
  const u = ink.uniforms, lamps = new Map(), P = u.lampP.value, K = u.lampC.value, A = u.lampD.value, E = u.lampE.value, sunDir = u.uSun.value, moonDir = u.uMoon.value;
  const grey = (col, k, d) => { const l = col.r * .3 + col.g * .59 + col.b * .11; return col.lerp(g.setRGB(l * .88, l * .94, l * 1.04), k).multiplyScalar(d); };
  const sky = { sun, dir, dark: 0, level: 1, colors: c,
    update(dt, cam, snap) {
      const h = clock.hour, w = weather.mix; let i = 0; while (HOURS[i + 1].h <= h && i < HOURS.length - 2) i++; const a = HOURS[i], b = HOURS[i + 1], t = (h - a.h) / (b.h - a.h);
      KEY.forEach((k, n) => c[k].copy(a.c[n]).lerp(b.c[n], t)); for (const k of ['zen', 'hor', 'glow', 'cloud', 'shade', 'haze']) grey(c[k], w.grey * (k === 'glow' ? 1 : .9), k === 'shade' ? mix(1, .72, w.grey) : mix(1, .8, w.grey * w.grey)); grey(c.above, w.grey * .5, 1); grey(c.below, w.grey * .5, 1);
      // Up in the east at 6, overhead around noon, down in the west at 18. The moon follows half a day later.
      const turn = (h - 6) / 24 * TAU, arc = (o, q) => o.set(Math.cos(q), Math.sin(q), -.42).normalize(); arc(sunDir, turn); arc(moonDir, turn + Math.PI);
      const day = sunDir.y > 0 && h > 5 && h < 18.4; dir.copy(day ? sunDir : moonDir); dir.y = Math.max(.17, dir.y); dir.normalize();
      const rise = sm(0, .12, sunDir.y), moon = sm(0, .3, moonDir.y) * (1 - w.grey * .8);
      if (day) { sun.color.copy(c.sun).lerp(HOT, w.heat * .35); sun.intensity = mix(a.sun, b.sun, t) * w.sun * rise; } else { sun.color.copy(MOON); sun.intensity = .95 * moon; }
      above.color.copy(c.above); above.groundColor.copy(c.below); above.intensity = mix(a.sky, b.sky, t) * w.sky;
      sky.level = mix(a.level, b.level, t) * w.dim; const dark = sky.dark = 1 - sky.level, night = sm(.5, .66, 1 - mix(a.level, b.level, t));
      // Shared by all painted materials: how strong the light is, and what is switched on.
      LIT.level.value = sky.level; LIT.ambient.value.copy(c.above).multiplyScalar(mix(.52, 1, sm(.3, .95, sky.level))); g.setRGB(1, 1, 1); LIT.ambient.value.lerp(g, sm(.7, 1, sky.level));
      const on = sm(.38, .5, dark), late = h < 5 ? 0 : h > 22 ? cl((23.4 - h) / 1.4) : 1; LIT.lights.value.set(on, on * (lit('kopi', h) ? 1 : 0), on * late, on * (h >= 17 ? cl(1.25 - (h - 18) * .16, .08, .72) : h < 4.5 ? .07 : .3));
      LIT.wet.value = weather.wet; LIT.rain.value = w.rain; LIT.mirror.value.copy(c.hor).lerp(c.zen, .35);
      for (const k of ['zen', 'hor', 'glow', 'cloud', 'shade', 'haze']) u[k === 'cloud' ? 'uCloud' : k === 'shade' ? 'uShade' : 'u' + k[0].toUpperCase() + k.slice(1)].value.copy(c[k]);
      u.uLevel.value = sky.level; u.uNight.value = night; u.uEdge.value = w.edge; u.uRain.value = w.rain; u.uHeat.value = w.heat * sm(8, 11, h) * (1 - sm(15.5, 17.5, h)); u.uWin.value = on;
      light(dt, cam, h, dark, snap);
    } };
  const view = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere();
  /** Can this lamp change anything in the picture? Counts what it lights, its glow and beam, and its mirror image in a wet street. */
  function inView(q, cam) {
    const room = q.l.room, D = Math.hypot(q.x - cam.x, q.y - cam.y, q.z - cam.z); ball.center.set(q.x, q.y, q.z); ball.radius = room ? Math.hypot(...room) * q.size + .2 : Math.max(q.r, q.l.beam ? 13 : 0, 2.5 + .08 * D);
    if (view.intersectsSphere(ball)) return true; if (room || !q.l.halo || weather.wet < .01) return false; ball.center.y = -q.y; ball.radius = 2 + .45 * D; return view.intersectsSphere(ball);
  }
  /** Every lamp near the camera, each with its own moment to switch on. */
  function light(dt, cam, h, dark, snap) {
    const list = [], nearby = me?.shown ? me : cam;
    const put = (key, l, x, y, z, yaw, size, want) => { const D = Math.hypot(x - cam.x, y - cam.y, z - cam.z); if (D > (l.seen || 150)) return; let s = lamps.get(key); if (!s) lamps.set(key, s = { v: want, c: new THREE.Color(l.col) }); s.v = snap ? want : s.v + (want - s.v) * Math.min(1, dt * 5); if (s.v < .01) return; const C = Math.cos(yaw), S = Math.sin(yaw), d = l.dir; list.push({ l, key, near: D - l.r * size + (l.seen && D > 8 ? 30 : 0), me: Math.hypot(x - nearby.x, z - nearby.z), x, y, z, r: l.r * size, c: s.c, p: s.v * l.power, yaw, size, cos: l.cos, dir: d && [d[0] * C + d[2] * S, d[1], d[2] * C - d[0] * S] }); };
    for (const it of world.items) {
      if (!it.obj || !it.lamps?.length && me?.on !== it) continue; const o = it.obj, s = o.scale.x, yaw = o.rotation.y, C = Math.cos(yaw), S = Math.sin(yaw), id = it.id ||= Math.random(), own = .4 + .1 * (id * 7 % 1);
      it.lamps.forEach((l, n) => { const [x, y, z] = l.at, open = !l.shop || l.shop === 'always' || lit(l.shop, h); put(id + n * 2, l, o.position.x + (x * C + z * S) * s, o.position.y + y * s, o.position.z + (z * C - x * S) * s, yaw, s, open ? dark > own ? 1 : l.room ? .22 : 0 : 0); });
      if (me?.on === it) put('me', it.drive.kind === 'bike' ? BIKE : CAR, o.position.x + S * it.box.max.z * s, o.position.y + it.box.max.y * s * .45, o.position.z + C * it.box.max.z * s, yaw, 1, +(dark > .36));
    }
    cars.forEach((q, n) => { if (q.x !== undefined) put('c' + n, q.bike ? BIKE : CAR, q.x - Math.sin(q.a) * (q.front + .1), .62, q.z - Math.cos(q.a) * (q.front + .1), q.a + Math.PI, 1, +(dark > .36)); });
    list.sort((a, b) => a.near - b.near); const n = Math.min(MAX, list.length), tile = shadows.assign(list.slice(0, n).filter(q => q.l.cast && q.me < 26).sort((a, b) => a.me - b.me));
    view.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); let i = 0; // the drawing works through every lamp for every pixel, so leave out those that do not show
    for (let j = 0; j < n; j++) { const q = list[j]; if (!inView(q, cam)) continue; const fade = list.length > MAX && j > MAX - 5 ? (MAX - j) / 5 : 1, room = q.l.room, k = q.p * fade; P[i].set(q.x, q.y, q.z, q.r); K[i].set(q.c.r * k, q.c.g * k, q.c.b * k, (q.l.halo || 0) / q.l.power); if (room) A[i].set(room[0] * q.size, room[1] * q.size, room[2] * q.size, q.yaw); else A[i].set(...q.dir, q.cos); E[i].set(tile(q.key), q.l.beam || 0, room ? 1 : 0, cl((26 - q.me) / 6)); i++; }
    u.lampN.value = i;
  }
  return sky;
}
