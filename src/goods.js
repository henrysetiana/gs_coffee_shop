// Goods on shop shelves, drawn as one mesh per shelf: what you find in an Indonesian minimarket, without any names on it.
// A part { k: 'goods', goods: 'noodles', s: [length, height, depth] } fills that space, front towards +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const paint = (g, c) => { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const box = (w, h, d, c, y = 0, z = 0, x = 0) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), c), tube = (a, b, h, c, y = 0, n = 8) => paint(new THREE.CylinderGeometry(a, b, h, n).translate(0, y + h / 2, 0), c);
/** A filled plastic bag: pinched at the top and bottom, fat in the middle. */
const bag = (w, h, d, c) => { const g = new THREE.BoxGeometry(w, h, d, 2, 4, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = Math.abs(p.getY(i) / h * 2); p.setZ(i, p.getZ(i) * (1 - t ** 3 * .85)); p.setX(i, p.getX(i) * (1 - (1 - t) * .07)); } g.translate(0, h / 2, 0); const o = g.toNonIndexed(); o.computeVertexNormals(); return paint(o, c); };
const pack = (w, h, d, c, band, mark) => [box(w, h, d, c), box(w * .9, h * .34, .004, band, h * .5, d / 2), ...(mark ? [box(w * .42, h * .22, .005, mark, h * .14, d / 2)] : [])];
const snack = (w, h, d, c, band, mark) => [bag(w, h, d, c), box(w * .7, h * .24, .006, band, h * .52, d * .5), box(w * .4, h * .18, .006, mark, h * .24, d * .47)];
const bottle = (r, h, c, label, cap) => [tube(r, r, h * .66, c), tube(r * .42, r, h * .2, c, h * .66), tube(r * .4, r * .4, h * .1, cap, h * .86), tube(r * 1.04, r * 1.04, h * .24, label, h * .28)];
const can = (c, band) => [tube(.032, .032, .105, c), tube(.033, .033, .035, band, .035), tube(.028, .032, .008, '#d9dcdc', .105)];

/** Each kind: [width, height, depth of one, how high they are stacked, list of things to draw]. */
const KINDS = {
  noodles: [.12, .1, .05, 2, [['#f4f4ec', '#2f8f4a', '#d8382c'], ['#f4f4ec', '#2f8f4a', '#d8382c'], ['#e8b52f', '#c8352a', '#fff6dc'], ['#3f9a55', '#f6e9a0', '#d8382c'], ['#d8382c', '#f6c53a', '#fff6dc'], ['#e07f2c', '#fff6dc', '#2f8f4a']].map(c => () => pack(.112, .096, .045, ...c))],
  cups: [.1, .115, .1, 1, [['#d8382c', '#fff6dc'], ['#e8b52f', '#d8382c'], ['#2f8f4a', '#fff6dc']].map(([c, b]) => () => [tube(.045, .034, .1, c, 0, 10), tube(.0455, .041, .03, b, .045, 10), tube(.047, .047, .008, '#f4f4ec', .1, 10)])],
  chips: [.15, .2, .09, 1, [['#f0902a', '#fff1c8', '#c8352a'], ['#3f7ec0', '#f6e9a0', '#f4f4ec'], ['#4a9a4a', '#f4f4ec', '#f0c23a'], ['#d8382c', '#f6c53a', '#f4f4ec'], ['#8a5aa8', '#f6d9ee', '#f6c53a'], ['#f0c23a', '#c8352a', '#f4f4ec']].map(c => () => snack(.145, .195, .08, ...c))],
  biscuits: [.17, .09, .07, 2, [['#c8352a', '#f6c53a'], ['#2b4f9a', '#f4f4ec'], ['#7a4a2c', '#f2d9a8'], ['#e8b52f', '#7a3b2e'], ['#f4f4ec', '#3f7ec0'], ['#e58aa0', '#fff6ee']].map(c => () => pack(.16, .082, .06, ...c))],
  chocolate: [.085, .13, .03, 1, [['#5a2f5f', '#f2d9a8'], ['#7a3b2e', '#f6c53a'], ['#c8352a', '#f4f4ec'], ['#2f5f8f', '#f4f4ec'], ['#3a2c28', '#d9b46a']].map(c => () => pack(.078, .125, .018, ...c))],
  candy: [.1, .11, .06, 1, [['#f6c53a', '#c8352a'], ['#57b0a0', '#f4f4ec'], ['#e58aa0', '#fff6ee'], ['#f0902a', '#fff1c8'], ['#3f7ec0', '#f4f4ec']].map(c => () => snack(.092, .11, .045, ...c, '#fff6dc'))],
  water: [.072, .235, .072, 1, [() => bottle(.032, .225, '#cfe6ef', '#3f86c8', '#3f86c8'), () => bottle(.032, .225, '#cfe6ef', '#3f86c8', '#3f86c8'), () => bottle(.032, .225, '#d6ecf0', '#e0574a', '#f4f4ec')]],
  tea: [.072, .225, .072, 1, [() => bottle(.032, .215, '#a5622c', '#c8352a', '#2f8f4a'), () => bottle(.032, .215, '#a5622c', '#f4f4ec', '#c8352a'), () => bottle(.032, .215, '#9ab04a', '#f4f4ec', '#4a9a4a'), () => bottle(.032, .215, '#c98a3a', '#f6c53a', '#3a2c28')]],
  soda: [.072, .225, .072, 1, [() => bottle(.032, .215, '#4a241c', '#c8352a', '#c8352a'), () => bottle(.032, .215, '#f0882a', '#f4f4ec', '#f0882a'), () => bottle(.032, .215, '#b8dcb0', '#3f9a55', '#3f9a55'), () => bottle(.032, .215, '#eef2f4', '#3f86c8', '#3f86c8'), () => bottle(.032, .215, '#e0506a', '#f4f4ec', '#e0506a')]],
  coffee: [.066, .125, .066, 1, [() => can('#5a3a28', '#d9b46a'), () => can('#3a2c28', '#f4f4ec'), () => can('#c8352a', '#f6c53a'), () => can('#3f7ec0', '#f4f4ec'), () => can('#2f8f4a', '#f6e9a0')]],
  milk: [.075, .17, .07, 1, [['#f4f4ec', '#3f7ec0', '#c8352a'], ['#7a4a2c', '#f4f4ec', '#f6c53a'], ['#f4b8c4', '#f4f4ec', '#d8506a'], ['#3f7ec0', '#f4f4ec', '#f6c53a']].map(c => () => [...pack(.068, .14, .062, ...c), box(.068, .022, .012, c[0], .14)])],
  soap: [.13, .19, .07, 1, [['#3f7ec0', '#f4f4ec', '#f6c53a'], ['#4a9a4a', '#f6e9a0', '#f4f4ec'], ['#e58aa0', '#f4f4ec', '#8a5aa8'], ['#f0902a', '#fff1c8', '#3f7ec0'], ['#8a5aa8', '#f4f4ec', '#f6c53a']].map(c => () => snack(.125, .185, .055, ...c))],
  shampoo: [.07, .18, .05, 1, [['#f4f4ec', '#3f86c8', '#3f86c8'], ['#3a3a44', '#d9b46a', '#3a3a44'], ['#4a9a6a', '#f4f4ec', '#f4f4ec'], ['#e58aa0', '#f4f4ec', '#f4f4ec'], ['#d9b46a', '#7a3b2e', '#7a3b2e']].map(([c, l, k]) => () => [box(.056, .135, .034, c), box(.046, .06, .036, l, .04), tube(.014, .014, .032, k, .135, 6)])],
  tissue: [.24, .13, .12, 2, [['#f4f4ec', '#8fc0e0', '#3f86c8'], ['#f4f4ec', '#f0b8c4', '#d8506a'], ['#f4f4ec', '#b8d8a0', '#4a9a4a']].map(c => () => pack(.23, .122, .11, ...c))],
  nappies: [.26, .3, .14, 1, [['#57b0c8', '#f4f4ec', '#f6c53a'], ['#f0c23a', '#f4f4ec', '#c8352a'], ['#a8c84a', '#f4f4ec', '#3f86c8']].map(c => () => snack(.25, .29, .12, ...c))],
  rice: [.24, .36, .14, 1, [['#f4f4ec', '#c8352a', '#2f8f4a'], ['#f4f4ec', '#2f8f4a', '#f6c53a'], ['#f4ecd8', '#3f7ec0', '#c8352a']].map(c => () => snack(.235, .35, .13, ...c))],
  oil: [.13, .22, .08, 1, [['#f2c23a', '#c8352a', '#f4f4ec'], ['#f0b830', '#2f8f4a', '#f4f4ec'], ['#f4d060', '#3f7ec0', '#f4f4ec']].map(c => () => snack(.125, .21, .07, ...c))],
  sauce: [.07, .2, .06, 1, [() => bottle(.028, .19, '#a82a1c', '#f6c53a', '#2f8f4a'), () => bottle(.028, .19, '#2c1c18', '#f4f4ec', '#c8352a'), () => bottle(.028, .19, '#d8402a', '#f4f4ec', '#f4f4ec')]],
  bread: [.16, .11, .11, 1, [['#c98a4a', '#f6e9c8', '#c8352a'], ['#b8763c', '#f4f4ec', '#3f7ec0'], ['#d9a060', '#f6c53a', '#7a3b2e']].map(c => () => snack(.15, .1, .09, ...c))],
  cakes: [.13, .09, .13, 1, [() => [tube(.05, .05, .012, '#f4f4ec'), tube(.04, .044, .05, '#8a5232', .012), tube(.03, .04, .022, '#f6e9c8', .062)], () => [tube(.05, .05, .012, '#f4f4ec'), paint(new THREE.TorusGeometry(.03, .016, 6, 12).rotateX(Math.PI / 2).translate(0, .028, 0), '#e58aa0')], () => [tube(.05, .05, .012, '#f4f4ec'), paint(new THREE.SphereGeometry(.042, 10, 6, 0, 7, 0, 1.57).translate(0, .012, 0), '#d99a4a')]]],
  cigarettes: [.062, .09, .03, 1, [['#f4f4ec', '#c8352a'], ['#c8352a', '#f6c53a'], ['#3a2c28', '#d9b46a'], ['#f4f4ec', '#3f7ec0'], ['#2f6a4a', '#f4f4ec'], ['#f2e2b8', '#7a3b2e']].map(c => () => pack(.055, .085, .022, ...c))],
  cartons: [.36, .26, .28, 2, [['#c9a06a', '#3f7ec0'], ['#c9a06a', '#c8352a'], ['#c9a06a', '#2f8f4a']].map(([c, b]) => () => [box(.35, .25, .27, c), box(.3, .1, .004, b, .08, .135), box(.35, .002, .05, '#e8d8b0', .25)])],
  icecream: [.12, .05, .08, 2, [['#c8352a', '#f6c53a'], ['#3f86c8', '#f4f4ec'], ['#e58aa0', '#f4f4ec'], ['#7a4a2c', '#f2d9a8'], ['#a8c84a', '#f4f4ec']].map(([c, b]) => () => [box(.11, .045, .07, c), box(.07, .047, .04, b)])],
  cupsPaper: [.085, .2, .085, 1, [() => [tube(.036, .028, .2, '#f7efe0', 0, 10), tube(.037, .034, .05, '#a5683c', .07, 10)]]],
  beans: [.12, .2, .08, 1, [['#3a2c28', '#d9b46a', '#f4f4ec'], ['#8a5232', '#f2d9a8', '#3a2c28'], ['#d9d0bc', '#8a5232', '#3a2c28']].map(c => () => snack(.115, .19, .07, ...c))],
  paper: [.23, .05, .3, 4, [['#f4f4ec', '#3f86c8'], ['#f4f4ec', '#e2a03f'], ['#f4f4ec', '#4a9a4a']].map(([c, b]) => () => [box(.22, .048, .29, c), box(.16, .03, .004, b, .008, .145)])],
  binders: [.07, .3, .24, 1, ['#3f7ec0', '#c8352a', '#3a3a44', '#4a9a4a', '#f0c23a'].map(c => () => [box(.062, .29, .22, c), box(.036, .09, .004, '#f4f4ec', .15, .11)])],
  clothes: [.3, .07, .26, 4, ['#8fc0d0', '#f4f4ec', '#e58aa0', '#f2d9a8', '#7a9ac0', '#a8c89a'].map(c => () => [box(.28, .06, .24, c), box(.1, .062, .242, '#ffffff', 0, 0, .05)])],
  medicine: [.09, .1, .05, 1, [['#f4f4ec', '#3f9a8a'], ['#f4f4ec', '#c8352a'], ['#f4f4ec', '#3f86c8'], ['#bfe0d8', '#f4f4ec']].map(c => () => pack(.082, .095, .04, ...c))],
  bowls: [.14, .05, .14, 5, [() => [paint(new THREE.CylinderGeometry(.062, .035, .045, 14).translate(0, .024, 0), '#f4f0e2'), tube(.063, .0625, .008, '#c8352a', .038, 14)]]],
};
export const GOODS = Object.keys(KINDS);

export function stock(p) {
  const [w0, h0, d0, stack, list] = KINDS[p.goods] || KINDS.biscuits, big = /^(rice|nappies|cartons|clothes|paper|binders|bowls|cakes|cupsPaper)$/.test(p.goods) ? 1 : 1.28, [w, h, d] = [w0 * big, h0 * big, d0 * big], [L, H, D] = p.s, n = Math.max(1, Math.floor(L / w + .01)), rows = Math.max(1, Math.min(p.rows || 2, Math.floor(D / d + .01))), up = Math.max(1, Math.min(stack, Math.floor(H / h + .05))), step = L / n, out = [];
  let seed = Math.abs(Math.round((p.p[0] * 31 + p.p[1] * 57 + p.p[2] * 91) * 100)) + 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; let kind = Math.floor(rnd() * list.length), left = 0;
  for (let i = 0; i < n; i++) { if (left-- <= 0) { kind = (kind + 1 + Math.floor(rnd() * (list.length - 1))) % list.length; left = 1 + Math.floor(rnd() * 3); } // the same thing stands side by side a few times
    const gone = rnd() < .05 && n > 1 ? 1 : 0; for (let r = gone; r < rows; r++) for (let j = 0; j < up - (r ? 0 : rnd() < .25 && up > 1 ? 1 : 0); j++) for (const g of list[kind]()) out.push(g.scale(big, big, big).rotateY((rnd() - .5) * .08).translate(-L / 2 + (i + .5) * step, j * h, D / 2 - d / 2 - r * d)); }
  const g = mergeGeometries(out); g.scale(1 / L, 1 / H, 1 / D); return g;
}
