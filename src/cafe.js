// Working in Kopi Serpong: customers order, you put the drink together, they pay by how good and how quick it was.
// The clock stands still while a drink is being made and moves on a few minutes once it is served. Money is kept in this browser.
import { el } from './dom.js';
import { at, isOpen, sd, way } from './plaza.js';

/** What you can add: key, name, colour in the cup, how high it fills (0-1), and whether it must be stopped at the right moment. */
export const PARTS = {
  hot: { name: 'Hot cup', cup: 1 }, cold: { name: 'Cold glass', cup: 1 }, shot: { name: 'Espresso', color: '#4a2c20', fill: .2, timed: 'Stop the espresso', good: [.6, .78], time: 2.4 }, water: { name: 'Water', color: '#a9cfd8', fill: .34 }, milk: { name: 'Fresh milk', color: '#f7efdf', fill: .36 },
  foam: { name: 'Steamed milk', color: '#fff6e4', fill: .36, timed: 'Stop the steam', good: [.66, .84], time: 2.8 }, ice: { name: 'Ice', color: '#d5ecf2', fill: .16 }, sugar: { name: 'Palm sugar', color: '#8a4d22', fill: .09 }, toast: { name: 'Toast', timed: 'Take out the toast', good: [.68, .86], time: 3.4 },
};
/** The menu: name, price in thousands of rupiah, what goes in. The order in which you add things does not matter. */
export const MENU = [['Espresso', 12, 'hot shot'], ['Kopi hitam', 14, 'hot shot water'], ['Kopi susu', 18, 'hot sugar shot foam'], ['Cappuccino', 20, 'hot shot foam'], ['Es kopi hitam', 16, 'cold ice shot water'], ['Es kopi susu', 20, 'cold ice sugar shot milk'], ['Es susu gula aren', 17, 'cold ice sugar milk']];
const KEYS = Object.keys(PARTS), rnd = (a, b) => a + Math.random() * (b - a), one = l => l[Math.floor(Math.random() * l.length)], rp = k => 'Rp ' + Math.round(k * 1000).toLocaleString('id-ID'), count = l => l.reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {});
/** How many things are missing or too many. */
export const mistakes = (want, got) => { const a = count(want), b = count(got); return [...new Set([...want, ...got])].reduce((n, k) => n + Math.abs((a[k] || 0) - (b[k] || 0)), 0); };
/** What a customer pays and how many stars (1-5) they give. Three or more mistakes: they do not take it. */
export function payment(order, got, quality, patience) { const wrong = mistakes(order.parts, got); if (wrong > 2 || !got.length) return { refused: true, pay: 0, tip: 0, stars: 1 }; const good = quality * (1 - wrong * .35), pay = wrong ? Math.round(order.price * (1 - wrong * .3)) : order.price, tip = wrong ? 0 : Math.round(good * patience * 12) / 2; return { refused: false, pay, tip, stars: Math.max(1, Math.round(1 + good * 2.6 + patience * 1.6 - wrong * .5)) }; }
const LIMIT = 75, WAIT = 110, COUNTER = [9.5, -6.75], FRONT = [9.75, -4.85];

export function createCafe({ me, people, clock, audio }) {
  const blank = () => ({ day: 0, served: 0, lost: 0, sales: 0, tips: 0, stars: 0 }), keep = { money: 0, served: 0, lost: 0, stars: 0, best: 0, today: blank() };
  try { const o = JSON.parse(localStorage.getItem('gs-cafe')) || {}; for (const k of ['money', 'served', 'lost', 'stars', 'best']) if (Number.isFinite(o[k])) keep[k] = o[k]; for (const k in keep.today) if (Number.isFinite(o.today?.[k])) keep.today[k] = o.today[k]; } catch { /* start fresh */ }
  const save = () => localStorage.setItem('gs-cafe', JSON.stringify(keep)), day = () => { keep.best = Math.max(keep.best, keep.today.sales + keep.today.tips); if (keep.today.day !== clock.day) keep.today = { ...blank(), day: clock.day }; return keep.today; };
  let on = false, now = null, made = [], marks = [], timing = null, panel = null, ui = {}, before = null, invite = 0, note = null, noteAge = 0;
  const here = () => at(...COUNTER);

  function order() { const [name, price, parts] = one(MENU), o = { name, price, parts: parts.split(' '), extra: [] }; if (/shot/.test(parts) && Math.random() < .18) { o.parts.push('shot'); o.price += 5; o.extra.push('double shot'); } if (Math.random() < .22) { o.parts.push('toast'); o.price += 15; o.extra.push('toast'); } return o; }
  const clear = () => { made = []; marks = []; timing = null; };
  const api = {
    get on() { return on; }, get order() { return now?.order || null; }, get made() { return made; }, get timing() { return timing; }, keep,
    /** Can the player start working from where they stand? */
    get near() { if (on || !me.shown || me.on || me.seat || me.y > 1 || !isOpen('kopi', clock.hour)) return false; const [s, d] = sd(me.x, me.z); return [COUNTER, FRONT].some(([a, b]) => Math.hypot(a - s, b - d) < 1); },
    /** For the queue: a step that lasts until this customer is served or gives up. `p.fate` tells how it went. */
    serve(p) { const c = now = { p, order: order(), age: 0, face: '' }; p.fate = 'served'; people.feel(p, 'talking', 2.5); audio.play.click(); draw(); return dt => { p.want = 0; if (now !== c) return true; c.age += dt; if (c.age > LIMIT) { gone(p); return true; } const k = 1 - c.age / LIMIT, f = k > .55 ? 'smile' : k > .25 ? 'annoyed' : 'angry'; if (f !== c.face || c.age - c.said > 6) { c.face = f; c.said = c.age; if (c.age > 3) people.feel(p, k > .55 ? one(['smile', 'neutral', 'thinking']) : f, 6); } return false; }; },
    /** A customer further back has waited too long. */
    tooLong: t => on && t > WAIT, gone, drop(p) { if (now?.p === p) { now = null; stopMaking(); draw(); } },
    start() {
      if (!api.near) return; on = true; day(); clear(); before = { eye: me.eye, yaw: me.yaw, pitch: me.pitch }; const [x, z] = here(); me.work = { x, z, h: way(FRONT[0] - COUNTER[0], FRONT[1] - COUNTER[1]) }; me.eye = true; me.yaw = me.work.h + Math.PI; me.pitch = -.1; invite = 1; build(); say('Customers order at the counter. Add what the ticket says, then serve.', 9);
    },
    stop(why) { if (!on) return; on = false; now = null; stopMaking(); clear(); panel?.remove(); panel = null; me.work = null; if (before) { me.eye = before.eye; me.pitch = before.pitch; } [me.x, me.z] = at(FRONT[0] + 1, FRONT[1] + .3); me.h = way(0, 1); me.yaw = me.h + Math.PI; day(); save(); summary(why); },
    add, serveNow, bin, key, mistakes, payment, update,
  };
  function stopMaking() { clock.cancel('coffee'); timing = null; }
  function gone(p) { if (now?.p === p) { now = null; stopMaking(); } p.fate = 'left'; people.feel(p, 'angry', 6); day().lost++; keep.lost++; save(); audio.play.bad(); say('A customer got tired of waiting and left.', 4); draw(); }
  function say(t, time = 3, good) { note = t; noteAge = time; if (ui.note) { ui.note.textContent = t; ui.note.dataset.good = good ? 1 : ''; } }

  // ---------- making ----------
  function add(k) {
    if (!on) return; if (timing) { if (timing.k === k) stopTimer(); return; } const P = PARTS[k], cup = made.find(m => PARTS[m].cup), x = here(); if (!P) return;
    if (P.cup) { if (cup) return say('There is already a cup. Throw it away to start again.'); } else if (k !== 'toast' && !cup) return say('Take a cup first.');
    if (k === 'toast' && made.includes('toast')) return say('The toast is ready.'); if (made.length > 8) return say('The cup is full.');
    if (!clock.doing.startsWith('Making')) clock.begin('coffee', 'Making coffee');
    if (P.timed) { timing = { k, t: 0 }; if (k === 'shot') audio.play.grind(...x); else if (k === 'foam') audio.play.steam(...x, 2.4); } else { made.push(k); if (P.cup || k === 'ice') audio.play.click(); else audio.play.pour(...x); } draw();
  }
  function stopTimer() { const { k, t } = timing, [a, b] = PARTS[k].good, off = t < a ? a - t : t > b ? t - b : 0, q = Math.max(.15, 1 - off * 3.2); timing = null; made.push(k); marks.push(q); audio.play.click(); say(off === 0 ? 'Just right!' : t < a ? k === 'toast' ? 'A little pale.' : 'A little early.' : k === 'toast' ? 'A little burnt.' : 'A little late.', 2, off === 0); draw(); }
  function bin() { if (!on || !made.length && !timing) return; stopMaking(); clear(); audio.play.bad(); say('Thrown away.', 2); draw(); }
  function serveNow() {
    if (!on || timing) return; if (!now) return say('Nobody is waiting for a drink yet.'); if (!made.length) return say('There is nothing to serve yet.');
    const c = now, q = marks.length ? marks.reduce((a, b) => a + b) / marks.length : 1, r = payment(c.order, made, q, 1 - c.age / LIMIT), t = day(); clear();
    if (r.refused) { clock.cancel('coffee'); c.age += LIMIT * .2; people.feel(c.p, 'annoyed', 4); audio.play.bad(); say(`That is not ${c.order.name}. They want it made again.`, 4); return draw(); }
    now = null; clock.done('coffee', 3); t.served++; keep.served++; t.sales += r.pay; t.tips += r.tip; keep.money += r.pay + r.tip; t.stars += r.stars; keep.stars += r.stars; save(); people.feel(c.p, r.stars > 3 ? 'happy' : r.stars > 2 ? 'smile' : 'annoyed', 5); audio.play.coin(); say(`${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}  +${rp(r.pay)}${r.tip ? `, tip ${rp(r.tip)}` : ''}`, 4, r.stars > 3); draw();
  }
  /** Keyboard while working. Returns true when the key was used. */
  function key(code) { const n = /^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1]; if (n) add(KEYS[n - 1]); else if (code === 'Space' && timing) stopTimer(); else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') serveNow(); else if (code === 'Backspace') bin(); else if (code === 'KeyE') api.stop(); else return false; return true; }

  // ---------- what you see ----------
  function cup() { // the cup as it is now, filled from the bottom
    const cold = made.includes('cold'), has = cold || made.includes('hot'), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), put = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); svg.append(e); }; svg.setAttribute('viewBox', '0 0 100 110'); svg.setAttribute('aria-hidden', 'true'); if (!has) { put('path', { d: 'M28 20h44l-6 80H34z', fill: 'none', stroke: '#33291f', 'stroke-width': 2, 'stroke-dasharray': '5 6', opacity: .45 }); }
    else { put('path', { d: cold ? 'M28 12h44l-6 88H34z' : 'M24 36h52l-6 64H30z', fill: cold ? '#eef6f5' : '#fffdf4' }); const top = cold ? 12 : 36, h = 100 - top, w = y => (cold ? 16 : 20) + (cold ? 6 : 6) * (100 - y) / h; let y = 99; for (const k of ['sugar', 'ice', 'milk', 'water', 'shot', 'foam']) for (const m of made) if (m === k) { const H = Math.min(PARTS[k].fill * h * .85, y - top - 2); if (H <= 0) continue; put('path', { d: `M${50 - w(y)} ${y}L${50 - w(y - H)} ${y - H}H${50 + w(y - H)}L${50 + w(y)} ${y}z`, fill: PARTS[k].color }); if (k === 'ice') for (let i = 0; i < 2; i++) put('rect', { x: 37 + i * 14, y: y - H, width: 11, height: Math.min(11, H), rx: 2, fill: '#fff', stroke: '#8fb9c4' }); y -= H; }
      put('path', { d: cold ? 'M28 12h44l-6 88H34z' : 'M24 36h52l-6 64H30zM75 48c16-2 16 26-2 26', fill: 'none', stroke: '#33291f', 'stroke-width': 3, 'stroke-linejoin': 'round' }); }
    if (made.includes('toast')) put('path', { d: 'M4 78q-3-12 9-12h12q12 0 9 12v22H4z', fill: '#d9974a', stroke: '#33291f', 'stroke-width': 2.5 }); return svg;
  }
  function build() {
    ui = { note: el('div', { className: 'note', role: 'status' }), ticket: el('div', { className: 'ticket' }), cup: el('div', { className: 'cup' }), money: el('b'), bar: el('div', { className: 'mood' }, el('i')), timer: el('div', { className: 'timer', hidden: true }, el('span'), el('div', {}, el('em'), el('i'))) };
    const b = (text, hint, run, cls = '') => el('button', { className: cls, onclick: e => { run(); e.currentTarget.blur(); } }, el('kbd', { textContent: hint }), text); ui.parts = KEYS.map((k, i) => { const e = b(PARTS[k].name, String(i + 1), () => add(k)); e.dataset.k = k; return e; });
    panel = el('div', { id: 'cafe', role: 'region', 'aria-label': 'Coffee counter' }, ui.note, el('div', { className: 'bench' }, el('section', {}, ui.ticket, ui.bar), el('section', { className: 'middle' }, ui.cup, ui.timer), el('section', { className: 'parts' }, ui.parts), el('section', { className: 'do' }, b('Serve', 'Enter', serveNow, 'main'), b('Throw away', '⌫', bin), b('Stop working', 'E', () => api.stop()), el('small', {}, 'Money ', ui.money)))); document.body.append(panel); document.body.classList.add('working'); draw();
  }
  function draw() {
    if (!panel) return; const o = now?.order, have = count(made), list = o && Object.entries(count(o.parts)); ui.ticket.replaceChildren(...(o ? [el('h3', { textContent: o.name }), o.extra.length ? el('small', { textContent: 'with ' + o.extra.join(' and ') }) : '', el('ul', {}, list.map(([k, n]) => el('li', { className: (have[k] || 0) >= n ? 'done' : '', textContent: PARTS[k].name + (n > 1 ? ' ×' + n : '') })))] : [el('h3', { textContent: 'No order yet' }), el('small', { textContent: people.lines.kopi.length ? 'Someone is coming to the counter…' : 'Waiting for customers…' })]));
    ui.cup.replaceChildren(cup()); ui.money.textContent = rp(keep.money); ui.timer.hidden = !timing; ui.bar.hidden = !o; for (const e of ui.parts) e.dataset.on = timing?.k === e.dataset.k ? 1 : ''; if (timing) { const P = PARTS[timing.k], [a, b] = P.good; ui.timer.firstChild.textContent = `${P.timed} – press Space`; Object.assign(ui.timer.querySelector('em').style, { left: a * 100 + '%', width: (b - a) * 100 + '%' }); }
  }
  function summary(why) {
    document.body.classList.remove('working'); document.getElementById('cafe-day')?.remove(); const t = keep.today, n = t.served, row = (a, b) => el('div', {}, el('span', { textContent: a }), el('b', { textContent: b })), box = el('div', { id: 'cafe-day', role: 'dialog', 'aria-label': 'Day summary' }, el('h2', { textContent: `Day ${t.day} at Kopi Serpong` }), why ? el('p', { textContent: why }) : null, row('Customers served', n), row('Left without coffee', t.lost), row('Sales', rp(t.sales)), row('Tips', rp(t.tips)), row('Average stars', n ? (t.stars / n).toFixed(1) + ' of 5' : '–'), row('Best day so far', rp(keep.best)), row('Money in total', rp(keep.money)), el('button', { textContent: 'Close', onclick: () => box.remove() })); document.body.append(box); box.querySelector('button').focus({ preventScroll: true });
  }
  function update(dt) {
    if (!on) return; if (!me.shown) return api.stop(); if (!isOpen('kopi', clock.hour) && !now) return api.stop('The shop has closed for today.'); day();
    if (timing) { const P = PARTS[timing.k]; timing.t += dt / P.time; if (timing.t >= 1) { timing.t = 1; stopTimer(); } else ui.timer.querySelector('i').style.left = timing.t * 100 + '%'; }
    if (now) { const k = 1 - now.age / LIMIT, i = ui.bar.firstChild; i.style.width = Math.max(0, k * 100) + '%'; i.dataset.mood = k > .55 ? 'good' : k > .25 ? 'fair' : 'bad'; } if (note && (noteAge -= dt) < 0) { note = null; ui.note.textContent = ''; }
    // Keep a steady trickle of guests: passers-by who feel like coffee.
    if ((invite -= dt) < 0) { const q = people.waiting('kopi'); invite = q ? rnd(9, 20) : 2; if (q < 3 && isOpen('kopi', clock.hour + .15)) people.invite('kopi'); if (!now) draw(); }
  }
  return api;
}
