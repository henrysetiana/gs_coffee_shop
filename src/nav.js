// Where people can walk. A grid of 25 cm cells over the plaza, with a shortest-path search on it.
// Roads can only be crossed on the zebra; walking between parked cars or on the lane costs more than the pavement.
import { at, sd, UPSTAIRS, ZEBRA } from './plaza.js';

const C = .25, S0 = -7, D0 = -12, W = 196, H = 214, N = W * H;
/** Ways out of the plaza, and the points to pass on the way to them. */
export const EXITS = { west: [[-6.5, 16.7], [-25, 16.2], [-47, 14.8]], east: [[41.2, 16.8], [60, 16.6], [80, 17.6]], farWest: [[-6.5, 40], [-25, 41], [-42, 42]], farEast: [[41.2, 40.4], [60, 42], [76, 43.5]] };

/** `up`: the floors upstairs instead of the street. */
export function createNav(world, up = false) {
  const base = new Float32Array(N), g = new Float32Array(N), from = new Int32Array(N), seen = new Int32Array(N), heap = new Int32Array(N * 4), key = new Float32Array(N); let run = 0;
  const cell = (s, d) => { const i = Math.floor((s - S0) / C), j = Math.floor((d - D0) / C); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; }, mid = k => [S0 + (k % W + .5) * C, D0 + (Math.floor(k / W) + .5) * C];
  const ground = (s, d) => d > 24.45 && d < 39 || d > 18.05 && d <= 24.45 ? Math.abs(s - ZEBRA.s) < (d > 24.45 && d < 31.1 ? 1.2 : ZEBRA.half) ? 1 : 0 : d >= 39 ? 1 : d > 7 && d < 13.2 ? 1.7 : d > 1.9 && d <= 7 ? 2.4 : d < -.2 ? 1.25 : 1;
  const open = up ? (s, d) => { if (d > -.2 || d < -11.9) return 0; const p = at(s, d); return world.floorAt(...p, UPSTAIRS) > UPSTAIRS - .1 && !world.solid(...p, .2, null, true, UPSTAIRS) ? 1 : 0; } : (s, d) => { const c = ground(s, d); return c && d < 20 && (world.solid(...at(s, d), .2, null, true) || d < -10 && world.stairs(...at(s, d), .1)) ? 0 : c; };
  const nav = {
    ready: false,
    /** Look again at what stands where. Takes a moment, so only after something was built or moved. */
    build() { for (let k = 0; k < N; k++) { base[k] = open(...mid(k)); }
      const shut = Uint8Array.from(base, c => c ? 0 : 1); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; if (base[k] && (shut[k - 1] || shut[k + 1] || shut[k - W] || shut[k + W] || shut[k - W - 1] || shut[k - W + 1] || shut[k + W - 1] || shut[k + W + 1])) base[k] *= 1.7; } // keep a little distance where there is room
      nav.ready = true; },
    /** Can one walk straight from here to there? The start may be a little off the free ground. */
    clear(x0, z0, x1, z1) { const [a, b] = sd(x0, z0), [c, d] = sd(x1, z1), m = Math.ceil(Math.hypot(c - a, d - b) / .1); let on = false; for (let i = 0; i <= m; i++) { const k = cell(a + (c - a) * i / m, b + (d - b) * i / m), free = k < 0 || base[k] > 0; if (free) on = true; else if (on || i > 4) return false; } return true; },
    /** Can someone stand here? Outside the grid the answer is yes: that is open pavement. */
    free(x, z) { const k = cell(...sd(x, z)); return k < 0 || base[k] > 0; },
    /** The free spot nearest to a point. */
    near(s, d, reach = 3) { const k = cell(s, d); if (k < 0 || base[k]) return [s, d]; let best = null, b = 1e9; const n = Math.ceil(reach / C), i0 = k % W, j0 = Math.floor(k / W); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const I = i0 + i, J = j0 + j; if (I < 0 || J < 0 || I >= W || J >= H || !base[J * W + I]) continue; const m = mid(J * W + I), q = Math.hypot(m[0] - s, m[1] - d); if (q < b) { b = q; best = m; } } return best; },
    /** Way from one point to another, in plaza coordinates, as a list of points. `taste` makes people prefer slightly different lines. */
    path(a, b, taste = 0) {
      const A = nav.near(...a), B = nav.near(...b); if (!A || !B) return null; const from0 = cell(...A), to = cell(...B); if (from0 < 0 || to < 0) return [b]; if (from0 === to) return [b];
      const [ts, td] = mid(to); let n = 0; run++;
      const cost = k => base[k] * (1 + .3 * (Math.sin((k % W) * .11 + taste * 7) * Math.sin(Math.floor(k / W) * .13 + taste * 13) + 1));
      const push = (k, f) => { let i = n++; if (n >= heap.length) { n--; return; } while (i > 0) { const p = i - 1 >> 1; if (key[heap[p]] <= f) break; heap[i] = heap[p]; i = p; } heap[i] = k; key[k] = f; };
      const pop = () => { const top = heap[0], last = heap[--n]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && key[heap[c + 1]] < key[heap[c]]) c++; if (key[heap[c]] >= key[last]) break; heap[i] = heap[c]; i = c; } heap[i] = last; return top; };
      const left = k => { const m = mid(k), x = Math.abs(m[0] - ts) / C, y = Math.abs(m[1] - td) / C; return Math.max(x, y) + .414 * Math.min(x, y); }, done = new Set();
      g[from0] = 0; seen[from0] = run; from[from0] = -1; push(from0, left(from0)); let found = false;
      while (n) { const k = pop(); if (done.has(k)) continue; done.add(k); if (k === to) { found = true; break; } const i = k % W, j = Math.floor(k / W);
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const I = i + di, J = j + dj; if (I < 0 || J < 0 || I >= W || J >= H) continue; const q = J * W + I; if (!base[q] || done.has(q) || di && dj && (!base[j * W + I] || !base[J * W + i])) continue; const f = g[k] + (di && dj ? 1.414 : 1) * cost(q); if (seen[q] !== run || f < g[q] - 1e-4) { seen[q] = run; g[q] = f; from[q] = k; push(q, f + left(q)); } } }
      if (!found) return null; const way = []; for (let k = to; k >= 0; k = from[k]) way.push(k); way.reverse();
      // Straighten: skip points as long as the direct line is no worse than the way found.
      const line = (a, b) => { const p = mid(a), q = mid(b), L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.ceil(L / (C * .5)); let c = 0; for (let i = 1; i <= m; i++) { const k = cell(p[0] + (q[0] - p[0]) * i / m, p[1] + (q[1] - p[1]) * i / m); if (!base[k]) return 1e9; c += cost(k) * L / m / C; } return c; };
      const out = []; let i = 0; while (i < way.length - 1) { let j = Math.min(way.length - 1, i + 90); while (j > i + 1 && line(way[i], way[j]) > (g[way[j]] - g[way[i]]) * 1.04 + .3) j -= j - i > 12 ? 4 : 1; out.push(mid(way[j])); i = j; }
      if (base[cell(...b)]) out[out.length - 1] = b; return out;
    },
  };
  return nav;
}
