// City select with gig posters, plus difficulty. Story mode shows the stage ladder instead.
import { h, clickable, button, esc, pulse } from '../dom.js';
import { cityPoster } from '../art.js';
import { CITIES, cityById } from '../../world/cities.js';
import { rosterById } from '../../monsters/roster.js';
import { STORY, DIFFICULTIES } from '../../core/constants.js';
import { hintBar } from './common.js';

const MODE_NAME = { story: 'STORY', versus: 'VERSUS', ffa: 'FREE-FOR-ALL', rampage: 'RAMPAGE' };
const DIFF_NOTE = {
  easy: 'Foes are sleepy. Great for a first go.',
  normal: 'A fair scrap. Mashing still helps.',
  hard: 'They block, grab and hold grudges.',
};

export function cityScreen(ctx) {
  const el = h('div', 'dp-screen dp-city');
  let mode = 'versus';
  let players = [];
  let city = 0;
  let row = 0; // 0 city, 1 time of day, 2 difficulty, 3 fight
  let night = false;
  let lastCity = null;
  let posters = [];
  let diffButtons = [];
  let timeButtons = [];
  let timeRow;
  let fight;
  let now;
  let tag;
  let blurb;
  let note;

  const story = () => mode === 'story';
  const difficulty = () => ctx.settings.get('difficulty') || 'normal';

  /** Cities without a daytime look are always dark, so they have no switch. */
  const hasDay = () => !story() && !!CITIES[city].day;

  function emitCity(id, dark = false) {
    const key = id + (dark ? ':night' : '');
    if (key === lastCity) return;
    lastCity = key;
    ctx.bus.emit('ui:previewCity', { cityId: id, night: dark });
  }

  function setNight(on) {
    if (on === night) return;
    night = on;
    ctx.prefs.night = on;
    ctx.sfx('ui_move');
    refresh();
  }

  function setCity(i, silent) {
    const n = (i + CITIES.length) % CITIES.length;
    if (n !== city && !silent) ctx.sfx('ui_move');
    city = n;
    ctx.prefs.city = CITIES[city].id;
    refresh();
  }

  function setDifficulty(d) {
    if (d === difficulty()) return;
    ctx.settings.set('difficulty', d);
    ctx.sfx('ui_move');
    refresh();
  }

  function start() {
    ctx.sfx('ui_select');
    const config = {
      mode,
      players: players.map((p) => ({ monster: p.monster, control: p.control, ...(p.costume ? { costume: p.costume } : {}) })),
      city: story() ? STORY[0].city : CITIES[city].id,
      ...(hasDay() && night ? { night: true } : {}),
      difficulty: difficulty(),
    };
    ctx.startMatch(config);
  }

  function refresh() {
    const c = CITIES[city];
    if (!story()) {
      el.style.setProperty('--city', c.color);
      posters.forEach((p, i) => {
        p.classList.toggle('is-on', i === city);
        p.classList.toggle('is-focus', i === city && row === 0);
      });
      timeRow.classList.toggle('is-off', !c.day);
      timeButtons.forEach((b) => {
        const on = (b.dataset.time === 'night') === night;
        b.classList.toggle('is-on', on);
        b.classList.toggle('is-focus', on && row === 1);
      });
      if (c.day) timeButtons[0].firstElementChild.textContent = c.day;
      if (now.dataset.id !== c.id) {
        now.dataset.id = c.id;
        now.textContent = c.name;
        now.classList.toggle('is-long', c.name.length > 8);
        pulse(now.parentElement, 'is-new');
        tag.textContent = c.tagline;
        blurb.textContent = c.blurb;
      }
      emitCity(c.id, hasDay() && night);
    } else {
      emitCity(STORY[0].city);
    }
    const d = difficulty();
    diffButtons.forEach((b) => {
      b.classList.toggle('is-on', b.dataset.diff === d);
      b.classList.toggle('is-focus', row === 2 && b.dataset.diff === d);
    });
    note.textContent = DIFF_NOTE[d];
    fight.classList.toggle('is-focus', row === 3);
  }

  function ladder() {
    return `<div class="dp-ladder">${STORY.map((s, i) => {
      const foe = rosterById(s.foe);
      return `<div class="dp-rung ${s.boss ? 'is-boss' : ''}" style="--c:${foe.color}">
        <div class="dp-rung-num">${s.boss ? 'FINALE' : `STAGE ${i + 1}`}</div>
        <div class="dp-rung-face" data-face="${s.foe}"></div>
        <div class="dp-rung-name">${esc(s.title.replace(/^[^:]+:\s*/, ''))}</div>
        <div class="dp-rung-city">${esc(cityById(s.city).name)}</div></div>`;
    }).join('')}</div>`;
  }

  function lineup() {
    return players
      .map((p) => {
        const d = rosterById(p.monster);
        return `<div class="dp-fighter-mini" style="--c:${d.color}"><div data-face="${d.id}"></div><span class="dp-chip dp-chip-${p.control}">${p.control.toUpperCase()}</span></div>`;
      })
      .join(mode === 'rampage' ? '<b class="dp-mini-sep">+</b>' : '<b class="dp-mini-sep">VS</b>');
  }

  return {
    el,
    enter(data) {
      if (data?.players) {
        mode = data.mode;
        players = data.players;
      }
      city = Math.max(0, CITIES.findIndex((c) => c.id === ctx.prefs.city));
      night = !!ctx.prefs.night;
      row = story() ? 3 : 0;
      lastCity = null;
      el.classList.toggle('is-story', story());
      const posterHTML = (c, side) => `<button type="button" tabindex="-1" class="dp-poster dp-poster-${side}" data-city="${c.id}" style="--c:${c.color}">
          <span class="dp-poster-deal" style="--i:${side}"><span class="dp-poster-glow"></span><span class="dp-poster-in"><span class="dp-poster-art">${cityPoster(c.id)}</span><span class="dp-poster-foil"><i></i></span>
          <span class="dp-poster-name"><strong class="${c.name.length > 10 ? 'is-long' : ''}">${esc(c.name)}</strong><small>${esc(c.tagline)}</small></span></span></span></button>`;
      el.innerHTML = `
        <div class="dp-city-shade"></div>
        <div class="dp-fxslot" data-mode="embers"></div>
        <header class="dp-head"><h1>${story() ? 'THE ROAD <em>AHEAD</em>' : 'CHOOSE YOUR <em>CITY</em>'}</h1><span class="dp-head-mode">${MODE_NAME[mode]}</span></header>
        ${story() ? ladder() : `<div class="dp-poster-row">${CITIES.map((c, i) => posterHTML(c, i)).join('')}</div>
        <div class="dp-city-center"><div class="dp-city-now"></div><div class="dp-city-tag"></div><div class="dp-city-blurb"></div>
        <div class="dp-time"><button type="button" tabindex="-1" class="dp-seg" data-time="day"><span>DAY</span></button><button type="button" tabindex="-1" class="dp-seg" data-time="night"><span>NIGHT</span></button></div></div>`}
        <div class="dp-city-bottom">
          <div class="dp-mini-row">${lineup()}</div>
          <div class="dp-diff"><span class="dp-diff-label">DIFFICULTY</span><div class="dp-diff-set">${DIFFICULTIES.map(
            (d) => `<button type="button" tabindex="-1" class="dp-seg" data-diff="${d}"><span>${d.toUpperCase()}</span></button>`,
          ).join('')}</div><span class="dp-diff-note"></span></div>
          <div class="dp-fight-row"></div>
        </div>`;
      for (const box of el.querySelectorAll('[data-face]')) box.appendChild(ctx.portraits.image(box.dataset.face, 'bust'));
      posters = [...el.querySelectorAll('.dp-poster')];
      posters.forEach((p, i) => {
        clickable(
          p,
          () => {
            if (!ctx.ready()) return;
            ctx.sfx('ui_select');
            row = 3;
            setCity(i, true);
          },
          () => {
            row = 0;
            setCity(i);
          },
        );
        p.addEventListener('dblclick', () => ctx.ready() && start());
      });
      now = el.querySelector('.dp-city-now');
      tag = el.querySelector('.dp-city-tag');
      blurb = el.querySelector('.dp-city-blurb');
      note = el.querySelector('.dp-diff-note');
      timeRow = el.querySelector('.dp-time');
      timeButtons = [...el.querySelectorAll('.dp-seg[data-time]')];
      timeButtons.forEach((b) => clickable(b, () => ctx.ready() && setNight(b.dataset.time === 'night')));
      diffButtons = [...el.querySelectorAll('.dp-seg[data-diff]')];
      diffButtons.forEach((b) => clickable(b, () => ctx.ready() && setDifficulty(b.dataset.diff)));
      fight = button(story() ? 'BEGIN STORY' : mode === 'rampage' ? 'RAMPAGE!' : 'FIGHT!', 'dp-btn-fight');
      clickable(fight, () => ctx.ready() && start(), () => {
        row = 3;
        refresh();
      });
      const fr = el.querySelector('.dp-fight-row');
      fr.appendChild(fight);
      el.appendChild(hintBar(ctx, [['move', 'CHOOSE'], ['ok', 'CONFIRM'], ['back', 'BACK']], () => ctx.show('select', { mode, keep: true })));
      refresh();
    },
    leave() {
      lastCity = null;
      ctx.bus.emit('ui:previewCity', null);
    },
    nav(action) {
      const top = story() ? 2 : 0;
      if (action === 'left' || action === 'right') {
        const d = action === 'left' ? -1 : 1;
        if (row === 0) setCity(city + d);
        else if (row === 1) setNight(d > 0);
        else if (row === 2) {
          const i = DIFFICULTIES.indexOf(difficulty());
          setDifficulty(DIFFICULTIES[Math.max(0, Math.min(DIFFICULTIES.length - 1, i + d))]);
        } else if (!story()) setCity(city + d);
      } else if (action === 'up' || action === 'down') {
        const step = action === 'up' ? -1 : 1;
        let n = row + step;
        if (n === 1 && !hasDay()) n += step;
        n = Math.max(top, Math.min(3, n));
        if (n !== row) ctx.sfx('ui_move');
        row = n;
        refresh();
      } else if (action === 'confirm') {
        if (row === 3) start();
        else {
          row = 3;
          ctx.sfx('ui_select');
          refresh();
        }
      } else if (action === 'start') {
        start();
      } else if (action === 'back') {
        ctx.sfx('ui_back');
        ctx.show('select', { mode, keep: true });
      }
    },
  };
}
