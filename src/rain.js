// Falling rain around the camera. Each drop ends on whatever covers that spot, so it stays dry under roofs.
import * as THREE from 'three';

const R = 13, UP = 8, DOWN = 11, N = 2200, SPLASH = 260;
export function createRain(scene, roof) {
  const quad = (w, h, r) => new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0).rotateY(r), join = l => { const P = l.flatMap(g => [...g.toNonIndexed().attributes.position.array]); return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); };
  // Opacity marks the strokes for the final pass, which keeps them crisp; they are not blended.
  const mat = new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, blending: THREE.NoBlending, opacity: .4, depthWrite: false, side: THREE.DoubleSide });
  const drops = new THREE.InstancedMesh(join([quad(.009, .42, 0), quad(.009, .42, Math.PI / 2)]), mat, N), tick = a => quad(.01, .07, a).translate(0, .01, 0).rotateZ(-.7).translate(.03, 0, 0).rotateY(a), rings = new THREE.InstancedMesh(join([0, 1, 2, 3, 4].map(i => tick(i * 1.2566))), mat, SPLASH);
  for (const m of [drops, rings]) { m.frustumCulled = false; m.renderOrder = 20; m.visible = false; scene.add(m); }
  const d = Array.from({ length: N }, () => ({ y: -1e9, floor: 0 })), s = Array.from({ length: SPLASH }, () => ({ age: 1 })), M = new THREE.Matrix4(), none = new THREE.Matrix4().makeScale(0, 0, 0), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, .09)), id = new THREE.Quaternion(), p = new THREE.Vector3(), z = new THREE.Vector3(); let next = 0, cells = new Map(), age = 0;
  const cover = (x, zz) => { const k = Math.round(x * 2) + ',' + Math.round(zz * 2); let h = cells.get(k); if (h === undefined) cells.set(k, h = roof(x, zz)); return h; };
  return { update(dt, cam, fwd, amount, color) {
    drops.visible = rings.visible = amount > .02; if (!drops.visible) return; mat.color.copy(color); if ((age += dt) > 4) { age = 0; cells.clear(); }
    const cx = cam.x + fwd.x * 6, cz = cam.z + fwd.z * 6, top = cam.y + UP, low = cam.y - DOWN, n = Math.round(N * amount);
    for (let i = 0; i < N; i++) { const o = d[i]; if (i >= n) { drops.setMatrixAt(i, none); continue; }
      if (o.y < o.floor || o.y < low || Math.abs(o.x - cx) > R + 2 || Math.abs(o.z - cz) > R + 2) {
        if (o.y < o.floor && o.y > low - 1 && o.seen && o.floor < cam.y + 1) { const r = s[next = (next + 1) % SPLASH]; r.x = o.x; r.y = o.floor; r.z = o.z; r.age = 0; }
        const first = o.x === undefined || o.y < -1e8; o.x = cx + (Math.random() * 2 - 1) * R; o.z = cz + (Math.random() * 2 - 1) * R; o.y = first ? low + Math.random() * (UP + DOWN) : top - Math.random() * 3; o.v = 9 + Math.random() * 4; o.floor = Math.max(cover(o.x, o.z), .02); o.seen = o.y > o.floor; }
      o.y -= o.v * dt; o.x += .09 * o.v * dt; if (o.y > o.floor && Math.abs(o.x - cam.x) + Math.abs(o.z - cam.z) > 3.4) { z.set(1, .7 + o.v * .05, 1); drops.setMatrixAt(i, M.compose(p.set(o.x, o.y, o.z), q, z)); } else drops.setMatrixAt(i, none); }
    s.forEach((r, i) => { if (r.age >= 1) return rings.setMatrixAt(i, none); r.age += dt * 4.5; const k = .5 + r.age * 1.3; rings.setMatrixAt(i, r.age >= 1 ? none : M.compose(p.set(r.x, r.y, r.z), id, z.set(k, 1.2 - r.age * .7, k))); });
    drops.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true;
  } };
}
