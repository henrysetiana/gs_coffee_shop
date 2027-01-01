// Small things people carry: umbrellas, paper cups, shopping bags, bowls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sketchMaterial } from './style.js';

const mat = sketchMaterial({ vertexColors: true, side: THREE.DoubleSide, wash: 0, hatch: .08, figure: true });
export const tint = (g, c, shade) => { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); const k = new THREE.Color(c), n = g.attributes.position, a = new Float32Array(n.count * 3); for (let i = 0; i < n.count; i++) { const f = shade ? shade(n.getX(i), n.getY(i), n.getZ(i)) : 1; a.set([k.r * f, k.g * f, k.b * f], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const thing = (list, m = mat) => { const o = new THREE.Mesh(mergeGeometries(list), m); o.castShadow = true; return o; };
const cyl = (a, b, h, n = 12, y = 0) => new THREE.CylinderGeometry(a, b, h, n).translate(0, y + h / 2, 0);

/** Eight panels with sagging edges between the ribs. The hand is at the origin. */
function umbrella(c) {
  const P = [], R = .52, top = .78, ring = (i, k) => { const a = i / 32 * Math.PI * 2, rib = Math.abs(Math.sin(a * 4)), r = R * k * (1 - .07 * rib * k); return [Math.cos(a) * r, top - .2 * k * k * (1 + .18 * rib), Math.sin(a) * r]; };
  for (let j = 0; j < 5; j++) for (let i = 0; i < 32; i++) { const a = ring(i, j / 5), b = ring(i + 1, j / 5), d = ring(i, (j + 1) / 5), e = ring(i + 1, (j + 1) / 5); P.push(...a, ...e, ...d, ...a, ...b, ...e); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
  return thing([tint(g, c, (x, y, z) => Math.floor((Math.atan2(z, x) / Math.PI + 1) * 4) % 2 ? .86 : 1), tint(cyl(.008, .008, .88, 6, -.1), '#4a4250'), tint(cyl(.016, .016, .11, 8, -.12), '#8a5c3a')]);
}
const COLORS = ['#d9574a', '#4f7fa8', '#e3b23f', '#6f9a5a', '#a57ab8', '#3d4a68', '#e58aa0', '#57a39a'], made = new Map(), one = (k, f) => { if (!made.has(k)) made.set(k, f()); return made.get(k).clone(); };
export const newUmbrella = (n = Math.floor(Math.random() * COLORS.length)) => one('u' + n, () => umbrella(COLORS[n % COLORS.length]));
export const newCup = () => { const o = one('cup', () => thing([tint(cyl(.032, .025, .085, 12), '#f7efe0'), tint(cyl(.034, .034, .012, 12, .085), '#5a3a28'), tint(cyl(.0325, .029, .035, 12, .025), '#a5683c')])); o.userData = { hot: true }; return o; };
export const newBag = c => one('bag' + c, () => thing([tint(new THREE.BoxGeometry(.15, .17, .07).translate(0, -.15, 0), c), tint(new THREE.TorusGeometry(.04, .006, 4, 12).translate(0, -.045, 0), c), tint(new THREE.BoxGeometry(.06, .05, .05).translate(.02, -.05, 0), '#e2a03f')]));
