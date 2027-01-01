// Game time. One real second is one game minute. Actions stop the clock while they last, and can add time when they are done.
import { el } from './dom.js';

export const SPEED = 1; // game minutes per real second
/** Things the player does: what the clock says meanwhile, and how many minutes have passed once it is done. */
export const ACTIONS = { sit: { label: 'Resting', minutes: 10 } };
const two = n => String(Math.floor(n)).padStart(2, '0');
const TIMES = [['Morning', 7], ['Noon', 12], ['Sunset', 17.6], ['Night', 20]];

export function createClock(saved = {}) {
  const held = new Map(); let t = Number.isFinite(saved.t) ? saved.t : 14 * 60, extra = 0, stopped = false;
  const clock = {
    /** Minutes since midnight of day 1. */
    get minutes() { return t; }, get hour() { return t / 60 % 24; }, get day() { return Math.floor(t / 1440) + 1; }, get paused() { return stopped || held.size > 0; }, get skipping() { return extra > 0; },
    get doing() { return [...held.values()].at(-1) || ''; }, get stopped() { return stopped; }, set stopped(v) { stopped = v; },
    /** Start an action: time stands still until done() or cancel(). */
    begin(name, label = ACTIONS[name]?.label || name) { held.set(name, label); },
    /** Finish an action: time runs on, and quickly moves ahead by the minutes the action took. */
    done(name, minutes = ACTIONS[name]?.minutes || 0) { if (held.delete(name)) clock.add(minutes); },
    cancel(name) { held.delete(name); },
    add(minutes) { if (minutes > 0) { extra += minutes; clock.onAdd?.(minutes); } },
    /** Go to the next time it is this hour. */
    goTo(hour) { extra = 0; const d = (hour * 60 - t % 1440 + 1440) % 1440; t += d; return d; },
    update(dt) { if (extra > 0) { const a = Math.min(extra, Math.max(12, extra * 2.5) * dt); extra -= a; t += a; } else if (!clock.paused) t += dt * SPEED; },
  };
  return clock;
}

const ICON = {
  sun: '<circle cx="16" cy="16" r="6.5" fill="#ffc93f" stroke="#33291f" stroke-width="1.8"/><path d="M16 3.5v3.2M16 25.3v3.2M3.5 16h3.2M25.3 16h3.2M7.2 7.2l2.3 2.3M22.5 22.5l2.3 2.3M7.2 24.8l2.3-2.3M22.5 9.5l2.3-2.3" stroke="#33291f" stroke-width="1.8" stroke-linecap="round"/>',
  hot: '<circle cx="16" cy="13" r="7.5" fill="#ff8a3c" stroke="#33291f" stroke-width="1.8"/><path d="M5 25q2.7-2.6 5.5 0t5.5 0 5.5 0 5.5 0M8 29.2q2-1.8 4 0t4 0 4 0 4 0" fill="none" stroke="#c8553d" stroke-width="1.9" stroke-linecap="round"/>',
  moon: '<path d="M20.5 5.5a11 11 0 1 0 6 15.5A9.5 9.5 0 0 1 20.5 5.5z" fill="#ffe9a8" stroke="#33291f" stroke-width="1.8" stroke-linejoin="round"/>',
  cloudy: '<path d="M9 24.5a5.3 5.3 0 0 1-.4-10.6 7.4 7.4 0 0 1 14.2-1.2A6 6 0 0 1 23 24.5z" fill="#dfe6ee" stroke="#33291f" stroke-width="1.8" stroke-linejoin="round"/>',
  rain: '<path d="M9 19.5a5.3 5.3 0 0 1-.4-10.6 7.4 7.4 0 0 1 14.2-1.2A6 6 0 0 1 23 19.5z" fill="#a9b8cc" stroke="#33291f" stroke-width="1.8" stroke-linejoin="round"/><path d="M10.5 23l-1.6 4.5M16.5 23l-1.6 4.5M22.5 23l-1.6 4.5" stroke="#3f7480" stroke-width="2.1" stroke-linecap="round"/>',
};
/** The clock on screen, with a small panel to change the time and the weather. */
export function clockView(clock, weather) {
  const icon = el('span', { className: 'icon', 'aria-hidden': 'true' }), time = el('b'), info = el('small'), plus = el('span', { className: 'plus', 'aria-hidden': 'true' });
  const face = el('button', { id: 'clock', title: 'Change time and weather', 'aria-expanded': 'false', onclick: () => { const open = panel.hidden; panel.hidden = !open; face.setAttribute('aria-expanded', open); face.blur(); } }, icon, el('span', { className: 'when' }, time, info));
  const pick = (label, run, on) => { const b = el('button', { textContent: label, onclick: () => { run(); b.blur(); show(true); } }); b.on = on; return b; };
  const skies = [pick('Auto', () => weather.auto = true, () => weather.auto), ...Object.entries(weather.kinds).map(([k, w]) => pick(w.title, () => weather.set(k), () => !weather.auto && weather.now === k))];
  const hold = pick('Pause time', () => clock.stopped = !clock.stopped, () => clock.stopped), buttons = [...skies, hold];
  const panel = el('div', { id: 'skies', hidden: true }, el('span', { textContent: 'Weather' }), el('div', { className: 'row' }, skies), el('span', { textContent: 'Skip to' }), el('div', { className: 'row' }, TIMES.map(([n, h]) => pick(n, () => clock.goTo(h))), hold));
  document.body.append(el('div', { id: 'sky-ui' }, face, plus, panel));
  clock.onAdd = m => { plus.textContent = `+${m} min`; plus.classList.remove('go'); void plus.offsetWidth; plus.classList.add('go'); };
  let was = '';
  function show(force) {
    const h = clock.hour, night = h < 6 || h >= 18, w = weather.now, k = w === 'rain' || w === 'cloudy' ? w : night ? 'moon' : w === 'hot' ? 'hot' : 'sun';
    const title = night && k === 'moon' ? 'Clear' : weather.kinds[w].title, state = clock.stopped ? 'paused' : clock.held || clock.doing ? `${clock.doing} · paused` : `${title} ${weather.degrees(h)}°`, now = `${two(h)}:${two(clock.minutes % 60)}|${state}|${k}|${clock.day}`;
    if (now === was && !force) return; was = now; time.textContent = now.split('|')[0]; info.textContent = `Day ${clock.day} · ${state}`; if (icon.dataset.k !== k) { icon.dataset.k = k; icon.innerHTML = `<svg viewBox="0 0 32 32">${ICON[k]}</svg>`; }
    face.classList.toggle('paused', clock.paused); for (const b of buttons) b.setAttribute('aria-pressed', !!b.on());
  }
  return show;
}
