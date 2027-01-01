// Soft shadows for the lamps nearest to you. Each lamp looks down its own cone into one tile of a shared depth picture.
// Only a couple of tiles are redrawn per frame, and only with things that stand on the street, so this stays cheap.
import * as THREE from 'three';

export const SLOTS = 6; const SIZE = 512, COLS = 3, ROWS = 2;
export function createLampShadows({ renderer, scene, ink, roots }) {
  const rt = new THREE.WebGLRenderTarget(SIZE * COLS, SIZE * ROWS, { depthBuffer: true }); rt.depthTexture = new THREE.DepthTexture(SIZE * COLS, SIZE * ROWS, THREE.UnsignedIntType); rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter; rt.scissorTest = true;
  const mat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false }), slots = Array.from({ length: SLOTS }, () => { const cam = new THREE.PerspectiveCamera(120, 1, .12, 10); cam.layers.set(1); return { cam, key: null, age: 1e9, seen: false }; });
  const u = ink.uniforms; u.tL.value = rt.depthTexture; const at = new THREE.Vector3(); let turn = 0, marked = -1e9;
  return {
    /** Give tiles to these lamps ({ key, x, y, z, r, dir, cos }), nearest first. Returns which tile each one has, or -1. */
    assign(lamps) {
      const want = lamps.slice(0, SLOTS), keys = new Set(want.map(l => l.key)); for (const s of slots) if (s.key && !keys.has(s.key)) s.key = null;
      for (const l of want) { let s = slots.find(s => s.key === l.key); if (!s) { s = slots.find(s => !s.key); s.key = l.key; s.seen = false; s.age = 1e9; } s.lamp = l; }
      return key => { const i = slots.findIndex(s => s.key === key && s.seen); return i; };
    },
    /** Redraw the tiles that have waited longest. */
    render(count, now) {
      const list = slots.filter(s => s.key).sort((a, b) => b.age - a.age).slice(0, count); for (const s of slots) s.age++; if (!list.length) return;
      if (now - marked > 1500) { marked = now; for (const r of roots()) r.traverse(o => { if (o.isMesh && o.castShadow) o.layers.enable(1); }); }
      const auto = scene.matrixWorldAutoUpdate; scene.matrixWorldAutoUpdate = false; scene.overrideMaterial = mat;
      for (const s of list) { const i = slots.indexOf(s), l = s.lamp, c = s.cam; c.fov = Math.min(132, 2 * Math.acos(l.cos) * 180 / Math.PI); c.far = l.r; c.up.set(0, Math.abs(l.dir[1]) > .9 ? 0 : 1, Math.abs(l.dir[1]) > .9 ? 1 : 0); c.position.set(l.x, l.y, l.z); c.lookAt(at.set(l.x + l.dir[0], l.y + l.dir[1], l.z + l.dir[2])); c.updateProjectionMatrix(); c.updateMatrixWorld();
        const x = i % COLS * SIZE, y = Math.floor(i / COLS) * SIZE; rt.viewport.set(x, y, SIZE, SIZE); rt.scissor.set(x, y, SIZE, SIZE); renderer.setRenderTarget(rt); renderer.render(scene, c);
        u.lampM.value[i].multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); s.age = 0; s.seen = true; }
      scene.overrideMaterial = null; scene.matrixWorldAutoUpdate = auto; renderer.setRenderTarget(null); turn++;
    },
  };
}
