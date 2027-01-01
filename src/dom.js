/** Small element builder. Text is always set as text, never as HTML. */
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  e.append(...kids.flat().filter(k => k != null && k !== false)); return e;
}
/** Two-step button for actions that cannot be undone. */
export function sureButton(text, ask, run) { let t; const b = el('button', { className: 'danger', textContent: text, onclick: () => { if (b.dataset.sure) { clearTimeout(t); delete b.dataset.sure; b.textContent = text; run(); } else { b.dataset.sure = 1; b.textContent = ask; t = setTimeout(() => { delete b.dataset.sure; b.textContent = text; }, 3500); } } }); return b; }
export const number = (label, value, step, on, min) => el('label', { className: 'num' }, label, el('input', { type: 'number', value: Math.round(value * 100) / 100, step, ...(min != null ? { min } : {}), oninput: e => { const v = e.target.valueAsNumber; if (Number.isFinite(v) && (min == null || v >= min)) on(v); } }));
