// How traffic behaves, without any drawing: lanes, routes, keeping distance, giving way, overtaking.
// Left-hand traffic. Every vehicle follows a route (a line with a sample every metre) and has a place across the road:
// `u` is the lane (-1 left, 1 right, 0 between them) and `e` a few extra metres, used by motorcycles along the kerb.
import { sd, ZEBRA } from './plaza.js';

const hyp = Math.hypot, key = p => p.map(v => v.toFixed(1)).join(), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/** Vehicles on the road at each hour: rush before work and school, and again in the evening. */
const BUSY = [5, 3, 2, 2, 4, 8, 17, 24, 22, 16, 15, 17, 20, 18, 16, 17, 22, 26, 24, 20, 17, 13, 9, 7];
export const busy = h => { const i = Math.floor(h) % 24, t = h % 1; return BUSY[i] * (1 - t) + BUSY[(i + 1) % 24] * t; };

/** `roads` = [{ p: [[x, z]…], w: width, o: one way }] */
export function createDrive(roads, random = Math.random) {
  // ---------- routes: every way from one edge of the map to another ----------
  const links = [], from = new Map(), into = new Map(), put = (m, k, l) => m.has(k) ? m.get(k).push(l) : m.set(k, [l]);
  const link = (p, r, twin) => { const l = { p, w: r.w, o: !!r.o, a: key(p[0]), b: key(p.at(-1)) }; links.push(l); put(from, l.a, l); put(into, l.b, l); if (twin) { l.twin = twin; twin.twin = l; } return l; };
  const ends = new Set(roads.flatMap(r => [key(r.p[0]), key(r.p.at(-1))])); // a side road may join another one halfway, so cut there
  for (const r of roads) { let cut = 0; r.p.forEach((q, i) => { if (!i || i < r.p.length - 1 && !ends.has(key(q))) return; const p = r.p.slice(cut, i + 1), l = link(p, r); if (!r.o) link([...p].reverse(), r, l); cut = i; }); }
  const routes = [], walk = (l, seen) => { const next = (from.get(l.b) || []).filter(n => n !== l.twin && !seen.includes(n)); if (!next.length) { routes.push(compile(seen)); return; } for (const n of next) walk(n, [...seen, n]); };
  for (const l of links) if (!(into.get(l.a) || []).some(n => n !== l.twin)) walk(l, [l]);

  function compile(list) {
    const P = [], H = [], K = []; for (const l of list) for (let i = 1; i < l.p.length; i++) { const [a, b] = [l.p[i - 1], l.p[i]], D = hyp(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(D)), rx = -(b[1] - a[1]) / D, rz = (b[0] - a[0]) / D; // (rx, rz) points to the right
      for (let k = 0; k < n; k++) { P.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, rx, rz]); H.push(l.o ? l.w * .23 : 0); K.push(l.o ? 0 : -l.w * .25); } }
    const even = (v, r, times) => { for (let t = 0; t < times; t++) v = v.map((_, i) => { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const q = v[i + k]; if (q !== undefined) { s += q; n++; } } return s / n; }); return v; };
    const h = even(H, 7, 2), k = even(K, 7, 2), pin = i => Math.min(i, P.length - 1 - i); let x = P.map((p, i) => p[0] + p[2] * k[i]), z = P.map((p, i) => p[1] + p[3] * k[i]);
    for (let t = 0; t < 3; t++) { const s = v => v.map((_, i) => { const r = Math.min(3, pin(i)); let a = 0; for (let j = -r; j <= r; j++) a += v[i + j]; return a / (2 * r + 1); }); x = s(x); z = s(z); } // round off the corners
    const R = { x, z, h, n: x.length, tx: [], tz: [], top: [], step: [], clash: [], zebra: [], turn: [] };
    for (let i = 0; i < R.n; i++) { const a = Math.max(0, i - 1), b = Math.min(R.n - 1, i + 1), dx = x[b] - x[a], dz = z[b] - z[a], D = hyp(dx, dz) || 1; R.tx[i] = dx / D; R.tz[i] = dz / D; R.step[i] = D / (b - a); }
    for (let i = 0; i < R.n; i++) { const a = Math.max(0, i - 3), b = Math.min(R.n - 1, i + 3); let s = 0; for (let j = a; j < b; j++) s += R.step[j]; const bend = Math.atan2(R.tx[a] * R.tz[b] - R.tz[a] * R.tx[b], R.tx[a] * R.tx[b] + R.tz[a] * R.tz[b]); R.turn[i] = bend / (s || 1); R.top[i] = Math.sqrt(2.3 / Math.max(1e-3, Math.abs(R.turn[i]))); }
    for (let i = R.n - 2; i >= 0; i--) R.top[i] = Math.min(R.top[i], Math.sqrt(R.top[i + 1] ** 2 + 2 * 1.5 * R.step[i])); // slow down in time for a bend
    for (let i = 1; i < R.n; i++) { const [s, d] = sd(x[i], z[i]), on = Math.abs(s - ZEBRA.s) < ZEBRA.half, [s0] = sd(x[i - 1], z[i - 1]), k = ZEBRA.roads.findIndex(([a, b]) => d > a && d < b); if (on && k >= 0 && Math.abs(s0 - ZEBRA.s) >= ZEBRA.half) R.zebra.push({ i, k }); }
    return R;
  }
  for (const r of routes) { let s = 0; for (let i = 0; i < r.n; i++) if (r.h[i] > 1) s++; r.weight = s < 60 ? 0 : 3; } const main = routes.filter(r => r.weight); routes.length = 0; routes.push(...main); // the far corner alone is out of sight of the shops
  // Where two routes that come from different roads meet, someone has to give way.
  for (const r of routes) for (const q of routes) if (r !== q) { let open = null;
    for (let i = 0; i < r.n; i++) { let j = -1, b = 2.4 ** 2; for (let k = 0; k < q.n; k++) { const d = (q.x[k] - r.x[i]) ** 2 + (q.z[k] - r.z[i]) ** 2; if (d < b) { b = d; j = k; } } if (j < 0) { open = null; continue; } if (open) { open.i2 = i; open.j2 = Math.max(open.j2, j); continue; } open = { i, j, q, i2: i, j2: j }; if (i > 3 && j > 3) r.clash.push(open); } }

  // ---------- vehicles ----------
  const list = [], put3 = (r, s, u, e) => { const i = clamp(Math.floor(s), 0, r.n - 2), f = clamp(s - i, 0, 1), m = (a) => a[i] + (a[i + 1] - a[i]) * f, y = u * m(r.h) + e; return [m(r.x) - m(r.tz) * y, m(r.z) + m(r.tx) * y]; };
  const H = (r, s) => r.h[clamp(Math.round(s), 0, r.n - 1)];
  let wait = 0, time = 0, left = []; // `left` = things left standing on the road
  const pick = (l, w) => { let r = random() * l.reduce((s, x) => s + w(x), 0); for (const x of l) if ((r -= w(x)) <= 0) return x; return l.at(-1); };
  /** Put a resting vehicle on the road: at the start of a route, or anywhere (`s`). */
  function enter(c, r, s = .5) {
    const lane = c.bike ? -1 : random() < .6 ? -1 : 1, e = c.bike ? -.8 : 0, [x, z] = put3(r, s, lane, e); if ([...list.filter(o => o.r), ...left].some(o => hyp(o.x - x, o.z - z) < (!o.r ? 22 : c.bike || o.bike ? 6 : 10))) return false;
    Object.assign(c, { r, s, u: lane, e, u2: lane, e2: e, x, z, v: Math.min(c.v0 * .8, r.top[Math.floor(s)]), go: 1, think: random(), skip: null, stuck: 0, pass: 0, brake: false, lean: 0, age: 0, seen: [], who: null }); for (let i = 0; i <= s; i++) c.seen[i] = time; const i = Math.floor(s); c.a = Math.atan2(-r.tx[i], -r.tz[i]); [c.fx, c.fz] = put3(r, s + c.fore, lane, e); c.rx = c.fx - r.tx[i] * (c.fore - c.aft); c.rz = c.fz - r.tz[i] * (c.fore - c.aft); c.du = c.de = c.steer = 0; return true;
  }
  const leave = c => { c.r = null; c.x = c.z = undefined; c.go = 0; };

  /** Is `o`, directly or through others, waiting for `c`? */
  const waits = (o, c) => { for (let g = 0; o && g < 9; g++) { if (o === c) return true; if (o.v > .3) return false; o = o.who; } return false; };
  /** Free road ahead and behind for a vehicle that would drive at place (u, e). Returns [gap ahead, speed of whoever is there, gap behind is safe]. */
  function look(c, u, e, near) {
    const r = c.r; let gap = 99, v = 0, safe = true, who = null;
    for (const q of near) { const o = q.o; let side = 9; if (c.skip && (c.skip === o || waits(o, c))) continue;
      const h0 = H(r, c.s + q.ahead), y = u * h0 + e; side = Math.abs(y - q.y); if (q.same && o.r) side = Math.min(side, Math.abs(y - q.y - (o.u2 - o.u) * h0 - o.e2 + o.e)); // where they are, and where they are moving to
      if (q.same && o.r) for (const k of [6, 12]) side = (y - q.y) * ((u - o.u) * H(r, c.s + q.ahead + k) + e - o.e) < 0 ? 0 : Math.min(side, Math.abs((u - o.u) * H(r, c.s + q.ahead + k) + e - o.e), Math.abs((u - o.u2) * H(r, c.s + q.ahead + k) + e - o.e2));
      if (side > (c.W + o.W) / 2 + (c.bike || o.bike ? .12 : .25)) continue;
      if (q.first) { const g = q.ahead - (c.L + o.L) / 2; if (g < gap && (o.r || o.you || g > -1)) { /* already alongside something parked: just ride on */ gap = g; v = q.same ? o.v : 0; who = o; } } else if (q.ahead > -(c.L + o.L) / 2 - (o.v < .2 ? .2 : 1.2) - Math.max(0, o.v - c.v * .7) * 1.6) safe = false; }
    return { gap, v, safe, who };
  }
  /** Is anyone beside us on the way across to place (u, e)? */
  const swept = (c, u, e, near) => near.some(q => { const h = H(c.r, c.s), a = c.u * h + c.e, b = u * h + e, w = (c.W + q.o.W) / 2 + .12, l = (c.L + q.o.L) / 2; return q.y > Math.min(a, b) - w && q.y < Math.max(a, b) + w && q.ahead < l + .8 + c.v * .25 && q.ahead > -l - (q.o.v < .2 ? .2 : .8) && !(Math.abs(q.y - a) < w && (q.ahead > l + .3 || q.ahead < -l)); });
  /** Last check before rolling on: would the next half metre touch someone in front? Each vehicle is a few circles in a row. */
  const discs = (o, on = 0) => { const n = Math.max(2, Math.round(o.L / o.W)), fx = -Math.sin(o.a), fz = -Math.cos(o.a); return Array.from({ length: n }, (_, i) => { const t = (i / (n - 1) - .5) * (o.L - o.W) + on; return [o.x + fx * t, o.z + fz * t]; }); };
  const gapTo = (A, B) => { let d = 1e9; for (const a of A) for (const b of B) d = Math.min(d, hyp(a[0] - b[0], a[1] - b[1])); return d; };
  function touches(c, out) { const fx = -Math.sin(c.a), fz = -Math.cos(c.a); return out.find(o => { if (o === c || o.a === undefined || o.you || c.skip && (c.skip === o || waits(o, c))) return false; const dx = o.x - c.x, dz = o.z - c.z; if (dx * dx + dz * dz > 20) return false; const ox = -Math.sin(o.a), oz = -Math.cos(o.a); if (fx * ox + fz * oz > .5 ? dx * (fx + ox) + dz * (fz + oz) <= 0 : dx * fx + dz * fz <= 0) return false; const B = discs(o), on = gapTo(discs(c, .25 + c.v * .12), B); return on < (c.W + o.W) / 2 + .03 && on < gapTo(discs(c), B); }); }
  const drive = {
    routes, list,
    /** A vehicle: length, width, usual speed, and whether it is a motorcycle. */
    add(o) { const c = { L: 3.2, W: 1.55, v0: 10, bike: false, v: 0, go: 0, r: null, ...o, id: list.length }; c.fore ??= c.L * .31; c.aft ??= -c.L * .31; // where the axles are, from the middle
      list.push(c); return c; },
    /** Everyone to where they could be by now (start of the game, or a jump of the clock). */
    fill(hour) { list.forEach(leave); let n = Math.round(Math.min(list.length, busy(hour)) * .9); for (let g = 0; n > 0 && g < 400; g++) { const c = pick(list.filter(c => !c.r), () => 1), r = pick(routes, r => r.weight); if (enter(c, r, 1 + random() * (r.n - 4))) n--; } },
    /** `walkers` = people at or on a crossing, `extra` = other things on the road: { x, z, L, W, v }. */
    step(dt, { hour = 12, rain = 0, walkers = [], extra = [], full = 1 } = {}) { left = extra;
      time += dt; const out = list.filter(c => c.r), stop = ZEBRA.roads.map(([a, b]) => walkers.some(p => { const [s, d] = sd(p.x, p.z); return Math.abs(s - ZEBRA.s) < 3 && d > a - 1.7 && d < b + 1.7; }));
      if ((wait -= dt) < 0) { wait = .5 + random() * 1.4; if (out.length < Math.min(list.length, busy(hour) * full)) { const c = pick(list.filter(c => !c.r), () => 1), r = pick(routes, r => r.weight); if (c) enter(c, r); } }
      for (const c of out) {
        const r = c.r, i0 = clamp(Math.floor(c.s), 0, r.n - 1), near = [];
        for (const o of [...out, ...extra]) { if (o === c) continue; const dx = o.x - c.x, dz = o.z - c.z; if (dx * dx + dz * dz > 1100) continue;
          let j = -1, b = 36; for (let k = Math.max(0, i0 - 16), K = Math.min(r.n - 1, i0 + 32); k <= K; k++) { const d = (r.x[k] - o.x) ** 2 + (r.z[k] - o.z) ** 2; if (d < b) { b = d; j = k; } } if (j < 0) continue;
          const ax = o.x - r.x[j], az = o.z - r.z[j], ahead = j - c.s + ax * r.tx[j] + az * r.tz[j], fx = -Math.sin(o.a || 0), fz = -Math.cos(o.a || 0), same = o.a !== undefined && fx * r.tx[j] + fz * r.tz[j] > .55; if (!same && o.r && fx * r.tx[j] + fz * r.tz[j] < -.5) continue; // whoever comes the other way keeps to their side
          // Side by side, both must agree on who is in front.
          const both = same && o.r && Math.abs(ahead) < 5 ? dx * (fx - Math.sin(c.a)) + dz * (fz - Math.cos(c.a)) : ahead; near.push({ o, ahead, same, first: both > 0 || both === 0 && c.id > o.id, y: -ax * r.tz[j] + az * r.tx[j] }); }
        // Choose a place across the road: overtake, filter between waiting cars, go back to the left.
        if ((c.think -= dt) < 0) { c.think = .5 + random() * .5; const wide = H(r, c.s) > 1 && H(r, c.s + 14) > 1;
          const spots = !wide ? c.bike ? [[-1, -.6], [0, 0], [1, .35]] : [[c.u2, 0]] : c.bike ? [[-1, -.8], [0, 0], [1, .1], [-1, 0]] : [[-1, 0], [1, 0]]; let best = null, top = -1e9;
          for (const [u, e] of spots) { const now = u === c.u2 && Math.abs(e - c.e2) < .1, l = look(c, u, e, near); if (!now && (wide || c.bike) && (!l.safe || l.gap < 1.5 || swept(c, u, e, near))) continue; const score = Math.min(l.gap, 26) + Math.min(l.v, c.v0) * 1.2 * (l.gap < 26 ? 1 : 0) + (l.gap >= 26 ? c.v0 * 1.2 : 0) + (now ? 6 : 0) + (u < 0 ? 2.5 : 0) - (c.bike && u === -1 && !e ? 3 : 0); if (score > top) { top = score; best = [u, e]; } }
          if (best) [c.u2, c.e2] = best; }
        // Keep distance (the "intelligent driver model"): speed up towards the usual speed, and brake the harder the closer and faster you come.
        const want = Math.min(c.v0 * (1 - .22 * rain), r.top[i0]), A = c.bike ? 2.3 : 1.5, B = 2.2, room = c.bike ? .8 : 1.4, T = c.bike ? .75 : 1.05; let acc = A * (1 - (c.v / Math.max(.5, want)) ** 4); c.why = ''; c.who = null;
        const hold = (gap, v, s0 = room) => { const g = Math.max(.12, gap), need = s0 + Math.max(0, c.v * T + c.v * (c.v - v) / (2 * Math.sqrt(A * B))); const a = A * (1 - (c.v / Math.max(.5, want)) ** 4 - (need / g) ** 2); if (a < acc) { acc = a; return true; } return false; };
        const a = look(c, c.u, c.e, near), b = c.u2 !== c.u || c.e2 !== c.e ? look(c, c.u2, c.e2, near) : a; const out2 = Math.abs((c.u2 - c.u) * H(r, c.s)) + Math.abs(c.e2 - c.e) > .01; // stop well behind something left on the road, so there is room to steer around it
        for (const l of [a, b]) if (l.gap < 60 && l.who && !l.who.r && !l.who.you && out2 && l === a && b.who !== l.who && b.gap > 3) { if (l.gap < 14) { acc = Math.min(acc, (Math.max(1.3, (l.gap - 1) * .36) - c.v) * 2); c.who = l.who; } } // steering around it: slowly, and `touches` watches the corners
          else if (l.gap < 60 && hold(l.gap, l.v, l.who && !l.who.r && !l.who.you ? c.bike ? 3 : 7 : room)) { c.why = 'car'; c.who = l.who; }
        for (const q of r.zebra) { const D = q.i - .8 - c.L / 2 - c.s; if (stop[q.k] && D > -.6 && D < 40 && c.v * c.v / 9 < D + .6 && hold(D + .7, 0, .7)) c.why = 'zebra'; }
        // Meeting another road: first come, first served. `seen` remembers when each vehicle reached each metre of its route.
        if (c.pass > 0) c.pass -= dt; else for (const q of r.clash) { const D = q.i - 1.5 - c.L / 2 - c.s; if (D < -.4 || D > 24 || c.v * c.v / 8 > D + .5) continue;
          const busy1 = out.find(o => { if (o.r !== q.q || o === c) return false; const d = q.j - 1.5 - o.L / 2 - o.s; if (d < -.4) return o.s - o.L / 2 < Math.min(q.j2, q.j + 7); const me = c.seen[Math.max(0, q.i - 18)] ?? 1e9, it = o.seen[Math.max(0, q.j - 18)] ?? 1e9; return it < me || it === me && it < 1e9 && o.id < c.id; });
          if (busy1 && hold(D + .5, 0, .5)) { c.why = 'yield'; c.who = busy1; } }
        c.acc = clamp(acc, -6, A);
      }
      const all = [...out, ...extra];
      for (const c of out) {
        const r = c.r, bump = touches(c, all); c.v = bump ? Math.max(0, c.v - 14 * dt) : Math.max(0, c.v + c.acc * dt); if (bump && !bump.r && c.stuck > 3) { c.skip = bump; c.skipped = 4; } if (bump) { c.who = bump; c.why = 'car'; c.acc = -6; } c.brake = c.acc < -.7 || c.v < .15; c.go = clamp(c.v / 9, 0, 1.2); c.age += dt;
        c.stuck = c.v < .2 ? c.stuck + dt : 0; if (c.stuck > 7 && c.why === 'yield') { c.pass = 4; c.stuck = 0; } // after you… no, after you
        // Move across the road no faster than the front wheels can steer there, easing in and out.
        const wide = Math.max(1, H(r, c.s)), most = Math.min(c.bike || c.who && !c.who.r ? 1.45 : 1, c.v * (c.who && !c.who.r ? .65 : .32)), ease = (now, to, rate) => { const left = to - now, w = clamp(left * 1.3, -most, most), v = rate + clamp(w - rate, -dt * 2.2, dt * 2.2); return Math.abs(left) < .01 && Math.abs(v) < .1 ? [to, 0] : [now + clamp(v, -most, most) * dt, clamp(v, -most, most)]; };
        { const [y, v] = ease(c.u * wide, c.u2 * wide, c.du); c.u = y / wide; c.du = v; [c.e, c.de] = ease(c.e, c.e2, c.de); }
        const i = clamp(Math.floor(c.s), 0, r.n - 1), y = c.u * r.h[i] + c.e; c.s += c.v * dt / Math.max(.3, r.step[i] * (1 + y * -r.turn[i])); if (c.s > r.n - 2) { leave(c); continue; } for (let j = c.seen.length; j <= c.s; j++) c.seen[j] = time;
        // The front wheels follow the lane and pull the rear axle behind them, as on a real car: nothing ever slides sideways.
        const [fx, fz] = put3(r, c.s + c.fore, c.u, c.e), mx = fx - c.fx, mz = fz - c.fz; c.fx = fx; c.fz = fz;
        const to = Math.atan2(c.rx - fx, c.rz - fz), d = Math.atan2(Math.sin(to - c.a), Math.cos(to - c.a)), base = c.fore - c.aft; c.a = to; const sx = -Math.sin(to), sz = -Math.cos(to); c.rx = fx - sx * base; c.rz = fz - sz * base; c.x = fx - sx * c.fore; c.z = fz - sz * c.fore;
        c.yaw = d / Math.max(dt, 1e-3); c.lean += (Math.atan(c.v * c.yaw / 9.8) - c.lean) * Math.min(1, dt * 5);
        if (hyp(mx, mz) > .004) { const q = Math.atan2(-mx, -mz) - to; c.steer += clamp((clamp(Math.atan2(Math.sin(q), Math.cos(q)), -.6, .6) - c.steer) * Math.min(1, dt * 7), -dt * 1.6, dt * 1.6); } // the wheels point where they are going
        let sign = 0; for (let j = i; j < Math.min(r.n, i + 24); j++) if (Math.abs(r.turn[j]) > .09) { sign = Math.sign(r.turn[j]); break; } c.sign = sign || (Math.abs((c.u2 - c.u) * wide) > .6 && !c.bike ? Math.sign(c.u2 - c.u) : 0); // 1 = right
      }
      for (const c of out) { if (!c.r) continue; if (c.skip && (c.skipped -= dt) < 0) c.skip = null; if (c.stuck > 1.5 && !c.skip) { let o = c.who, low = c.id; for (let g = 0; o && o !== c && g < 9; g++) { low = Math.min(low, o.id); o = o.who; } if (o === c && low === c.id) { c.skip = c.who; c.skipped = c.pass = 4; } } // a ring of vehicles waiting for each other: one of them goes
      }
    },
  };
  return drive;
}
