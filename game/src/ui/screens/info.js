// How To Play (printed from the CONTROLS table) and Options.
import { h, clickable, button, esc, clamp } from '../dom.js';
import { pawIcon } from '../art.js';
import { CONTROLS, DIFFICULTIES } from '../../core/constants.js';
import { hintBar } from './common.js';

const PAD_CLASS = { X: 'dp-pad-x', Y: 'dp-pad-y', A: 'dp-pad-a', B: 'dp-pad-b', LB: 'dp-pad-s', RB: 'dp-pad-s', LT: 'dp-pad-s', RT: 'dp-pad-s' };

/** Turn a CONTROLS key string such as "N  or Numpad 1" or "Q / E" into keycaps. */
function keycaps(text) {
  if (!text || text === '-') return '<span class="dp-none">&mdash;</span>';
  if (text === 'W A S D') return text.split(' ').map((k) => `<kbd>${k}</kbd>`).join('');
  return text
    .split(/\s+or\s+/)
    .map((part) => {
      const pair = part.split(' / ');
      if (pair.length === 2) return pair.map((k) => `<kbd>${esc(k.trim())}</kbd>`).join('');
      const t = part.trim();
      if (t === 'Arrow keys') return '<kbd>&#9650;</kbd><kbd>&#9660;</kbd><kbd>&#9664;</kbd><kbd>&#9654;</kbd>';
      return `<kbd>${esc(t)}</kbd>`;
    })
    .join('<span class="dp-or">or</span>');
}

const padCap = (p) => `<kbd class="dp-pad ${PAD_CLASS[p] || 'dp-pad-s'}">${esc(p)}</kbd>`;

const TIPS = [
  ['COMBO', 'Tap claw three times. Finish with <b>Smash</b> to knock them flat.'],
  ['GRAB', 'Grab beats block. Pummel, then throw them <b>through a building</b>.'],
  ['AIR & DASH', 'Smash from the air for a slam. Attack mid-dash to charge in.'],
  ['CLIMB', 'Jump at a wall to hang on. Punch chunks out, leap off, ride it down.'],
  ['THROW STUFF', 'Grab beside a tank, car or cable car to lift it, then grab again to hurl it.'],
  ['METERS', '<b class="en">Blue</b> energy fires your special. A full <b class="rg">red</b> rage bar unlocks the ultimate.'],
  ['PICKUPS', 'Bone heals. Fish restores energy. Catnip fills rage. Toys give a bit of both, and Shiloh keeps them.'],
  ['RAMPAGE', '120 seconds of demolition. Keep hitting to hold the combo multiplier.'],
];

const TOUCH = [
  ['LEFT STICK', 'Drag anywhere on the left pad to walk.'],
  ['CLAW / SMASH', 'The two big buttons. Three claws make a combo.'],
  ['GRAB', 'Grab, pick up and throw.'],
  ['JUMP / DASH', 'Jump at a wall to climb it.'],
  ['SPECIAL / ULT', 'Light up when the meter is ready.'],
  ['BLOCK / PAUSE', 'Hold block to guard. Pause sits at the bottom.'],
];

export function howtoScreen(ctx) {
  const el = h('div', 'dp-screen dp-howto');
  let tab = 0;
  let tabs = [];
  let pages = [];

  function setTab(i) {
    const n = (i + pages.length) % pages.length;
    if (n !== tab) ctx.sfx('ui_move');
    tab = n;
    tabs.forEach((t, k) => t.classList.toggle('is-on', k === tab));
    pages.forEach((p, k) => p.classList.toggle('is-on', k === tab));
  }

  const done = () => {
    ctx.sfx('ui_back');
    ctx.back();
  };

  return {
    el,
    enter() {
      const touch = ctx.isTouch();
      const table = `<table class="dp-table"><thead><tr><th>MOVE</th><th><span class="dp-chip dp-chip-p1">P1</span> KEYBOARD</th><th><span class="dp-chip dp-chip-p2">P2</span> KEYBOARD</th><th>GAMEPAD</th></tr></thead><tbody>${CONTROLS.map(
        (c) => `<tr><td>${esc(c.label)}</td><td>${keycaps(c.p1)}</td><td>${keycaps(c.p2)}</td><td>${padCap(c.pad)}</td></tr>`,
      ).join('')}</tbody></table>`;
      const tips = `<div class="dp-tips">${TIPS.map(([t, d]) => `<div class="dp-tip">${pawIcon()}<div><h4>${t}</h4><p>${d}</p></div></div>`).join('')}</div>`;
      const touchPage = `<div class="dp-tips">${TOUCH.map(([t, d]) => `<div class="dp-tip">${pawIcon()}<div><h4>${t}</h4><p>${d}</p></div></div>`).join('')}</div>`;
      const list = touch
        ? [['TOUCH', touchPage], ['HOW TO FIGHT', tips], ['KEYS & PAD', table]]
        : [['CONTROLS', table], ['HOW TO FIGHT', tips]];
      el.innerHTML = `
        <div class="dp-veil"></div>
        <header class="dp-head"><h1>HOW TO <em>PLAY</em></h1></header>
        <div class="dp-board">
          <nav class="dp-tabs">${list.map(([name]) => `<button type="button" tabindex="-1" class="dp-tab"><span>${name}</span></button>`).join('')}</nav>
          ${list.map(([, html]) => `<section class="dp-page">${html}</section>`).join('')}
        </div>`;
      tabs = [...el.querySelectorAll('.dp-tab')];
      pages = [...el.querySelectorAll('.dp-page')];
      tabs.forEach((t, i) => clickable(t, () => setTab(i)));
      el.appendChild(hintBar(ctx, [['move', 'PAGES'], ['back', 'BACK']], () => ctx.back()));
      tab = 0;
      setTab(0);
    },
    nav(action) {
      if (action === 'left') setTab(tab - 1);
      else if (action === 'right') setTab(tab + 1);
      else if (action === 'up' || action === 'down') pages[tab].scrollBy({ top: action === 'up' ? -120 : 120 });
      else if (action === 'confirm') {
        if (tab === pages.length - 1) done();
        else setTab(tab + 1);
      } else if (action === 'back' || action === 'start') done();
    },
  };
}

const QUALITY = ['low', 'medium', 'high'];

export function optionsScreen(ctx) {
  const el = h('div', 'dp-screen dp-options');
  const rows = [
    { key: 'music', label: 'MUSIC', type: 'slider' },
    { key: 'sfx', label: 'EFFECTS', type: 'slider' },
    { key: 'voice', label: 'ANNOUNCER', type: 'slider' },
    { key: 'quality', label: 'GRAPHICS', type: 'choice', values: QUALITY },
    { key: 'difficulty', label: 'DIFFICULTY', type: 'choice', values: DIFFICULTIES },
    { key: 'shake', label: 'SCREEN SHAKE', type: 'choice', values: [false, true], names: ['OFF', 'ON'] },
    { key: 'reporter', label: 'TV REPORTER', type: 'choice', values: ['off', 'text', 'voice'], names: ['OFF', 'CAPTIONS', 'WITH VOICE'] },
    { key: 'back', label: 'DONE', type: 'button' },
  ];
  let idx = 0;
  let nodes = [];

  const value = (row) => {
    const v = ctx.settings.get(row.key);
    if (row.type === 'slider') return clamp(typeof v === 'number' ? v : 0.7, 0, 1);
    if (row.key === 'shake') return v !== false;
    return v ?? { quality: 'high', reporter: 'voice' }[row.key] ?? 'normal';
  };

  function paint() {
    rows.forEach((row, i) => {
      const n = nodes[i];
      n.classList.toggle('is-focus', i === idx);
      if (row.type === 'slider') {
        const k = Math.round(value(row) * 10);
        n.querySelectorAll('.dp-notch').forEach((s, j) => s.classList.toggle('on', j < k));
        n.querySelector('output').textContent = k === 0 ? 'OFF' : `${k * 10}%`;
      } else if (row.type === 'choice') {
        const v = value(row);
        n.querySelectorAll('.dp-seg').forEach((s, j) => s.classList.toggle('is-on', row.values[j] === v));
      }
    });
  }

  function setSlider(row, v) {
    const next = Math.round(clamp(v, 0, 1) * 10) / 10;
    if (next === value(row)) return;
    ctx.settings.set(row.key, next);
    ctx.sfx(row.key === 'music' ? 'ui_move' : 'ui_select');
    if (row.key === 'voice') ctx.say('Danzig!');
    paint();
  }

  function choose(row, v) {
    if (v === value(row)) return;
    ctx.settings.set(row.key, v);
    ctx.sfx('ui_move');
    paint();
  }

  const done = () => {
    ctx.sfx('ui_back');
    ctx.back();
  };

  function focus(i) {
    const n = (i + rows.length) % rows.length;
    if (n === idx) return;
    idx = n;
    ctx.sfx('ui_move');
    paint();
  }

  return {
    el,
    enter() {
      el.innerHTML = `<div class="dp-veil"></div>
        <header class="dp-head"><h1>TUNE IT <em>UP</em></h1></header>
        <div class="dp-board dp-opt-board"></div>`;
      const board = el.querySelector('.dp-board');
      nodes = rows.map((row, i) => {
        let n;
        if (row.type === 'button') {
          n = button(row.label, 'dp-btn-done');
          clickable(n, done, () => focus(i));
        } else {
          n = h('div', 'dp-row');
          n.innerHTML = `<label>${row.label}</label>`;
          if (row.type === 'slider') {
            const track = h('div', 'dp-slider', Array.from({ length: 10 }, () => '<i class="dp-notch"></i>').join(''));
            const at = (e) => {
              const r = track.getBoundingClientRect();
              setSlider(row, (e.clientX - r.left) / r.width);
            };
            track.addEventListener('pointerdown', (e) => {
              track.setPointerCapture(e.pointerId);
              idx = i;
              at(e);
              paint();
            });
            track.addEventListener('pointermove', (e) => {
              if (track.hasPointerCapture(e.pointerId)) at(e);
            });
            const minus = h('button', 'dp-step', '&#9664;');
            const plus = h('button', 'dp-step', '&#9654;');
            clickable(minus, () => setSlider(row, value(row) - 0.1));
            clickable(plus, () => setSlider(row, value(row) + 0.1));
            n.append(minus, track, plus, h('output'));
          } else {
            const set = h('div', 'dp-diff-set');
            row.values.forEach((v, j) => {
              const b = h('button', 'dp-seg', `<span>${row.names ? row.names[j] : String(v).toUpperCase()}</span>`);
              b.type = 'button';
              b.tabIndex = -1;
              clickable(b, () => choose(row, v));
              set.appendChild(b);
            });
            n.appendChild(set);
          }
          n.addEventListener('pointerenter', (e) => {
            if (e.pointerType !== 'touch') {
              idx = i;
              paint();
            }
          });
        }
        board.appendChild(n);
        return n;
      });
      el.appendChild(hintBar(ctx, [['move', 'CHANGE'], ['back', 'BACK']], () => ctx.back()));
      idx = 0;
      paint();
    },
    nav(action) {
      const row = rows[idx];
      if (action === 'up') focus(idx - 1);
      else if (action === 'down') focus(idx + 1);
      else if (action === 'left' || action === 'right') {
        const d = action === 'left' ? -1 : 1;
        if (row.type === 'slider') setSlider(row, value(row) + d * 0.1);
        else if (row.type === 'choice') {
          const j = clamp(row.values.indexOf(value(row)) + d, 0, row.values.length - 1);
          choose(row, row.values[j]);
        }
      } else if (action === 'confirm') {
        if (row.type === 'button') done();
        else if (row.type === 'choice') choose(row, row.values[(row.values.indexOf(value(row)) + 1) % row.values.length]);
        else focus(idx + 1);
      } else if (action === 'back' || action === 'start') done();
    },
  };
}
