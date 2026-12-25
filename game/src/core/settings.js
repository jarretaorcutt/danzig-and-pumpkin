// Settings and high scores, persisted in localStorage (which can be unavailable for file:// pages).
import { DIFFICULTIES } from './constants.js';
import { cleanProgress, cleanWear } from '../monsters/wardrobe.js';

const SETTINGS_KEY = 'dp_settings_v1';
const SCORE_KEY = 'dp_hiscores_v1';
const QUALITIES = ['high', 'medium', 'low'];
/** The chopper reporter: read out by the device's own voice, captions only, or nothing at all. */
export const REPORTER_MODES = ['voice', 'text', 'off'];

// Phones and tablets start on medium; everyone can change it, and the resolution adapts by itself.
const touchOnly = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;

export const DEFAULT_SETTINGS = { music: 0.6, sfx: 0.85, voice: 0.85, quality: touchOnly ? 'medium' : 'high', difficulty: 'normal', shake: true, reporter: 'voice' };

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)) || null; } catch { return null; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode or blocked storage */ }
}

function sanitize(s) {
  for (const k of ['music', 'sfx', 'voice']) {
    const v = Number(s[k]);
    s[k] = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : DEFAULT_SETTINGS[k];
  }
  if (!QUALITIES.includes(s.quality)) s.quality = DEFAULT_SETTINGS.quality;
  if (!DIFFICULTIES.includes(s.difficulty)) s.difficulty = DEFAULT_SETTINGS.difficulty;
  s.shake = s.shake !== false;
  s.progress = cleanProgress(s.progress); // what unlocks costumes; saves from before 2.1 have none
  s.wear = cleanWear(s.wear);
  if (!REPORTER_MODES.includes(s.reporter)) s.reporter = DEFAULT_SETTINGS.reporter;
  return s;
}

export function loadSettings() {
  return sanitize({ ...DEFAULT_SETTINGS, ...(read(SETTINGS_KEY) || {}) });
}

/** Merges `partial` into the live settings object and persists it. */
export function storeSettings(settings, partial) {
  Object.assign(settings, partial);
  sanitize(settings);
  write(SETTINGS_KEY, settings);
  return settings;
}

let scores = null;
export function getHiScore(cityId) {
  scores ||= read(SCORE_KEY) || {};
  return Number(scores[cityId]) || 0;
}
/** Returns true when `score` is a new record for the city. */
export function submitScore(cityId, score) {
  if (!(score > getHiScore(cityId))) return false;
  scores[cityId] = score;
  write(SCORE_KEY, scores);
  return true;
}
