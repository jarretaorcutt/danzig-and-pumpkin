// The news desk of one match. It watches the fight and tells the bus what happened (`news` events), listens to the
// `news` of the levels, the army and everybody else, and decides what the chopper reporter says and when. It also
// keeps the facts and the photograph for the front page on the results screen.
//
// It only ever reads the match. It has its own random numbers and its own clock, so a fight is the same with the
// reporter on or off (test/news-match.mjs --compare).
import { createRng } from '../core/rng.js';
import { DOLLARS_PER_POINT, moneyWords } from '../core/money.js';
import { PETS, rosterById } from '../monsters/roster.js';
import { CALLED, CITY_CALLED, LANDMARKS, MOODS, REPORTER, SCRIPT } from './news-script.js';
import { writeFrontPage } from './frontpage.js';

/** How much each event matters. 8 and up may cut in on a line that is already on the air. */
const WEIGHT = {
  open: 8, ko: 10, signoff: 9, landmark: 8, avalanche: 8, jackpot: 8, comeback: 8, wobble: 8, out: 8, ultimate: 7, boss: 7, storm: 7, down: 7,
  lowHealth: 6, heli: 6, boat: 6, gondola: 6, response: 6, clock: 6, throw: 5, combo: 5, rage: 5, tank: 5, money: 5, balloon: 5, robot: 5, round: 5,
  climb: 4, special: 4, collapse: 3, hits: 2, about: 2, quiet: 1,
};
/** Seconds between the starts of two lines, by the weight of the next one. */
const GAP = [0, 15, 14, 13, 12, 11, 10, 8.5, 7, 5, 0];
const CUT_AFTER = 3; // a line on the air gets at least this long before a big moment cuts in
/** Seconds before the same kind of thing is worth mentioning again. */
const AGAIN = {
  special: 32, combo: 26, throw: 30, tank: 30, heli: 28, collapse: 34, landmark: 16, wobble: 45, rage: 45, climb: 45, ultimate: 14, response: 30,
  money: 25, robot: 40, balloon: 40, boat: 30, gondola: 30, storm: 45, avalanche: 15, jackpot: 15, lowHealth: 20, hits: 30, about: 24, quiet: 18,
};
const PATIENCE = 2.4, BIG_PATIENCE = 5; // seconds an event stays news
const COMBOS = [6, 9, 13, 20, 30];
const BILLS = [5e6, 1e7, 2.5e7, 5e7, 1e8, 2e8, 3.5e8, 5e8, 7.5e8, 1e9, 2e9, 5e9];
const TYPING = { silent: 27, spoken: 16 }; // characters a second
/** Moments worth a photograph: how good the picture is, and how long after the event it is best. */
const PHOTO = {
  ko: [10, 0.45], avalanche: [9, 1], jackpot: [9, 0.8], landmark: [8, 0.7], ultimate: [7, 0.7], boat: [7, 0.4], throw: [6, 0.3], collapse: [5, 0.7], combo: [4, 0.1], special: [3, 0.6],
};
const PHOTO_W = 720, PHOTO_H = 440, PHOTO_EVERY = 9;

const heard = []; // lines from the last few matches: fresh ones go first
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const kindOf = (id) => (PETS.includes(id) ? rosterById(id).pet : 'wild');
const called = (id) => CALLED[id] || rosterById(id).name;

/** A builder's name, or a level's own words, as something you can say. */
function landmarkName(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const id = raw.toLowerCase().replace(/[\s_]+/g, '-');
  if (LANDMARKS[id]) return { id, name: LANDMARKS[id] };
  const known = Object.keys(LANDMARKS).find((k) => LANDMARKS[k].toLowerCase() === raw.toLowerCase());
  if (known) return { id: known, name: LANDMARKS[known] };
  if (!/[a-z]/i.test(raw)) return null;
  const words = /[-_]/.test(raw) || raw === raw.toLowerCase() || raw === raw.toUpperCase()
    ? raw.toLowerCase().split(/[-_\s]+/).map((w) => (w === 'the' ? w : capital(w))).join(' ') : raw;
  return { id, name: /^(the|a|an) |\u2019s |'s /i.test(words) ? words.replace(/^The /, 'the ') : `the ${words}` };
}

export function createNews(m, seed = 1) {
  const rng = createRng((seed ^ 0x3e35) >>> 0);
  const used = new Set();
  const log = [];
  const pending = [];
  const lastOf = {}; // event type -> clock when it was last on the air
  const about = new Set(); // monsters already introduced
  const facts = {
    mode: m.mode, city: m.cityId, night: m.city.night ?? m.night, landmarks: [], ultimates: [], combo: null, throws: 0, tanks: 0, helis: 0, robots: 0, boats: 0,
    balloons: 0, gondolas: 0, avalanches: 0, storms: 0, jackpots: 0, climbs: 0, downs: 0, wobbles: 0, comeback: null, boss: false, quotes: [],
  };
  const seen = new Map(); // fighter -> what it was doing at the last look
  let clock = 0; // seconds since the first bell, pauses excluded
  let live = false;
  let onAir = null; // { weight, at, until, spoken }
  let lastStart = -99, lastEnd = -99;
  let opened = false, warned = false, closed = false;
  let openAt = Infinity, bossAt = Infinity, koAt = Infinity; // clock times of lines that are planned
  let finale = null, pickedEnd = false;
  let bill = 0; // next entry of BILLS
  let lastPhase = '';
  let photo = null, shotRank = 0, shotAt = -99, shotCaption = '';
  const want = { rank: 0, from: 0, until: 0, caption: '' };

  const reporterOn = () => m.game.settings.reporter !== 'off';
  const points = () => m.damagePoints();
  const share = (f) => f.hp / f.maxHp;
  const foeOf = (f) => {
    if (!f) return null;
    let best = null, d = 1e9;
    for (const o of m.fighters) {
      if (o === f || o.team === f.team || o.removed) continue;
      const e = (o.dead ? 500 : 0) + Math.hypot(o.pos.x - f.pos.x, o.pos.z - f.pos.z) - (o.lastAttacker === f ? 60 : 0);
      if (e < d) { d = e; best = o; }
    }
    return best;
  };
  const byId = (id) => m.fighters.find((f) => f.id === id && !f.dead) || m.fighters.find((f) => f.id === id);

  // ---- telling the bus -------------------------------------------------------------------------------
  const emit = (type, f, value, at) => m.bus.emit('news', { type, who: f ? f.id : null, position: at || (f ? f.pos : null), value, fighter: f || null });

  /** Compares every fighter with the last look. State lasts many frames, so looking once a frame misses nothing. */
  function watch() {
    for (const f of m.fighters) {
      let s = seen.get(f);
      if (!s) seen.set(f, (s = { state: f.state, throws: f.stats.throws, combo: 0, step: 0, raging: false, low: false, behind: false, back: false, dead: f.dead }));
      if (f.state !== s.state) {
        if (f.state === 'special') emit('special', f, f.def.special.name);
        else if (f.state === 'ultimate') emit('ultimate', f, f.def.ultimate.name);
        else if (f.state === 'climb' && s.state !== 'climbPunch') emit('climb', f);
      }
      if (f.stats.throws > s.throws) {
        const v = m.fighters.find((o) => o !== f && (o.state === 'launched' || o.state === 'thrown') && o.lastAttacker === f);
        if (v) emit('throw', f, v.id);
        s.throws = f.stats.throws;
      }
      if (f.combo < s.combo) s.step = 0;
      while (s.step < COMBOS.length && f.combo >= COMBOS[s.step]) if (COMBOS[++s.step] === undefined || f.combo < COMBOS[s.step]) emit('combo', f, f.combo);
      s.combo = f.combo;
      if (f.raging && !s.raging) emit('rage', f);
      s.raging = f.raging;
      const hp = share(f);
      if (hp <= 0.25 && hp > 0 && !s.low) { s.low = true; emit('lowHealth', f, Math.round(hp * 100)); }
      if (hp > 0.6) s.low = false;
      const foe = m.mode === 'versus' || m.mode === 'story' ? foeOf(f) : null;
      if (foe && !s.back && hp > 0) {
        const lead = share(foe) - hp;
        if (hp < 0.35 && lead > 0.3) s.behind = true;
        else if (s.behind && lead < -0.02) { s.back = true; emit('comeback', f); }
      }
      if (f.dead && !s.dead) {
        if (m.mode === 'rampage') emit('down', f);
        else emit(m.phase === 'ko' ? 'ko' : 'out', m.phase === 'ko' ? f.lastAttacker && f.lastAttacker !== f ? f.lastAttacker : foeOf(f) : f.lastAttacker || foeOf(f), f.id, f.pos);
      }
      s.dead = f.dead;
      s.state = f.state;
    }
    if (m.counts.tanks > facts.tanks) { facts.tanks = m.counts.tanks; emit('tank', nearestTo(m.fighters), facts.tanks); }
    if (m.counts.helis > facts.helis) { facts.helis = m.counts.helis; emit('heli', nearestTo(m.fighters), facts.helis); }
    let level = bill;
    while (level < BILLS.length && points() * DOLLARS_PER_POINT >= BILLS[level]) level++;
    if (level > bill) { bill = level; emit('money', null, BILLS[level - 1]); }
    if (!warned && m.timer !== null && m.timer <= 27 && m.timer > 12) { warned = true; emit('clock', busiest(), Math.ceil(m.timer)); }
  }
  /** Whoever is raising the most trouble right now. */
  function busiest() {
    let best = null, top = -1;
    for (const f of m.fighters) {
      if (f.dead || f.removed) continue;
      const v = f.combo * 40 + (f.human ? 25 : 0) + f.stats.dealt * 0.02 + f.stats.buildings * 3;
      if (v > top) { top = v; best = f; }
    }
    return best;
  }
  const nearestTo = (list) => list.filter((f) => !f.dead).sort((a, b) => b.stats.buildings - a.stats.buildings)[0] || list[0] || null;

  // ---- hearing about it ------------------------------------------------------------------------------
  function onNews(e) {
    if (!e || !e.type) return;
    const ev = { type: e.type, f: e.fighter || (e.who ? byId(e.who) : null), who: e.who || null, value: e.value, at: clock, weight: WEIGHT[e.type] ?? 4, ref: null, landmark: null };
    switch (e.type) {
      case 'landmark': {
        const l = landmarkName(e.value);
        if (!l) return;
        const known = facts.landmarks.find((x) => x.id === l.id || x.name === l.name);
        // The structure and the level may both report the same wreck.
        if (known && clock - known.at < 20) return;
        if (!known) facts.landmarks.push({ ...l, at: clock });
        ev.landmark = l;
        ev.who ||= m.damager?.id || null;
        ev.f ||= m.damager || null;
        break;
      }
      case 'ultimate': facts.ultimates.push({ who: ev.who, move: e.value }); break;
      case 'combo':
        if (!facts.combo || e.value > facts.combo.n) facts.combo = { who: ev.who, n: e.value };
        ev.ref = ev.f;
        if (e.value >= 13) ev.weight = 7;
        break;
      case 'throw': facts.throws++; break;
      case 'climb': facts.climbs++; break;
      case 'down': facts.downs++; break;
      case 'comeback': facts.comeback = ev.who; break;
      case 'boss': facts.boss = true; break;
      case 'wobble': facts.wobbles++; m.ui.reportJolt?.(); break;
      case 'avalanche': case 'storm': case 'jackpot': case 'balloon': case 'boat': case 'gondola': case 'robot': facts[`${e.type}s`]++; break;
      default:
    }
    if (!live) return;
    const shot = PHOTO[e.type];
    if (shot && shot[0] >= want.rank && (shot[0] > shotRank || shot[0] >= 8)) {
      Object.assign(want, { rank: shot[0], from: clock + shot[1], until: clock + shot[1] + 0.8, caption: captionFor(ev) });
    }
    if (pending.length > 11) pending.shift();
    pending.push(ev);
  }

  function onCollapse(e) {
    if (!live) return;
    const id = String(e?.name || '').toLowerCase();
    if (LANDMARKS[id]) emit('landmark', m.damager || null, id, e.position);
    else emit('collapse', m.damager || null, m.counts.collapses, e?.position);
  }

  // ---- choosing the words ----------------------------------------------------------------------------
  function fill(text, c) {
    let ok = true;
    const out = text.replace(/\{(\w+)\}/g, (_, key) => {
      const low = key.toLowerCase(), v = c[low];
      if (v === undefined || v === null || v === '') { ok = false; return ''; }
      return key === low ? v : capital(String(v));
    });
    return ok ? out : null;
  }

  function choose(ev) {
    const { type, who } = ev;
    const f = ev.f, foeF = ev.foe || (type === 'throw' || type === 'ko' || type === 'out' ? byId(ev.value) : foeOf(f));
    const foe = foeF && foeF !== f ? (foeF.id === who ? `the other ${called(foeF.id)}` : called(foeF.id)) : null;
    const n = ev.ref ? Math.max(ev.value, ev.ref.combo) : typeof ev.value === 'number' ? ev.value : null;
    const c = {
      who: who ? called(who) : null, foe, city: CITY_CALLED[m.cityId] || 'the city', landmark: ev.landmark?.name, move: type === 'special' || type === 'ultimate' ? String(ev.value).replace(/^The /, 'the ').replace(/!$/, '') : null,
      n: n > 1 ? n : null, money: points() * DOLLARS_PER_POINT >= 2e6 ? moneyWords(points()) : null, studio: REPORTER.studio,
    };
    const pools = [[type, 1], [`${type}#${m.cityId}`, 2.2]];
    if (who) pools.push([`${type}:${who}`, 3], [`${type}@${kindOf(who)}`, 1.6]);
    if (ev.landmark) pools.push([`${type}=${ev.landmark.id}`, 40]);
    const options = [];
    let total = 0;
    for (const [key, weight] of pools) {
      for (const line of SCRIPT[key] || []) {
        if (used.has(line)) continue;
        const tag = /^\[(\w+)\]/.exec(line);
        const text = fill(tag ? line.slice(tag[0].length) : line, c);
        if (!text) continue;
        const w = weight * (heard.includes(line) ? 0.08 : 1);
        total += w;
        options.push([w, line, text, tag ? tag[1] : MOODS[type] || 'calm']);
      }
    }
    if (!options.length) return null;
    // The very first broadcast of a visit starts the way every live report does.
    if (type === 'open' && !heard.length && options[0][1] === SCRIPT.open[0]) options.length = 1;
    let r = rng() * total;
    const [, line, text, mood] = options.find((o) => (r -= o[0]) <= 0) || options[options.length - 1];
    return { line, text, mood };
  }

  // ---- on the air ------------------------------------------------------------------------------------
  function drop() {
    if (!onAir) return;
    onAir = null;
    lastEnd = clock;
    m.ui.report?.(null);
    m.audio.report?.(null);
  }

  function say(ev, { voice = true } = {}) {
    if (!reporterOn()) return false;
    const pick = choose(ev);
    if (!pick) return false;
    const cut = !!onAir;
    used.add(pick.line);
    heard.push(pick.line);
    if (heard.length > 170) heard.shift();
    lastOf[ev.type] = clock;
    if (ev.type === 'about' || ev.type === 'open') about.add(ev.who);
    log.push({ t: clock, wait: clock - Math.max(0, lastStart), cause: `${ev.type}${ev.landmark ? `=${ev.landmark.id}` : ev.who ? `:${ev.who}` : ''}`, cut, line: pick.line, text: pick.text });
    const spoken = voice && m.game.settings.reporter === 'voice' && !!m.audio.report?.(pick.text);
    const cps = spoken ? TYPING.spoken : TYPING.silent;
    onAir = { weight: ev.weight, at: clock, until: clock + 0.45 + pick.text.length / cps + (spoken ? 1.2 : 2.3), spoken };
    lastStart = clock;
    m.ui.report?.({ text: pick.text, mood: pick.mood, cps, cut, city: m.cityId, night: facts.night });
    pending.length = 0;
    return true;
  }

  /** Something to say when nothing much is going on. */
  function filler() {
    const f = busiest();
    if (!f) return;
    const strangers = m.fighters.filter((x) => !about.has(x.id) && !x.dead);
    const busy = m.fighters.some((x) => x.combo >= 2);
    const options = [];
    if (strangers.length) options.push({ type: 'about', f: rng.pick(strangers) });
    else if (rng.chance(0.4)) options.push({ type: 'about', f });
    if (busy) options.push({ type: 'hits', f, value: f.stats.hits });
    options.push({ type: 'quiet', f });
    if (!busy) options.push({ type: 'quiet', f });
    if (m.counts.collapses > 3) options.push({ type: 'collapse', f, value: m.counts.collapses });
    for (let i = 0; i < 3; i++) {
      const o = rng.pick(options);
      if (clock - (lastOf[o.type] ?? -99) < (AGAIN[o.type] || 0) * 0.8) continue;
      if (say({ value: null, who: o.f.id, weight: 2, landmark: null, ref: null, ...o })) return;
    }
  }

  function schedule() {
    const gone = clock - lastStart;
    let best = -1, score = -1;
    for (let i = pending.length - 1; i >= 0; i--) {
      const ev = pending[i];
      if (clock - ev.at > (ev.weight >= 7 ? BIG_PATIENCE : PATIENCE) || clock - (lastOf[ev.type] ?? -99) < (AGAIN[ev.type] ?? 10)) { pending.splice(i, 1); if (best > i) best--; continue; }
      const s = ev.weight + (clock - ev.at) * -0.2;
      if (s > score) { score = s; best = i; }
    }
    const ev = best >= 0 ? pending[best] : null;
    if (ev && onAir) {
      if (ev.weight >= 8 && onAir.weight < 8 && clock - onAir.at > CUT_AFTER) { pending.splice(best, 1); say(ev); }
      return;
    }
    if (onAir || m.audio.announcing?.()) return;
    if (ev && gone >= GAP[Math.min(10, Math.floor(ev.weight))]) {
      pending.splice(best, 1);
      say(ev);
    } else if (!ev && gone >= GAP[1] && clock - lastEnd > 3) filler();
  }

  function onPhase(phase) {
    if (phase === 'fight') {
      live = true;
      pickedEnd = false;
      finale = null;
      pending.length = 0;
      seen.clear();
      warned = false;
      const boss = m.stageDef?.boss && m.fighters.find((f) => f.team === 1);
      openAt = clock + 1.7;
      if (boss) bossAt = clock + 12;
    } else if (phase === 'ko' || phase === 'roundEnd') {
      const winners = m.fighters.filter((f) => f.hp > 0);
      const lead = phase === 'roundEnd' ? m.winners.find((f) => !f.ally) || m.winners[0] : winners.find((f) => !f.ally) || winners[0];
      const last = m.mode !== 'versus' || !lead || (lead.wins + (phase === 'ko' ? 1 : 0)) >= m.roundsToWin;
      if (phase === 'ko') koAt = clock + 0.55;
      else if (!pickedEnd && last && lead) say({ type: 'signoff', f: lead, who: lead.id, weight: 10 }, { voice: false });
      finale = last && lead ? lead : null;
    } else if (phase === 'ending') {
      const hero = m.fighters.find((f) => f.team === 0);
      say({ type: 'signoff', f: hero, who: hero?.id, weight: 10 }, { voice: false });
    } else if (phase !== 'ended') {
      live = false;
      drop();
    }
  }

  function captionFor(ev) {
    const who = ev.who ? called(ev.who) : 'Somebody large', v = ev.value && CALLED[ev.value] ? called(ev.value) : 'the city';
    const text = {
      ko: `${who} (standing) and ${v} (not standing).`, landmark: `${ev.landmark?.name}, seconds before it stopped being ${ev.landmark?.name}.`,
      ultimate: `${who} during \u201c${ev.value}\u201d. Do not try this at home.`, throw: `${who} shows ${v} the skyline.`, avalanche: 'The mountain, on its way to town.',
      jackpot: `${who} wins big. The house does not.`, boat: 'The two o\u2019clock cruise, running late.', combo: `${who} makes a point. Several times.`, special: `${who} demonstrates \u201c${ev.value}\u201d.`,
    }[ev.type] || `${who} redecorates downtown.`;
    return capital(text);
  }

  const offs = [m.bus.on('news', onNews), m.bus.on('building:collapse', onCollapse)];
  if (m.stageDef?.boss) facts.boss = true;

  return {
    log,
    facts,
    /** Once per rendered frame, after the simulation. `frameDt` is real time. */
    update(frameDt) {
      if (m.phase !== lastPhase) { lastPhase = m.phase; onPhase(lastPhase); }
      if (!live) return;
      clock += frameDt;
      if (m.phase === 'fight' || m.phase === 'ko') watch();
      if (!reporterOn()) { if (onAir) drop(); pending.length = 0; return; }
      if (onAir && (onAir.spoken && m.audio.reporting?.() ? clock > onAir.at + 11 : clock > onAir.until)) drop();
      if (m.phase === 'fight') {
        if (clock >= openAt && !m.audio.announcing?.()) {
          openAt = Infinity;
          const f = m.fighters.find((x) => x.human) || m.fighters[0];
          if (!opened) { opened = true; say({ type: 'open', f, who: f.id, weight: 8 }); } else say({ type: 'round', f, who: f.id, value: m.round, weight: 5 });
        }
        if (clock >= bossAt) { bossAt = Infinity; emit('boss', m.fighters.find((x) => x.team === 1)); }
        if (m.mode === 'rampage' && !closed && m.timer < 7.2) {
          closed = true;
          say({ type: 'signoff', f: busiest(), who: busiest()?.id, weight: 10 });
        } else if (!closed && openAt === Infinity) schedule();
      } else if (m.phase === 'ko' && clock >= koAt) {
        koAt = Infinity;
        const loser = m.koVictim, lead = finale || m.fighters.find((x) => x.hp > 0 && x.team !== loser?.team);
        // The ring announcer owns the knock-out, so the reporter only gets a caption here.
        if (lead) pickedEnd = say({ type: finale && rng.chance(0.4) ? 'signoff' : 'ko', f: lead, who: lead.id, value: loser?.id, weight: 10 }, { voice: false });
      }
    },
    /** Right after a frame was drawn: the only moment its picture can be read back. Kept rare; the best shot wins. */
    shoot(canvas) {
      if (!want.rank || clock < want.from) return;
      const { rank, until, caption } = want;
      want.rank = 0;
      if (clock > until + 1 || (rank < 10 && clock - shotAt < PHOTO_EVERY) || !canvas.width) return;
      try {
        photo ||= Object.assign(document.createElement('canvas'), { width: PHOTO_W, height: PHOTO_H });
        const g = photo.getContext('2d');
        const k = Math.min(canvas.width / PHOTO_W, canvas.height / PHOTO_H), w = PHOTO_W * k, h = PHOTO_H * k;
        g.drawImage(canvas, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h, 0, 0, PHOTO_W, PHOTO_H);
        shotRank = rank;
        shotAt = clock;
        shotCaption = caption;
      } catch { photo = null; } // no picture: the page draws one
    },
    /** The match is over: everything the results screen needs for the newspaper. */
    frontPage(results) {
      drop();
      live = false;
      facts.collapses = m.counts.collapses;
      facts.percent = Math.round(m.city.destructionPercent());
      facts.points = points();
      const winner = m.fighters.find((f) => f.id === results.winnerId);
      const loser = winner && m.fighters.filter((f) => f.team !== winner.team).sort((a, b) => b.stats.dealt - a.stats.dealt)[0];
      facts.winner = results.winnerId;
      facts.loser = loser?.id || null;
      facts.winnerHp = winner ? share(winner) : 0;
      facts.crew = m.fighters.filter((f) => f.team === 0 || m.mode === 'rampage').map((f) => f.id);
      facts.rounds = m.round;
      facts.stage = m.stage;
      facts.quotes = log.filter((e) => /^(quiet|about|wobble|hits|money)/.test(e.cause) && e.text.length < 90).map((e) => e.text);
      return { ...writeFrontPage(facts, results, rng), photo, caption: photo ? shotCaption : null };
    },
    dispose() {
      drop();
      live = false;
      for (const off of offs) off();
    },
  };
}
