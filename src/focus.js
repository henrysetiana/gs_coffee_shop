// The part of the map we are polishing right now. Make `r` larger (or move x, z) to open up more of the city.
// Coordinates are metres from the Alicante entrance, the same as in map.json and scene.json.
export const FOCUS = { name: 'Ruko Serpong', x: 128, z: 28, r: 105 };
export const inFocus = (x, z, extra = 0) => Math.hypot(x - FOCUS.x, z - FOCUS.z) < FOCUS.r + extra;

/** Parts of a flat [x, z, x, z…] line (decimetres) that lie inside the circle. */
function clipLine(p, R) {
  const X = FOCUS.x * 10, Z = FOCUS.z * 10, out = []; R *= 10; let cur = null;
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2] - X, az = p[i - 1] - Z, dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], A = dx * dx + dz * dz, B = ax * dx + az * dz, D = B * B - A * (ax * ax + az * az - R * R);
    const t0 = D > 0 && A ? Math.max(0, (-B - Math.sqrt(D)) / A) : 1, t1 = D > 0 && A ? Math.min(1, (-B + Math.sqrt(D)) / A) : 0; if (t0 >= t1) { cur = null; continue; }
    const at = t => [p[i - 2] + dx * t, p[i - 1] + dz * t]; if (!cur || t0 > 0) out.push(cur = at(t0)); cur.push(...at(t1)); if (t1 < 1) cur = null;
  }
  return out;
}
/** A flat polygon cut to the circle. */
function clipPoly(p, R) {
  let q = []; for (let i = 0; i < p.length; i += 2) q.push([p[i], p[i + 1]]); const X = FOCUS.x * 10, Z = FOCUS.z * 10; R *= 10;
  for (let k = 0; k < 64 && q.length; k++) { const a = k / 32 * Math.PI, c = Math.cos(a), s = Math.sin(a), side = v => (v[0] - X) * c + (v[1] - Z) * s - R, o = [];
    q.forEach((v, i) => { const n = q[(i + 1) % q.length], d = side(v), e = side(n); if (d <= 0) o.push(v); if ((d < 0 && e > 0) || (d > 0 && e < 0)) { const t = d / (d - e); o.push([v[0] + (n[0] - v[0]) * t, v[1] + (n[1] - v[1]) * t]); } }); q = o; }
  return q.flat();
}
/** Keep only what is near the focus. map.json itself stays complete. */
export function crop(map) {
  const R = FOCUS.r, mid = p => { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [x / p.length / 5, z / p.length / 5]; }, trees = [];
  for (let i = 0; i < map.trees.length; i += 4) if (inFocus(map.trees[i] / 10, map.trees[i + 1] / 10, -2)) trees.push(...map.trees.slice(i, i + 4));
  const lines = l => l.flatMap(o => clipLine(o.p, R).map(p => ({ ...o, p })));
  return { ...map, radius: R, cx: FOCUS.x, cz: FOCUS.z, trees, buildings: map.buildings.filter(b => inFocus(...mid(b.p), 4)), roads: lines(map.roads), streams: lines(map.streams), areas: map.areas.map(a => ({ ...a, p: clipPoly(a.p, R) })).filter(a => a.p.length > 5), pois: map.pois.filter(p => inFocus(p.x, p.z)) };
}
