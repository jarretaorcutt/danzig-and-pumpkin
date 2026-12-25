// Announcer banners with impact frames, small popups and the damage vignette.
import { h, pulse, esc } from './dom.js';
import { clawSlash, burstPath } from './art.js';
import { speedLines, letters, shards } from './fx.js';
import { ROSTER } from '../monsters/roster.js';

function guessStyle(text) {
  const t = text.toUpperCase();
  if (/K\.?\s?O\b|DOWN|DEFEAT|LOSE/.test(t)) return 'ko';
  if (/FIGHT|GO!|RAMPAGE|SMASH/.test(t)) return 'fight';
  if (/ROUND|STAGE|FINAL|READY/.test(t)) return 'round';
  if (/WIN|VICTORY|PERFECT|RECORD/.test(t)) return 'win';
  return 'default';
}

const star = `<svg viewBox="0 0 400 400" class="dp-ann-star"><path d="${burstPath(200, 200, 196, 118, 15)}" fill="currentColor"/></svg>`;

/** `quake` shakes whatever sits behind the banner (the HUD). */
export function createBanners(ctx, quake) {
  const el = h('div', 'dp-banners');
  const popups = h('div', 'dp-popups');
  const flash = h('div', 'dp-flash');
  el.append(flash, popups);
  let banner = null;
  let impact = null;
  let bannerTimer = 0;
  let flashedAt = -1e9;
  let introSide = 0; // monster intro cards come in from alternating sides

  function dropBanner() {
    clearTimeout(bannerTimer);
    banner?.remove();
    impact?.remove();
    banner = null;
    impact = null;
  }

  /** Full-screen part behind the lettering: impact frames, speed lines, claws, shards. */
  function impactFor(kind, isKO) {
    if (kind === 'ko') {
      return isKO
        ? `<div class="dp-frame dp-frame-a">${speedLines(70, 250, 11)}</div><div class="dp-frame dp-frame-b">${speedLines(54, 300, 23)}</div>${speedLines(64, 340, 5, 'is-burst')}${clawSlash()}${shards(20, 9, 700)}`
        : `${speedLines(54, 360, 5, 'is-burst')}${shards(10, 4, 560)}`;
    }
    if (kind === 'fight') return `${speedLines(66, 330, 17, 'is-burst')}${shards(14, 6, 640)}`;
    if (kind === 'win') return `<div class="dp-win-rays"></div>${speedLines(50, 380, 29, 'is-burst')}${shards(26, 13, 760)}`;
    if (kind === 'ultimate') return `<div class="dp-frame dp-frame-u">${speedLines(70, 260, 31)}</div>${speedLines(60, 330, 37, 'is-burst')}`;
    return '';
  }

  return {
    el,
    announce(text, { sub = '', duration = 1.4, style } = {}) {
      dropBanner();
      const str = String(text ?? '');
      const kind = style || guessStyle(str);
      const isKO = kind === 'ko' && /K\.?\s?O\b/i.test(str);
      const node = h('div', `dp-ann dp-ann-${kind}${isKO ? ' is-knockout' : ''}`);
      node.style.setProperty('--dur', `${duration}s`);
      // Intro cards and ultimate call-outs take the colour and face of the monster they are about.
      const about = kind === 'name' ? str : kind === 'ultimate' ? sub : '';
      const monster = about && ROSTER.find((def) => def.name === about);
      if (monster) node.style.setProperty('--ac', monster.color);
      if (kind === 'name') node.classList.add(introSide++ % 2 ? 'is-right' : 'is-left');
      else introSide = 0;

      const size = str.length > 18 ? 'is-huge-text' : str.length > 11 ? 'is-long' : '';
      const split = letters(str, esc);
      node.style.setProperty('--step', `${Math.min(34, Math.round(260 / Math.max(1, str.length)))}ms`);
      node.innerHTML = `<div class="dp-ann-slash"><b></b><b></b></div>${kind === 'fight' ? star : ''}
        <div class="dp-ann-cut"></div>
        <div class="dp-ann-text ${size}" aria-label="${esc(str)}"><div class="dp-ann-back" aria-hidden="true">${split}</div><div class="dp-ann-front" aria-hidden="true">${split}</div></div>
        ${sub ? `<div class="dp-ann-sub"><span>${esc(sub)}</span></div>` : ''}`;
      if (monster) node.querySelector('.dp-ann-cut').appendChild(ctx.portraits.image(monster.id, 'sticker'));

      const behind = impactFor(kind, isKO);
      if (behind) {
        impact = h('div', `dp-impact dp-impact-${kind}`, behind);
        impact.style.setProperty('--dur', `${duration}s`);
        if (monster) impact.style.setProperty('--ac', monster.color);
        el.appendChild(impact);
      }
      el.appendChild(node);
      banner = node;
      if (isKO || kind === 'fight' || kind === 'ultimate') {
        pulse(el, 'is-quake');
        quake?.();
      }
      bannerTimer = setTimeout(() => {
        if (banner === node) dropBanner();
      }, duration * 1000 + 60);
    },
    popup(text) {
      const str = String(text ?? '');
      const mood = /RAGE|ULTIMATE/i.test(str) ? ' is-rage' : /^NOT\b/i.test(str) ? ' is-no' : '';
      const node = h('div', `dp-popup${mood}`, `<span>${esc(str)}</span>`);
      popups.appendChild(node);
      while (popups.children.length > 3) popups.firstElementChild.remove();
      setTimeout(() => node.remove(), 1700);
    },
    /** Red edge of the screen when a player is hurt. Each one fades out before the next, so a flurry does not strobe. */
    flash(where) {
      const now = performance.now();
      if (now - flashedAt < 480) return;
      flashedAt = now;
      flash.className = `dp-flash dp-flash-${where}`;
      pulse(flash, 'is-on');
    },
    clear() {
      dropBanner();
      flashedAt = -1e9;
      introSide = 0;
      popups.innerHTML = '';
      flash.className = 'dp-flash';
    },
  };
}
