// Loading, title and main menu.
import { h, clickable, clamp, setText } from '../dom.js';
import { logoSVG, burstPath, modeIcon, pawIcon } from '../art.js';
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
    <div class="dp-halftone"></div><div class="dp-load-slash"></div>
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

export function titleScreen(ctx) {
  const el = h('div', 'dp-screen dp-title');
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
        <div class="dp-title-logo">${logoSVG('dp-logo-main')}</div>
        <div class="dp-title-foot">
          <div class="dp-press"><span>${touch ? 'TAP TO START' : 'PRESS ENTER'}</span></div>
          <div class="dp-title-tag">SIX FAMILY PETS &nbsp;&#9733;&nbsp; FOUR MONSTERS &nbsp;&#9733;&nbsp; THREE TOWNS THAT HAD IT COMING</div>
        </div>`;
    },
    nav(action) {
      if (action === 'confirm' || action === 'start') go();
    },
  };
}

export const MODES = [
  {
    id: 'story', name: 'STORY', sub: 'Five stages. One very bad vacuum.', color: '#a86bff',
    head: 'SAVE THE<br>NAP', blurb: 'A robot vacuum, an emperor crab, a lake monster and a yeti. Pick a family pet and fight from Reno to the North Pole.',
    tags: ['1 PLAYER', '5 STAGES'],
  },
  {
    id: 'versus', name: 'VERSUS', sub: 'One on one, best of three', color: '#ff2d78',
    head: 'ONE ON<br>ONE', blurb: 'Pick two monsters and settle it. Best of three rounds. Winner gets the couch.',
    tags: ['VS CPU OR FRIEND', 'BEST OF 3'],
  },
  {
    id: 'ffa', name: 'FREE-FOR-ALL', sub: 'Three or four monsters, last one standing', color: '#ff7a1a',
    head: 'ALL IN,<br>NO RULES', blurb: 'Three or four giant monsters, one city and no manners at all. Last one standing takes it.',
    tags: ['3&ndash;4 MONSTERS', 'UP TO 2 PLAYERS'],
  },
  {
    id: 'rampage', name: 'RAMPAGE', sub: 'Smash the city against the clock', color: '#ffd60a',
    head: 'WRECK<br>IT ALL', blurb: '120 seconds. Climb it, punch it, bring it down and chain the combo. The army will object.',
    tags: ['1&ndash;2 CO-OP', 'HIGH SCORE'],
  },
  {
    id: 'howto', name: 'HOW TO PLAY', sub: 'Claws, smashes, grabs and climbing', color: '#37d6ff',
    head: 'LEARN THE<br>MOVES', blurb: 'Every control for keyboard, gamepad and touch, plus how to fight like something 25 metres tall.',
    tags: ['CONTROLS', 'TIPS'],
  },
  {
    id: 'options', name: 'OPTIONS', sub: 'Sound, graphics, difficulty', color: '#9a93b8',
    head: 'TUNE IT<br>UP', blurb: 'Music and effects volume, the big announcer voice, picture quality, difficulty and screen shake.',
    tags: ['SOUND', 'GRAPHICS'],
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
    flyer.style.setProperty('--accent', m.color);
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
        <div class="dp-menu-logo">${logoSVG()}</div>
        <div class="dp-menu-list"></div>
        <div class="dp-flyer">
          <div class="dp-flyer-top"><span>LIVE &amp; VERY LOUD</span><span>RENO &#9733; SF &#9733; N. POLE</span></div>
          <div class="dp-flyer-head"></div>
          <div class="dp-flyer-blurb"></div>
          <div class="dp-flyer-tags"></div>
          <div class="dp-flyer-art">
            <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice" class="dp-flyer-burst"><path d="${burstPath(200, 190, 230, 120, 18)}" fill="var(--accent)"/></svg>
          </div>
        </div>`;
      flyer = el.querySelector('.dp-flyer');
      head = el.querySelector('.dp-flyer-head');
      blurb = el.querySelector('.dp-flyer-blurb');
      tags = el.querySelector('.dp-flyer-tags');
      const art = el.querySelector('.dp-flyer-art');
      art.appendChild(ctx.portraits.image('danzig', 'sticker', 'dp-flyer-cat'));
      art.appendChild(ctx.portraits.image('pumpkin', 'sticker', 'dp-flyer-dog'));
      const list = el.querySelector('.dp-menu-list');
      items = MODES.map((m, i) => {
        const b = h('button', 'dp-mode');
        b.type = 'button';
        b.tabIndex = -1;
        b.dataset.id = m.id;
        b.style.setProperty('--accent', m.color);
        b.innerHTML = `<span class="dp-mode-in">${modeIcon(m.id)}<span><strong>${m.name}</strong><small>${m.sub}</small></span></span>`;
        clickable(b, () => ctx.ready() && pick(i), () => focus(i));
        list.appendChild(b);
        return b;
      });
      el.appendChild(hintBar(ctx, [['move', 'CHOOSE'], ['ok', 'SELECT'], ['back', 'BACK']], () => ctx.show('title')));
      idx = ctx.prefs.menuIndex || 0;
      focus(idx, true);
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
