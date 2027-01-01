// Ambient cars that follow the real road graph (left-hand traffic).
import * as THREE from 'three';
import { sketchMaterial } from './style.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { parts, pts } from './city.js';

export function traffic(map, scene, count = 420) {
  const ways = [], starts = new Map();
  const add = (p, r) => { const w = { p, w: r.w, o: r.o, v: r.w > 8 ? 13 : 9 }; ways.push(w); const k = p[0].join(); starts.has(k) ? starts.get(k).push(w) : starts.set(k, [w]); };
  for (const r of map.roads) if (r.k === 0) { const p = pts(r.p); add(p, r); if (!r.o) add([...p].reverse(), r); }
  const box = (x, y, z, X, Y, Z) => new RoundedBoxGeometry(x, y, z, 3, Math.min(x, y, z) * .38).translate(X, Y, Z), wheel = (x, z) => new THREE.CylinderGeometry(.36, .36, .25, 16).rotateZ(Math.PI / 2).translate(x, .34, z);
  const geo = parts([box(1.75, .65, 4.1, 0, .72, 0), '#ffffff'], [box(1.55, .62, 2.3, 0, 1.33, .25), '#51727a'], [box(1.5, .16, 2, 0, 1.66, .25), '#ffffff'], [box(1.5, .12, .1, 0, .5, -2.05), '#5a5560'], [box(1.5, .12, .1, 0, .5, 2.05), '#5a5560'], ...[[-.8, 1.3], [.8, 1.3], [-.8, -1.3], [.8, -1.3]].map(a => [wheel(...a), '#2c2622']));
  const lit = parts(...[-.58, .58].flatMap(x => [[box(.3, .18, .08, x, .78, -2.03), '#fff0b8'], [box(.3, .16, .08, x, .8, 2.03), '#d9574a']])); // lamps are not tinted with the colour of the car, or they would not glow
  const mesh = new THREE.InstancedMesh(geo, sketchMaterial({ vertexColors: true, wash: .05 }), count), lamps = new THREE.InstancedMesh(lit, sketchMaterial({ vertexColors: true, wash: 0, hatch: 0, glow: [['#fff0b8', 'x'], ['#d9574a', 'x']] }), count); lamps.frustumCulled = false; lamps.instanceMatrix = mesh.instanceMatrix; mesh.castShadow = true; mesh.frustumCulled = false;
  const cols = ['#f4f0e4', '#f4f0e4', '#c9ccc8', '#474747', '#b8412f', '#e3a93d', '#3f7480', '#8a9a5b'].map(c => new THREE.Color(c)), pickWay = () => ways[Math.floor(Math.random() * ways.length)];
  const cars = Array.from({ length: count }, (_, i) => { mesh.setColorAt(i, cols[i % cols.length]); return { w: pickWay(), i: 1, s: 0, v: .8 + Math.random() * .4, a: 0, side: Math.random() }; });
  scene.add(mesh, lamps);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), one = new THREE.Vector3(.8, .8, .8); // cars are sized to the people
  /** `you` is the player on the street: cars brake for them, for everyone at a crossing, and for the car in front. */
  const step = (dt, you, crossing = []) => {
    cars.forEach((c, n) => {
      let go = 1; if (you && c.x !== undefined) { const dx = you.x - c.x, dz = you.z - c.z, fx = -Math.sin(c.a), fz = -Math.cos(c.a), ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (ahead > 0 && ahead < 11 && side < 1.9) go = 0; }
      if (c.x !== undefined) { const fx = -Math.sin(c.a), fz = -Math.cos(c.a);
        for (const p of crossing) { const dx = p.x - c.x, dz = p.z - c.z, ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (side < 5.5 && ahead > 4.2 && ahead < 9.5 || side < 1.3 && ahead > 0 && ahead <= 4.2) go = 0; }
        for (const o of cars) { if (o === c || o.x === undefined || Math.cos(o.a - c.a) < .5) continue; const dx = o.x - c.x, dz = o.z - c.z, ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (side < 1.5 && ahead > 0 && ahead < 9) go = Math.min(go, Math.max(0, (ahead - 5) / 4)); } }
      c.go = (c.go ?? 1) + (go - (c.go ?? 1)) * Math.min(1, dt * 6);
      c.s += c.w.v * c.v * c.go * dt; let a, b, L;
      for (let g = 0; g < 50; g++) { a = c.w.p[c.i - 1]; b = c.w.p[c.i]; L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (c.s <= L) break; c.s -= L; if (++c.i >= c.w.p.length) { const nx = starts.get(c.w.p.at(-1).join())?.filter(w => w.p[1].join() !== c.w.p.at(-2).join()); c.w = nx?.length ? nx[Math.floor(Math.random() * nx.length)] : pickWay(); c.i = 1; } }
      const dx = (b[0] - a[0]) / (L || 1), dz = (b[1] - a[1]) / (L || 1), off = c.w.o ? (c.side < .5 ? -1 : 1) * c.w.w * .23 : c.w.w * .25;
      const t = Math.atan2(-dx, -dz); let d = t - c.a; d = Math.atan2(Math.sin(d), Math.cos(d)); c.a += d * Math.min(1, dt * 5);
      c.x = a[0] + dx * c.s + dz * off; c.z = a[1] + dz * c.s - dx * off;
      m.compose(pos.set(c.x, 0, c.z), q.setFromAxisAngle(up, c.a), one); mesh.setMatrixAt(n, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  return { step, cars };
}
