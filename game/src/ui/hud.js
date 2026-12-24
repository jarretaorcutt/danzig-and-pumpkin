// In-match HUD: health with damage trail, meters, round pips, timer, combos, rampage score.
// update() is called every frame, so it only touches the DOM when something actually changed.
import { h, setText, pulse, clamp, fmtScore, esc } from './dom.js';
import { pawIcon } from './art.js';
import { ROSTER, rosterById } from '../monsters/roster.js';

const KEYS_P1 = [['J', 'CLAW'], ['K', 'SMASH'], ['L', 'GRAB'], ['SPACE', 'JUMP'], ['SHIFT', 'DASH'], ['H', 'BLOCK'], ['U', 'SPECIAL'], ['I', 'ULTIMATE']];
const KEYS_P2 = [['N', 'CLAW'], ['M', 'SMASH'], [',', 'GRAB'], ['.', 'JUMP'], ['R-SHIFT', 'DASH'], ["'", 'BLOCK'], [';', 'SPECIAL'], ['/', 'ULTIMATE']];
const HINT_TIME = 11;

export function createHUD(ctx) {
  const el = h('div', 'dp-hud');
  let signature = '';
  let views = [];
  let top = null;
  let hintEl = null;
  let hintClock = 0;
  let rampage = false;
  let shownScore = 0;
  let lastScore = 0;

  function side(hud, f, i) {
    if (hud.mode === 'story' && typeof f.team === 'number') return f.team === 0 ? 'left' : 'right';
    return i % 2 === 0 ? 'left' : 'right';
  }

  function fighterView(f, where, compact) {
    const def = rosterById(f.id);
    const node = h('div', `dp-f dp-f-${where}${compact ? ' dp-f-mini' : ''}`);
    node.dataset.slot = f.slot;
    node.style.setProperty('--c', f.color || def.color);
    const control = f.control || 'cpu';
    node.innerHTML = `
      <div class="dp-f-port"></div>
      <div class="dp-f-body">
        <div class="dp-f-head"><span class="dp-f-name">${esc(f.name || def.name)}</span><span class="dp-chip dp-chip-${control}">${control.toUpperCase()}</span><span class="dp-pips"></span></div>
        <div class="dp-hp"><i class="dp-hp-trail"></i><i class="dp-hp-fill"></i><i class="dp-hp-ticks"></i></div>
        <div class="dp-meters">
          <div class="dp-meter dp-energy"><i></i><span>SPECIAL</span></div>
          <div class="dp-meter dp-rage"><i></i><span>RAGE</span></div>
        </div>
      </div>
      <div class="dp-f-ko">K.O.</div>
      <div class="dp-combo"><b></b><span>HITS</span></div>`;
    node.querySelector('.dp-f-port').appendChild(ctx.portraits.image(f.id, 'bust'));
    return {
      slot: f.slot, node,
      trail: node.querySelector('.dp-hp-trail'),
      fill: node.querySelector('.dp-hp-fill'),
      energy: node.querySelector('.dp-energy'),
      rage: node.querySelector('.dp-rage'),
      pips: node.querySelector('.dp-pips'),
      combo: node.querySelector('.dp-combo'),
      comboNum: node.querySelector('.dp-combo b'),
      comboWord: node.querySelector('.dp-combo span'),
      hp: -1, trailAt: 1, hold: 0, en: -1, rg: -1, wins: '', hits: 0, linger: 0,
      flags: '',
    };
  }

  function build(hud) {
    rampage = hud.mode === 'rampage';
    for (const m of ['story', 'versus', 'ffa', 'rampage']) el.classList.toggle(`dp-hud-${m}`, m === (hud.mode || 'versus'));
    el.innerHTML = '';
    const columns = { left: h('div', 'dp-col dp-col-left'), right: h('div', 'dp-col dp-col-right') };
    const counts = { left: 0, right: 0 };
    views = (hud.fighters || []).map((f, i) => {
      const where = side(hud, f, i);
      const compact = hud.mode === 'ffa' || rampage || counts[where] > 0;
      counts[where]++;
      const view = fighterView(f, where, compact);
      columns[where].appendChild(view.node);
      return view;
    });
    el.append(columns.left, columns.right);

    if (rampage) {
      top = h('div', 'dp-rampage', `
        <div class="dp-rp-time"><b></b></div>
        <div class="dp-rp-score"><small>SCORE</small><b>0</b></div>
        <div class="dp-destro"><i></i><span></span></div>
        <div class="dp-rp-hi"></div>`);
    } else {
      top = h('div', 'dp-clock', `<div class="dp-timer"><b></b></div><div class="dp-round"></div><div class="dp-wrecked"></div>`);
    }
    el.appendChild(top);

    const humans = (hud.fighters || []).filter((f) => f.control === 'p1' || f.control === 'p2');
    hintEl = null;
    if (!ctx.isTouch() && hintClock < HINT_TIME) {
      const line = (who, keys, move) => `<div><span class="dp-chip dp-chip-${who}">${who.toUpperCase()}</span><kbd>${move}</kbd><em>MOVE</em>${keys.map(([k, a]) => `<kbd>${k}</kbd><em>${a}</em>`).join('')}</div>`;
      hintEl = h('div', 'dp-keyhint', line('p1', KEYS_P1, 'WASD') + (humans.length > 1 ? line('p2', KEYS_P2, 'ARROWS') : ''));
      el.appendChild(hintEl);
    }
    shownScore = hud.score || 0;
    lastScore = shownScore;
  }

  const sig = (hud) => `${hud.mode}|${(hud.fighters || []).map((f) => `${f.slot}:${f.id}:${f.control}:${f.team ?? ''}`).join(',')}`;

  function update(hud) {
    if (!hud || !hud.fighters) return;
    const s = sig(hud);
    if (s !== signature) {
      signature = s;
      build(hud);
    }
    hud.fighters.forEach((f) => {
      const v = views.find((x) => x.slot === f.slot);
      if (!v) return;
      const hp = clamp(f.maxHp ? f.hp / f.maxHp : 0, 0, 1);
      if (hp !== v.hp) {
        if (v.hp >= 0 && hp < v.hp) {
          v.hold = 0.5;
          if (v.hp - hp > 0.012) pulse(v.node, 'is-hit');
        }
        v.hp = hp;
        v.fill.style.transform = `scaleX(${hp})`;
        if (hp > v.trailAt || v.trailAt === 1 && v.hold <= 0) {
          v.trailAt = hp;
          v.trail.style.transform = `scaleX(${hp})`;
        }
      }
      const en = Math.round(clamp(f.energy || 0, 0, 1) * 200) / 200;
      if (en !== v.en) {
        v.en = en;
        v.energy.style.setProperty('--v', en);
        v.energy.classList.toggle('is-ready', en >= 0.999);
      }
      const rg = Math.round(clamp(f.rage || 0, 0, 1) * 200) / 200;
      if (rg !== v.rg) {
        v.rg = rg;
        v.rage.style.setProperty('--v', rg);
        v.rage.classList.toggle('is-ready', rg >= 0.999);
      }
      const flags = `${f.out ? 'o' : ''}${f.raging ? 'r' : ''}${hp < 0.25 && !f.out ? 'l' : ''}`;
      if (flags !== v.flags) {
        v.flags = flags;
        v.node.classList.toggle('is-out', !!f.out);
        v.node.classList.toggle('is-raging', !!f.raging);
        v.node.classList.toggle('is-low', flags.includes('l'));
      }
      const need = rampage ? 0 : hud.roundsToWin || 0;
      const wins = `${need > 1 ? need : 0}:${f.wins || 0}`;
      if (wins !== v.wins) {
        v.wins = wins;
        v.pips.innerHTML = need > 1 ? Array.from({ length: need }, (_, i) => `<i class="${i < (f.wins || 0) ? 'on' : ''}">${pawIcon()}</i>`).join('') : '';
      }
      const hits = f.combo || 0;
      if (hits !== v.hits) {
        if (hits >= 2) {
          setText(v.comboNum, rampage ? `x${hits}` : String(hits));
          setText(v.comboWord, rampage ? 'COMBO' : 'HITS');
          v.combo.classList.add('is-on');
          pulse(v.combo, 'is-bump');
          v.linger = 0;
        } else if (v.hits >= 2) {
          v.linger = 0.7;
        }
        v.hits = hits;
      }
    });

    if (rampage) {
      const time = top.firstElementChild.firstElementChild;
      const t = hud.timer;
      const secs = t === null || t === undefined ? null : Math.max(0, Math.ceil(t));
      setText(time, secs === null ? '' : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`);
      top.classList.toggle('is-urgent', secs !== null && secs <= 15);
      lastScore = hud.score || 0;
      if (lastScore < shownScore) shownScore = lastScore;
      const pct = Math.round(clamp(hud.destruction || 0, 0, 100));
      const destro = top.querySelector('.dp-destro');
      if (destro.dpPct !== pct) {
        destro.dpPct = pct;
        destro.style.setProperty('--v', pct / 100);
        setText(destro.lastElementChild, `DESTRUCTION ${pct}%`);
      }
      setText(top.querySelector('.dp-rp-hi'), `HIGH SCORE ${fmtScore(Math.max(hud.hiScore || 0, hud.score || 0))}`);
    } else {
      const timer = top.firstElementChild;
      const t = hud.timer;
      const secs = t === null || t === undefined ? null : Math.max(0, Math.ceil(t));
      setText(timer.firstElementChild, secs === null ? '\u221e' : String(secs));
      timer.classList.toggle('is-urgent', secs !== null && secs <= 10);
      let round = '';
      if (hud.mode === 'story' && hud.stage) round = hud.stage >= (hud.stageTotal || 5) ? 'FINALE' : `STAGE ${hud.stage}`;
      else if (hud.mode === 'ffa') round = 'FREE-FOR-ALL';
      else if (hud.round) round = `ROUND ${hud.round}`;
      setText(top.children[1], round);
      const pct = Math.round(clamp(hud.destruction || 0, 0, 100));
      setText(top.children[2], `${hud.cityName ? `${String(hud.cityName).toUpperCase()}  \u2022  ` : ''}${pct}% WRECKED`);
    }
  }

  function tick(dt) {
    if (!signature) return;
    for (const v of views) {
      if (v.trailAt > v.hp && v.hp >= 0) {
        if (v.hold > 0) v.hold -= dt;
        else {
          v.trailAt = Math.max(v.hp, v.trailAt - dt * 0.6);
          v.trail.style.transform = `scaleX(${v.trailAt})`;
        }
      }
      if (v.linger > 0) {
        v.linger -= dt;
        if (v.linger <= 0) v.combo.classList.remove('is-on');
      }
    }
    if (rampage && top && shownScore !== lastScore) {
      shownScore = Math.min(lastScore, shownScore + Math.max(1, (lastScore - shownScore) * Math.min(1, dt * 9)));
      const node = top.children[1].lastElementChild;
      setText(node, fmtScore(shownScore));
    }
    if (dt > 0) hintClock += dt;
    if (hintEl && hintClock >= HINT_TIME) {
      hintEl.classList.add('is-gone');
      hintEl = null;
    }
  }

  return {
    el,
    update,
    tick,
    /** A new match is starting: rebuild on the next update. */
    reset() {
      signature = '';
      views = [];
      top = null;
      hintEl = null;
      hintClock = 0;
      el.innerHTML = '';
    },
    hit(slot) {
      const v = views.find((x) => x.slot === slot);
      if (v) pulse(v.node, 'is-hit');
      return v ? (v.node.classList.contains('dp-f-right') ? 'right' : 'left') : slot === 1 ? 'right' : 'left';
    },
  };
}

/** Announcer banners, small popups and the damage vignette. */
export function createBanners() {
  const el = h('div', 'dp-banners');
  const popups = h('div', 'dp-popups');
  const flash = h('div', 'dp-flash');
  el.append(flash, popups);
  let banner = null;
  let bannerTimer = 0;

  function dropBanner() {
    clearTimeout(bannerTimer);
    banner?.remove();
    banner = null;
  }

  function guessStyle(text) {
    const t = text.toUpperCase();
    if (/K\.?\s?O\b|DOWN|DEFEAT|LOSE/.test(t)) return 'ko';
    if (/FIGHT|GO!|RAMPAGE|SMASH/.test(t)) return 'fight';
    if (/ROUND|STAGE|FINAL|READY/.test(t)) return 'round';
    if (/WIN|VICTORY|PERFECT|RECORD/.test(t)) return 'win';
    return 'default';
  }

  return {
    el,
    announce(text, { sub = '', duration = 1.4, style } = {}) {
      dropBanner();
      const str = String(text ?? '');
      const node = h('div', `dp-ann dp-ann-${style || guessStyle(str)}`);
      node.style.setProperty('--dur', `${duration}s`);
      // Intro cards and ultimate call-outs take the colour of the monster they are about.
      const about = style === 'name' ? str : style === 'ultimate' ? sub : '';
      const monster = about && ROSTER.find((def) => def.name === about);
      if (monster) node.style.setProperty('--ac', monster.color);
      const size = str.length > 18 ? 'is-huge-text' : str.length > 11 ? 'is-long' : '';
      node.innerHTML = `<div class="dp-ann-slash"></div><div class="dp-ann-text ${size}" data-text="${esc(str)}">${esc(str)}</div>${sub ? `<div class="dp-ann-sub"><span>${esc(sub)}</span></div>` : ''}`;
      el.appendChild(node);
      banner = node;
      bannerTimer = setTimeout(() => {
        if (banner === node) dropBanner();
      }, duration * 1000 + 60);
    },
    popup(text) {
      const node = h('div', 'dp-popup', `<span>${esc(text)}</span>`);
      popups.appendChild(node);
      while (popups.children.length > 3) popups.firstElementChild.remove();
      setTimeout(() => node.remove(), 1700);
    },
    flash(where) {
      flash.className = `dp-flash dp-flash-${where}`;
      pulse(flash, 'is-on');
    },
    clear() {
      dropBanner();
      popups.innerHTML = '';
      flash.className = 'dp-flash';
    },
  };
}
