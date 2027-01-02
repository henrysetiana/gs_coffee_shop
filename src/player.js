// The person you control: walking, running, jumping, and riding any vehicle placed on the map.
// Models face +z, so heading h points along (sin h, cos h) and a left turn increases h.
import * as THREE from 'three';
import { instance, library, movesIn } from './assets.js';
import { isUp, ROW } from './plaza.js';

const BODY = .24; // radius of someone on foot
const DEFAULT = 'student-in-a-hoodie-7c8223', turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, k);
const TUNE = { bike: { top: 25, push: 7.5, brake: 15, steer: .6 }, car: { top: 28, push: 6, brake: 16, steer: .58 } };

async function ridingClip(name) {
  const c = await fetch(`/assets/clips/${name}.json`).then(r => r.json());
  return new THREE.AnimationClip(name, -1, Object.entries(c.tracks).filter(([, v]) => v.length).map(([bone, v]) => new THREE.QuaternionKeyframeTrack(bone + '.quaternion', c.times, v)));
}

export async function createPlayer({ scene, camera, world, solid, heightAt, keep, keys, cars, clock, crowd = [] }) {
  const ride = { car: await ridingClip('driving'), bike: await ridingClip('ride') }, UP = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), q = new THREE.Quaternion();
  const me = { x: 0, y: 0, z: 0, h: 0, vy: 0, v: 0, floor: 0, yaw: 0, pitch: -.22, dist: 4, eye: false, on: null, person: null, near: null, seat: null, chair: null, work: null, slouch: false };
  const eyes = new THREE.Vector3(), root = me.root = new THREE.Group(); root.visible = false; scene.add(root);
  let body, hips, mood, still = 0, mixer, acts = {}, now, idle = 0;

  function play(name, speed = 1) { const a = acts[name] || acts.Idle; if (!a) return; a.timeScale = speed; if (a === now) return; a.reset().setEffectiveWeight(1).play(); if (now) now.crossFadeTo(a, .2, false); now = a; }
  const learn = () => { acts = {}; for (const c of [...movesIn(me.person, me.slouch), ride.car, ride.bike]) acts[c.name] = mixer.clipAction(c); };
  /** Stand upright or slouch; changes smoothly, in the middle of a step if need be. */
  me.posture = slouch => { if (slouch === me.slouch) return; me.slouch = slouch; if (!now) return; const { name } = now.getClip(), t = now.time; learn(); if (acts[name] !== now) { play(name, now.timeScale); now.time = t; } };
  /** Play as any person in the library. */
  me.become = async id => {
    if (!library.get(id)?.rig) id = DEFAULT;
    const n = await instance(id); if (body) body.removeFromParent();
    body = n.obj; mood = n.moods[0]?.m; me.person = id; hips = body.getObjectByName('Hips'); root.add(body); mixer = new THREE.AnimationMixer(body); now = null; learn();
    play('Idle'); if (me.on) seat(); localStorage.setItem('gs-person', id);
  };

  // ---------- collision ----------
  const wall = (x, z, r, skip) => !isUp(me.y) && world.doors?.solid(x, z, r) || solid(x, z) || world.solid(x, z, 0, skip, false, me.y) || (r && (solid(x + r, z) || solid(x - r, z) || solid(x, z + r) || solid(x, z - r) || world.solid(x, z, r, skip, false, me.y)));
  const carHit = (x, z, r) => cars.find(c => Math.hypot(c.x - x, c.z - z) < r + (c.bike ? .6 : 1.5)) || crowd.find(p => Math.hypot(p.x - x, p.z - z) < .4);
  const free = (x, z) => !wall(x, z, BODY), shut = (x, z) => !isUp(me.y) && world.doors?.solid(x, z, BODY) || [[0, 0], [BODY, 0], [-BODY, 0], [0, BODY], [0, -BODY]].some(([a, b]) => solid(x + a, z + b));
  /** One small step on foot: slide round people, cars, furniture and walls instead of stopping dead. */
  function glide(dx, dz) {
    const stuck = shut(me.x, me.z), A = Math.cos(ROW), B = -Math.sin(ROW), a = dx * A + dz * B, tries = [[dx, dz], [a * A, a * B], [dx - a * A, dz - a * B], [dx, 0], [0, dz]];
    for (const [X, Z] of tries) { let x = me.x + X, z = me.z + Z;
      for (const c of [...cars, ...crowd]) { if (c.x === undefined || Math.abs((c.y || 0) - me.y) > 1.5) continue; const R = crowd.includes(c) ? .36 : .28 + (c.bike ? .6 : 1.5), D = Math.hypot(x - c.x, z - c.z), old = Math.hypot(me.x - c.x, me.z - c.z); if (D < R && D < old) { const k = Math.min(R, old) / (D || 1); x = c.x + (x - c.x) * k; z = c.z + (z - c.z) * k; } }
      const q = world.push(x, z, BODY, null, false, me.y); if (q && (stuck || !shut(...q))) { [me.x, me.z] = q; return; } }
  }
  /** Points around the outline of a vehicle. */
  function boxHits(it, x, z, h) {
    const f = it.foot || [-.4, .4, -1, 1], s = it.obj.scale.x, S = Math.sin(h), C = Math.cos(h), at = (a, b) => [x + (a * C + b * S) * s, z + (-a * S + b * C) * s];
    for (const a of [f[0], 0, f[1]]) for (let k = 0; k <= 4; k++) { const [X, Z] = at(a, f[2] + (f[3] - f[2]) * k / 4); if (solid(X, Z) || world.doors?.solid(X, Z, .15) || world.solid(X, Z, .15, it)) return true; }
    return false;
  }
  function spot(x, z, side, h, ok = free) { // nearest free place to stand
    for (let r = side; r < 14; r += .7) for (let k = 0; k < 12; k++) { const a = h + Math.PI / 2 + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * Math.PI / 6, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (ok(X, Z)) return [X, Z]; }
    return [x, z];
  }

  // ---------- getting on and off ----------
  function closest() {
    let best = null, d = 1e9; if (isUp(me.y)) return null;
    for (const it of world.items) if (it.drive && it.obj) { const p = it.obj.position, D = Math.hypot(p.x - me.x, p.z - me.z) - (it.box.max.z - it.box.min.z) * it.obj.scale.x / 2; if (D < 1.9 && D < d) { d = D; best = it; } }
    return best;
  }
  function closestSeat() { let best = null, d = 1.4; for (const c of world.seats()) { const D = Math.hypot(c.x - me.x, c.z - me.z); if (!c.by && Math.abs(c.y - me.y) < .6 && D < d) { d = D; best = c; } } return best; }
  me.sit = c => { me.seat = { ...c, pose: world.pose(c), back: [me.x, me.z] }; me.x = c.x; me.z = c.z; me.y = me.floor = c.y; me.h = c.h; me.v = me.vy = 0; clock.begin('sit'); };
  me.stand = () => { if (!me.seat) return; [me.x, me.z] = me.seat.back; me.y = me.floor = world.floorAt(me.x, me.z, me.seat.y + .3); me.seat = null; clock.done('sit'); play('Idle'); };
  function seat() {
    const it = me.on, d = it.drive, b = it.box, w = b.max.x - b.min.x, at = d.seat || (d.kind === 'bike' ? [0, b.max.y * .62, -.25] : [w * .2, b.max.y * .33, b.max.z * .1]);
    it.obj.add(root); root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); root.scale.setScalar(1 / it.obj.scale.x);
    Object.values(acts).forEach(a => a.stop()); now = null; play(d.kind === 'bike' ? 'ride' : 'driving'); mixer.update(0); it.obj.updateMatrixWorld(true);
    const hip = it.obj.worldToLocal(hips.getWorldPosition(v3)); root.position.set(at[0] - hip.x, at[1] + .06 - hip.y, at[2] - hip.z);
  }
  me.enter = it => { me.on = it; me.v = 0; me.steer = 0; me.lean = 0; me.h = it.obj.rotation.y; me.x = it.obj.position.x; me.z = it.obj.position.z; me.y = it.obj.position.y; me.dist = Math.max(me.dist, it.drive.kind === 'bike' ? 6 : 8); seat(); };
  me.leave = () => {
    const it = me.on; if (!it) return; me.on = null; it.obj.rotation.set(0, me.h, 0, 'YXZ'); it.steers?.forEach(s => s.o.quaternion.copy(s.q));
    const w = (it.box.max.x - it.box.min.x) * it.obj.scale.x / 2; [me.x, me.z] = spot(me.x, me.z, w + .45, me.h); me.v = 0; root.scale.setScalar(1); scene.add(root); world.onMoved?.(); Object.values(acts).forEach(a => a.stop()); now = null; play('Idle');
  };
  me.use = () => { if (me.on) { if (Math.abs(me.v) < 4) me.leave(); } else if (me.seat) me.stand(); else if (me.chair) me.sit(me.chair); else if (me.near) me.enter(me.near); };
  me.jump = () => { if (me.work) return; if (me.seat) me.stand(); else if (!me.on && me.y <= me.floor + .01) me.vy = 4.6; };
  me.show = (on, x, z, face) => { me.shown = on; if (!on) { if (me.on) me.leave(); me.seat = null; clock.cancel('sit'); root.visible = false; return; } me.seat = null; clock.cancel('sit'); root.visible = true; [me.x, me.z] = free(x, z) ? [x, z] : spot(x, z, .7, 0); me.vy = 0; me.y = me.floor = world.floorAt(me.x, me.z, .3); me.h = face; me.yaw = face + Math.PI; };
  me.look = (dx, dy) => { me.yaw -= dx * .005; me.pitch = Math.max(-1.25, Math.min(.5, me.pitch - dy * .004)); idle = 0; };
  /** First person or behind the player. Each keeps its own tilt, so first person starts out looking straight ahead. */
  let tilt = -.03; me.view = () => { me.eye = !me.eye; [me.pitch, tilt] = [tilt, me.pitch]; };
  me.zoom = d => { me.dist = Math.max(2, Math.min(22, me.dist * (1 + d * .001))); };

  // ---------- movement ----------
  const down = (...k) => k.some(c => keys[c]) ? 1 : 0;
  function walk(dt, f, s) {
    if (me.work) { me.x = me.work.x; me.z = me.work.z; me.h = me.work.h; me.v = me.vy = 0; me.y = me.floor = world.floorAt(me.x, me.z, .3); me.near = me.chair = null; play('Idle'); root.position.set(me.x, me.y, me.z); root.rotation.set(0, me.h, 0); return; } // behind a counter
    if (me.seat && (f || s)) me.stand();
    if (me.seat) { play(me.seat.pose); root.position.set(me.x, me.y + world.lift(me.seat.top, body.children[0].scale.x), me.z); root.rotation.set(0, me.h, 0); return; }
    const run = down('ShiftLeft', 'ShiftRight'), go = f || s, want = go ? run ? 5.4 : 1.9 : 0; me.v += (want - me.v) * Math.min(1, dt * 9);
    if (go) me.h = turnTo(me.h, Math.atan2(-Math.sin(me.yaw) * f + Math.cos(me.yaw) * s, -Math.cos(me.yaw) * f - Math.sin(me.yaw) * s), dt * 11);
    for (let left = me.v * dt; left > 1e-4; left -= .1) { const l = Math.min(.1, left); glide(Math.sin(me.h) * l, Math.cos(me.h) * l); } [me.x, me.z] = keep(me.x, me.z);
    me.floor = world.floorAt(me.x, me.z, me.y); me.vy -= 13 * dt; const y = me.y + me.vy * dt; if (y <= me.floor) { if (me.vy < -2.5) me.onStep?.(0, Math.min(1.7, -me.vy / 3.5)); me.vy = 0; me.y = me.y < me.floor ? Math.min(me.floor, me.y + Math.max(1.6, me.v) * dt) : me.floor; } else me.y = y; // steps are climbed smoothly
    if (me.v > 3.6) play('Run', me.v / 4.4); else if (me.v > .25) play('Walk', me.v / 1.1); else play('Idle');
    root.position.set(me.x, me.y, me.z); root.rotation.set(0, me.h, 0); me.near = closest(); me.chair = closestSeat();
  }
  function drive(dt, f, s) {
    const it = me.on, d = it.drive, t = { ...TUNE[d.kind], ...(d.top ? { top: d.top } : {}) }, hand = down('Space');
    if (f > 0) me.v += (me.v < 0 ? t.brake : t.push * (1 - Math.max(0, me.v) / t.top)) * dt; else if (f < 0) me.v = me.v > .1 ? Math.max(0, me.v - t.brake * dt) : Math.max(-4.5, me.v - 4 * dt); else me.v -= Math.sign(me.v) * Math.min(Math.abs(me.v), (1 + Math.abs(me.v) * .06) * dt);
    if (hand) me.v -= Math.sign(me.v) * Math.min(Math.abs(me.v), t.brake * 1.2 * dt);
    const lock = Math.min(t.steer, Math.atan(9 * d.base * it.obj.scale.x / (me.v * me.v + .1))); // no tighter than the tyres could hold
    me.steer += (-s * lock - me.steer) * Math.min(1, dt * 6);
    const turn = me.v / (d.base * it.obj.scale.x) * Math.tan(me.steer), h = me.h + turn * dt, x = me.x + Math.sin(h) * me.v * dt, z = me.z + Math.cos(h) * me.v * dt;
    const c = carHit(x, z, 1), crash = c && Math.hypot(c.x - x, c.z - z) < Math.hypot(c.x - me.x, c.z - me.z);
    if (crash || boxHits(it, x, z, h) && !boxHits(it, me.x, me.z, me.h)) { if (Math.abs(me.v) > 3) me.bump = 1; me.v *= Math.abs(me.v) > 1 ? -.25 : 0; }
    else { me.h = h; [me.x, me.z] = keep(x, z); }
    me.lean += ((d.kind === 'bike' ? -Math.max(-.6, Math.min(.6, Math.atan(me.v * turn / 9.8))) : 0) - me.lean) * Math.min(1, dt * 8);
    me.floor = world.floorAt(me.x, me.z, me.y); me.y += (me.floor - me.y) * Math.min(1, dt * 14); it.obj.position.set(me.x, me.y, me.z); it.obj.rotation.set(0, me.h, me.lean, 'YXZ');
    for (const w of it.wheels) w.rotateX(me.v * dt / (d.radius * it.obj.scale.x)); for (const w of it.steers) w.o.quaternion.copy(w.q).multiply(q.setFromAxisAngle(UP, me.steer));
    if (idle > .8 && Math.abs(me.v) > 1.5) me.yaw = turnTo(me.yaw, me.h + (me.v < 0 ? 0 : Math.PI), dt * 2.4);
    if (me.eye) me.yaw += turn * dt;
  }
  /** Tells the sound when a foot comes down, taken from the animation itself. side: -1 left, 1 right, 0 both (landing after a jump). */
  const feet = [{ name: 'LeftFoot', side: -1 }, { name: 'RightFoot', side: 1 }];
  function footfalls() {
    if (me.on || me.seat || me.work || me.v < .5 || me.y > me.floor + .25) return; const k = body.children[0].scale.x; root.updateWorldMatrix(true, false);
    for (const f of feet) { const h = (body.getObjectByName(f.name).getWorldPosition(v3).y - me.y) / k; if (h > .16) f.up = true; else if (h < .12 && f.up) { f.up = false; me.onStep?.(f.side, me.v > 3.6 ? 1.3 : 1); } }
  }
  /** Your own face: effort when running, joy at speed, boredom when nothing happens. */
  function feelings(dt, busy) {
    if (!mood) return; still = busy || me.on ? 0 : still + dt; const v = Math.abs(me.v);
    if (me.bump) { me.bump = 0; mood.feel('surprised', 1.6, 3); } else if (me.on && v > 9) mood.feel('excited', 1.5, 1); else if (!me.on && me.vy > 1) mood.feel('excited', .9, 1); else if (!me.on && v > 4) mood.feel('focused', .6, 1); else if (still > 38) { still = 20; mood.feel('sleepy', 6, 1); } else if (still > 24 && still < 24 + dt * 2) mood.feel('yawn', 2.4, 1);
    mood.update(dt);
  }
  me.feel = m => { still = 0; mood?.feel(m, 4, 4); mood && (mood.age = 0); };
  me.update = dt => {
    if (!body) return; idle += dt;
    const f = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown'), s = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft');
    me.on ? drive(dt, f, s) : walk(dt, f, s); mixer.update(dt); footfalls(); feelings(dt, f || s);
    // Camera on an arm behind the player, pulled in when a wall is in the way.
    const top = me.y + (me.on ? me.on.drive.kind === 'bike' ? 1.3 : 1.5 : me.seat ? .95 : 1.12), cp = Math.cos(me.pitch), dir = v3.set(-Math.sin(me.yaw) * cp, Math.sin(me.pitch), -Math.cos(me.yaw) * cp); body.visible = !me.eye;
    if (me.eye) { root.updateWorldMatrix(true, false); body.getObjectByName('Head').getWorldPosition(eyes); camera.position.set(eyes.x + dir.x * .12, eyes.y + (me.on ? .15 : .23), eyes.z + dir.z * .12); } // the eyes are .15 above the neck joint; a little more on foot feels right among people with such big heads
    else { let far = me.dist; for (let d = .5; d <= me.dist; d += .35) { const x = me.x - dir.x * d, z = me.z - dir.z * d, y = top - dir.y * d; if (y < heightAt(x, z) || world.hides(x, y, z) || world.doors?.hides(x, y, z)) { far = Math.max(.6, d - .5); break; } } camera.position.set(me.x - dir.x * far, Math.max(me.y + .3, top - dir.y * far), me.z - dir.z * far); }
    camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ');
  };
  await me.become(localStorage.getItem('gs-person') || DEFAULT);
  return me;
}
