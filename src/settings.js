// Settings: picture quality, sound, and every visual effect with its own switch. Remembered in this browser.
import { el } from './dom.js';
import { LOOKS } from './post.js';

/** Effects by group: id, name, what it does, on from the start. */
export const EFFECTS = [
  ['Light', [['rays', 'Sun rays', 'Light beams around the sun, through trees and between houses', 1], ['bloom', 'Soft glow', 'Bright things shine a little, lamps at night most of all', 1], ['rim', 'Edge light on people', 'A bright edge on the side facing the sun, as in anime', 1], ['reflect', 'Wet street mirrors', 'Puddles and wet asphalt reflect shops and people', 1], ['clouds', 'Cloud shadows', 'Large soft shadows drift over the street', 1], ['mist', 'Morning mist', 'Low mist from 5 to 8 in the morning', 1], ['flash', 'Lightning', 'Soft flashes and thunder in the rain', 0]]],
  ['Camera', [['dof', 'Background blur', 'Sharp where you look, soft elsewhere; looks like a miniature from above', 0], ['vignette', 'Darker corners', '', 1], ['sway', 'Hand-held camera', 'The view breathes slightly', 0], ['rush', 'Speed blur', 'Edges streak when you run or drive fast', 1], ['flare', 'Lens flare', 'Discs of light when you look at the sun', 0], ['fringe', 'Colour fringes', 'Slight colour shift at the edges', 0], ['grain', 'Film grain', '', 0], ['bars', 'Cinema bars', '', 0]]],
  ['Drawing', [['pencil', 'Pencil lines', '', 1], ['dabs', 'Brush dabs', 'Turned off: smooth colours', 1], ['paper', 'Paper and pigment', '', 1], ['page', 'Torn page edge', '', 1], ['boil', 'Living lines', 'Pencil lines redraw three times a second', 1]]],
  ['Street', [['steam', 'Steam', '', 1], ['splash', 'Splashes', '', 1], ['leaves', 'Falling leaves', '', 1], ['moths', 'Moths round the lamps', '', 1]]],
];
const QUALITY = { low: 'Low', medium: 'Medium', high: 'High' }, VOLUME = { master: 'All sound', ambience: 'Surroundings', effects: 'Steps and effects', music: 'Café music' };
const PRESETS = { Standard: null, Cinema: { dof: 1, vignette: 1, bars: 1, grain: 1, bloom: 1, rays: 1, flare: 1, sway: 1, look: 'golden' }, Storybook: { dof: 0, bloom: 1, rim: 1, rays: 1, look: 'pastel', page: 1 }, Comic: { look: 'comic', dabs: 0, bloom: 0, vignette: 0, rays: 0 }, Miniature: { dof: 1, vignette: 1, look: 'vivid', bloom: 1 }, 'Old photo': { look: 'sepia', grain: 1, vignette: 1, fringe: 1 }, Plain: Object.fromEntries(EFFECTS.slice(0, 2).flatMap(g => g[1].map(e => [e[0], 0]))) };
const START = () => ({ quality: 'high', look: 'none', fps: true, slouch: false, volume: { master: .7, ambience: .7, effects: .8, music: .5 }, ...Object.fromEntries(EFFECTS.flatMap(g => g[1].map(e => [e[0], !!e[3]]))) });

export function createSettings() {
  const s = START(); try { const o = JSON.parse(localStorage.getItem('gs-settings') || '{}'); for (const k in s) if (k === 'volume') for (const v in s.volume) { if (Number.isFinite(o.volume?.[v])) s.volume[v] = Math.max(0, Math.min(1, o.volume[v])); } else if (typeof o[k] === typeof s[k]) s[k] = o[k]; if (!LOOKS[s.look]) s.look = 'none'; if (!QUALITY[s.quality]) s.quality = 'high'; if (!localStorage.getItem('gs-settings') && matchMedia('(prefers-reduced-motion: reduce)').matches) s.boil = s.sway = s.rush = false; } catch { /* start fresh */ }
  let panel; const ask = []; s.onChange = f => { ask.push(f); f(s); };
  const keep = () => { const { onChange, open, toggle, apply, ...d } = s; localStorage.setItem('gs-settings', JSON.stringify(d)); ask.forEach(f => f(s)); };
  s.apply = o => { Object.assign(s, o); keep(); if (panel) draw(); };
  const tick = (k, name, hint) => el('label', { className: 'switch', title: hint || name }, el('input', { type: 'checkbox', checked: s[k], onchange: e => { s[k] = e.target.checked; keep(); } }), el('span', {}, name, hint ? el('small', { textContent: hint }) : null));
  const KEYS = [['W A S D', 'walk or drive'], ['Shift', 'run'], ['Space', 'jump, brake'], ['E', 'sit, ride, pet a cat, work in the café'], ['1 – 9', 'expressions'], ['V', 'first person'], ['C', 'stand upright or slouch'], ['P', 'save a photo'], ['H', 'hide the buttons'], ['O', 'settings']];
  function draw() {
    const was = panel?.querySelector('.body')?.scrollTop || 0, body = el('div', { className: 'body' },
      el('fieldset', {}, el('legend', { textContent: 'Picture' }), el('div', { className: 'row' }, Object.entries(QUALITY).map(([k, n]) => el('button', { textContent: n, 'aria-pressed': s.quality === k, onclick: () => s.apply({ quality: k }) }))), tick('fps', 'Show pictures per second')),
      el('fieldset', {}, el('legend', { textContent: 'Your character' }), el('div', { className: 'row' }, [['Upright', false], ['Slouched', true]].map(([n, v]) => el('button', { textContent: n, 'aria-pressed': s.slouch === v, onclick: () => s.apply({ slouch: v }) })))),
      el('fieldset', {}, el('legend', { textContent: 'Try a mix' }), el('div', { className: 'row' }, Object.entries(PRESETS).map(([n, p]) => el('button', { textContent: n, onclick: () => { const { quality, volume, fps, slouch } = s; s.apply({ ...START(), ...(p || {}), quality, volume, fps, slouch, ...Object.fromEntries(Object.entries(p || {}).map(([k, v]) => [k, typeof v === 'number' ? !!v : v])) }); } })))),
      el('fieldset', {}, el('legend', { textContent: 'Colour look' }), el('div', { className: 'row' }, Object.entries(LOOKS).map(([k, [n]]) => el('button', { textContent: n, 'aria-pressed': s.look === k, onclick: () => s.apply({ look: k }) })))),
      EFFECTS.map(([g, list]) => el('fieldset', {}, el('legend', { textContent: g }), list.map(e => tick(...e)))),
      el('fieldset', {}, el('legend', { textContent: 'Sound' }), Object.entries(VOLUME).map(([k, n]) => el('label', { className: 'slide' }, n, el('input', { type: 'range', min: 0, max: 1, step: .05, value: s.volume[k], oninput: e => { s.volume[k] = +e.target.value; keep(); } })))),
      el('fieldset', { className: 'keys' }, el('legend', { textContent: 'Keys' }), KEYS.map(([k, t]) => el('div', {}, el('b', { textContent: k }), ' ' + t))));
    const p = el('div', { id: 'settings', role: 'dialog', 'aria-label': 'Settings' }, el('header', {}, el('h2', { textContent: 'Settings' }), el('button', { textContent: 'Close', onclick: () => s.toggle(false) })), body); panel ? panel.replaceWith(p) : document.body.append(p); panel = p; body.scrollTop = was;
  }
  Object.defineProperty(s, 'open', { get: () => !!panel, enumerable: false }); s.toggle = (on = !panel) => { if (on && !panel) { draw(); panel.querySelector('button').focus({ preventScroll: true }); } else if (!on && panel) { panel.remove(); panel = null; } };
  return s;
}
