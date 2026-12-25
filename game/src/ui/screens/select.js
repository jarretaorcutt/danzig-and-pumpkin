// Monster select: fighting-game card strip, player panels, CPU / P2 slots.
import { h, clickable, button, esc, pulse } from '../dom.js';
import { burstPath, pawIcon, padlock } from '../art.js';
import { ROSTER, PETS, SIDEKICK, rosterById } from '../../monsters/roster.js';
import { costumesOf, costumeOf, isUnlocked, goalText, goalProgress, cpuCostume } from '../../monsters/wardrobe.js';
import { hintBar, statBars, moveList } from './common.js';

const ORDER = [...ROSTER.map((m) => m.id), 'random'];
const SHORT = { tessie: 'TESSIE', yeti: 'YETI', sucktron: 'SUCK-O-TRON' };
const MODE_NAME = { story: 'STORY', versus: 'VERSUS', ffa: 'FREE-FOR-ALL', rampage: 'RAMPAGE' };

const randomArt = `<svg viewBox="0 0 200 200" class="dp-random-art">
  <path d="${burstPath(100, 100, 96, 66, 12)}" fill="#ffd60a" stroke="#12061f" stroke-width="7" stroke-linejoin="round"/>
  <text x="100" y="142" text-anchor="middle" font-family="Impact, 'Arial Narrow', sans-serif" font-size="122" fill="#12061f">?</text></svg>`;

export function selectScreen(ctx) {
  const el = h('div', 'dp-screen dp-select');
  let mode = 'versus';
  let slots = [];
  let pickers = [];
  let cards = new Map();
  let panelEls = [];
  let optButtons = new Map();
  let promptEl;
  let readyEl;
  let vsEl;
  let lastPreview = '';
  let lastReal = [];
  let mouseSlot = null;

  const p2Slot = () => slots.find((s) => s.control === 'p2') || null;
  const allowed = (id) => mode !== 'story' || PETS.includes(id);
  const options = () => (mode === 'story' ? ['next'] : mode === 'ffa' ? ['p2', 'count', 'next'] : ['p2', 'next']);
  const slot = (control, monster) => ({ control, monster, locked: false, costume: null, worn: null, dressed: '' });

  function label(s) {
    if (s.control !== 'cpu') return s.control.toUpperCase();
    const cpus = slots.filter((x) => x.control === 'cpu');
    return cpus.length > 1 ? `CPU ${cpus.indexOf(s) + 1}` : 'CPU';
  }

  function target(who) {
    if (who === 1) return slots.find((s) => s.control === 'p2' && !s.locked) || null;
    return slots.find((s) => s.control !== 'p2' && !s.locked) || null;
  }

  function fresh() {
    const last = ctx.prefs.picks;
    const pick = (i, fallback) => (last[i] && allowed(last[i]) ? last[i] : fallback);
    const second = ctx.prefs.p2 ? 'p2' : 'cpu';
    if (mode === 'story') return [slot('p1', pick(0, 'danzig'))];
    if (mode === 'versus') return [slot('p1', pick(0, 'danzig')), slot(second, pick(1, 'pumpkin'))];
    if (mode === 'rampage') {
      const list = [slot('p1', pick(0, 'danzig'))];
      if (ctx.prefs.p2) list.push(slot('p2', pick(1, list[0].monster === 'pumpkin' ? 'danzig' : 'pumpkin')));
      return list;
    }
    return [
      slot('p1', pick(0, 'danzig')), slot(second, pick(1, 'pumpkin')),
      slot('cpu', pick(2, 'tessie')), slot('cpu', pick(3, 'clawdius')),
    ].slice(0, ctx.prefs.ffaCount);
  }

  // ------------------------------------------------------------ costumes
  // slot.costume is what the podium shows (null = the normal look); slot.worn is the last one that may really be worn.

  const progress = () => ctx.settings.get('progress');
  const open = (s) => isUnlocked(s.monster, s.costume, progress());

  /** People find their monster the way they last dressed it; computer players sometimes dress up. */
  function dress(s) {
    const key = `${s.control === 'cpu'}|${s.monster}`;
    if (s.dressed === key) return;
    s.dressed = key;
    s.costume = null;
    if (s.monster !== 'random') {
      if (s.control === 'cpu') s.costume = (s.rolls ||= {})[s.monster] ??= cpuCostume(s.monster, progress()) || '';
      else s.costume = ctx.settings.get('wear')?.[s.monster];
      if (!s.costume || !open(s)) s.costume = null;
    }
    s.worn = s.costume;
  }

  /** The pick counts: back to an outfit that is won already, and remember what a person chose. */
  function settle(s) {
    dress(s);
    s.costume = s.worn;
    if (s.control === 'cpu' || s.monster === 'random') return;
    const wear = ctx.settings.get('wear') || {};
    if ((wear[s.monster] || null) === s.costume) return;
    const saved = { ...wear };
    if (s.costume) saved[s.monster] = s.costume;
    else delete saved[s.monster];
    ctx.settings.set('wear', saved);
  }

  function changeCostume(s, d) {
    if (!s || s.monster === 'random') return;
    dress(s);
    const looks = [null, ...costumesOf(s.monster).map((c) => c.id)];
    s.costume = looks[(looks.indexOf(s.costume) + d + looks.length) % looks.length];
    if (open(s)) {
      s.worn = s.costume;
      if (s.locked) settle(s);
    }
    // seen now, so no longer marked as new
    const p = progress(), key = `${s.monster}:${s.costume}`;
    if (p?.fresh?.includes(key)) {
      p.fresh = p.fresh.filter((k) => k !== key);
      ctx.settings.set('progress', p);
    }
    ctx.sfx('ui_move');
  }

  /** Whose clothes `up` changes: the monster being chosen, or when all are chosen the player's own. */
  function dressing(who) {
    return target(who) || slots.find((s) => s.control === (who === 1 ? 'p2' : 'p1'));
  }

  const isNew = (monster) => !!progress()?.fresh?.some((k) => k.startsWith(`${monster}:`));

  /** Keep not-yet-locked CPU picks from copying a monster somebody already has. */
  function spreadCpu() {
    const used = new Set(slots.filter((s) => s.locked || s.control !== 'cpu').map((s) => s.monster));
    for (const s of slots) {
      if (s.control !== 'cpu' || s.locked) continue;
      if (used.has(s.monster)) s.monster = ROSTER.map((m) => m.id).find((id) => !used.has(id)) || s.monster;
      used.add(s.monster);
    }
  }

  function resolveRandom(s) {
    if (s.monster !== 'random') return;
    const taken = new Set(slots.filter((x) => x !== s).map((x) => x.monster));
    let pool = ROSTER.map((m) => m.id).filter((id) => allowed(id) && !taken.has(id));
    if (!pool.length) pool = ROSTER.map((m) => m.id).filter(allowed);
    s.monster = pool[Math.floor(Math.random() * pool.length)];
  }

  function lock(s, who) {
    resolveRandom(s);
    settle(s);
    s.locked = true;
    ctx.sfx('ui_select');
    ctx.say(rosterById(s.monster).name);
    spreadCpu();
    mouseSlot = null;
    const i = slots.indexOf(s);
    if (cards.get(s.monster)) pulse(cards.get(s.monster), 'is-slam');
    for (const p of panelEls) if (p.dpSlot === i) p.dpPulse = true;
    if (!target(who)) {
      pickers[who].focus = 'options';
      pickers[who].opt = options().indexOf('next');
    } else {
      pickers[who].focus = 'cards';
    }
  }

  function toggleP2() {
    const on = !p2Slot();
    if (mode === 'rampage') {
      if (on) slots.push(slot('p2', slots[0].monster === 'pumpkin' ? 'danzig' : 'pumpkin'));
      else slots.pop();
    } else {
      slots[1].control = on ? 'p2' : 'cpu';
      slots[1].locked = false;
    }
    ctx.prefs.p2 = on;
    pickers[1] = { focus: 'cards', opt: 0 };
    mouseSlot = null;
    ctx.sfx(on ? 'ui_select' : 'ui_back');
  }

  function toggleCount() {
    if (slots.length === 4) slots.pop();
    else {
      const used = new Set(slots.map((s) => s.monster));
      slots.push(slot('cpu', ['clawdius', 'yeti', 'sucktron', 'tessie'].find((id) => !used.has(id)) || 'yeti'));
    }
    ctx.prefs.ffaCount = slots.length;
    ctx.sfx('ui_move');
  }

  function next(who) {
    for (const s of slots) {
      if (!s.locked && (s.control !== 'p2' || who === 1)) {
        resolveRandom(s);
        s.locked = true;
      }
      if (s.locked) settle(s);
    }
    if (slots.some((s) => !s.locked)) {
      ctx.sfx('ui_back');
      if (promptEl) pulse(promptEl, 'is-nudge');
      return false;
    }
    ctx.sfx('ui_select');
    ctx.prefs.picks = slots.map((s) => s.monster);
    ctx.show('city', { mode, players: slots.map((s) => ({ monster: s.monster, control: s.control, ...(s.costume ? { costume: s.costume } : {}) })) });
    return true;
  }

  /** Returns true when it left the screen. */
  function activate(id, who) {
    if (id === 'p2') toggleP2();
    else if (id === 'count') toggleCount();
    else return next(who);
    return false;
  }

  function step(s, d) {
    let i = ORDER.indexOf(s.monster);
    do {
      i = (i + d + ORDER.length) % ORDER.length;
    } while (mode === 'story' && !PETS.includes(ORDER[i]));
    s.monster = ORDER[i];
    ctx.sfx('ui_move');
  }

  /** Returns true when it left the screen. */
  function back(who) {
    const pk = pickers[who];
    if (pk.focus === 'options' && target(who)) {
      pk.focus = 'cards';
      ctx.sfx('ui_back');
      return false;
    }
    const owned = slots.filter((s) => (who === 1) === (s.control === 'p2'));
    const lastLocked = owned.reverse().find((s) => s.locked);
    if (lastLocked) {
      lastLocked.locked = false;
      pk.focus = 'cards';
      ctx.sfx('ui_back');
      return false;
    }
    if (who === 1) {
      toggleP2();
      return false;
    }
    ctx.sfx('ui_back');
    ctx.show('menu');
    return true;
  }

  function nav(action, rawSlot) {
    const joined = !!p2Slot();
    if (rawSlot === 1 && !joined && action === 'start' && mode !== 'story') {
      toggleP2();
      refresh();
      return;
    }
    const who = rawSlot === 1 && joined ? 1 : 0;
    const pk = pickers[who];
    const opts = options();
    const t = target(who);
    if (pk.focus === 'cards' && !t) {
      pk.focus = 'options';
      pk.opt = opts.indexOf('next');
    }
    if (action === 'left' || action === 'right') {
      const d = action === 'left' ? -1 : 1;
      if (pk.focus === 'cards') step(t, d);
      else {
        pk.opt = (pk.opt + d + opts.length) % opts.length;
        ctx.sfx('ui_move');
      }
    } else if (action === 'down' && pk.focus === 'cards') {
      pk.focus = 'options';
      pk.opt = opts.indexOf('next');
      ctx.sfx('ui_move');
    } else if (action === 'up' && pk.focus === 'options' && t) {
      pk.focus = 'cards';
      ctx.sfx('ui_move');
    } else if (action === 'up') {
      changeCostume(dressing(who), 1);
    } else if (action === 'confirm' || action === 'start') {
      if (pk.focus === 'cards') lock(t, who);
      else if (activate(opts[pk.opt] || 'next', who)) return;
    } else if (action === 'back') {
      if (back(who)) return;
    }
    refresh();
  }

  // ------------------------------------------------------------ rendering

  function chip(s) {
    return `<span class="dp-chip dp-chip-${s.control}">${label(s)}</span>`;
  }

  function detailHTML(s) {
    const state = s.locked ? '<span class="dp-state is-locked">LOCKED IN &#10003;</span>' : '<span class="dp-state">CHOOSING&hellip;</span>';
    if (s.monster === 'random') {
      return `<div class="dp-panel-top">${chip(s)}${state}</div>
        <div class="dp-panel-id"><div class="dp-panel-face">${randomArt}</div><div><h2>RANDOM</h2><h3>Surprise me</h3></div></div>
        <p class="dp-blurb">Let fate pick a monster. Fate has terrible manners.</p>`;
    }
    const d = rosterById(s.monster);
    return `<div class="dp-panel-top">${chip(s)}${state}</div>
      <div class="dp-panel-id"><div class="dp-panel-face" data-face="${d.id}"></div>
        <div><h2 class="${d.name.length > 10 ? 'is-long' : ''}">${esc(d.name)}</h2><h3>${esc(d.title)}</h3></div></div>
      <div class="dp-wear">
        <button type="button" tabindex="-1" class="dp-wear-btn" data-d="-1" aria-label="Previous costume">&#9664;</button>
        <div class="dp-wear-mid"><strong></strong><span class="dp-wear-pips">${[null, ...costumesOf(d.id)].map(() => '<i></i>').join('')}</span></div>
        <button type="button" tabindex="-1" class="dp-wear-btn" data-d="1" aria-label="Next costume">&#9654;</button></div>
      <p class="dp-blurb"></p>
      ${statBars(d)}
      ${moveList(d)}`;
  }

  function lineupHTML() {
    return `<div class="dp-panel-top"><span class="dp-chip dp-chip-info">THE BRAWL</span><span class="dp-state">${slots.length} MONSTERS</span></div>
      <div class="dp-lineup">${slots
        .map((s, i) => {
          const d = s.monster === 'random' ? null : rosterById(s.monster);
          return `<button type="button" tabindex="-1" class="dp-line ${s.locked ? 'is-locked' : ''}" data-slot="${i}" style="--c:${d ? d.color : '#ffd60a'}">
            <span class="dp-line-face" data-face="${s.monster}">${d ? '' : '?'}</span>
            <span class="dp-line-name">${d ? esc(d.name) : 'RANDOM'}<small>${d ? esc(d.special.name) : 'Surprise'}</small></span>${chip(s)}</button>`;
        })
        .join('')}</div>`;
  }

  function infoHTML() {
    if (mode === 'story') {
      const hero = slots[0].monster === 'random' ? 'ANY PET' : rosterById(slots[0].monster).name;
      const pal = SIDEKICK[slots[0].monster] ? rosterById(SIDEKICK[slots[0].monster]).name : 'A FRIEND';
      return `<div class="dp-panel-top"><span class="dp-chip dp-chip-info">STORY</span><span class="dp-state">5 STAGES</span></div>
        <div class="dp-info-big">NOBODY<br>NAPS</div>
        <p class="dp-blurb">A casino-sized vacuum is loose and three more troublemakers came with it.</p>
        <ul class="dp-info-list"><li>${pawIcon()}Play as <b>${hero}</b></li><li>${pawIcon()}<b>${pal}</b> joins the finale</li><li>${pawIcon()}Only the pets are heroes here</li></ul>`;
    }
    return `<div class="dp-panel-top"><span class="dp-chip dp-chip-info">RAMPAGE</span><span class="dp-state">120 SECONDS</span></div>
      <div class="dp-info-big">WRECK<br>IT ALL</div>
      <p class="dp-blurb">Knock down everything. Tanks and helicopters show up to complain.</p>
      <ul class="dp-info-list"><li>${pawIcon()}Chain hits for a score multiplier</li><li>${pawIcon()}Climb towers and punch chunks out</li><li>${pawIcon()}Player 2 can join for co-op</li></ul>`;
  }

  function fillFaces(root) {
    for (const box of root.querySelectorAll('[data-face]')) {
      const id = box.dataset.face;
      if (id !== 'random') box.appendChild(ctx.portraits.image(id, 'bust'));
    }
  }

  /** The costume row and the line under it: about the monster, about the costume, or how to win it. */
  function wearPanel(panel, s) {
    const d = rosterById(s.monster), c = costumeOf(s.monster, s.costume), won = open(s);
    const row = panel.querySelector('.dp-wear'), line = panel.querySelector('.dp-blurb');
    row.classList.toggle('is-shut', !won);
    row.classList.toggle('is-new', isNew(s.monster));
    row.querySelector('strong').textContent = c ? c.name : 'Classic look';
    const looks = [null, ...costumesOf(s.monster).map((x) => x.id)];
    row.querySelectorAll('.dp-wear-pips i').forEach((pip, i) => {
      pip.className = `${looks[i] === s.costume ? 'is-on' : ''} ${isUnlocked(s.monster, looks[i], progress()) ? '' : 'is-shut'}`;
    });
    line.classList.toggle('is-goal', !won);
    if (won) line.textContent = c ? c.note : d.blurb;
    else {
      const count = goalProgress(c.goal, progress());
      line.innerHTML = `${padlock()}<span><b>TO UNLOCK${count ? ` <em>${count}</em>` : ''}</b>${esc(goalText(c.goal))}</span>`;
    }
  }

  function setPanel(panel, key, html, color, slotIndex, wearKey = '') {
    panel.dpSlot = slotIndex;
    panel.style.setProperty('--c', color);
    if (panel.dpKey !== key) {
      panel.dpKey = key;
      panel.innerHTML = html();
      panel.dpWear = null;
      fillFaces(panel);
      for (const b of panel.querySelectorAll('.dp-wear-btn')) {
        clickable(b, (e) => {
          e.stopPropagation(); // the panel itself is a button that opens the pick again
          if (!ctx.ready()) return;
          changeCostume(slots[panel.dpSlot], Number(b.dataset.d));
          refresh();
        });
      }
      for (const line of panel.querySelectorAll('.dp-line')) {
        clickable(line, (e) => {
          e.stopPropagation();
          if (ctx.ready()) editSlot(Number(line.dataset.slot));
        });
      }
    }
    if (panel.dpWear !== wearKey) {
      panel.dpWear = wearKey;
      if (slotIndex >= 0 && slots[slotIndex].monster !== 'random') wearPanel(panel, slots[slotIndex]);
    }
    if (panel.dpPulse) {
      panel.dpPulse = false;
      pulse(panel, 'is-slam');
    }
  }

  function editSlot(i) {
    const s = slots[i];
    if (!s) return;
    s.locked = false;
    mouseSlot = i;
    pickers[s.control === 'p2' ? 1 : 0].focus = 'cards';
    ctx.sfx('ui_move');
    refresh();
  }

  function detailPanel(panel, i) {
    const s = slots[i];
    const color = s.monster === 'random' ? '#ffd60a' : rosterById(s.monster).color;
    setPanel(panel, `d|${i}|${s.monster}|${s.locked}|${label(s)}`, () => detailHTML(s), color, i, `${s.monster}|${s.costume}|${isNew(s.monster)}`);
  }

  function refresh() {
    slots.forEach(dress);
    const p2 = p2Slot();
    const t0 = target(0);
    const t1 = target(1);
    el.dataset.mode = mode;

    // Panels: left = P1 (or whoever P1 is choosing for), right = P2 / opponent / lineup / info.
    const [left, right] = panelEls;
    if (mode === 'ffa') {
      detailPanel(left, Math.max(0, slots.indexOf(t0 || slots[0])));
      if (p2) detailPanel(right, slots.indexOf(p2));
      else setPanel(right, `l|${slots.map((s) => s.monster + s.locked).join()}`, lineupHTML, '#ff7a1a', -1);
    } else {
      detailPanel(left, 0);
      if (slots.length > 1) detailPanel(right, 1);
      else setPanel(right, `i|${mode}|${slots[0].monster}`, infoHTML, mode === 'story' ? '#a86bff' : '#ffd60a', -1);
    }

    for (const [id, card] of cards) {
      const usable = allowed(id);
      card.classList.toggle('is-banned', !usable);
      card.classList.toggle('has-new', usable && isNew(id));
      const marks = [];
      let cursor = '';
      for (const s of slots) {
        if (s.monster !== id) continue;
        if (s.locked) marks.push(`<i class="dp-tag dp-tag-${s.control} is-locked">${label(s)} &#10003;</i>`);
        else if (s === t0 || s === t1) marks.push(`<i class="dp-tag dp-tag-${s.control}">${label(s)}</i>`);
      }
      if (t0 && t0.monster === id && pickers[0].focus === 'cards') cursor += ` cur-${t0.control}`;
      if (t1 && t1.monster === id && pickers[1].focus === 'cards') cursor += ' cur-p2';
      const tags = card.querySelector('.dp-card-tags');
      const html = marks.join('');
      if (tags.dpHtml !== html) {
        tags.dpHtml = html;
        tags.innerHTML = html;
      }
      card.classList.toggle('cur-p1', cursor.includes('cur-p1'));
      card.classList.toggle('cur-p2', cursor.includes('cur-p2'));
      card.classList.toggle('cur-cpu', cursor.includes('cur-cpu'));
      card.classList.toggle('is-picked', slots.some((s) => s.locked && s.monster === id));
    }
    spreadCards();
    vsEl.classList.toggle('is-on', mode === 'versus' && slots.length === 2);

    // Prompt
    const lines = [];
    const human = ctx.isTouch() ? 'TAP YOUR MONSTER' : 'CHOOSE YOUR MONSTER';
    if (t0) {
      if (t0.control === 'p1') lines.push(p2 ? '<b class="p1">P1</b> PICK!' : `<b class="p1">${human}</b>`);
      else lines.push(mode === 'versus' ? 'NOW PICK YOUR <b class="cpu">OPPONENT</b>' : `PICK A MONSTER FOR <b class="cpu">${label(t0)}</b>`);
    }
    if (t1) lines.push('<b class="p2">P2</b> PICK!');
    const allSet = slots.every((s) => s.locked);
    const promptHtml = lines.length ? lines.join('<span class="sep"></span>') : allSet ? '<b class="ok">READY!</b> HIT NEXT' : '<b class="ok">LOCKED</b> WAITING FOR PLAYER 2';
    if (promptEl.dpHtml !== promptHtml) {
      promptEl.dpHtml = promptHtml;
      promptEl.innerHTML = promptHtml;
    }
    readyEl.classList.toggle('is-on', allSet);
    if (allSet) vsEl.classList.remove('is-on');

    for (const [id, b] of optButtons) {
      let text = 'NEXT &#9654;';
      if (id === 'p2') {
        if (mode === 'rampage') text = p2 ? 'PLAYER 2: <em>IN</em>' : 'PLAYER 2: <em>JOIN</em>';
        else text = `PLAYER 2: <em>${p2 ? 'HUMAN' : 'CPU'}</em>`;
      } else if (id === 'count') text = `MONSTERS: <em>${slots.length}</em>`;
      const span = b.firstChild;
      if (span.dpHtml !== text) {
        span.dpHtml = text;
        span.innerHTML = text;
      }
      const i = options().indexOf(id);
      b.classList.toggle('is-focus', pickers[0].focus === 'options' && pickers[0].opt === i);
      b.classList.toggle('is-focus2', !!p2 && pickers[1].focus === 'options' && pickers[1].opt === i);
      if (id === 'next') b.classList.toggle('is-armed', allSet);
    }
    emitPreview();
  }

  /** The card under a cursor grows, so the others lean away from it (drawn with transforms only). */
  function spreadCards() {
    const list = [...cards.values()];
    const hot = list.map((c, i) => (c.classList.contains('cur-p1') || c.classList.contains('cur-p2') || c.classList.contains('cur-cpu') ? i : -1)).filter((i) => i >= 0);
    list.forEach((c, i) => {
      let shift = 0;
      for (const f of hot) shift += Math.sign(i - f) * (Math.abs(i - f) === 1 ? 12 : 9);
      if (c.dpShift !== shift) {
        c.dpShift = shift;
        c.style.setProperty('--sh', `${shift}px`);
      }
    });
  }

  function emitPreview() {
    const ids = slots.map((s, i) => {
      if (s.monster !== 'random') lastReal[i] = s.monster;
      return lastReal[i] || 'danzig';
    });
    const costumes = slots.map((s) => (s.monster !== 'random' && s.costume ? { id: s.costume, locked: !open(s) } : null));
    const key = ids.join() + JSON.stringify(costumes);
    if (key === lastPreview) return;
    lastPreview = key;
    ctx.bus.emit('ui:preview', { slots: ids, costumes, frame: ctx.previewFrame() });
  }

  function cardFor(id) {
    const d = id === 'random' ? null : rosterById(id);
    const card = h('button', 'dp-card');
    card.type = 'button';
    card.tabIndex = -1;
    card.dataset.id = id;
    card.style.setProperty('--c', d ? d.color : '#ffd60a');
    card.style.setProperty('--i', ORDER.indexOf(id));
    // Only the inside moves; the button keeps its place so the mouse and touch targets never shift.
    card.innerHTML = `<span class="dp-card-in"><span class="dp-card-deal"><span class="dp-card-glow"></span><span class="dp-card-bg"><span class="dp-card-rays"></span></span><span class="dp-card-art"></span>
      <span class="dp-card-foil"><i></i></span>
      <span class="dp-card-name"><strong>${d ? SHORT[id] || d.name : 'RANDOM'}</strong><small>${d ? (d.photo ? 'THE REAL ONE' : 'RIVAL') : 'ANYONE'}</small></span>
      <span class="dp-card-hit"></span><span class="dp-card-tags"></span><span class="dp-card-ban">VILLAIN</span></span></span>`;
    const art = card.querySelector('.dp-card-art');
    if (d) art.appendChild(ctx.portraits.image(id, 'bust'));
    else art.innerHTML = randomArt;
    const chooser = () => {
      if (mouseSlot !== null && slots[mouseSlot] && !slots[mouseSlot].locked) return slots[mouseSlot];
      return target(0) || target(1);
    };
    clickable(
      card,
      () => {
        if (!ctx.ready() || !allowed(id)) return;
        let s = chooser();
        if (!s) {
          s = slots[0];
          s.locked = false;
        }
        s.monster = id;
        lock(s, s.control === 'p2' ? 1 : 0);
        refresh();
      },
      () => {
        const s = chooser();
        if (!s || !allowed(id) || s.monster === id || s.control === 'p2') return;
        s.monster = id;
        pickers[0].focus = 'cards';
        ctx.sfx('ui_move');
        refresh();
      },
    );
    return card;
  }

  return {
    el,
    enter(data) {
      const keep = data?.keep && slots.length && mode === data.mode;
      mode = data?.mode || mode;
      if (!keep) {
        slots = fresh();
        spreadCpu();
        pickers = [{ focus: 'cards', opt: 0 }, { focus: 'cards', opt: 0 }];
      } else {
        pickers = [{ focus: 'options', opt: options().indexOf('next') }, { focus: 'options', opt: options().indexOf('next') }];
      }
      mouseSlot = null;
      lastPreview = '';
      lastReal = [];
      el.innerHTML = `
        <div class="dp-select-shade"></div>
        <div class="dp-fxslot" data-mode="embers"></div>
        <div class="dp-sel-vs"><svg viewBox="0 0 200 200"><path d="${burstPath(100, 100, 97, 64, 12)}" fill="#ffd60a" stroke="#0d0714" stroke-width="7" stroke-linejoin="round"/></svg><b>VS</b></div>
        <header class="dp-head"><h1>CHOOSE YOUR <em>MONSTER</em></h1><span class="dp-head-mode">${MODE_NAME[mode]}</span></header>
        <aside class="dp-panel dp-panel-left"></aside>
        <aside class="dp-panel dp-panel-right"></aside>
        <div class="dp-ready">READY!</div>
        <div class="dp-select-bottom">
          <div class="dp-prompt"></div>
          <div class="dp-cards"></div>
          <div class="dp-opts"></div>
        </div>`;
      panelEls = [el.querySelector('.dp-panel-left'), el.querySelector('.dp-panel-right')];
      promptEl = el.querySelector('.dp-prompt');
      readyEl = el.querySelector('.dp-ready');
      vsEl = el.querySelector('.dp-sel-vs');
      for (const panel of panelEls) {
        panel.addEventListener('click', () => {
          const i = panel.dpSlot;
          if (ctx.ready() && i >= 0 && slots[i]?.locked) editSlot(i);
        });
      }
      const row = el.querySelector('.dp-cards');
      cards = new Map(ORDER.filter((id) => !(id === 'random' && mode === 'story')).map((id) => [id, cardFor(id)]));
      row.append(...cards.values());
      const optRow = el.querySelector('.dp-opts');
      optButtons = new Map(
        options().map((id) => {
          const b = button('', id === 'next' ? 'dp-btn-go' : 'dp-btn-alt');
          b.dataset.opt = id;
          clickable(b, () => {
            if (ctx.ready() && !activate(id, 0)) refresh();
          }, () => {
            pickers[0].focus = 'options';
            pickers[0].opt = options().indexOf(id);
            refresh();
          });
          optRow.appendChild(b);
          return [id, b];
        }),
      );
      el.appendChild(hintBar(ctx, [['side', 'MOVE'], ['up', 'OUTFIT'], ['ok', 'LOCK IN'], ['back', 'BACK']], () => {
        if (!back(0)) refresh();
      }));
      refresh();
    },
    leave() {
      lastPreview = '';
      ctx.bus.emit('ui:preview', null);
    },
    nav,
  };
}
