// Screens around a match: story intro card, pause menu, results.
import { h, clickable, button, esc, fmtScore, pulse, setText } from '../dom.js';
import { burstPath, cityPoster, pawIcon } from '../art.js';
import { rosterById } from '../../monsters/roster.js';
import { cityById } from '../../world/cities.js';
import { dollars } from '../../core/money.js';
import { drawnCaption } from '../../game/frontpage.js';
import { speedLines, shards, rollUp, reducedMotion } from '../fx.js';
import { hintBar } from './common.js';

const burst = (points, cls, color) => `<svg viewBox="0 0 400 400" class="${cls}"><path d="${burstPath(200, 200, 195, 130, points)}" fill="${color}"/></svg>`;

/** A vertical or horizontal list of buttons driven by input:menu. */
function buttonList(ctx, host, entries, start = 0) {
  let idx = start;
  const nodes = entries.map((e, i) => {
    const b = button(e.label, e.cls || '');
    b.dataset.id = e.id;
    clickable(
      b,
      () => ctx.ready() && e.run(),
      () => focus(i),
    );
    host.appendChild(b);
    return b;
  });
  function paint() {
    nodes.forEach((n, i) => n.classList.toggle('is-focus', i === idx));
  }
  function focus(i) {
    const n = (i + nodes.length) % nodes.length;
    if (n === idx) return;
    idx = n;
    ctx.sfx('ui_move');
    paint();
  }
  paint();
  return {
    nav(action) {
      if (action === 'up' || action === 'left') focus(idx - 1);
      else if (action === 'down' || action === 'right') focus(idx + 1);
      else if (action === 'confirm') entries[idx].run();
      else return false;
      return true;
    },
  };
}

const ghost = (name) => esc(`${name} \u2605 `.repeat(4));

export function storyScreen(ctx) {
  const el = h('div', 'dp-screen dp-story');
  let list = null;

  return {
    el,
    enter(data = {}) {
      const player = rosterById(data.playerId || 'danzig');
      const foe = rosterById(data.foeId || 'sucktron');
      const ally = data.allyId ? rosterById(data.allyId) : null;
      const stage = data.stage || 1;
      const total = data.stageTotal || 5;
      const title = String(data.title || '').replace(/^[^:]+:\s*/, '');
      const finale = stage >= total;
      const cityName = data.city ? cityById(data.city).name : '';
      el.style.setProperty('--hero', player.color);
      el.style.setProperty('--foe', foe.color);
      el.innerHTML = `
        <div class="dp-story-bg"><div class="dp-story-hero"></div><div class="dp-story-foe"></div><div class="dp-halftone"></div>
          <div class="dp-story-ghost is-left"><div>${ghost(player.name)}</div></div><div class="dp-story-ghost is-right"><div>${ghost(foe.name)}</div></div>
          <div class="dp-story-seam"></div></div>
        <div class="dp-fxslot" data-mode="embers"></div>
        <header class="dp-story-head">
          <span class="dp-story-kicker">${finale ? 'FINALE' : `STAGE ${stage} OF ${total}`}</span>
          <h1>${esc(title)}</h1>
          <span class="dp-story-city">${esc(cityName)}</span>
          <div class="dp-story-dots">${Array.from({ length: total }, (_, i) => `<i class="${i + 1 < stage ? 'done' : i + 1 === stage ? 'now' : ''}">${pawIcon()}</i>`).join('')}</div>
        </header>
        <div class="dp-story-side dp-story-left">${burst(16, 'dp-story-burst', 'var(--hero)')}<div class="dp-story-art"></div>
          <div class="dp-story-name">${esc(player.name)}${ally ? `<small>with ${esc(ally.name)}</small>` : ''}</div></div>
        <div class="dp-bang dp-story-bang">${speedLines(60, 230, 19, 'is-burst')}<div class="dp-bang-ring"></div>${shards(12, 8, 460)}</div>
        <div class="dp-story-vs">${burst(12, '', '#ffd60a')}<span>VS</span></div>
        <div class="dp-story-side dp-story-right">${burst(16, 'dp-story-burst', 'var(--foe)')}<div class="dp-story-art"></div>
          <div class="dp-story-name">${esc(foe.name)}<small>${esc(foe.title)}</small></div></div>
        <div class="dp-caption"><p>${esc(data.text || '')}</p><div class="dp-caption-buttons"></div></div>`;
      const [left, right] = el.querySelectorAll('.dp-story-art');
      left.appendChild(ctx.portraits.image(player.id, 'sticker', 'dp-story-main'));
      if (ally) left.appendChild(ctx.portraits.image(ally.id, 'sticker', 'dp-story-ally'));
      right.appendChild(ctx.portraits.image(foe.id, 'sticker', 'dp-story-main'));
      list = buttonList(ctx, el.querySelector('.dp-caption-buttons'), [
        { id: 'menu', label: 'QUIT', cls: 'dp-btn-alt', run: () => ctx.quit() },
        {
          id: 'continue', label: 'CONTINUE &#9654;', cls: 'dp-btn-go', run: () => {
            ctx.sfx('ui_select');
            ctx.emitAndWait('ui:next');
          },
        },
      ], 1);
    },
    nav(action) {
      if (action === 'back') return;
      list.nav(action === 'start' ? 'confirm' : action);
    },
  };
}

const PAUSE_KEYS = [
  ['MOVE', 'W A S D'], ['CLAW', 'J'], ['SMASH', 'K'], ['GRAB / THROW', 'L'], ['JUMP / CLIMB', 'SPACE'],
  ['DASH', 'SHIFT'], ['SPECIAL', 'U'], ['BLOCK', 'H'], ['ULTIMATE', 'I'],
];

export function pauseScreen(ctx) {
  const el = h('div', 'dp-screen dp-pause');
  let list = null;
  let remembered = 0;

  const resume = () => {
    ctx.sfx('ui_select');
    ctx.emitAndWait('ui:resume');
  };

  return {
    el,
    enter(data = {}) {
      if (data.mode) el.dataset.mode = data.mode;
      el.innerHTML = `
        <div class="dp-pause-veil"><div class="dp-halftone"></div></div>
        <div class="dp-pause-title"><h1>PAUSED</h1><p>The city will wait. Barely.</p></div>
        <div class="dp-pause-list"></div>
        ${ctx.isTouch() ? '' : `<dl class="dp-quick"><h3>QUICK MOVES <small>PLAYER 1</small></h3>${PAUSE_KEYS.map(([a, k]) => `<div><dt>${a}</dt><dd><kbd>${k}</kbd></dd></div>`).join('')}</dl>`}`;
      const entries = [
        { id: 'resume', label: 'RESUME', run: resume },
        { id: 'restart', label: 'RESTART', run: () => { ctx.sfx('ui_select'); ctx.emitAndWait('ui:restart'); } },
        { id: 'howto', label: 'HOW TO PLAY', run: () => { remembered = 2; ctx.sfx('ui_select'); ctx.show('howto'); } },
        { id: 'options', label: 'OPTIONS', run: () => { remembered = 3; ctx.sfx('ui_select'); ctx.show('options'); } },
        { id: 'quit', label: 'QUIT TO MENU', cls: 'dp-btn-alt', run: () => ctx.quit() },
      ];
      list = buttonList(ctx, el.querySelector('.dp-pause-list'), entries, data.returning ? remembered : 0);
      el.appendChild(hintBar(ctx, [['move', 'CHOOSE'], ['ok', 'SELECT'], ['back', 'RESUME']], resume));
    },
    nav(action) {
      if (action === 'back' || action === 'start') resume();
      else list.nav(action);
    },
  };
}

/** The morning after: the newspaper that game/frontpage.js wrote, with the photograph or a drawn picture. */
function newspaper(ctx, page) {
  const paper = h('div', 'dp-paper');
  const long = page.headline.length;
  paper.innerHTML = `<article>
      <div class="dp-paper-top"><span>${esc(page.edition)}</span><span>${esc(page.price)}</span></div>
      <h2 class="${page.paper.length > 19 ? 'is-long' : ''}">${esc(page.paper)}</h2>
      <p class="dp-paper-motto">\u201c${esc(page.motto)}\u201d</p>
      <h3 class="${long > 38 ? 'is-huge' : long > 26 ? 'is-long' : ''}">${esc(page.headline)}</h3>
      <p class="dp-paper-sub">${esc(page.sub)}</p>
      <figure><div class="dp-paper-photo"></div><figcaption>${esc(page.photo && page.caption ? page.caption : drawnCaption(page))}</figcaption></figure>
      <div class="dp-paper-cols">${page.stories.map((s) => `<section><h4>${esc(s.h)}</h4><p>${esc(s.t)}</p></section>`).join('')}
        <aside><h4>Today\u2019s weather</h4><p>${esc(page.weather)}</p></aside></div>
      ${page.quote ? `<p class="dp-paper-quote"><b>Heard over the city:</b> \u201c${esc(page.quote)}\u201d</p>` : ''}
    </article>`;
  const photo = paper.querySelector('.dp-paper-photo');
  if (page.photo) photo.appendChild(page.photo);
  else {
    photo.classList.add('is-drawn');
    photo.innerHTML = cityPoster(page.city);
    for (const id of [page.loser, page.winner]) if (id) photo.appendChild(ctx.portraits.image(id, 'sticker'));
  }
  return paper;
}

const shownValue = (v) => (typeof v === 'number' ? fmtScore(v) : v);

export function resultsScreen(ctx) {
  const el = h('div', 'dp-screen dp-results');
  let list = null;
  let rolling = [];
  let clock = 0;

  return {
    el,
    enter(data = {}) {
      const fallback = ctx.prefs.picks?.[0] || 'danzig';
      const winner = data.winnerId ? rosterById(data.winnerId) : null;
      const shown = winner || rosterById(fallback);
      const won = data.won !== false;
      const rampage = data.mode === 'rampage';
      el.style.setProperty('--c', shown.color);
      el.classList.toggle('is-lost', !won);
      const hasScore = rampage || (typeof data.score === 'number' && data.score > 0);
      // The big score block already shows the score, so drop a duplicate row for it.
      const stats = (data.stats || []).filter((s) => !(hasScore && /^(score|damage bill)$/i.test(s.label)));
      el.innerHTML = `
        <div class="dp-results-bg"><div class="dp-results-rays"></div><div class="dp-results-band"></div><div class="dp-halftone"></div></div>
        <div class="dp-fxslot" data-mode="${won ? 'confetti' : 'ash'}"></div>
        <div class="dp-bang dp-results-bang">${speedLines(56, 300, 13, 'is-burst')}</div>
        ${data.page ? '' : `<div class="dp-results-hero">${burst(18, 'dp-results-burst', 'var(--c)')}<div class="dp-results-art"></div>
          <div class="dp-results-who">${winner ? `<small>WINNER</small>${esc(winner.name)}` : rampage ? `<small>WRECKING CREW</small>${esc(shown.name)}` : esc(shown.name)}</div></div>`}
        <div class="dp-results-body">
          <h1 class="${String(data.title || '').length > 20 ? 'is-huge' : String(data.title || '').length > 14 ? 'is-long' : ''}">${esc(data.title || (won ? 'VICTORY!' : 'DEFEAT'))}</h1>
          <p class="dp-results-sub">${esc(data.sub || '')}</p>
          ${hasScore ? `<div class="dp-score-block"><div><small>DAMAGE BILL</small><strong class="dp-score-num">$0</strong></div><div><small>RECORD</small><em>${dollars(data.hiScore)}</em></div>${data.newRecord && !/record/i.test(data.title || '') ? '<span class="dp-record">NEW<br>RECORD!</span>' : ''}</div>` : ''}
          <dl class="dp-result-stats">${stats.map((s, i) => `<div style="--i:${i}"${s.kind === 'unlock' ? ' class="is-unlock"' : ''}><dt>${esc(s.label)}</dt><dd>${esc(shownValue(s.value))}</dd></div>`).join('')}</dl>
          <div class="dp-results-buttons"></div>
        </div>`;
      if (data.page) el.insertBefore(newspaper(ctx, data.page), el.querySelector('.dp-results-body'));
      else el.querySelector('.dp-results-art').appendChild(ctx.portraits.image(shown.id, 'sticker'));
      const entries = [];
      if (data.canContinue) entries.push({ id: 'next', label: 'NEXT STAGE &#9654;', cls: 'dp-btn-go', run: () => { ctx.sfx('ui_select'); ctx.emitAndWait('ui:next'); } });
      if (data.canRetry) entries.push({ id: 'rematch', label: won ? 'REMATCH' : 'RETRY', cls: data.canContinue ? '' : 'dp-btn-go', run: () => { ctx.sfx('ui_select'); ctx.emitAndWait('ui:rematch'); } });
      entries.push({ id: 'quit', label: 'MAIN MENU', cls: 'dp-btn-alt', run: () => ctx.quit() });
      list = buttonList(ctx, el.querySelector('.dp-results-buttons'), entries, 0);
      // Every plain number rolls up from zero: the score first, then the rows one after another.
      const rolls = [];
      if (hasScore) rolls.push({ at: 0.3, len: 1.1, el: el.querySelector('.dp-score-num'), text: rollUp(dollars(data.score)) || (() => dollars(data.score)) });
      el.querySelectorAll('.dp-result-stats dd').forEach((dd, i) => {
        const text = rollUp(shownValue(stats[i].value));
        if (text) rolls.push({ at: 0.35 + i * 0.09, len: 0.75, el: dd, text });
      });
      clock = 0;
      for (const r of rolls) r.el.textContent = r.text(reducedMotion() ? 1 : 0);
      rolling = reducedMotion() ? [] : rolls;
      if (data.newRecord) pulse(el, 'is-record');
    },
    update(dt) {
      if (!rolling.length) return;
      clock += dt;
      rolling = rolling.filter((r) => {
        const t = Math.min(1, Math.max(0, (clock - r.at) / r.len));
        if (t <= 0) return true;
        setText(r.el, r.text(t));
        if (t < 1) return true;
        pulse(r.el, 'is-done');
        return false;
      });
    },
    nav(action) {
      if (action === 'back') return;
      list.nav(action === 'start' ? 'confirm' : action);
    },
  };
}
