// Tiny DOM helpers shared by the UI screens.

export function h(tag, cls, html) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (html !== undefined) el.innerHTML = html;
  return el;
}

/** Write text only when it changed (safe to call every frame). */
export function setText(el, value) {
  if (el.dpText !== value) {
    el.dpText = value;
    el.textContent = value;
  }
}

/** Restart a CSS animation class. Forces one reflow, so only call on real changes. */
export function pulse(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const fmtScore = (n) => Math.round(n || 0).toLocaleString('en-US');

/** Wire a clickable element: hover moves the menu focus, click activates. */
export function clickable(el, onClick, onHover) {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    onClick(e);
  });
  if (onHover) {
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'touch') onHover(e);
    });
  }
  return el;
}

/** A skewed arcade slab button. */
export function button(label, cls = '') {
  const b = h('button', `dp-btn ${cls}`);
  b.type = 'button';
  b.tabIndex = -1;
  b.innerHTML = `<span>${label}</span>`;
  return b;
}
