// data/osm-raw.json -> public/data/map.json : compact, engine-neutral city description.
// Coordinates are integer decimetres, flattened [x0,z0,x1,z1,...].
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ORIGIN, RADIUS as R, M_LAT as MZ, M_LON as MX } from './config.mjs';
import { ROWS } from './rows.mjs';

const { elements } = JSON.parse(readFileSync(new URL('../data/osm-raw.json', import.meta.url), 'utf8'));
const proj = p => [(p.lon - ORIGIN[1]) * MX, (ORIGIN[0] - p.lat) * MZ];
const x0 = -R, z0 = -R, x1 = R, z1 = R;
let seed = 7;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const dm = pts => pts.flatMap(([x, z]) => [Math.round(x * 10), Math.round(z * 10)]);
const area2 = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
const centre = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
const inside = ([x, z], m = 0) => Math.hypot(x, z) < R - m;
/** Parts of a polyline that lie inside the map circle. */
function clipLine(p) {
  const out = []; let cur = null;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], dx = b[0] - a[0], dz = b[1] - a[1], A = dx * dx + dz * dz, B = a[0] * dx + a[1] * dz, D = B * B - A * (a[0] ** 2 + a[1] ** 2 - R * R);
    const t0 = D > 0 && A ? Math.max(0, (-B - Math.sqrt(D)) / A) : 1, t1 = D > 0 && A ? Math.min(1, (-B + Math.sqrt(D)) / A) : 0;
    if (t0 >= t1) { cur = null; continue; }
    const at = t => [a[0] + dx * t, a[1] + dz * t];
    if (!cur || t0 > 0) out.push(cur = [at(t0)]);
    cur.push(at(t1)); if (t1 < 1) cur = null;
  }
  return out;
}
/** Polygon clipped to the map circle (Sutherland-Hodgman against a 128-gon). */
function clipPoly(p) {
  if (p.every(q => inside(q))) return p;
  for (let k = 0; k < 128 && p.length; k++) {
    const a = (k + .5) / 128 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), side = q => q[0] * c + q[1] * s - R, o = [];
    p.forEach((q, i) => { const n = p[(i + 1) % p.length], d = side(q), e = side(n); if (d <= 0) o.push(q); if ((d < 0 && e > 0) || (d > 0 && e < 0)) { const t = d / (d - e); o.push([q[0] + (n[0] - q[0]) * t, q[1] + (n[1] - q[1]) * t]); } });
    p = o;
  }
  return p;
}

/** Join multipolygon outer ways into closed rings. */
function rings(e) {
  if (e.type === 'way') return e.geometry ? [e.geometry.map(proj)] : [];
  const parts = (e.members || []).filter(m => m.role !== 'inner' && m.geometry).map(m => m.geometry.map(proj));
  const out = [], same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05;
  while (parts.length) {
    let r = parts.pop(), grew = true;
    while (grew && !same(r[0], r.at(-1))) {
      grew = false;
      for (let i = 0; i < parts.length; i++) {
        let p = parts[i];
        if (same(p.at(-1), r.at(-1))) p = p.slice().reverse();
        if (same(p[0], r.at(-1))) { r = r.concat(p.slice(1)); parts.splice(i, 1); grew = true; break; }
      }
    }
    if (same(r[0], r.at(-1))) out.push(r);
  }
  return out;
}
/** Open ring, no duplicate points, positive winding. */
function clean(r) {
  const p = r.filter((q, i) => i === 0 || Math.hypot(q[0] - r[i - 1][0], q[1] - r[i - 1][1]) > 0.15);
  if (p.length > 1 && Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 0.15) p.pop();
  return area2(p) < 0 ? p.reverse() : p;
}

// ---------- occupancy raster (2 m cells): 1 building, 2 road, 3 water ----------
const C = 2, W = Math.ceil((x1 - x0) / C), H = Math.ceil((z1 - z0) / C), occ = new Uint8Array(W * H);
function scan(poly, fn) {
  const zs = poly.map(p => p[1]);
  for (let r = Math.max(0, Math.floor((Math.min(...zs) - z0) / C)); r <= Math.min(H - 1, (Math.max(...zs) - z0) / C); r++) {
    const z = z0 + (r + 0.5) * C, xs = [];
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[j], b = poly[i];
      if ((a[1] > z) !== (b[1] > z)) xs.push(a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (let c = Math.max(0, Math.round((xs[k] - x0) / C)); c < Math.min(W, Math.round((xs[k + 1] - x0) / C)); c++) fn(r * W + c);
  }
}
const stampDisc = (x, z, rad, v) => { const k = Math.ceil(rad / C), cx = Math.floor((x - x0) / C), cz = Math.floor((z - z0) / C); for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) if (Math.hypot(i, j) * C <= rad && cx + i >= 0 && cx + i < W && cz + j >= 0 && cz + j < H) occ[(cz + j) * W + cx + i] ||= v; };
const free = (x, z, rad) => { for (let i = -rad; i <= rad; i += C) for (let j = -rad; j <= rad; j += C) { const c = Math.floor((x + i - x0) / C), r = Math.floor((z + j - z0) / C); if (c < 0 || r < 0 || c >= W || r >= H || occ[r * W + c]) return false; } return true; };

// ---------- roads ----------
const WIDTH = { motorway: 11, trunk: 10, primary: 9.5, secondary: 8.5, tertiary: 7.5, motorway_link: 5.5, primary_link: 5.5, secondary_link: 5.5, tertiary_link: 5, residential: 5.6, unclassified: 5.6, living_street: 4.6, service: 4, pedestrian: 4, footway: 1.8, path: 1.6, steps: 2, cycleway: 2 };
const MAJOR = /^(motorway|trunk|primary|secondary|tertiary)/;
const roads = [], segGrid = new Map(), G = 40;
const addSeg = (a, b, major) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 20) || 1; for (let i = 0; i <= n; i++) { const k = `${Math.floor((a[0] + (b[0] - a[0]) * i / n) / G)},${Math.floor((a[1] + (b[1] - a[1]) * i / n) / G)}`; if (!segGrid.has(k)) segGrid.set(k, new Set()); segGrid.get(k).add([a, b, major]); } };
for (const e of elements) {
  const t = e.tags || {}, c = t.highway;
  if (!WIDTH[c] || !e.geometry || t.area === 'yes' || t.tunnel === 'yes') continue;
  for (const pts of clipLine(e.geometry.map(proj))) {
  const foot = /footway|path|steps|cycleway/.test(c), major = MAJOR.test(c);
  let w = WIDTH[c];
  if (t.lanes && !foot) w = Math.max(w * 0.7, Math.min(16, +t.lanes * 3.2 || w));
  roads.push({ p: dm(pts), w: +w.toFixed(1), c, k: foot ? 2 : major ? 0 : 1, o: t.oneway === 'yes' ? 1 : 0, ...(t.name && { n: t.name }) });
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s <= L; s += 2) stampDisc(a[0] + (b[0] - a[0]) * s / (L || 1), a[1] + (b[1] - a[1]) * s / (L || 1), w / 2 + 0.6, 2);
    if (!foot) addSeg(a, b, major);
  }
  }
}
function nearestRoad([x, z], max = 60) {
  let best = { d: max, major: false, q: null }, bestMajor = max;
  const cx = Math.floor(x / G), cz = Math.floor(z / G);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, b, m] of segGrid.get(`${cx + i},${cz + j}`) || []) {
    const dx = b[0] - a[0], dz = b[1] - a[1], s = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    const q = [a[0] + dx * s, a[1] + dz * s], d = Math.hypot(x - q[0], z - q[1]);
    if (d < best.d) best = { d, major: m, q };
    if (m && d < bestMajor) bestMajor = d;
  }
  return { ...best, dMajor: bestMajor };
}

// ---------- ground areas & water ----------
const KIND = { water: 'water', basin: 'water', reservoir: 'water', swimming_pool: 'pool', park: 'park', garden: 'park', recreation_ground: 'park', village_green: 'park', playground: 'play', golf_course: 'golf', pitch: 'pitch', track: 'pitch', grass: 'grass', meadow: 'grass', grassland: 'grass', wood: 'wood', forest: 'wood', scrub: 'wood', farmland: 'farm', orchard: 'wood', cemetery: 'grass', commercial: 'paved', retail: 'paved', industrial: 'paved', construction: 'dirt', brownfield: 'dirt', bunker: 'sand', sand: 'sand', green: 'green', fairway: 'fairway', tee: 'green', water_hazard: 'water', lateral_water_hazard: 'water', parking: 'paved' };
const areas = [], streams = [];
for (const e of elements) {
  const t = e.tags || {};
  if (e.type === 'node' || t.building || t.highway) continue;
  if (t.waterway && e.type === 'way' && /river|stream|canal|drain/.test(t.waterway) && !t.tunnel) {
    const w = +t.width || { river: 14, canal: 6, stream: 4, drain: 2 }[t.waterway];
    for (const pts of clipLine(e.geometry.map(proj))) { streams.push({ p: dm(pts), w }); pts.forEach(p => stampDisc(...p, w / 2 + 1, 3)); }
    continue;
  }
  const k = KIND[t.golf] || KIND[t.natural] || KIND[t.leisure] || KIND[t.landuse] || KIND[t.amenity];
  if (!k) continue;
  for (const r of rings(e)) { const p = clean(clipPoly(clean(r))); if (p.length < 3) continue; areas.push({ k, p: dm(p), a: area2(p), ...(t.name && { n: t.name }) }); if (k === 'water' || k === 'pool') scan(p, i => { occ[i] = 3; }); }
}
areas.sort((a, b) => b.a - a.a);
// Commercial blocks are named in OSM ("Ruko ..." = rows of shophouses): remember which cells they cover.
const rukoCells = new Uint8Array(W * H);
for (const a of areas) if (a.k === 'paved' && a.a < 150000 && /Ruko|Business|Square|Junction|Loft|Grande|Boulevard|Walk|Daikanyama/i.test(a.n || '')) { const poly = []; for (let i = 0; i < a.p.length; i += 2) poly.push([a.p[i] / 10, a.p[i + 1] / 10]); scan(poly, i => { rukoCells[i] = 1; }); }
const inRuko = ([x, z]) => rukoCells[Math.floor((z - z0) / C) * W + Math.floor((x - x0) / C)] === 1;

// ---------- buildings ----------
// Styles: 0 house 1 shophouse 2 apartment 3 office 4 mall 5 warehouse 6 civic 7 louvred tower 8 canopy 9 mosque 10 Mediterranean arcade shophouse
const buildings = []; let guessed = 0, added = 0, measured = 0;
// Measured heights (Open Buildings 2.5D). Reliable for big buildings, blurry for small ones.
const hFile = new URL('../data/heights.bin', import.meta.url), HGT = existsSync(hFile) ? readFileSync(hFile) : null;
if (HGT && HGT.length !== W * H) throw new Error('data/heights.bin was made for another radius: rerun tools/import-heights.py');
const heightOf = (p, q) => { if (!HGT) return 0; const v = []; scan(p, i => v.push(HGT[i] / 2)); v.sort((a, b) => a - b); return v.length ? v[Math.floor(v.length * q)] : 0; };
let units = 0;
for (const row of ROWS) {
  const L = row.line, cum = [0]; for (let i = 1; i < L.length; i++) cum.push(cum[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]));
  const along = s => { let i = 1; while (i < L.length - 1 && cum[i] < s) i++; const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1]); return [L[i - 1][0] + (L[i][0] - L[i - 1][0]) * t, L[i - 1][1] + (L[i][1] - L[i - 1][1]) * t]; };
  const n = Math.floor(cum.at(-1) / row.width), joint = Array.from({ length: n + 1 }, (_, k) => { const s = k * row.width, a = along(Math.max(0, s - 9)), b = along(Math.min(cum.at(-1), s + 9)), d = Math.hypot(b[0] - a[0], b[1] - a[1]); return { p: along(s), n: [-(b[1] - a[1]) / d, (b[0] - a[0]) / d] }; });
  const off = (j, o) => [j.p[0] + j.n[0] * o, j.p[1] + j.n[1] * o];
  for (let k = 0; k < n; k++) {
    const p = [off(joint[k], 0), off(joint[k + 1], 0), off(joint[k + 1], row.depth), off(joint[k], row.depth)];
    if (!inside(centre(p)) || HGT && heightOf(p, .5) < 5) continue;
    scan(p, i => { occ[i] = 1; }); units++;
    buildings.push({ p: dm(p), h: row.levels * row.floor, l: row.levels, s: row.style, f: 2 });
  }
}
const extraFile = new URL('../data/extra-buildings.json', import.meta.url);
const extras = existsSync(extraFile) ? JSON.parse(readFileSync(extraFile, 'utf8')).map(f => ({ type: 'way', extra: true, tags: { building: 'yes' }, geometry: Array.from({ length: f.length / 2 }, (_, i) => ({ lat: f[2 * i], lon: f[2 * i + 1] })) })) : [];
for (const e of [...elements, ...extras]) {
  const t = e.tags || {};
  if (!t.building || t.building === 'no' || e.type === 'node') continue;
  for (const r of rings(e)) {
    const p = clean(r), A = area2(p); if (p.length < 3 || A < 8) continue;
    const c = centre(p); if (!inside(c)) continue;
    if (e.extra) { // skip detections that sit on an existing building, a road or water
      let n = 0, hitB = 0, hitR = 0; scan(p, i => { n++; if (occ[i] === 1) hitB++; else if (occ[i]) hitR++; });
      if (A < 18 || !n || hitB / n > .15 || hitR / n > .35) continue;
      added++;
    }
    scan(p, i => { occ[i] = 1; });
    const near = nearestRoad(c), n = t.name || '', B = t.building;
    let lv = parseInt(String(t['building:levels'] || '').replace('>', '')) || 0, h = parseFloat(t.height) || 0;
    const known = lv || h;
    let s;
    if (/New Media Tower|Ojong/.test(n)) s = 7;
    else if (B === 'roof' || B === 'carport') s = 8;
    else if (B === 'mosque' || /^(Masjid|Mus[ho]+l)/i.test(n) || t.religion === 'muslim') s = 9;
    else if (/Mall|Supermall|Hypermart|Pasar|Plaza Summarecon|Digital Cent/i.test(n) || B === 'retail' && A > 1500) s = 4;
    else if (B === 'apartments' || /Apart|Residence|Tower [A-F]$|(Herald|Galaxy|Jefferson|Imperial|Carmel|Bryant|Avery|Dakota|Ellis|Franklin|Khan|Lucia|Edelweiss|Bougenville|Flamboyant|Tulip)/.test(n)) s = 2;
    else if (/school|university|hospital|public|church|kindergarten|college/.test(B) || /school|university|college|hospital|place_of_worship/.test(t.amenity || '')) s = 6;
    else if (/warehouse|industrial/.test(B)) s = 5;
    else if (B === 'office' || lv >= 6 || /hotel/i.test(n + (t.tourism || ''))) s = 3;
    else if (B === 'house') s = 0;
    else if (B === 'commercial' || B === 'retail' || t.shop || t.amenity) s = A > 1800 ? 3 : 1;
    else if (inRuko(c) && A > 30 && A < (e.extra ? 6000 : 900)) s = 1;
    else if (near.dMajor < 34 && A > 45 && A < 700) s = 1;
    else if (A > 2200) s = 5;
    else if (A > 700) s = near.dMajor < 60 ? 3 : 6;
    else s = 0;
    const mh = known ? 0 : heightOf(p, A > 700 ? .85 : .7);
    if (mh >= 3 && s !== 8) { // use the measurement; small footprints pick up blur from taller neighbours, so they are capped
      measured++;
      if (s === 1 && A > 500 && mh > 24) s = 3;
      if (s === 0) lv = mh < 4.5 || A < 40 ? 1 : mh < 10 ? 2 : 3;
      else if (s === 1) lv = mh < 6 ? 2 : mh < 14 ? 3 : 4;
      else { h = A < 200 ? Math.min(mh, 14) : mh; lv = Math.max(1, Math.round(h / [3.1, 3.6, 3.2, 3.8, 5, 4.5, 3.7, 4, 5, 4.5][s])); }
    } else if (!known) { guessed++; lv = [A < 60 ? 1 : 2, 3 + (rnd() < 0.35), 12, 4, 4, 2, 3, 12, 1, 2][s]; }
    lv ||= Math.max(1, Math.round(h / 3.5));
    h ||= lv * [3.1, 3.6, 3.2, 3.8, 5, 4.5, 3.7, 4, 5, 4.5][s];
    // Front = edge whose midpoint is closest to the nearest road.
    let f = 0;
    if (near.q) { let bd = 1e9; p.forEach((a, i) => { const b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2.5) return; const d = Math.hypot((a[0] + b[0]) / 2 - near.q[0], (a[1] + b[1]) / 2 - near.q[1]); if (d < bd) { bd = d; f = i; } }); }
    buildings.push({ p: dm(p), h: +h.toFixed(1), l: lv, s, f, ...(n && { n }) });
  }
}

// ---------- trees: [x,z,type,scale%]  type 0 round, 1 palm, 2 tall ----------
const trees = [];
const plant = (x, z, ty, sc, gap = 1.6) => { if (!inside([x, z], 5) || !free(x, z, gap)) return; trees.push(Math.round(x * 10), Math.round(z * 10), ty, Math.round(sc * 100)); };
for (const r of roads) if (r.k === 0) {
  const palm = /Boulevard|Gading Serpong/i.test(r.n || ''); let carry = 0;
  for (let i = 2; i < r.p.length; i += 2) {
    const a = [r.p[i - 2] / 10, r.p[i - 1] / 10], b = [r.p[i] / 10, r.p[i + 1] / 10], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    for (let s = carry; s < L; s += 11) for (const sd of [-1, 1]) { const o = r.w / 2 + 3.6; plant(a[0] + ux * s - uz * o * sd, a[1] + uz * s + ux * o * sd, palm && rnd() < 0.6 ? 1 : rnd() < 0.3 ? 2 : 0, 0.8 + rnd() * 0.5); }
    carry = (11 - (L - carry) % 11) % 11;
  }
}
const DENS = { wood: 1 / 70, park: 1 / 160, golf: 1 / 420, grass: 1 / 500, farm: 1 / 900 };
for (const a of areas) if (DENS[a.k]) { const poly = []; for (let i = 0; i < a.p.length; i += 2) poly.push([a.p[i] / 10, a.p[i + 1] / 10]); scan(poly, i => { if (rnd() < DENS[a.k] * C * C) plant(x0 + (i % W + rnd()) * C, z0 + (Math.floor(i / W) + rnd()) * C, rnd() < 0.15 ? 1 : rnd() < 0.3 ? 2 : 0, 0.7 + rnd() * 0.8); }); }
for (let i = 0; i < R * R * 4 / 1300; i++) plant(x0 + rnd() * (x1 - x0), z0 + rnd() * (z1 - z0), rnd() < 0.2 ? 1 : 0, 0.5 + rnd() * 0.6, 2);
for (const e of elements) if (e.type === 'node' && e.tags?.natural === 'tree') { const p = proj(e); plant(...p, 0, 1); }

// ---------- points of interest ----------
const pois = [];
for (const e of elements) { const t = e.tags || {}; if (!t.name) continue; const cafe = t.amenity === 'cafe' || t.shop === 'coffee' || /\b(kopi|coffee)\b/i.test(t.name); if (!cafe) continue; const c = e.type === 'node' ? proj(e) : rings(e)[0] && centre(rings(e)[0]); if (c && inside(c)) pois.push({ n: t.name, x: +c[0].toFixed(1), z: +c[1].toFixed(1) }); }

areas.forEach(a => delete a.a);
const out = JSON.stringify({ attribution: '© OpenStreetMap contributors (ODbL 1.0), Overture Maps, Google Open Buildings 2.5D (CC BY 4.0)', origin: ORIGIN, radius: R, buildings, roads, areas, streams, trees, pois });
writeFileSync(new URL('../public/data/map.json', import.meta.url), out);
const by = {}; buildings.forEach(b => by[b.s] = (by[b.s] || 0) + 1);
console.log({ MB: +(out.length / 1e6).toFixed(1), buildings: buildings.length, fromSatellite: added, alicanteUnits: units, measuredHeights: measured, guessedHeights: guessed, styles: by, roads: roads.length, areas: areas.length, trees: trees.length / 4, cafes: pois.length });
console.log(pois.map(p => p.n).join(' | '));
console.log('named areas:', areas.filter(a => a.n).map(a => `${a.n}(${a.k})`).join(' | ').slice(0, 2500));
