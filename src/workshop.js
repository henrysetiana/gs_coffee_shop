// The workshop: build one asset out of shapes, signs and library models, and recolour or resize each part.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { SHAPES, buildPart, dropShot, library, palette, repaint, saveAsset } from './assets.js';
import { el, number, sureButton } from './dom.js';

const copy = o => JSON.parse(JSON.stringify(o)), R = 180 / Math.PI, near = v => Math.round(v * 1000) / 1000;
const NAMES = { model: p => library.get(p.ref)?.title || 'Model', sign: p => `Sign “${p.text}”` };
let renderer;

export async function openWorkshop({ id, used, onSave, onDelete }) {
  if (document.getElementById('workshop')) return;
  const from = id && library.get(id), own = !!from?.mine;
  // Library originals are never changed: editing one starts a copy.
  const def = own ? copy(from) : { id: 'my-' + crypto.randomUUID().slice(0, 8), title: from ? `${from.title} (mine)` : 'New asset', cat: 'My assets', parts: from ? [{ k: 'model', ref: id, p: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1] }] : [{ k: 'box', color: '#d9a066', p: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1] }] };
  delete def.mine; let sel = 0, dirty = false, closed = false; const objs = [];

  const view = el('div', { className: 'view' }), parts = el('div', { className: 'parts' }), props = el('div', { className: 'props' }), msg = el('span', { className: 'saved' });
  const title = el('input', { value: def.title, maxLength: 60, 'aria-label': 'Asset name', oninput: () => { def.title = title.value; dirty = true; } });
  const saveB = el('button', { className: 'main', textContent: 'Save asset', onclick: store });
  const add = el('select', { 'aria-label': 'Add a part', onchange: () => { const k = add.value; add.value = ''; if (k) insert(k); } }, new Option('+ Add part…', ''),
    el('optgroup', { label: 'Shapes' }, Object.entries(SHAPES).map(([k, s]) => new Option(s[0], k)), new Option('Sign with text', 'sign')), el('optgroup', { label: 'Library models' }, [...library.values()].filter(a => !a.mine && a.cat !== 'Hidden').map(a => new Option(a.title, '@' + a.id))));
  const closeB = el('button', { textContent: 'Close', onclick: () => { if (dirty && !closeB.dataset.sure) { closeB.dataset.sure = 1; closeB.textContent = 'Discard changes?'; setTimeout(() => { delete closeB.dataset.sure; closeB.textContent = 'Close'; }, 3500); } else close(); } });
  const solid = el('input', { type: 'checkbox', checked: def.solid !== false, onchange: () => { if (solid.checked) delete def.solid; else def.solid = false; dirty = true; } });
  const box = el('div', { id: 'workshop', role: 'dialog', 'aria-label': 'Asset workshop' }, el('header', {}, el('h2', { textContent: 'Workshop' }), title, saveB, msg, own ? sureButton('Delete asset', used(id) ? `Delete it and ${used(id)} on the map?` : 'Really delete?', async () => { await onDelete(id); close(); }) : null, closeB),
    el('section', {}, el('div', { className: 'side' }, add, parts, el('label', { className: 'tick' }, solid, 'Blocks people and vehicles')), view, el('div', { className: 'side' }, props)));
  document.body.append(box);

  // ---------- preview ----------
  renderer ||= new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.shadowMap.enabled = true; const dom = renderer.domElement; view.append(dom);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, .02, 600), sun = new THREE.DirectionalLight('#ffe9c4', 2.5), group = new THREE.Group(); scene.background = new THREE.Color('#e9dfc4');
  sun.position.set(-20, 36, 26); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .03; const shade = sun.shadow.camera; shade.left = shade.bottom = -12; shade.right = shade.top = 12; shade.far = 120;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ color: '#cfc7a0' })); floor.receiveShadow = true; floor.position.y = -.004;
  const rule = new THREE.GridHelper(20, 20, '#8b7d5c', '#b8ad85'); scene.add(new THREE.HemisphereLight('#dfeaf0', '#c9ab80', 1.6), sun, floor, rule, group);
  const orbit = new OrbitControls(camera, dom); orbit.enableDamping = true; orbit.maxPolarAngle = 1.55;
  const gizmo = new TransformControls(camera, dom); gizmo.setSize(.75); gizmo.setTranslationSnap(.05); gizmo.setRotationSnap(Math.PI / 36); gizmo.setScaleSnap(.05); scene.add(gizmo.getHelper());
  gizmo.addEventListener('dragging-changed', e => { orbit.enabled = !e.value; if (!e.value) showProps(); });
  gizmo.addEventListener('objectChange', () => { const o = objs[sel], p = def.parts[sel]; if (!o || !p) return; o.scale.set(...o.scale.toArray().map(v => Math.max(.02, Math.abs(v)))); p.p = o.position.toArray().map(near); p.s = o.scale.toArray().map(near); p.r = [o.rotation.x, o.rotation.y, o.rotation.z].map(v => near(v * R)); dirty = true; });
  const size = new ResizeObserver(() => { const w = view.clientWidth, h = view.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }); size.observe(view);
  const ray = new THREE.Raycaster(); let press;
  dom.onpointerdown = e => press = gizmo.axis ? null : [e.clientX, e.clientY];
  dom.onpointerup = e => { if (!press || Math.hypot(e.clientX - press[0], e.clientY - press[1]) > 5) return; const b = dom.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), camera); let o = ray.intersectObject(group, true)[0]?.object; while (o && o.parent !== group) o = o.parent; pick(o ? objs.indexOf(o) : -1); };
  function frame() { const b = new THREE.Box3().setFromObject(group); if (b.isEmpty()) return; const c = b.getCenter(new THREE.Vector3()), d = Math.max(1, b.getSize(new THREE.Vector3()).length()) * 1.5; orbit.target.copy(c); camera.position.set(c.x + d * .5, c.y + d * .4, c.z + d * .8); }

  // ---------- parts ----------
  const nameOf = p => p.n || NAMES[p.k]?.(p) || SHAPES[p.k][0], jobs = new WeakMap();
  async function rebuild(p) { const job = {}; jobs.set(p, job); let o; try { o = await buildPart(p); } catch (e) { msg.textContent = `Could not load ${nameOf(p)}`; return; } const i = def.parts.indexOf(p); if (closed || i < 0 || jobs.get(p) !== job) return; objs[i]?.removeFromParent(); objs[i] = o; group.add(o); if (i === sel) gizmo.attach(o); }
  function pick(i) { sel = i; objs[i] ? gizmo.attach(objs[i]) : gizmo.detach(); showParts(); parts.children[i]?.scrollIntoView({ block: 'nearest' }); showProps(); }
  async function insert(k, p) {
    p ||= k[0] === '@' ? { k: 'model', ref: k.slice(1) } : k === 'sign' ? { k, text: 'KOPI', color: '#6b3f2a', ink: '#fff5e0', s: [1.6, .5, .08] } : { k, color: '#c8553d' };
    p = { p: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1], ...p }; def.parts.push(p); dirty = true; sel = def.parts.length - 1; await rebuild(p); pick(def.parts.indexOf(p));
  }
  function drop(i) { def.parts.splice(i, 1); objs.splice(i, 1)[0]?.removeFromParent(); dirty = true; pick(Math.min(i, def.parts.length - 1)); }
  function showParts() { parts.replaceChildren(...def.parts.map((p, i) => el('button', { 'aria-pressed': i === sel, onclick: () => pick(i) }, p.color ? el('i', { style: `background:${p.color}` }) : null, nameOf(p)))); }
  async function showProps() {
    const p = def.parts[sel]; if (!p) { props.replaceChildren(el('div', { className: 'note', textContent: def.parts.length ? 'Click a part to edit it.' : 'Add a part to begin.' })); return; }
    const place = () => { const o = objs[def.parts.indexOf(p)]; if (o) { o.position.set(...p.p); o.rotation.set(...p.r.map(v => v / R)); o.scale.set(...p.s); } dirty = true; };
    let wait; const later = () => { dirty = true; clearTimeout(wait); wait = setTimeout(() => rebuild(p), 60); };
    const triple = (label, key, names, st, min) => el('fieldset', {}, el('legend', { textContent: label }), names.map((n, i) => number(n, p[key][i], st, v => { p[key][i] = v; place(); if (p.k === 'sign' && key === 's') later(); }, min)));
    const colour = (label, value, set) => el('label', { className: 'swatch', title: label }, el('input', { type: 'color', value, 'aria-label': label, oninput: e => { set(e.target.value); later(); } }), label);
    const modes = el('div', { className: 'row' }, [['translate', 'Move'], ['rotate', 'Turn'], ['scale', 'Resize']].map(([m, t]) => el('button', { textContent: t, 'aria-pressed': gizmo.mode === m, onclick: () => { gizmo.setMode(m); showProps(); } })));
    const colours = el('fieldset', { className: 'colours' }, el('legend', { textContent: 'Colours' }));
    if (p.k === 'model') { p.colors ||= {}; palette(p.ref).then(cs => { colours.append(...cs.slice(0, 16).map((c, i) => colour(`Colour ${i + 1}`, p.colors[c[0]] || c[0], v => repaint(p.colors, c, v)))); }).catch(() => {}); }
    else colours.append(colour(p.k === 'sign' ? 'Board' : 'Colour', p.color, v => p.color = v), ...(p.k === 'sign' ? [colour('Letters', p.ink, v => p.ink = v)] : []));
    const see = SHAPES[p.k] && el('label', { className: 'tick' }, el('input', { type: 'checkbox', checked: !!p.glass, onchange: e => { if (e.target.checked) p.glass = true; else delete p.glass; later(); } }), 'See-through glass');
    props.replaceChildren(el('label', { className: 'num wide' }, 'Part name', el('input', { value: nameOf(p), maxLength: 40, oninput: e => { p.n = e.target.value.trim(); if (!p.n) delete p.n; dirty = true; showParts(); } })), modes, p.k === 'sign' ? el('label', { className: 'num wide' }, 'Text', el('input', { value: p.text, maxLength: 40, oninput: e => { p.text = e.target.value; later(); } })) : '', colours, see || '',
      triple(p.k === 'model' ? 'Size (times)' : 'Size (m)', 's', ['Width', 'Height', 'Depth'], .05, .02), triple('Position (m)', 'p', ['Right', 'Up', 'Front'], .05), triple('Turn (°)', 'r', ['Tilt', 'Spin', 'Roll'], 5),
      el('div', { className: 'row' }, el('button', { textContent: 'Duplicate', onclick: () => { const c = copy(p); c.p[0] = near(c.p[0] + .5); insert(null, c); } }), el('button', { className: 'danger', textContent: 'Remove part', onclick: () => drop(def.parts.indexOf(p)) })));
  }
  async function store() {
    if (!def.parts.length) { msg.textContent = 'Add a part first'; return; } def.title = def.title.trim() || 'Untitled'; saveB.disabled = true; msg.textContent = 'Saving…';
    try { const d = copy(def); d.parts.forEach(p => { if (p.colors && !Object.keys(p.colors).length) delete p.colors; }); await saveAsset(d); dropShot(d.id); close(); await onSave(library.get(d.id)); } catch (e) { saveB.disabled = false; msg.textContent = `Not saved: ${e.message}`; }
  }
  const keyed = e => { if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return; if (e.code === 'Delete' && sel >= 0 && def.parts[sel]) drop(sel); else if (e.code === 'Escape') pick(-1); }; addEventListener('keydown', keyed);
  function close() { closed = true; removeEventListener('keydown', keyed); renderer.setAnimationLoop(null); size.disconnect(); gizmo.detach(); gizmo.dispose(); orbit.dispose(); dom.onpointerdown = dom.onpointerup = null; dom.remove(); box.remove(); }
  renderer.setAnimationLoop(() => { orbit.update(); renderer.render(scene, camera); });
  showParts(); await Promise.all(def.parts.map(rebuild)); if (closed) return; frame(); pick(0);
}
