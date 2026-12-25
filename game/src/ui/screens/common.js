// Pieces shared by several screens.
import { h, clickable, esc } from '../dom.js';
import { ROSTER } from '../../monsters/roster.js';

/** Bottom strip telling players which buttons do what, with a clickable BACK. */
export function hintBar(ctx, hints, onBack) {
  const bar = h('div', 'dp-hints');
  const touch = ctx.isTouch();
  const keys = {
    move: '<kbd>&#9650;</kbd><kbd>&#9660;</kbd><kbd>&#9664;</kbd><kbd>&#9654;</kbd>',
    side: '<kbd>&#9664;</kbd><kbd>&#9654;</kbd>',
    up: '<kbd>&#9650;</kbd>',
    ok: '<kbd>ENTER</kbd><kbd class="dp-pad dp-pad-a">A</kbd>',
    back: '<kbd>ESC</kbd><kbd class="dp-pad dp-pad-b">B</kbd>',
    start: '<kbd>START</kbd>',
  };
  for (const [key, label] of hints) {
    if (key === 'back' && onBack) {
      const b = h('button', 'dp-hint dp-hint-back', touch ? `&#9664; ${label}` : `${keys.back}<em>${label}</em>`);
      b.type = 'button';
      b.tabIndex = -1;
      clickable(b, () => {
        if (!ctx.ready()) return;
        ctx.sfx('ui_back');
        onBack();
      });
      bar.prepend(b);
    } else if (!touch) {
      bar.appendChild(h('span', 'dp-hint', `${keys[key]}<em>${label}</em>`));
    }
  }
  return bar;
}

// Ten-segment stat bars, scaled across the whole roster so monsters compare fairly.
const STAT_LABELS = [
  ['hp', 'HEALTH'], ['power', 'POWER'], ['speed', 'SPEED'], ['jump', 'JUMP'], ['weight', 'WEIGHT'], ['reach', 'REACH'],
];
const RANGE = Object.fromEntries(
  STAT_LABELS.map(([k]) => {
    const v = ROSTER.map((m) => m.stats[k]);
    return [k, [Math.min(...v), Math.max(...v)]];
  }),
);

export function statValue(def, key) {
  const [lo, hi] = RANGE[key];
  return Math.round(4 + ((def.stats[key] - lo) / (hi - lo || 1)) * 6);
}

export function statBars(def) {
  return `<div class="dp-stats">${STAT_LABELS.map(([k, label], row) => {
    const n = statValue(def, k);
    return `<div class="dp-stat" style="--n:${n / 10};--i:${row}"><span>${label}</span><b><i></i></b><em>${n}</em></div>`;
  }).join('')}</div>`;
}

const MOVE_KIND = {
  beam: 'Sustained beam', sonic: 'Shockwave bark', projectile: 'Ranged barrage', vacuum: 'Drags foes in',
  kittyfu: 'Flurry and flying kick', fetch: 'Toy comes right back', kiss: 'Kisses near, hearts far', pounce: 'Triple bounce attack',
  nova: 'Huge area blast', avalanche: 'Wall of snow, jump it', charge: 'Unstoppable rush', megabeam: 'Giant beam',
};

export function moveList(def) {
  return `<div class="dp-moves">
    <div class="dp-move"><span class="dp-move-tag is-special">SPECIAL</span><strong>${esc(def.special.name)}</strong><small>${MOVE_KIND[def.special.type] || ''}</small></div>
    <div class="dp-move"><span class="dp-move-tag is-ultimate">ULTIMATE</span><strong>${esc(def.ultimate.name)}</strong><small>${MOVE_KIND[def.ultimate.type] || ''}</small></div>
  </div>`;
}
