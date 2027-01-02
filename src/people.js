// Life on the street: who is out at which hour, where they go, and how they get there.
// A visit is written as a small script (a generator): walk here, queue, wait, sit, go home. Nobody here is saved with the scene.
import * as THREE from 'three';
import { clipsOf, instance, library, setPose } from './assets.js';
import { CAST } from './chibi.js';
import { createNav, EXITS } from './nav.js';
import { at, isOpen, isUp, onRoad, sd, SHOPS, STAIRS, way, ZEBRA } from './plaza.js';
import { newBag, newCup, newUmbrella } from './props.js';

const rnd = (a, b) => a + Math.random() * (b - a), one = l => l[Math.floor(Math.random() * l.length)], turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, k);
// Passers-by: [outfit, face, hair, skin, hair colour, extras, main colour]. `f` and `m` by hair; a colour starting with h is a headscarf.
const SKIN = ['#f6c9a2', '#e6b085', '#d99e70', '#eab88c', '#f9d3b4', '#cf9468'], DARK = ['#3f3a48', '#4a3832', '#5b3f4c', '#3a2a2a', '#54362f', '#6a4436'];
const LOOKS = [
  ['sma', 'oval', 'crew', 1, ['pack']], ['sma', 'square', 'messy', 1, ['packBlue']], ['sma', 'round', 'braid', 0, ['packPink']], ['sma', 'pear', 'bob', 0, ['pack', 'glasses']], ['sma', 'oval', '#f6f3ea', 0, ['packBlue']],
  ['smp', 'oval', 'under', 1, ['packBlue']], ['smp', 'round', 'pony', 0, ['pack']], ['smp', 'square', 'curly', 1, ['pack']], ['smp', 'round', '#f6f3ea', 0, ['packPink']],
  ['office', 'square', 'parted', 1, []], ['office', 'oval', 'crew', 1, ['glasses']], ['office', 'pear', 'bun', 0, ['glasses']], ['office', 'round', 'bob', 0, ['sling']], ['office', 'oval', '#c9a9b8', 0, []], ['batik', 'oval', 'parted', 1, ['glasses']], ['batik', 'round', '#8a6a9c', 0, ['sling']],
  ['casual', 'square', 'spiky', 1, []], ['casual', 'round', 'pony', 0, ['sling']], ['hoodie', 'pear', 'curtain', 1, [], '#5f8fa8'], ['hoodie', 'oval', 'bun', 0, ['glasses'], '#e59a9a'], ['hoodie', 'round', 'curly', 1, [], '#6f9a5a'], ['muslim', 'round', '#6f8fa8', 0, ['sling'], '#e6e0f0'], ['muslim', 'oval', 'crew', 1, ['peci']],
  ['holiday', 'pear', 'messy', 1, ['cap']], ['sport', 'oval', 'crew', 1, ['cap']], ['sport', 'round', 'pony', 0, ['cap']], ['ojol', 'round', 'under', 1, []], ['ojol', 'square', 'low', 0, []],
];
const MOODS_OF = { sma: ['excited', 'talking', 'happy', 'neutral', 'sleepy'], smp: ['excited', 'happy', 'neutral', 'thinking'], office: ['focused', 'neutral', 'worried', 'thinking', 'annoyed'], sport: ['focused', 'excited', 'neutral'], holiday: ['happy', 'excited', 'calm'] };
const SLOUCH = [1, 3, 10, 18, 26]; // these passers-by hunch forward a little
const WEAR = LOOKS.map(([wear, face, hair, male, extras, main], i) => { const id = 'walker-' + i; CAST[id] = { title: 'Passer-by', hidden: true, face, wear, ...(SLOUCH.includes(i) ? { posture: 'slouch' } : {}), ...(hair[0] === '#' ? { hijab: hair } : { style: hair }), ...(male ? { male: 1 } : {}), ...(main ? { main } : {}), ...(wear === 'smp' ? { size: .92 } : wear === 'office' ? { size: rnd(1, 1.05) } : {}), extras, skin: SKIN[i * 5 % 6], hair: DARK[i * 7 % 6], iris: '#6b4630', rest: MOODS_OF[wear] || ['neutral', 'calm', 'thinking', 'happy'], near: ['neutral', 'smile', 'surprised'] }; return wear; });

/** How many people are about at each hour (0-24), and how likely each kind of person is. */
const BUSY = [1, 1, 0, 0, 1, 2, 7, 10, 8, 6, 7, 11, 13, 11, 9, 10, 11, 12, 11, 9, 8, 5, 3, 2], busy = h => { const i = Math.floor(h) % 24, t = h % 1; return BUSY[i] * (1 - t) + BUSY[(i + 1) % 24] * t; };
const bell = (h, m, w) => Math.exp(-(((h - m) / w) ** 2));
const KIND = { sma: h => 5 * bell(h, 6.7, .9) + 4 * bell(h, 15, 1.2), smp: h => 5 * bell(h, 6.6, .8) + 4 * bell(h, 14, 1.1), office: h => 3 * bell(h, 8, 1) + 6 * bell(h, 12.3, 1) + 4 * bell(h, 17.7, 1.2), batik: h => 1.5 * bell(h, 12.3, 1.5) + .5, sport: h => 4 * bell(h, 6, 1) + 3 * bell(h, 17, 1), ojol: h => .5 + bell(h, 12, 2) + bell(h, 19, 2), casual: h => h > 7 && h < 23 ? 1.2 : .5, hoodie: h => h > 16 || h < 4 ? 1.6 : .7, muslim: h => 1, holiday: h => h > 9 && h < 21 ? 1 : 0 };
/** People who are part of the scene go home at night: [from, to] by outfit. */
const SHIFT = { sma: [6.1, 17.2], smp: [6, 15.6], office: [7.2, 20.5], barista: [6.6, 22.2], ojol: [5.6, 23], sport: [5.4, 20], holiday: [9, 21.5] };

const BODY = .17; // how wide people are when they squeeze past something, as a radius
export async function createPeople({ scene, world, cars, clock, weather, me, camera, crowd }) {
  const nav = createNav(world), upper = createNav(world, true), map = p => isUp(p.y) ? upper : nav, root = new THREE.Group(); scene.add(root);
  const ride = await fetch('/assets/clips/ride.json').then(r => r.json()), HOLD = ['RightArm', 'RightForeArm', 'RightHand'].map(b => [b, new THREE.Quaternion().fromArray(ride.tracks[b].slice(-4))]);
  const pool = [], all = crowd, tmp = new THREE.Vector3(), lines = Object.fromEntries(Object.keys(SHOPS).map(k => [k, []])), taken = new Set(); let timer = 0, tick = 0, frozen = false, seats = [], seatAge = 1e9, outAge = 0;
  WEAR.forEach((w, i) => library.set('walker-' + i, { id: 'walker-' + i, title: 'Passer-by', cat: 'Hidden', size: [.8, 1.4, .4], rig: true }));

  // ---------- a person ----------
  function make(n, item) {
    const body = n.obj.children[0], p = { obj: n.obj, body, mood: n.moods[0]?.m, mixer: n.mixers[0], item, acts: {}, x: n.obj.position.x, z: n.obj.position.z, y: n.obj.position.y, h: n.obj.rotation.y, v: 0, pace: rnd(1, 1.35), taste: Math.random(), path: null, run: null, steps: [], umb: Math.random() < .68, hold: {}, bones: {}, open: 0, roof: 0, seen: 0, stuck: 0, size: body.scale.x };
    for (const b of ['RightHand', 'LeftHand', 'RightArm', 'RightForeArm']) p.bones[b] = n.obj.getObjectByName(b);
    for (const name of ['Idle', 'Walk', 'Run', 'Sit', 'Rest']) { const c = clipsOf(body.userData.model).find(c => c.name === name); if (c) p.acts[name] = p.mixer.clipAction(c); }
    return p;
  }
  function play(p, name, speed = 1) { const a = p.acts[name]; if (!a) return; a.timeScale = speed; if (p.act === a) return; a.reset().setEffectiveWeight(1).play(); if (p.act) p.act.crossFadeTo(a, .25, false); p.act = a; }
  const feel = (p, m, t = 3) => p.mood?.feel(m, t, 2);
  /** Put something in a hand, or take it away. */
  function give(p, hand, o) { p.hold[hand]?.removeFromParent(); delete p.hold[hand]; if (o) { p.hold[hand] = o; p.obj.add(o); } }

  // ---------- steps of a visit: each returns a function that is called every frame until it says true ----------
  const wait = (p, t, m) => { let left = t; if (m) feel(p, m, t); return dt => { p.want = 0; return (left -= dt) <= 0; }; };
  const face = (p, h) => () => { p.want = 0; p.h = turn(p.h, h, .12); return Math.abs(Math.atan2(Math.sin(h - p.h), Math.cos(h - p.h))) < .12; };
  const follow = (p, pts, run) => { let i = 0, old = 1e9, slow = 0; return dt => {
    if (i >= pts.length) { p.want = 0; return true; } const [x, z] = pts[i], d = Math.hypot(x - p.x, z - p.z), last = i === pts.length - 1;
    if (d < .14 || !last && d < .45 && map(p).clear(p.x, p.z, ...pts[i + 1])) { // only turn off early if that does not cut a corner
       i++; old = 1e9; slow = 0; return i >= pts.length; }
    p.to = [x, z]; p.want = (run || p.hurry ? 3.1 : p.pace) * (last && d < .6 ? .6 : 1); if (d > old - .1 * dt && !(p.kerb && p.halt)) slow += dt; else slow = Math.max(0, slow - dt * 2); old = d; if (slow > 1.5) { slow = 0; if (last && d < 1) return true; p.lost = (p.lost || 0) + 1; if (p.lost % 3 === 2) p.ghost = 1.5; if (p.lost > 7) { p.lost = 0; p.through = 1.5; } } return false; }; };
  const walk = (p, s, d, run) => { let f; return dt => { if (!f) { const a = map(p).path(sd(p.x, p.z), [s, d], p.taste); if (!a) return true; f = follow(p, a.map(q => at(...q)), run); } const was = p.lost, done = f(dt); if (p.lost > was) f = null; return done; }; }; // pushed off the path: look for a new one
  const road = (p, key, inward) => follow(p, (inward ? [...EXITS[key]].reverse() : EXITS[key]).slice(inward ? 1 : 0).map(q => at(q[0], q[1] + rnd(-.5, .5))));
  function sit(p, c, t) { let age = 0, up = false; const X = p.x, Z = p.z, Y = p.y, pose = c.it ? world.pose(c) : p.item?.seated?.pose || 'Sit'; return dt => { p.want = 0; age += dt; const k = Math.min(1, age / .5);
    if (!up) { p.x = X + (c.x - X) * k; p.z = Z + (c.z - Z) * k; p.y = Y + (c.y - Y) * k; p.h = turn(p.h, c.h, dt * 9); p.fixed = true; if (k === 1) p.h = c.h; play(p, pose); p.body.position.y = world.lift(c.top, p.size) * k; if (age > t || p.closeUp) { up = true; age = 0; } return false; }
    play(p, 'Idle'); p.body.position.y = world.lift(c.top, p.size) * (1 - k); p.x = c.x + (X - c.x) * k; p.z = c.z + (Z - c.z) * k; if (k < 1) return false; p.fixed = false; p.body.position.y = 0; return true; }; }

  // ---------- visits ----------
  const key = c => c.it.a + c.it.x + c.k, ways = ['west', 'east', 'farWest', 'farEast'];
  /** A free chair of a shop (or a bench on the pavement). */
  function chair(k) {
    const S = SHOPS[k], l = world.seats().filter(c => { if (c.by || c.own || k === 'indo' && isUp(c.y) || taken.has(key(c)) || me.seat && Math.hypot(me.seat.x - c.x, me.seat.z - c.z) < .2) return false; const [s, d] = sd(c.x, c.z); return k === 'bench' ? d > 15.4 && d < 17 : Math.abs(s - S.s) < S.half && d < 2 && d > -11; });
    const c = one(l); return c && map(c).near(...sd(c.x, c.z), 1.1) ? c : null;
  }
  function* rest(p, c, t) { const k = key(c); taken.add(k); p.undo.push(() => taken.delete(k)); const up = isUp(c.y), S = up && shopAt(sd(c.x, c.z)[0]); if (up) { yield walk(p, S.s + STAIRS[0][0], STAIRS[0][1]); yield stairs(p, S); } const [s, d] = map(c).near(...sd(c.x, c.z), 1.1) || sd(c.x, c.z); yield walk(p, s, d); yield sit(p, c, t); taken.delete(k); yield* down(p); }
  const shopAt = s => Object.values(SHOPS).find(S => Math.abs(s - S.s) <= S.half), stairs = (p, S, from = 0, back) => follow(p, (back ? [...STAIRS].reverse() : STAIRS).slice(from).map(([s, d]) => at(S.s + s, d)));
  /** Come down to the street floor, from wherever upstairs or on the stairs someone is. */
  function* down(p) { const [s, d] = sd(p.x, p.z), S = p.y > .45 && shopAt(s); if (!S) return; if (isUp(p.y) && upper.free(p.x, p.z)) { yield walk(p, S.s + STAIRS[3][0], STAIRS[3][1]); yield stairs(p, S, 0, true); } else yield stairs(p, S, d < -10.98 ? 1 : 3, true); }
  /** The restroom behind a shop: one at a time. */
  const WC = { kopi: [-.2, -9.2, -1.5, -9.15], bakmi: [-.2, -9.2, -1.5, -9.15] };
  function* restroom(p, k) { const key = 'wc-' + k, S = SHOPS[k], [a, b, c, e] = WC[k]; if (taken.has(key)) return; taken.add(key); p.undo.push(() => taken.delete(key)); yield walk(p, S.s + a, b); yield walk(p, S.s + c, e); yield face(p, way(-1, 0)); yield wait(p, rnd(7, 14), 'neutral'); yield walk(p, S.s + a, b); taken.delete(key); }
  /** Where the queue of each shop stands (first = at the counter), which way it faces, and seconds to serve. */
  const QUEUE = {
    kopi: { spots: [[9.75, -4.85], [9.95, -4.05], [10.1, -3.25], [10.15, -2.45], [10.1, -1.65]], face: way(-.5, -1), serve: [5, 9] },
    laundry: { spots: [[3.9, -2.65], [4.1, -1.85], [4.9, -1.2]], face: way(0, -1), serve: [6, 12] }, fotokopi: { spots: [[28.9, -2.65], [29.1, -1.85], [29.9, -1.2]], face: way(0, -1), serve: [6, 14] }, klinik: { spots: [[33.9, -2.65], [34.1, -1.85]], face: way(0, -1), serve: [6, 12] },
    bakmi: { spots: [[25.3, -6.6], [25.4, -5.8], [25.4, -5]], face: way(0, -1), serve: [5, 9] }, indo: { spots: [[20, -2.2], [19.6, -1.6], [18.9, -1.5]], face: way(1, 0), serve: [5, 9] }, alfa: { spots: [[.9, -2.4], [.5, -1.7]], face: way(1, 0), serve: [5, 9] },
    indoKopi: { spots: [[14.9, -2.5], [15.5, -2.1]], face: way(-1, 0), serve: [5, 8] }, alfaKopi: { spots: [[-.9, -8.15], [-.6, -7.4]], face: way(0, -1), serve: [5, 8] },
  }; for (const k in QUEUE) lines[k] ||= [];
  function* queue(p, k) {
    const q = QUEUE[k], l = lines[k], off = () => { const i = l.indexOf(p); if (i >= 0) l.splice(i, 1); }; for (let n = 0; n < 40 && waiting(k) >= q.spots.length; n++) yield wait(p, 1); const place = Math.min(waiting(k), q.spots.length - 1); p.coming = k; p.undo.push(() => p.coming = null); yield walk(p, ...q.spots[place]); p.coming = null; l.push(p); p.undo.push(off); // behind everyone who is there or on the way; the place only counts once you are there
    let old = -1, cross = 0, age = 0; p.fate = 'served';
    for (;;) { const i = l.indexOf(p); if (i < 0) break; if (i !== old) { old = i; yield walk(p, ...q.spots[Math.min(i, q.spots.length - 1)]); yield face(p, q.face); } if (k === 'kopi' && people.cafe?.on) { if (l.indexOf(p) === 0) { p.undo.push(() => people.cafe.drop(p)); yield people.cafe.serve(p); break; } if (people.cafe.tooLong(age)) { people.cafe.gone(p); break; } } if (l.indexOf(p) === 0) { feel(p, one(['talking', 'smile', 'talking']), 3); yield wait(p, rnd(...q.serve)); break; } yield wait(p, .5); age += .5; if ((cross += .5) > 22) { cross = 0; feel(p, one(['annoyed', 'sleepy', 'worried']), 4); } }
    off();
  }
  const waiting = k => lines[k].length + all.filter(p => p.coming === k).length; // in line or on the way to it
  /** Look around between the shelves. */
  const SHELF = { indo: [[15.85, -5.2], [17.65, -5.6], [19.45, -6.4], [15.85, -6.8], [17.2, -7.9]], alfa: [[-1.05, -3.6], [-1.05, -5.6], [1.3, -5.4], [1, -8.2]] };
  function* browse(p, k) { for (let n = 1 + Math.floor(Math.random() * 3); n > 0; n--) { const [s, d] = one(SHELF[k]); yield walk(p, s + rnd(-.3, .3), d + rnd(-.3, .3)); yield face(p, way(one([-1, 1]), 0)); yield wait(p, rnd(3, 7), one(['thinking', 'focused', 'neutral'])); } }
  const VISITS = {
    *kopi(p) { yield* queue(p, 'kopi'); if (p.fate === 'left') return; give(p, 'LeftHand', newCup()); feel(p, 'happy', 4); const c = Math.random() < .75 && chair('kopi'); if (c) yield* rest(p, c, rnd(35, 100)); if (Math.random() < .22) yield* restroom(p, 'kopi'); },
    *indo(p) { const cafe = Math.random() < .35; if (cafe) { yield* queue(p, 'indoKopi'); give(p, 'LeftHand', newCup()); const c = Math.random() < .7 && chair('indo'); if (c) yield* rest(p, c, rnd(25, 70)); } else { yield* browse(p, 'indo'); yield* queue(p, 'indo'); give(p, 'LeftHand', newBag('#f3f0ea')); } },
    *alfa(p) { const cafe = Math.random() < .35; if (cafe) { yield* queue(p, 'alfaKopi'); give(p, 'LeftHand', newCup()); } else { yield* browse(p, 'alfa'); yield* queue(p, 'alfa'); give(p, 'LeftHand', newBag('#f4d9d2')); } },
    *bakmi(p) { const c = chair('bakmi'); yield* queue(p, 'bakmi'); if (c) { yield* rest(p, c, rnd(40, 80)); feel(p, 'happy', 4); if (Math.random() < .2) yield* restroom(p, 'bakmi'); } else give(p, 'LeftHand', newBag('#f3f0ea')); },
    *laundry(p) { give(p, 'LeftHand', newBag('#8fc0d0')); yield* queue(p, 'laundry'); give(p, 'LeftHand'); }, *fotokopi(p) { yield* queue(p, 'fotokopi'); }, *klinik(p) { feel(p, 'worried', 6); yield* queue(p, 'klinik'); yield wait(p, rnd(5, 15), 'worried'); },
    *cart(p) { yield walk(p, 31 + rnd(-.9, .9), 12.9); yield face(p, way(0, 1)); yield wait(p, rnd(8, 20), one(['talking', 'happy', 'neutral'])); },
    *bench(p) { const c = chair('bench'); if (c) yield* rest(p, c, rnd(25, 70)); },
    *pass() {},
  };
  function pick(w, h) {
    const rain = weather.mix.rain > .4, odds = { pass: rain ? 1.5 : 4, kopi: isOpen('kopi', h) ? people.cafe?.on ? 8 : 3.2 : 0, indo: 2.2, alfa: 1.8, bakmi: isOpen('bakmi', h) ? w === 'office' ? 3 : 1 : 0, laundry: isOpen('laundry', h) ? .5 : 0, fotokopi: isOpen('fotokopi', h) ? /sm|off/.test(w) ? 1 : .2 : 0, klinik: isOpen('klinik', h) ? .3 : 0, cart: h > 9 && h < 20 && !rain ? .9 : 0, bench: rain ? 0 : .6 };
    for (const k in QUEUE) if (k in odds && waiting(k) >= Math.min(4, QUEUE[k].spots.length)) odds[k] = 0; if (w === 'sport') { odds.pass = 9; }
    let r = Math.random() * Object.values(odds).reduce((a, b) => a + b); for (const k in odds) if ((r -= odds[k]) <= 0) return k; return 'pass';
  }
  /** From one side of the plaza, past a shop or not, and away again. */
  function* outing(p, inside, goal) {
    const from = one(ways), h = clock.hour; let to = one(ways.filter(w => w !== from)); const visit = goal || pick(p.wear, h); p.visit = visit;
    if (!inside) { const a = EXITS[from].at(-1); [p.x, p.z] = at(a[0], a[1] + rnd(-.5, .5)); p.y = 0; yield road(p, from, true); }
    yield* VISITS[visit](p); if (p.wear === 'sport') p.hurry = true; yield walk(p, EXITS[to][0][0], EXITS[to][0][1] + rnd(-.4, .4)); yield road(p, to);
  }
  /** Caught in the rain without an umbrella: run under the nearest canopy and wait. */
  function* shelter(p) { const [s] = sd(p.x, p.z), S = Math.max(-1.8, Math.min(36.8, s)) + rnd(-.6, .6); feel(p, 'surprised', 1.5); yield walk(p, S, rnd(.35, 1.15), true); yield face(p, way(0, 1)); let n = 0; while (weather.mix.rain > .35 && n++ < 60) { yield wait(p, rnd(3, 6), one(['annoyed', 'thinking', 'neutral', 'worried', 'sad'])); } const to = one(ways); yield walk(p, ...EXITS[to][0]); yield road(p, to); }
  /** Someone of the scene goes home, and comes back at their hour. */
  function* leave(p) { p.item.seated && (yield sit(p, { x: p.item.x, z: p.item.z, y: p.item.y, h: p.h, top: (p.body.position.y - world.lift(0, p.size)) }, 0)); const to = one(['west', 'east']); yield walk(p, ...EXITS[to][0]); yield road(p, to); }
  function* comeBack(p) { const from = one(['west', 'east']), a = EXITS[from].at(-1); [p.x, p.z] = at(...a); p.y = 0; yield road(p, from, true); yield walk(p, ...sd(p.item.x, p.item.z)); yield face(p, p.item.r * Math.PI / 180); }

  function start(p, script) { p.undo?.forEach(f => f()); p.undo = []; p.script = script; p.run = null; p.fixed = false; p.want = 0; p.kerb = false; p.live = true; p.closeUp = false; if (!all.includes(p)) all.push(p); }
  function stop(p) { p.undo?.forEach(f => f()); p.undo = []; p.live = false; p.script = p.run = null; p.hurry = false; give(p, 'LeftHand'); give(p, 'RightHand'); p.open = 0; p.body.position.y = 0; const i = all.indexOf(p); if (i >= 0) all.splice(i, 1);
    if (p.item) { const it = p.item; p.obj.visible = !(it.out = p.goingHome); it.walker = null; world.place(it); p.mixer.stopAllAction(); setPose([p.mixer], it.seated?.pose || 'Idle'); if (it.seated) { const c = world.seats().find(c => c.it === it.seated.it && c.k[0] === it.seated.x && c.k[1] === it.seated.z); if (c) p.body.position.y = world.lift(c.top, p.size * it.s) / it.s; } } else p.obj.removeFromParent(); }

  /** Is it safe to step onto the road? Cars stop for whoever waits at the kerb, so this takes a moment at most. */
  const safe = p => !cars.some(c => { if (c.x === undefined) return false; const dx = p.x - c.x, dz = p.z - c.z, fx = -Math.sin(c.a), fz = -Math.cos(c.a), ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (ahead < -2 || ahead > 15 || side > 7 || c.go < .12) return false;
    return !(c.why === 'zebra' && c.go < .5 && ahead > c.go * c.go * 9 || c.why === 'car' && c.go < .35 && ahead > 4); }); // those already giving way, or queueing behind one that is, are no danger

  function move(p, dt) {
    const want = p.want || 0; let vx = 0, vz = 0;
    if (want && p.to) {
      let dx = p.to[0] - p.x, dz = p.to[1] - p.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; let speed = want, px = 0, pz = 0; p.ghost = Math.max(0, (p.ghost || 0) - dt); p.through = Math.max(0, (p.through || 0) - dt);
      if (!p.ghost) for (const q of near(p)) { const rx = q.x - p.x, rz = q.z - p.z, D = Math.hypot(rx, rz) || .01; if (D > 1.5) continue; const ahead = rx * dx + rz * dz, side = rx * dz - rz * dx;
        if (D < .5) { px -= rx / D * (.5 - D) * 4; pz -= rz / D * (.5 - D) * 4; } if (ahead > 0 && Math.abs(side) < .5) { const s = side > 0 ? -1 : 1, k = (1.5 - D) * .9; px += dz * s * k; pz -= dx * s * k; if (D < .75) speed *= .55; } }
      vx = dx + px; vz = dz + pz; const V = Math.hypot(vx, vz) || 1; vx /= V; vz /= V;
      // At the kerb: wait until the cars have stopped.
      const d0 = sd(p.x, p.z)[1], d1 = sd(p.x + dx * .55, p.z + dz * .55)[1]; if (!onRoad(d0) && onRoad(d1)) { p.kerb = true; if (p.halt = !safe(p)) { speed = 0; vx = dx; vz = dz; } } else if (!onRoad(d0) || onRoad(d1)) p.kerb = false;
      p.v += (speed - p.v) * Math.min(1, dt * 6); if ((px || pz) && map(p).free(p.x, p.z) && !map(p).free(p.x + vx * .2, p.z + vz * .2)) { vx = dx; vz = dz; } // making way never leads off the pavement or into a wall
      for (let left = p.v * dt; left > 1e-4; left -= .1) { const l = Math.min(.1, left), x = p.x + vx * l, z = p.z + vz * l, q = p.through ? [x, z] : world.push(x, z, BODY, null, true, p.y); if (!q) break; [p.x, p.z] = q; }
      if (p.v > .15 || speed === 0) p.h = turn(p.h, Math.atan2(vx, vz), dt * 7);
    } else p.v += (0 - p.v) * Math.min(1, dt * 9);
    if (!p.fixed) { if (p.v > 2.2) play(p, 'Run', p.v / 4.2); else if (p.v > .18) play(p, 'Walk', p.v / 1.1); else play(p, 'Idle'); if ((tick + p.taste * 7 | 0) % 3 === 0) p.floor = world.floorAt(p.x, p.z, p.y); const f = p.floor || 0; p.y += Math.max(-2 * dt, Math.min(1.6 * dt, f - p.y)); }
  }
  function near(p) { const l = []; for (const q of all) if (q !== p && !q.ghost && Math.abs(q.y - p.y) < 1.2) l.push(q); for (const it of world.items) if (it.moods?.length && !it.out && !it.walker && it.obj && Math.abs(it.obj.position.x - p.x) < 1.6 && p.y < 1.5) l.push({ x: it.obj.position.x, z: it.obj.position.z }); if (me.shown && !me.on && Math.abs(me.y - p.y) < 1.2) l.push(me); return l; }

  // ---------- umbrellas ----------
  const wet = p => weather.mix.rain > .3 && p.roof === 0;
  function umbrella(p, dt) {
    const up = wet(p) && (p.umb || p.item && !p.item.walker) && !(p.fixed && p.roof), to = up ? 1 : 0; if (to && !p.hold.RightHand) give(p, 'RightHand', newUmbrella());
    if (p.open === to && !to) return; p.open += Math.sign(to - p.open) * Math.min(Math.abs(to - p.open), dt * 2.6); if (!p.open) return give(p, 'RightHand');
    for (const [b, q] of HOLD) p.bones[b]?.quaternion.slerp(q, Math.min(1, p.open * 1.5)); // the arm that holds it
  }
  function carry(p) { for (const h in p.hold) { const o = p.hold[h]; p.bones[h].getWorldPosition(tmp); p.obj.worldToLocal(tmp); if (h === 'RightHand') { o.position.set(tmp.x * .8, tmp.y + .05, tmp.z); o.rotation.set(-.08, 0, .1); const k = Math.max(.02, p.open); o.scale.set(.25 + .75 * k, 1, .25 + .75 * k); } else o.position.set(tmp.x, tmp.y - .03, tmp.z + .03); } }

  // ---------- population ----------
  async function load() { for (let i = 0; i < LOOKS.length; i++) { const n = await instance('walker-' + i), p = make(n); p.wear = WEAR[i]; p.obj.visible = true; pool.push(p); await new Promise(r => setTimeout(r, 30)); } }
  function spawn(inside, goal) {
    const h = clock.hour, free = pool.filter(p => !p.live); if (!free.length) return; const w = free.map(p => Math.max(.02, KIND[p.wear]?.(h) ?? .5)); let r = Math.random() * w.reduce((a, b) => a + b), p = free[0]; for (let i = 0; i < free.length; i++) if ((r -= w[i]) <= 0) { p = free[i]; break; }
    if (inside) { [p.x, p.z] = at(rnd(-5, 40), one([16.9, 16.9, .9])); p.y = .15; p.h = way(one([-1, 1]), 0); } p.umb = Math.random() < .7; p.v = 0; root.add(p.obj); start(p, outing(p, inside, goal)); p.obj.position.set(p.x, p.y, p.z);
  }
  const wearOf = it => CAST[it.a]?.wear, shop = it => { const [s, d] = sd(it.x, it.z); return d < 0 && Object.values(SHOPS).find(S => Math.abs(s - S.s) < S.half); }, shift = it => /^(polo|barista)$/.test(wearOf(it)) && shop(it) ? [shop(it).hours[0] - (shop(it).hours[0] && .9), shop(it).hours[1] + .2] : [SHIFT[wearOf(it)] || [6.8 + (it.seed ||= Math.random()), 21 + it.seed]].map(([a, b]) => shop(it) ? [Math.max(a, shop(it).hours[0] + .1), Math.min(b, shop(it).hours[1] - .1)] : [a, b])[0], home = h => it => { const [a, b] = shift(it); return h < a || h > b; };
  /** Scene people whose day starts or ends. `now`: without walking there (time was changed, or nobody is looking). */
  function shifts(now) {
    for (const it of world.items) { if (!it.obj || it.moods?.length !== 1 || sd(it.x, it.z)[0] < -40) continue; const [s, d] = sd(it.x, it.z); if (s > 60 || Math.abs(d) > 30) continue; const away = home(clock.hour)(it);
      if (now) { if (it.walker) { it.walker.goingHome = away; stop(it.walker); } it.out = away; it.obj.visible = !away; continue; }
      if (it.walker || away === !!it.out) continue; const p = make({ obj: it.obj, moods: it.moods, mixers: it.mixers }, it); p.act = p.acts[it.seated?.pose || 'Idle']; p.wear = wearOf(it); p.goingHome = away; it.walker = p; it.out = false; it.obj.visible = true;
      start(p, away ? leave(p) : comeBack(p)); if (!away) { p.obj.position.set(p.x, 0, p.z); p.body.position.y = 0; } return; } // one at a time
  }
  /** Closing time: guests get up and go, and whoever was on the way in walks on. */
  function closing() { for (const p of [...all]) { const S = !p.item && SHOPS[p.visit]; if (!S || p.closeUp || isOpen(p.visit, clock.hour)) continue; const [s, d] = sd(p.x, p.z); if (Math.abs(s - S.s) > S.half + 3 && p.hold.LeftHand && p.visit !== 'laundry') continue; if (p.fixed) { p.closeUp = true; continue; } p.visit = 'pass'; start(p, (function* () { const to = one(ways); yield* down(p); yield walk(p, ...EXITS[to][0]); yield road(p, to); })()); } }
  const standing = new Map(); // scene people who only need an umbrella
  function bystanders(dt) { const raining = weather.mix.rain > .05; if (!raining && !standing.size) return; for (const it of world.items) { if (!it.obj || it.moods?.length !== 1 || it.out || it.walker) { const q = standing.get(it); if (q) { give(q, 'RightHand'); standing.delete(it); } continue; }
    let q = standing.get(it); if (!q) { if (Math.hypot(it.x - camera.position.x, it.z - camera.position.z) > 90) continue; q = make({ obj: it.obj, moods: it.moods, mixers: it.mixers }, it); q.roof = world.roof(it.x, it.z); standing.set(it, q); } if (q.obj !== it.obj) { standing.delete(it); continue; } umbrella(q, dt); if (q.open) { q.obj.updateWorldMatrix(true, true); carry(q); } } if (!raining && ![...standing.values()].some(q => q.open)) standing.clear(); }

  world.onMoved = () => nav.build(); // a vehicle was parked somewhere else
  nav.build(); upper.build(); load().then(() => { for (let n = Math.round(busy(clock.hour)); n > 0; n--) spawn(true); }); shifts(true);
  const people = {
    nav, upper, all, pool, lines, waiting, root, feel, give, spawn, start, stop, VISITS,
    /** Everyone waiting to cross or on the road: cars stop for them. */
    get crossing() { const l = all.filter(p => p.kerb || onRoad(sd(p.x, p.z)[1])); if (me.shown && !me.on) { const [s, d] = sd(me.x, me.z); if (Math.abs(s - ZEBRA.s) < 1.9 && ZEBRA.roads.some(([a, b]) => d > a - .9 && d < b + .9)) l.push(me); } return l; },
    /** Building: everyone of the scene back in their place, and look at the ground again afterwards. */
    hold(on) { frozen = on; if (on) { for (const it of world.items) { if (it.walker) { it.walker.goingHome = false; stop(it.walker); } if (it.out) { it.out = false; it.obj.visible = true; } } } else { nav.build(); upper.build(); shifts(true); } },
    /** The clock jumped: put everyone where they would be by now. */
    jump() { [...all].forEach(p => { if (p.item) p.goingHome = home(clock.hour)(p.item); stop(p); }); shifts(true); for (let n = Math.round(busy(clock.hour)); n > 0; n--) spawn(true); },
    /** Ask the nearest passer-by with nothing else to do to visit a shop now. */
    invite(k) { const [x, z] = at(SHOPS[k].s, 1), c = all.filter(p => !p.item && /^(pass|cart)$/.test(p.visit) && !p.fixed && !onRoad(sd(p.x, p.z)[1]) && sd(p.x, p.z)[1] < 18).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; if (!c) return spawn(false, k); c.visit = k; start(c, (function* () { const to = one(ways); yield* VISITS[k](c); yield walk(c, ...EXITS[to][0]); yield road(c, to); })()); },
    hit: (x, z, r) => all.find(p => Math.hypot(p.x - x, p.z - z) < r + .2),
    update(dt) {
      tick++; if (frozen || !nav.ready) return; bystanders(dt);
      if ((timer -= dt) < 0) { timer = rnd(1.2, 3); const n = all.filter(p => !p.item).length; if (n < (busy(clock.hour) + (people.cafe?.on ? 3 : 0)) * (weather.mix.rain > .5 ? .7 : 1)) spawn(); } if ((outAge += dt) > 2.5) { outAge = 0; shifts(); closing(); }
      for (const p of [...all]) {
        if (!p.script) continue; for (let g = 0; g < 4; g++) { if (!p.run) { const n = p.script.next(); if (n.done) { stop(p); break; } p.run = n.value; } if (p.run(dt)) p.run = null; else break; } if (!p.live) continue;
        move(p, dt); if ((tick + (p.taste * 30 | 0)) % 20 === 0) { p.roof = world.roof(p.x, p.z); if (wet(p) && !p.umb && !p.item && !p.dry && !onRoad(sd(p.x, p.z)[1]) && p.visit !== 'kopi') { p.dry = true; start(p, shelter(p)); } else if (!wet(p) && weather.mix.rain < .1) p.dry = false; }
        const o = p.obj, D = Math.hypot(p.x - camera.position.x, p.z - camera.position.z); o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.h, 0);
        p.skip = (p.skip || 0) + dt; if (D > 45 && tick % (D > 80 ? 5 : 2)) continue; // far away, a few poses per second are enough
        if (!p.item) { p.mixer.update(p.skip); let look = null; if (me.shown && Math.abs(me.y - p.y) < 2) { const dx = me.x - p.x, dz = me.z - p.z, d = Math.hypot(dx, dz); if (d < 4) { const a = Math.atan2(dx, dz) - p.h; look = Math.atan2(Math.sin(a), Math.cos(a)); } p.mood?.meet(d, Math.abs(me.v), !!me.on); } p.mood?.update(p.skip, look); } p.skip = 0;
        umbrella(p, dt); if (p.hold.LeftHand || p.hold.RightHand) { o.updateWorldMatrix(true, true); carry(p); }
      }
    },
  };
  return people;
}
