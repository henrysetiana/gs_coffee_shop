// Doors of the shops. Glass doors open for whoever walks up to them; at closing time they lock and the roller shutter comes down.
// A shop is only shut once everyone has left: people inside can always get out.
import * as THREE from 'three';
import { buildPart, joinShapes } from './assets.js';
import { at, isOpen, isUp, ROW, sd, SHOPS, way } from './plaza.js';

// Per shop: the doorway [from, to] in metres from the middle of the shop, how the door opens, its colour, and whether it has a shutter.
const DOORS = {
  alfa: { gap: [-.76, .76], kind: 'slide', color: '#d22f27' }, indo: { gap: [-.76, .76], kind: 'slide', color: '#1f5fb0' },
  kopi: { gap: [-.26, 1.9], kind: 'swing', color: '#4a443c' }, bakmi: { gap: [-2.24, 2.24], shutter: '#a9b0a6' },
  laundry: { gap: [-.76, .76], kind: 'slide', color: '#3f7480', shutter: '#9fb0b2' }, fotokopi: { gap: [-.76, .76], kind: 'slide', color: '#e2a03f', shutter: '#b4aea0' }, klinik: { gap: [-.76, .76], kind: 'slide', color: '#2f6b6b', shutter: '#a3b3ae' },
};
const F = .165, H = 2.3, TOP = 2.74, HALF = 1.32, GLASS = '#a9d0d2', R0 = [0, 0, 0]; // floor, door height, top of the shutter, how far up a half-closed shutter stays
const box = (color, p, s, more) => ({ k: 'box', color, p, r: R0, s, ...more }), time = h => `${String(Math.floor(h)).padStart(2, '0')}.${String(Math.round(h % 1 * 60)).padStart(2, '0')}`;
const ease = k => k * k * (3 - 2 * k), towards = (v, to, step) => v + Math.sign(to - v) * Math.min(Math.abs(to - v), step);
async function group(parts) { const g = new THREE.Group(); for (const p of parts) g.add(await buildPart(p)); g.updateMatrixWorld(true); joinShapes(g, parts); return g; }

export async function createDoors({ scene, world, people, me, clock, audio }) {
  const root = new THREE.Group(), list = []; scene.add(root);
  for (const [k, D] of Object.entries(DOORS)) {
    const S = SHOPS[k], g = new THREE.Group(), [a, b] = D.gap, w = b - a, mid = (a + b) / 2, door = { k, S, D, g, mid, w, open: 0, down: 0, leaves: [], inside: false }; const [x, z] = at(S.s, 0); g.position.set(x, 0, z); g.rotation.y = ROW; root.add(g); list.push(door);
    if (D.kind) {
      const slide = D.kind === 'slide', c = D.color, L = w / 2, Z = slide ? -.02 : -.12;
      // Rail above the door, and a fixed window up to the ceiling.
      g.add(await group([box(c, [mid, F + H, slide ? -.05 : -.12], [slide ? w * 2 : w, .1, slide ? .12 : .1]), box(GLASS, [mid, F + H + .1, -.12], [w, 3.02 - F - H - .1, .04], { glass: true })]));
      for (const side of [-1, 1]) { // each leaf is drawn from its hinge (or outer edge) towards the middle
        const u = v => -side * v, n = .07, leaf = await group([box(GLASS, [u(L / 2), .03, 0], [L - .04, H - .06, .025], { glass: true }), box(c, [u(L / 2), .005, 0], [L - .01, .13, .045]), box(c, [u(L / 2), H - .09, 0], [L - .01, .08, .045]), box(c, [u(n / 2), .005, 0], [n, H - .01, .045]), box(c, [u(L - n / 2 - .005), .005, 0], [n, H - .01, .045]), ...[-1, 1].map(f => box('#e8e2d2', [u(L - .13), .72, f * .04], [.03, .5, .035]))]);
        leaf.position.set(side < 0 ? a : b, F, Z); leaf.userData.side = side; g.add(leaf); door.leaves.push(leaf);
        if (side < 0 && !(S.hours[1] - S.hours[0] >= 24)) { door.signs = []; for (const [text, color] of [['BUKA', '#5b8a4a'], ['TUTUP', '#c8553d']]) { const q = await buildPart({ k: 'sign', text, color, ink: '#fff5e0', p: [u(L / 2), 1.32, 0], r: R0, s: [Math.min(.52, L - .2), .2, .05] }); leaf.add(q); door.signs.push(q); } }
      }
    }
    if (D.shutter) { // slats from the bottom up, so those that have rolled into the box at the top are simply not drawn
      const W = S.half * 2 - .52, n = 24, h = (TOP - F) / n, dark = '#' + new THREE.Color(D.shutter).multiplyScalar(.72).getHexString(), parts = [box('#5d6464', [0, 0, 0], [W, h * .98, .06])];
      for (let i = 1; i < n; i++) parts.push(box(i % 2 ? D.shutter : dark, [0, i * h, i % 2 ? .008 : 0], [W, h, .03]));
      const s = await group(parts); s.position.z = .06; g.add(s, await group([box('#5d6464', [0, TOP - .03, .06], [W, .19, .17])])); door.shutter = s; door.n = n; door.h = h; door.mesh = s.children[0];
      door.plate = await buildPart({ k: 'sign', text: `TUTUP · buka ${time(S.hours[0])}`, color: '#f3e6c8', ink: '#a53f2b', p: [0, 1.25, .035], r: R0, s: [Math.min(2.3, W - .6), .3, .015] }); s.add(door.plate);
    }
    pose(door);
  }

  function pose(d) {
    const k = ease(d.open); for (const l of d.leaves) { const s = l.userData.side; if (d.D.kind === 'slide') l.position.x = (s < 0 ? d.D.gap[0] : d.D.gap[1]) + s * k * (d.w / 2 - .06); else l.rotation.y = -s * k * 1.45; }
    if (d.signs) { const o = isOpen(d.k, clock.hour); d.signs[0].visible = o; d.signs[1].visible = !o; }
    if (d.shutter) { const up = (1 - d.down) * (TOP - F); d.shutter.position.y = F + up; const n = Math.max(1, Math.min(d.n, Math.ceil((TOP - F - up) / d.h))); d.mesh.geometry.setDrawRange(0, n * 36); d.plate.visible = F + up + 1.55 < TOP; }
  }
  const works = (d, p) => p.item && within(d, ...sd(p.item.x, p.item.z));
  const within = (d, s, e) => Math.abs(s - d.S.s) < d.S.half && e < -.12 && e > -11.95;
  /** Does this person make the door open? Inside always; outside only if they come in, and the shop lets them. */
  function wants(d, p, [s, e], allowed) {
    if (isUp(p.y)) return false;
    if (Math.abs(s - d.S.s - d.mid) > d.w / 2 + .55 || e > 1.5 || e < -1.7) return false; if (Math.abs(e + .1) < (e < -.1 ? .85 : .6)) return e < 0 || allowed; if (e > 0 && !allowed) return false;
    return Math.abs(p.v) > .15 && Math.cos(p.h - way(0, e > 0 ? -1 : 1)) > .35;
  }
  let snap = true;
  const api = {
    root, list,
    /** The time was changed: doors are where they would be by now. */
    jump() { snap = true; },
    /** A locked door in the way of the player (or what they ride). Whoever is inside can walk out. */
    solid(x, z, r = 0) { const [s, e] = sd(x, z); if (e > .1 + r || e < -.6) return false; return list.some(d => !d.inside && !isOpen(d.k, clock.hour) && Math.abs(s - d.S.s - d.mid) < d.w / 2 + r); },
    /** Is this point behind a lowered shutter (for the camera)? */
    hides(x, y, z) { if (y > TOP) return false; const [s, e] = sd(x, z); return Math.abs(e) < .25 && list.some(d => d.shutter && d.down > .9 && Math.abs(s - d.S.s) < d.S.half); },
    /** What to tell someone standing at a locked door. */
    get notice() { if (!me.shown || me.on || isUp(me.y)) return ''; const [s, e] = sd(me.x, me.z), d = e > -.1 && e < 1.5 && list.find(d => !d.inside && Math.abs(s - d.S.s - d.mid) < d.w / 2 + .3); return d && !isOpen(d.k, clock.hour) ? `Closed – opens at ${time(d.S.hours[0]).replace('.', ':')}` : ''; },
    update(dt) {
      const who = people.all.map(p => [p, sd(p.x, p.z)]), stay = world.items.filter(i => i.moods?.length && i.obj?.visible && !i.out && !i.walker).map(i => sd(i.x, i.z)), you = me.shown ? sd(me.x, me.z) : null;
      for (const d of list) {
        const open = isOpen(d.k, clock.hour); if (you) { if (within(d, you[0], you[1] + .4)) d.inside = true; else if (you[1] > .45 || Math.abs(you[0] - d.S.s) > d.S.half) d.inside = false; } else d.inside = false;
        // Staff have a key, so they let themselves in before opening time.
        const staff = ([s, e]) => Math.abs(s - d.S.s) < d.S.half && e > -.2 && e < 1.6, busy = d.inside || stay.some(q => within(d, ...q)) || who.some(([p, q]) => within(d, ...q) || works(d, p) && !p.goingHome && staff(q) || works(d, p) && p.goingHome && Math.abs(q[0] - d.S.s) < d.S.half && q[1] < .5 && q[1] > -.2);
        const opens = d.leaves.length && (who.some(([p, q]) => wants(d, p, q, open || works(d, p) && !p.goingHome)) || you && !me.on && !me.work && wants(d, me, you, open || d.inside)), passing = who.some(([p, q]) => !isUp(p.y) && Math.abs(q[0] - d.S.s) < d.S.half && Math.abs(q[1]) < .7);
        const to = opens ? 1 : 0, low = open ? 0 : !busy ? 1 : passing || d.inside ? 0 : 1 - HALF / (TOP - F);
        if (snap) { d.open = to; d.down = low; } else {
          if (to !== d.to && audio.ready && D2(d) < 196) { const [x, z] = at(d.S.s + d.mid, 0); audio.play.door?.(x, z, d.D.kind, !!to); }
          if (Math.abs(low - d.down) > .2 && d.low !== low && audio.ready && D2(d) < 900) audio.play.shutter?.(...at(d.S.s, 0), Math.abs(low - d.down) * 2.6);
          d.open = towards(d.open, to, dt * (to ? 2.8 : 1.5)); d.down = towards(d.down, low, dt * (low < d.down ? .75 : .38));
        }
        d.to = to; d.low = low; pose(d);
      }
      snap = false;
    },
  };
  const D2 = d => { const [x, z] = at(d.S.s, 0), c = me.shown ? me : { x: 1e6, z: 0 }; return (x - c.x) ** 2 + (z - c.z) ** 2; };
  return api;
}
