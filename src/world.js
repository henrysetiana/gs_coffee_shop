// Objects placed on the map: loading, saving and collision. One entry: { a: asset id, x, y, z, r: degrees, s: scale }.
import * as THREE from 'three';
import { instance, library, load, save, setPose } from './assets.js';
import { SIT } from './chibi.js';
import { inFocus } from './focus.js';
import { isUp, UPSTAIRS } from './plaza.js';

const round = v => Math.round(v * 1000) / 1000;
export async function createWorld(scene) {
  /** Is a point inside one of an object's boxes ([x0, x1, z0, z1, y0, y1], in its own space)? Returns that box. */
  function within(it, list, x, z, r = 0) {
    const o = it.obj; if (!o || !it[list]?.length) return; const s = o.scale.x, dx = x - o.position.x, dz = z - o.position.z, far = it.reach * s + r; if (dx * dx + dz * dz > far * far) return;
    const c = Math.cos(o.rotation.y), n = Math.sin(o.rotation.y), lx = (dx * c - dz * n) / s, lz = (dx * n + dz * c) / s, q = r / s;
    return it[list].filter(f => lx > f[0] - q && lx < f[1] + q && lz > f[2] - q && lz < f[3] + q);
  }
  const near = d => inFocus(d.x, d.z, 12); let away = []; // objects outside the area in focus are not shown, but always kept in the saved scene
  const items = [], root = new THREE.Group(); scene.add(root); let timer, status = () => {};
  const world = {
    items, root, onStatus: f => status = f,
    /** Put an object back where the saved scene has it (vehicles move while you play). */
    place(it) { if (!it.obj) return; it.obj.position.set(it.x, it.y, it.z); it.obj.rotation.set(0, it.r * Math.PI / 180, 0, 'YXZ'); it.obj.scale.setScalar(it.s); },
    async attach(it) {
      const job = it.job = {};
      try { const n = await instance(it.a); if (it.job !== job || it.gone) return; it.obj?.removeFromParent(); Object.assign(it, { obj: n.obj, foot: n.foot, walls: n.walls, floors: n.floors, rooms: n.rooms, steps: n.steps, seats: n.seats, lamps: n.lamps, seated: null, reach: n.reach, box: n.box, drive: n.drive, wheels: n.wheels, steers: n.steers, mixers: n.mixers, moods: n.moods }); it.obj.userData.item = it; world.place(it); root.add(it.obj); }
      catch (e) { console.warn(`Could not show "${it.a}":`, e.message); }
    },
    async add(d) { const it = { a: d.a, x: d.x, y: d.y || 0, z: d.z, r: d.r || 0, s: d.s || 1 }; items.push(it); await world.attach(it); return it; },
    remove(it) { it.gone = true; it.obj?.removeFromParent(); const i = items.indexOf(it); if (i >= 0) items.splice(i, 1); },
    refresh: id => Promise.all(items.filter(i => i.a === id).map(world.attach)).then(world.settle),
    /** Every chair on the map: where it is, how high, and which way it faces. */
    seats() { const out = []; for (const it of items) if (it.obj && it.seats?.length) { const o = it.obj, s = o.scale.x, c = Math.cos(o.rotation.y), n = Math.sin(o.rotation.y); for (const [x, h, z, a, own] of it.seats) { const up = isUp(h) ? UPSTAIRS : 0, y = h - up; out.push({ x: o.position.x + (x * c + z * n) * s, z: o.position.z + (z * c - x * n) * s, y: o.position.y + up * s, top: y * s, h: o.rotation.y + a, by: items.find(p => p.seated?.it === it && p.seated.x === x && p.seated.z === z && !p.out), it, own, k: [x, z] }); } } return out; },
    /** How far to move a person of this size up so that they rest on a seat. */
    lift: (top, size) => top + (SIT.above - SIT.hip) * size,
    /** How to sit on a seat: hands on the table if there is one in front, otherwise on the lap. */
    pose: c => world.solid(c.x + Math.sin(c.h) * .5, c.z + Math.cos(c.h) * .5, .05, null, true, c.y) ? 'Sit' : 'Rest',
    /** People standing at a chair sit down on it; people moved away from one stand up. */
    settle() {
      const chairs = world.seats(), used = new Set();
      for (const it of items) { if (!it.obj || !it.moods?.length) continue; const body = it.obj.children[0];
        const c = chairs.filter(c => !used.has(c) && Math.abs(it.y - c.y) < .7 && Math.hypot(c.x - it.x, c.z - it.z) < .34).sort((a, b) => Math.hypot(a.x - it.x, a.z - it.z) - Math.hypot(b.x - it.x, b.z - it.z))[0];
        if (c) { used.add(c); const pose = world.pose(c); if (it.seated?.pose !== pose) setPose(it.mixers, pose); it.seated = { it: c.it, x: c.k[0], z: c.k[1], pose }; Object.assign(it, { x: c.x, y: c.y, z: c.z, r: (c.h * 180 / Math.PI % 360 + 360) % 360 }); world.place(it); body.position.y = world.lift(c.top, body.scale.x * it.s) / it.s; }
        else if (it.seated) { it.seated = null; setPose(it.mixers, 'Idle'); body.position.y = 0; } }
    },
    data: () => [...away, ...items.map(({ a, x, y, z, r, s }) => ({ a, x: round(x), y: round(y), z: round(z), r: round(r), s: round(s) }))],
    async restore(list) { [...items].forEach(world.remove); away = list.filter(d => !near(d)); await Promise.all(list.filter(near).map(world.add)); world.settle(); },
    save() { clearTimeout(timer); status('Saving…'); timer = setTimeout(async () => { try { await save('scene', world.data()); status('Saved'); } catch (e) { status('Not saved: ' + e.message); } }, 400); },
    /** Is there something solid within r metres of this point, for someone at height y? `still`: leave out whoever can walk away. */
    solid: (x, z, r = 0, skip, still, y = 0) => items.find(it => it !== skip && it.obj?.visible && !(still && it.mixers?.length) && within(it, 'walls', x, z, r)?.some(f => isUp(f[4] + it.obj.position.y) === isUp(y))),
    /** Is this spot on the stairs? */
    stairs: (x, z, r = 0) => items.some(it => it.steps?.length && within(it, 'steps', x, z, r)?.length),
    /** Where a round body of radius r ends up when it wants to be at (x, z): moved out of whatever is solid, so it slides along walls and round corners. null if there is no room. */
    push(x, z, r, skip, still, y = 0) {
      const list = []; for (const it of items) { const o = it.obj; if (it === skip || !o || !it.walls?.length || !o.visible || still && it.mixers?.length) continue; const s = o.scale.x, dx = x - o.position.x, dz = z - o.position.z, far = it.reach * s + r + .5; if (dx * dx + dz * dz > far * far) continue; const c = Math.cos(o.rotation.y), n = Math.sin(o.rotation.y); for (const f of within(it, 'walls', x, z, r + .4) || []) if (isUp(f[4] + o.position.y) === isUp(y)) list.push([o, s, c, n, f]); }
      if (!list.length) return [x, z]; let deep = 0;
      for (let pass = 0; pass < 5; pass++) { deep = 0; for (const [o, s, c, n, f] of list) { const dx = x - o.position.x, dz = z - o.position.z, lx = (dx * c - dz * n) / s, lz = (dx * n + dz * c) / s, q = r / s, nx = Math.max(f[0], Math.min(f[1], lx)), nz = Math.max(f[2], Math.min(f[3], lz)); let px = lx - nx, pz = lz - nz; const D = Math.hypot(px, pz); if (D >= q) continue;
          if (D > 1e-5) { const k = (q - D) / D; px *= k; pz *= k; } else { const l = lx - f[0], R = f[1] - lx, b = lz - f[2], t = f[3] - lz, m = Math.min(l, R, b, t); px = m === l ? -l - q : m === R ? R + q : 0; pz = px ? 0 : m === b ? -b - q : t + q; } // the middle is inside: out by the nearest side
          deep = Math.max(deep, Math.hypot(px, pz) * s); x += (px * c + pz * n) * s; z += (pz * c - px * n) * s; } if (deep < .002) return [x, z]; }
      return deep < .03 ? [x, z] : null;
    },
    /** Height of the highest floor, kerb or paving at a point that can be stepped onto from height y. */
    floorAt(x, z, y = 0) { let h = 0; for (const it of items) for (const f of within(it, 'floors', x, z) || []) { const t = it.obj.position.y + f[5] * it.obj.scale.x; if (t > h && t < y + .4) h = t; } return h; },
    /** Height of the highest roof or canopy over a point, 0 for open sky. */
    roof(x, z) { let h = 0; for (const it of items) for (const f of within(it, 'rooms', x, z) || []) h = Math.max(h, it.obj.position.y + f[5] * it.obj.scale.x); return h; },
    /** Is this point inside a wall or a ceiling (for the camera)? */
    hides: (x, y, z) => items.some(it => within(it, 'rooms', x, z, .15)?.some(f => { const h = (y - it.obj.position.y) / it.obj.scale.x; return h > f[4] - .15 && h < f[5]; })),
    /** Does paving or a building of the scene cover this point? */
    covers: (x, z) => items.some(it => within(it, 'floors', x, z, .5)?.length || it.foot && it.rooms?.length && within(it, 'rooms', x, z)?.length),
    /** `you` is the player on the street: people look at them and react. */
    update(dt, cam, you) { for (const it of items) if (it.mixers?.length && it.obj.visible && it.obj.position.distanceToSquared(cam) < 8100) { it.mixers.forEach(m => m.update(dt)); let look = null; const p = it.obj.position; if (you) { const dx = you.x - p.x, dz = you.z - p.z, d = Math.hypot(dx, dz); if (d < 5 && isUp(you.y) === isUp(p.y)) { const a = Math.atan2(dx, dz) - it.obj.rotation.y; look = Math.atan2(Math.sin(a), Math.cos(a)); } it.moods.forEach(q => q.m.meet(d, Math.abs(you.v), !!you.on)); } it.moods.forEach(q => q.m.update(dt, look)); } },
  };
  await world.restore((await load('scene', '/data/scene.json')).filter(d => d && typeof d.a === 'string' && [d.x, d.z].every(Number.isFinite)));
  return world;
}
