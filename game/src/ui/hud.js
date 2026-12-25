// In-match HUD: health with damage trail, meters, round pips, timer, combos, rampage score.
// update() is called every frame, so it only touches the DOM when something actually changed.
import { h, setText, pulse, clamp, esc } from './dom.js';
import { dollars } from '../core/money.js';
import { pawIcon, burstPath } from './art.js';
import { rosterById } from '../monsters/roster.js';

const KEYS_P1 = [['J', 'CLAW'], ['K', 'SMASH'], ['L', 'GRAB'], ['SPACE', 'JUMP'], ['SHIFT', 'DASH'], ['H', 'BLOCK'], ['U', 'SPECIAL'], ['I', 'ULTIMATE']];
const KEYS_P2 = [['N', 'CLAW'], ['M', 'SMASH'], [',', 'GRAB'], ['.', 'JUMP'], ['R-SHIFT', 'DASH'], ["'", 'BLOCK'], [';', 'SPECIAL'], ['/', 'ULTIMATE']];
const HINT_TIME = 11;

// The combo counter gets louder as the chain grows. [hits needed, tier, shout]
const TIERS = [[20, 5, 'LEGENDARY!'], [13, 4, 'MONSTROUS!'], [8, 3, 'SAVAGE!'], [5, 2, 'CLAWSOME!'], [0, 1, '']];
const comboStar = `<svg viewBox="0 0 200 200" class="dp-combo-star"><path d="${burstPath(100, 100, 98, 62, 13)}" fill="currentColor"/></svg>`;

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
  let scoreKick = 0;
  let gain = 0; // damage that has not floated up yet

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
      <div class="dp-f-aura"></div>
      <div class="dp-f-port"></div>
      <div class="dp-f-body">
        <div class="dp-f-head"><span class="dp-f-name">${esc(f.name || def.name)}</span><span class="dp-chip dp-chip-${control}">${control.toUpperCase()}</span><span class="dp-pips"></span></div>
        <div class="dp-hp"><i class="dp-hp-trail"></i><i class="dp-hp-fill"></i><i class="dp-hp-low"></i><i class="dp-hp-ticks"></i><b class="dp-hp-shine"></b></div>
        <div class="dp-meters">
          <div class="dp-meter dp-energy"><i></i><b></b><span>SPECIAL</span></div>
          <div class="dp-meter dp-rage"><i></i><b></b><span>RAGE</span></div>
        </div>
      </div>
      <div class="dp-f-ko">K.O.</div>
      <div class="dp-combo" data-tier="1">${comboStar}<b></b><span>HITS</span><em></em></div>`;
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
      comboRank: node.querySelector('.dp-combo em'),
      tier: 1,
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
        <div class="dp-rp-score"><small>DAMAGE</small><b>$0</b><em></em></div>
        <div class="dp-destro"><i></i><span></span></div>
        <div class="dp-rp-hi"></div>`);
    } else {
      top = h('div', 'dp-clock', `<div class="dp-timer"><b></b></div><div class="dp-round"></div><div class="dp-wrecked"></div><div class="dp-bill"></div>`);
    }
    el.appendChild(top);

    const humans = (hud.fighters || []).filter((f) => f.control === 'p1' || f.control === 'p2');
    hintEl = null;
    el.classList.remove('has-hint', 'has-hint2');
    if (!ctx.isTouch() && hintClock < HINT_TIME) {
      const line = (who, keys, move) => `<div><span class="dp-chip dp-chip-${who}">${who.toUpperCase()}</span><kbd>${move}</kbd><em>MOVE</em>${keys.map(([k, a]) => `<kbd>${k}</kbd><em>${a}</em>`).join('')}</div>`;
      hintEl = h('div', 'dp-keyhint', line('p1', KEYS_P1, 'WASD') + (humans.length > 1 ? line('p2', KEYS_P2, 'ARROWS') : ''));
      el.appendChild(hintEl);
      el.classList.add(humans.length > 1 ? 'has-hint2' : 'has-hint'); // the reporter's window makes room
    }
    gain = 0;
    shownScore = (rampage ? hud.score : hud.bill) || 0;
    lastScore = shownScore;
    setText(rampage ? top.children[1].children[1] : top.children[3], rampage || shownScore ? dollars(shownScore) : '');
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
        } else if (v.hp < 0 || hp - v.hp > 0.03) {
          pulse(v.node, 'is-heal'); // round start or a bone: a shine runs along the bar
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
        v.node.classList.toggle('is-ultimate', rg >= 0.999);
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
        const more = v.wins && (f.wins || 0) > Number(v.wins.split(':')[1]);
        v.wins = wins;
        v.pips.classList.toggle('is-new', !!more);
        v.pips.innerHTML = need > 1 ? Array.from({ length: need }, (_, i) => `<i class="${i < (f.wins || 0) ? 'on' : ''}">${pawIcon()}</i>`).join('') : '';
      }
      const hits = f.combo || 0;
      if (hits !== v.hits) {
        if (hits >= 2) {
          setText(v.comboNum, rampage ? `x${hits}` : String(hits));
          setText(v.comboWord, rampage ? 'COMBO' : 'HITS');
          const [, tier, shout] = TIERS.find(([min]) => hits >= min);
          if (tier !== v.tier) {
            const up = tier > v.tier;
            v.tier = tier;
            v.combo.dataset.tier = tier;
            setText(v.comboRank, shout);
            if (up) pulse(v.combo, 'is-up');
          }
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
      const next = hud.score || 0;
      if (next > lastScore) gain += next - lastScore;
      lastScore = next;
      if (lastScore < shownScore) shownScore = lastScore;
      const pct = Math.round(clamp(hud.destruction || 0, 0, 100));
      const destro = top.querySelector('.dp-destro');
      if (destro.dpPct !== pct) {
        destro.dpPct = pct;
        destro.style.setProperty('--v', pct / 100);
        setText(destro.lastElementChild, `DESTRUCTION ${pct}%`);
      }
      setText(top.querySelector('.dp-rp-hi'), `RECORD ${dollars(Math.max(hud.hiScore || 0, hud.score || 0))}`);
    } else {
      lastScore = hud.bill || 0;
      if (lastScore < shownScore) shownScore = lastScore;
      const timer = top.firstElementChild;
      const t = hud.timer;
      const secs = t === null || t === undefined ? null : Math.max(0, Math.ceil(t));
      if (secs !== null && secs <= 10 && secs !== timer.dpSecs) pulse(timer, 'is-tick');
      timer.dpSecs = secs;
      setText(timer.firstElementChild, secs === null ? '\u221e' : String(secs));
      timer.classList.toggle('is-urgent', secs !== null && secs <= 10);
      let round = '';
      if (hud.mode === 'story' && hud.stage) round = hud.stage >= (hud.stageTotal || 5) ? 'FINALE' : `STAGE ${hud.stage}`;
      else if (hud.mode === 'ffa') round = 'FREE-FOR-ALL';
      else if (hud.round) round = `ROUND ${hud.round}`;
      if (round !== top.dpRound) {
        top.dpRound = round;
        setText(top.children[1], round);
        pulse(top.children[1], 'is-new');
      }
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
    if (top && shownScore !== lastScore) {
      // A big jump gives the bill a kick, at most about four times a second.
      const bill = top.children[rampage ? 1 : 3];
      if (lastScore - shownScore > 400 && scoreKick <= 0) {
        scoreKick = 0.26;
        pulse(bill, 'is-kick');
        // ... and what it cost floats up beside it
        if (gain > 0) {
          const tag = bill.lastElementChild;
          setText(tag, `+${dollars(gain)}`);
          pulse(tag, 'is-up');
          gain = 0;
        }
      }
      shownScore = Math.min(lastScore, shownScore + Math.max(1, (lastScore - shownScore) * Math.min(1, dt * 9)));
      setText(rampage ? bill.children[1] : bill, dollars(shownScore));
    }
    if (scoreKick > 0) scoreKick -= dt;
    if (dt > 0) hintClock += dt;
    if (hintEl && hintClock >= HINT_TIME) {
      hintEl.classList.add('is-gone');
      el.classList.remove('has-hint', 'has-hint2');
      hintEl = null;
    }
  }

  return {
    el,
    update,
    tick,
    /** Rattle the whole HUD (knock-outs, ultimates). */
    quake() {
      pulse(el, 'is-quake');
    },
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
