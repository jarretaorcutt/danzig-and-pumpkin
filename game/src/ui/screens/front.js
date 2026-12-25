// Loading, title and main menu.
import { h, clickable, clamp, setText, pulse } from '../dom.js';
import { logoSVG, logoLayers, burstPath, modeIcon, pawIcon } from '../art.js';
import { speedLines } from '../fx.js';
import { hintBar } from './common.js';

const TIPS = [
  'Jump at a wall to climb it. Punch while you hang on.',
  'Grab breaks a block. A throw sends them through a building.',
  'Bone heals. Fish refills energy. Catnip feeds the rage.',
  'Fill the red meter, then let the ultimate off the leash.',
  'Tanks, cars and cable cars can all be picked up and thrown.',
  'Danzig jumps higher. Pumpkin hits harder.',
];

export function loadingScreen(ctx) {
  const el = h('div', 'dp-screen dp-loading');
  el.innerHTML = `
    <div class="dp-load-rays"></div><div class="dp-halftone"></div><div class="dp-fxslot" data-mode="embers"></div><div class="dp-load-slash"></div>
    <div class="dp-load-art dp-load-left"></div><div class="dp-load-art dp-load-right"></div>
    <div class="dp-load-center">
      <div class="dp-load-kicker">WAKING THE MONSTERS</div>
      <div class="dp-load-title">LOADING</div>
      <div class="dp-load-bar">${Array.from({ length: 10 }, (_, i) => `<i style="--i:${i}">${pawIcon()}</i>`).join('')}</div>
      <div class="dp-load-pct"></div>
      <div class="dp-load-tip"></div>
    </div>`;
  el.querySelector('.dp-load-left').appendChild(ctx.portraits.image('danzig', 'sticker'));
  el.querySelector('.dp-load-right').appendChild(ctx.portraits.image('pumpkin', 'sticker'));
  const bar = el.querySelector('.dp-load-bar');
  const paws = [...bar.children];
  const pct = el.querySelector('.dp-load-pct');
  const kicker = el.querySelector('.dp-load-kicker');
  const tip = el.querySelector('.dp-load-tip');
  let tipIndex = 0;
  let clock = 0;

  function progress(data) {
    const p = data && typeof data.progress === 'number' ? clamp(data.progress, 0, 1) : null;
    bar.classList.toggle('is-busy', p === null);
    paws.forEach((paw, i) => paw.classList.toggle('is-on', p !== null && i < Math.round(p * paws.length)));
    setText(pct, p === null ? '' : `${Math.round(p * 100)}%`);
    setText(kicker, String(data?.label || 'Waking the monsters').toUpperCase());
  }

  return {
    el,
    enter(data) {
      tipIndex = Math.floor(Math.random() * TIPS.length);
      clock = 0;
      setText(tip, TIPS[tipIndex]);
      progress(data);
    },
    refresh: progress,
    update(dt) {
      clock += dt;
      if (clock > 3.2) {
        clock = 0;
        tipIndex = (tipIndex + 1) % TIPS.length;
        setText(tip, TIPS[tipIndex]);
      }
    },
    nav() {},
  };
}

const TICKER = ['SIX FAMILY PETS', 'FOUR MONSTERS', 'THREE TOWNS THAT HAD IT COMING'].map((t, i) => `<b>${t}</b><i>${i % 2 ? pawIcon() : '&#9733;'}</i>`).join('');

export function titleScreen(ctx) {
  const el = h('div', 'dp-screen dp-title');
  let layers = [];
  const go = () => {
    ctx.sfx('ui_select');
    ctx.show('menu');
  };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (ctx.ready()) go();
  });

  return {
    el,
    enter() {
      const touch = ctx.isTouch();
      el.innerHTML = `
        <div class="dp-title-shade"></div>
        <div class="dp-title-rays-in" data-layer="-10"><div class="dp-title-rays"></div></div>
        <div class="dp-fxslot" data-mode="embers"></div>
        <div class="dp-title-corner dp-title-corner-l"></div><div class="dp-title-corner dp-title-corner-r"></div>
        <div class="dp-title-pet dp-title-cat" data-layer="26"></div><div class="dp-title-pet dp-title-dog" data-layer="26"></div>
        <div class="dp-title-logo-in" data-layer="9"><div class="dp-title-logo">${logoLayers()}</div></div>
        <div class="dp-bang">${speedLines(64, 420, 41, 'is-burst')}<div class="dp-bang-ring"></div><div class="dp-bang-flash"></div></div>
        <div class="dp-title-foot">
          <div class="dp-press"><div class="dp-press-in"><span>${touch ? 'TAP TO START' : 'PRESS ENTER'}</span></div></div>
        </div>
        <div class="dp-ticker"><div>${TICKER.repeat(6)}</div></div>`;
      el.querySelector('.dp-title-cat').appendChild(ctx.portraits.image('danzig', 'sticker'));
      el.querySelector('.dp-title-dog').appendChild(ctx.portraits.image('pumpkin', 'sticker'));
      layers = [...el.querySelectorAll('[data-layer]')].map((n) => [n, Number(n.dataset.layer)]);
    },
    update(dt) {
      ctx.parallax.update(dt, layers);
    },
    nav(action) {
      if (action === 'confirm' || action === 'start') go();
    },
  };
}

export const MODES = [
  {
    id: 'story', name: 'STORY', sub: 'Five stages. One very bad vacuum.', color: '#a86bff',
    head: 'SAVE THE<br>NAP', blurb: 'A robot vacuum, an emperor crab, a lake monster and a yeti. Pick a family pet and fight from Reno to the top of Mount Rose.',
    tags: ['1 PLAYER', '5 STAGES'], cast: ['danzig', 'pumpkin'],
  },
  {
    id: 'versus', name: 'VERSUS', sub: 'One on one, best of three', color: '#ff2d78',
    head: 'ONE ON<br>ONE', blurb: 'Pick two monsters and settle it. Best of three rounds. Winner gets the couch.',
    tags: ['VS CPU OR FRIEND', 'BEST OF 3'], cast: ['kitty', 'atreyu'],
  },
  {
    id: 'ffa', name: 'FREE-FOR-ALL', sub: 'Three or four monsters, last one standing', color: '#ff7a1a',
    head: 'ALL IN,<br>NO RULES', blurb: 'Three or four giant monsters, one city and no manners at all. Last one standing takes it.',
    tags: ['3&ndash;4 MONSTERS', 'UP TO 2 PLAYERS'], cast: ['danzig', 'kyla', 'shiloh'],
  },
  {
    id: 'rampage', name: 'RAMPAGE', sub: 'Smash the city against the clock', color: '#ffd60a',
    head: 'WRECK<br>IT ALL', blurb: '120 seconds. Climb it, punch it, bring it down and chain the combo. The army will object.',
    tags: ['1&ndash;2 CO-OP', 'HIGH SCORE'], cast: ['kyla', 'pumpkin'],
  },
  {
    id: 'howto', name: 'HOW TO PLAY', sub: 'Claws, smashes, grabs and climbing', color: '#37d6ff',
    head: 'LEARN THE<br>MOVES', blurb: 'Every control for keyboard, gamepad and touch, plus how to fight like something 25 metres tall.',
    tags: ['CONTROLS', 'TIPS'], cast: ['danzig', 'shiloh'],
  },
  {
    id: 'options', name: 'OPTIONS', sub: 'Sound, graphics, difficulty', color: '#9a93b8',
    head: 'TUNE IT<br>UP', blurb: 'Music and effects volume, the big announcer voice, picture quality, difficulty and screen shake.',
    tags: ['SOUND', 'GRAPHICS'], cast: ['kitty', 'atreyu'],
  },
];

export function menuScreen(ctx) {
  const el = h('div', 'dp-screen dp-menu');
  let items = [];
  let idx = 0;
  let head;
  let blurb;
  let tags;
  let flyer;
  let casts = [];
  let ghost;
  let layers = [];

  function focus(i, silent) {
    const next = (i + MODES.length) % MODES.length;
    if (next !== idx && !silent) ctx.sfx('ui_move');
    idx = next;
    ctx.prefs.menuIndex = idx;
    items.forEach((b, n) => b.classList.toggle('is-focus', n === idx));
    const m = MODES[idx];
    head.innerHTML = m.head;
    blurb.textContent = m.blurb;
    tags.innerHTML = m.tags.map((t) => `<b>${t}</b>`).join('');
    el.style.setProperty('--accent', m.color);
    casts.forEach((c, n) => c.classList.toggle('is-on', n === idx));
    ghost.textContent = `${m.name} \u2605 `.repeat(6);
    if (!silent) {
      pulse(flyer, 'is-turn');
      pulse(ghost.parentElement, 'is-turn');
    }
  }

  function pick(i) {
    const m = MODES[i];
    ctx.sfx('ui_select');
    ctx.say(m.name);
    if (m.id === 'howto' || m.id === 'options') ctx.show(m.id);
    else ctx.show('select', { mode: m.id });
  }

  return {
    el,
    enter() {
      el.innerHTML = `
        <div class="dp-menu-shade"></div>
        <div class="dp-menu-stripe" data-layer="-16"><b></b><b></b></div>
        <div class="dp-ghost"><div></div></div>
        <div class="dp-fxslot" data-mode="embers"></div>
        <div class="dp-menu-logo-in" data-layer="7"><div class="dp-menu-logo">${logoSVG()}</div></div>
        <div class="dp-menu-list"></div>
        <div class="dp-flyer-in" data-layer="16"><div class="dp-flyer">
          <div class="dp-flyer-top"><span>LIVE &amp; VERY LOUD</span><span>RENO &#9733; SF &#9733; TAHOE &#9733; N. POLE</span></div>
          <div class="dp-flyer-head"></div>
          <div class="dp-flyer-blurb"></div>
          <div class="dp-flyer-tags"></div>
          <div class="dp-flyer-art">
            <svg viewBox="0 0 400 400" class="dp-flyer-burst"><path d="${burstPath(200, 200, 192, 122, 20)}" fill="var(--accent)"/></svg>
            <div class="dp-flyer-casts" data-layer="11"></div>
          </div>
        </div></div>`;
      flyer = el.querySelector('.dp-flyer');
      head = el.querySelector('.dp-flyer-head');
      blurb = el.querySelector('.dp-flyer-blurb');
      tags = el.querySelector('.dp-flyer-tags');
      ghost = el.querySelector('.dp-ghost > div');
      const art = el.querySelector('.dp-flyer-casts');
      casts = MODES.map((m) => {
        const c = h('div', `dp-flyer-cast is-${m.cast.length}`);
        for (const id of m.cast) c.appendChild(ctx.portraits.image(id, 'sticker'));
        art.appendChild(c);
        return c;
      });
      layers = [...el.querySelectorAll('[data-layer]')].map((n) => [n, Number(n.dataset.layer)]);
      const list = el.querySelector('.dp-menu-list');
      items = MODES.map((m, i) => {
        const b = h('button', 'dp-mode');
        b.type = 'button';
        b.tabIndex = -1;
        b.dataset.id = m.id;
        b.style.setProperty('--accent', m.color);
        b.style.setProperty('--i', i);
        // The button itself never moves (so clicks always land); the slab inside it does the acting.
        b.innerHTML = `<span class="dp-mode-body"><span class="dp-mode-glint"></span><span class="dp-mode-in">${modeIcon(m.id)}<span><strong>${m.name}</strong><small>${m.sub}</small></span><em>&#9654;</em></span></span>`;
        clickable(b, () => ctx.ready() && pick(i), () => focus(i));
        list.appendChild(b);
        return b;
      });
      el.appendChild(hintBar(ctx, [['move', 'CHOOSE'], ['ok', 'SELECT'], ['back', 'BACK']], () => ctx.show('title')));
      idx = ctx.prefs.menuIndex || 0;
      focus(idx, true);
    },
    update(dt) {
      ctx.parallax.update(dt, layers, (idx / (MODES.length - 1)) * 1.2 - 0.6);
    },
    nav(action) {
      if (action === 'up' || action === 'left') focus(idx - 1);
      else if (action === 'down' || action === 'right') focus(idx + 1);
      else if (action === 'confirm' || action === 'start') pick(idx);
      else if (action === 'back') {
        ctx.sfx('ui_back');
        ctx.show('title');
      }
    },
  };
}
