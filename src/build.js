// Build mode: pick assets from the library, place them on the map, move, turn, resize and edit them.
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { addPolyfork, deleteAsset, instance, library, thumbnail } from './assets.js';
import { el, number } from './dom.js';
import { openWorkshop } from './workshop.js';
import './build.css';

const CATALOG = 'https://raw.githubusercontent.com/lucas-martinic/polyfork-catalog/main/catalog.json', RAD = Math.PI / 180;
const deg = r => ((Math.round(r / RAD * 100) / 100) % 360 + 360) % 360;

export function createBuilder({ scene, camera, orbit, dom, world, me, clearTrees, onOpen, onClose }) {
  let on = false, cat = 'All', query = '', ghost = null, picked = null, busy = false, catalog, past = [], future = [], before;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v = new THREE.Vector3(), q = new THREE.Quaternion(), e3 = new THREE.Euler();

  // ---------- panel ----------
  const grid = el('div', { className: 'grid' }), tabs = el('div', { className: 'tabs' }), note = el('div', { className: 'note' }), saved = el('span', { className: 'saved' });
  const search = el('input', { type: 'search', placeholder: 'Search assets', 'aria-label': 'Search assets', oninput: () => { query = search.value.trim().toLowerCase(); list(); } });
  const undoB = el('button', { textContent: 'Undo', onclick: () => step(past, future) }), redoB = el('button', { textContent: 'Redo', onclick: () => step(future, past) });
  const panel = el('aside', { id: 'library', hidden: true, 'aria-label': 'Asset library' },
    el('header', {}, el('h2', { textContent: 'Asset library' }), saved, el('button', { textContent: 'Close', onclick: () => api.close() })),
    el('div', { className: 'row' }, el('button', { className: 'main', textContent: '+ New asset', onclick: () => edit(null) }), undoB, redoB), search, tabs, note, grid);
  const inspector = el('aside', { id: 'inspector', hidden: true, 'aria-label': 'Selected object' });
  document.body.append(panel, inspector); world.onStatus(s => saved.textContent = s);

  const seen = new IntersectionObserver(es => es.forEach(async e => { if (!e.isIntersecting) return; seen.unobserve(e.target); try { e.target.src = await thumbnail(e.target.dataset.id); } catch { e.target.alt = 'No preview'; } }), { root: grid, rootMargin: '150px' });
  function card(a) {
    const img = el('img', { alt: '', draggable: false }); img.dataset.id = a.id; seen.observe(img);
    return el('div', { className: 'card' }, el('button', { className: 'pick', title: `Place ${a.title}`, onclick: () => hold(a.id) }, img, el('span', { textContent: a.title }), a.drive ? el('i', { textContent: a.drive === 'bike' ? 'rideable' : 'driveable' }) : null),
      el('div', { className: 'mini' }, el('button', { textContent: a.mine ? 'Edit' : 'Edit copy', onclick: () => edit(a.id) }), a.rig ? el('button', { textContent: me.person === a.id ? 'You' : 'Play as', onclick: async () => { await me.become(a.id); list(); } }) : null));
  }
  function list() {
    const all = [...library.values()], cats = ['All', 'My assets', ...new Set(all.filter(a => !a.mine && a.cat !== 'Hidden').map(a => a.cat)), 'Get more'];
    tabs.replaceChildren(...cats.map(c => el('button', { textContent: c, 'aria-pressed': c === cat, onclick: () => { cat = c; list(); } }))); seen.disconnect();
    if (cat === 'Get more') return more();
    const show = all.filter(a => a.cat !== 'Hidden' && (cat === 'All' || (cat === 'My assets' ? a.mine : !a.mine && a.cat === cat)) && (!query || a.title.toLowerCase().includes(query))).sort((a, b) => !!b.mine - !!a.mine);
    note.textContent = show.length ? 'Click an asset, then click on the map. Hold Shift to place several.' : cat === 'My assets' && !query ? 'Nothing here yet. Press “+ New asset”, or “Edit copy” on any asset.' : 'No assets match.';
    grid.replaceChildren(...show.map(card));
  }
  async function more() {
    grid.replaceChildren(); note.textContent = import.meta.env.DEV ? 'Loading the Polyfork catalogue…' : 'New models can only be added while running “npm run dev”.'; if (!import.meta.env.DEV) return;
    try { catalog ||= (await fetch(CATALOG).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })).assets; } catch { note.textContent = 'Could not reach the Polyfork catalogue.'; return; }
    if (cat !== 'Get more') return; const words = query.split(/\s+/), hits = catalog.filter(a => !library.has(a.id) && words.every(w => a.title.toLowerCase().includes(w)));
    note.textContent = `${hits.length} free models${hits.length > 60 ? ', showing 60 – search to narrow down' : ''}. Adding one saves it in this project.`;
    grid.replaceChildren(...hits.slice(0, 60).map(a => { const b = el('button', { className: 'pick', title: `Add ${a.title}`, onclick: async () => { b.disabled = true; b.lastChild.textContent = 'Adding…'; try { const n = await addPolyfork(a.id); cat = n.cat; query = search.value = ''; list(); hold(n.id); } catch (e) { b.disabled = false; b.lastChild.textContent = a.title; note.textContent = `Could not add ${a.title}: ${e.message}`; } } }, el('img', { src: a.thumbnail, loading: 'lazy', alt: '', draggable: false }), el('span', { textContent: a.title })); return el('div', { className: 'card' }, b); }));
  }

  // ---------- undo ----------
  const snap = () => JSON.stringify(world.data()), marks = () => { undoB.disabled = !past.length; redoB.disabled = !future.length; };
  /** Call after a change; `before` is the scene as it was. */
  function commit() { world.settle(); const n = snap(); if (n !== before) { past.push(before); if (past.length > 60) past.shift(); future = []; before = n; world.save(); clearTrees(); } marks(); }
  async function step(from, to) { if (busy || !from.length) return; busy = true; select(null); to.push(snap()); before = from.pop(); await world.restore(JSON.parse(before)); world.save(); clearTrees(); busy = false; marks(); }

  // ---------- gizmo and selection ----------
  const gizmo = new TransformControls(camera, dom), helper = gizmo.getHelper(); gizmo.setSize(.8); gizmo.setRotationSnap(5 * RAD); scene.add(helper);
  gizmo.addEventListener('dragging-changed', e => { orbit.enabled = !e.value; if (!e.value) { commit(); inspect(); } });
  gizmo.addEventListener('objectChange', () => { const o = picked?.obj; if (!o) return; picked.x = o.position.x; picked.y = Math.max(0, o.position.y); picked.z = o.position.z; e3.setFromQuaternion(q.copy(o.quaternion), 'YXZ'); picked.r = deg(e3.y); });
  const outline = new THREE.Box3Helper(new THREE.Box3(), '#c8553d'); outline.visible = false; scene.add(outline);
  function mode(m) { gizmo.setMode(m); gizmo.showX = gizmo.showZ = m === 'translate'; gizmo.showY = true; inspect(); }
  function select(it) { picked = it?.obj ? it : null; picked ? gizmo.attach(picked.obj) : gizmo.detach(); inspect(); }
  function inspect() {
    inspector.hidden = !picked || !on; if (inspector.hidden) return; const it = picked, a = library.get(it.a), set = (k, x) => { it[k] = x; world.place(it); clearTimeout(inspect.t); inspect.t = setTimeout(commit, 500); }, M = gizmo.mode;
    inspector.replaceChildren(el('header', {}, el('h2', { textContent: a?.title || it.a }), el('button', { textContent: 'Done', onclick: () => select(null) })),
      el('div', { className: 'row' }, el('button', { textContent: 'Move', 'aria-pressed': M === 'translate', onclick: () => mode('translate') }), el('button', { textContent: 'Turn', 'aria-pressed': M === 'rotate', onclick: () => mode('rotate') })),
      el('div', { className: 'nums' }, number('East', it.x, .1, x => set('x', x)), number('South', it.z, .1, x => set('z', x)), number('Height', it.y, .1, x => set('y', x), 0), number('Turn °', it.r, 5, x => set('r', x)), number('Size ×', it.s, .1, x => set('s', x), .05)),
      el('div', { className: 'row' }, el('button', { textContent: a?.mine ? 'Edit asset' : 'Edit a copy', onclick: () => edit(it.a, it) }), el('button', { textContent: 'Duplicate', onclick: duplicate }), el('button', { className: 'danger', textContent: 'Delete', onclick: remove })),
      a?.mine ? el('div', { className: 'note', textContent: `Editing changes every copy on the map (${world.items.filter(i => i.a === it.a).length}).` }) : '', a?.page ? el('a', { href: a.page, target: '_blank', rel: 'noopener', textContent: 'Model by Polyfork, CC BY 4.0' }) : '');
  }
  async function duplicate() { if (!picked) return; const { a, x, y, z, r, s, box } = picked, n = await world.add({ a, x: x + Math.max(.6, (box.max.x - box.min.x) * s), y, z, r, s }); commit(); select(n); }
  function remove() { if (!picked) return; const it = picked; select(null); world.remove(it); commit(); }

  // ---------- placing ----------
  async function hold(id) {
    drop(); select(null); const mine = ghost = { id, r: hold.r || 0 };
    try { const n = await instance(id); if (ghost !== mine) return; mine.obj = n.obj; n.obj.visible = false; scene.add(n.obj); note.textContent = 'Click on the map to place it · R to turn · Esc to stop'; } catch { if (ghost === mine) { ghost = null; note.textContent = 'This asset could not be loaded.'; } }
  }
  function drop() { ghost?.obj?.removeFromParent(); ghost = null; }
  function aim(e) { const b = dom.getBoundingClientRect(); ndc.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(ndc, camera); }
  /** The ground, or the top of a placed object such as a table. */
  function surface() { const h = ray.intersectObject(world.root, true).find(h => h.face && v.copy(h.face.normal).transformDirection(h.object.matrixWorld).y > .85); if (h && h.point.y > .02) return h.point; return ray.ray.intersectPlane(flat, new THREE.Vector3()); }
  const owner = o => { for (; o; o = o.parent) if (o.userData.item) return o.userData.item; };
  let press;
  dom.addEventListener('pointerdown', e => { if (on && e.button === 0) press = [e.clientX, e.clientY, !!gizmo.axis]; });
  dom.addEventListener('pointermove', e => { if (!on || !ghost?.obj || e.buttons) return; aim(e); const p = surface(); ghost.obj.visible = !!p; if (p) { ghost.obj.position.copy(p); ghost.obj.rotation.y = ghost.r * RAD; } });
  dom.addEventListener('pointerup', async e => {
    if (!on || !press) return; const [x, y, onGizmo] = press; press = null; if (onGizmo || Math.hypot(e.clientX - x, e.clientY - y) > 5) return; aim(e);
    if (ghost) { const p = ghost.obj && surface(); if (!p) return; const { id, r } = ghost, again = e.shiftKey; if (!again) drop(); const it = await world.add({ a: id, x: p.x, y: p.y, z: p.z, r }); commit(); if (!again) { select(it); list(); } return; }
    select(owner(ray.intersectObject(world.root, true)[0]?.object));
  });
  addEventListener('keydown', e => {
    if (!on || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector('#workshop')) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? step(future, past) : step(past, future); } else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); step(future, past); }
    else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyD') { e.preventDefault(); duplicate(); } else if (e.ctrlKey || e.metaKey) return;
    else if (e.code === 'Escape') { if (ghost) { drop(); list(); } else select(null); } else if (e.code === 'Delete' || e.code === 'Backspace') remove();
    else if (e.code === 'KeyR') { if (ghost) { ghost.r = hold.r = (ghost.r + 45) % 360; if (ghost.obj) ghost.obj.rotation.y = ghost.r * RAD; } else if (picked) { picked.r = (picked.r + 45) % 360; world.place(picked); commit(); inspect(); } }
    else if (e.code === 'KeyG' && picked) mode('translate'); else if (e.code === 'KeyT' && picked) mode('rotate');
  });

  // ---------- workshop ----------
  function edit(id, it) {
    drop(); openWorkshop({ id, used: a => world.items.filter(i => i.a === a).length,
      onSave: async a => { await world.refresh(a.id); clearTrees(); if (it && it.a !== a.id && world.items.includes(it)) { it.a = a.id; await world.attach(it); commit(); } if (picked) select(picked); cat = 'My assets'; list(); if (!it && !world.items.some(i => i.a === a.id)) hold(a.id); },
      onDelete: async a => { select(null); world.items.filter(i => i.a === a).forEach(world.remove); await deleteAsset(a); commit(); past = []; future = []; marks(); list(); } });
  }

  const api = {
    get active() { return on; }, select, hold, edit, get picked() { return picked; },
    open() { onOpen(); on = true; panel.hidden = false; document.body.classList.add('building'); world.items.forEach(world.place); before = snap(); marks(); list(); document.getElementById('build').setAttribute('aria-pressed', true); document.getElementById('help').textContent = 'Click an object to select · drag to move the map · right-drag to turn · Ctrl+Z to undo'; },
    close() { if (!on) return; on = false; drop(); select(null); panel.hidden = true; document.body.classList.remove('building'); document.getElementById('build').setAttribute('aria-pressed', false); onClose(); },
    update() { outline.visible = on && !!picked?.obj; if (outline.visible) outline.box.setFromObject(picked.obj); },
  };
  document.getElementById('build').onclick = e => { on ? api.close() : api.open(); e.target.blur(); };
  return api;
}
