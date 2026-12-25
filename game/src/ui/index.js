// UI entry point: owns the menu flow (title > menu > mode > monsters > city) and the HUD.
// Interface is described in ARCHITECTURE.md ("ui/index.js").
import css from './styles.css';
import hudCss from './hud.css';
import newsCss from './news.css';
import motionCss from './motion.css';
import { h, pulse } from './dom.js';
import { createPortraits } from './portraits.js';
import { createHUD } from './hud.js';
import { createBanners } from './banners.js';
import { createNewsBox } from './news.js';
import { createSparks, createParallax } from './fx.js';
import { createTouch } from './touch.js';
import { loadingScreen, titleScreen, menuScreen } from './screens/front.js';
import { selectScreen } from './screens/select.js';
import { cityScreen } from './screens/city.js';
import { howtoScreen, optionsScreen } from './screens/info.js';
import { storyScreen, pauseScreen, resultsScreen } from './screens/match.js';

// Screens in menu order, so the page wipe knows which way is forward.
const DEPTH = ['loading', 'title', 'menu', 'howto', 'options', 'select', 'city', 'storyIntro', 'hud', 'results'];

// How long (ms) a freshly shown screen ignores confirm/start/back, so that one press cannot
// count twice and players mashing attacks do not skip the results.
const GUARD = { default: 45, pause: 220, storyIntro: 450, results: 900 };

export function createUI({ root, bus, audio, input, portraits, settings, saveSettings } = {}) {
  const style = document.createElement('style');
  style.textContent = css + hudCss + newsCss + motionCss; // motion last: it holds the reduced-motion rules
  document.head.appendChild(style);

  const stage = h('div', 'dp-root');
  const rotate = h('div', 'dp-rotate', '<div><b>&#8635;</b>TURN YOUR PHONE SIDEWAYS<small>Giant monsters need the room.</small></div>');
  root.appendChild(stage);
  root.appendChild(rotate);

  let current = null;
  let shownAt = 0;
  let waiting = false;
  let waitTimer = 0;
  let returnTo = null;
  let refreshClock = 0;
  let lastSfxAt = 0;
  const lastOk = [-1e9, -1e9];
  const overrides = {};
  let touchSeen = !!globalThis.matchMedia?.('(pointer: coarse)').matches;

  const safe = (fn) => {
    try {
      fn();
    } catch (err) {
      console.warn('ui audio call failed', err);
    }
  };

  const ctx = {
    bus,
    prefs: { menuIndex: 0, picks: [], p2: false, ffaCount: 4, city: 'reno' },
    portraits: createPortraits(portraits),
    parallax: createParallax(),
    settings: {
      get: (k) => (k in overrides ? overrides[k] : settings?.[k]),
      set(k, v) {
        overrides[k] = v;
        saveSettings?.({ [k]: v });
        applyShake();
      },
    },
    isTouch: () => touchSeen,
    ready: () => !waiting && performance.now() - shownAt > 60,
    sfx(name) {
      // Menu blips: never stack several in the same instant.
      const now = performance.now();
      if (now - lastSfxAt < 25) return;
      lastSfxAt = now;
      safe(() => audio?.sfx?.(name));
    },
    say: (text) => safe(() => audio?.announce?.(text)),
    show: (name, data) => show(name, data),
    back() {
      const to = returnTo || 'menu';
      returnTo = null;
      show(to, to === 'pause' ? { returning: true } : undefined);
    },
    previewFrame() {
      const W = stage.offsetWidth || 1280;
      const H = stage.offsetHeight || 720;
      const bottom = stage.classList.contains('dp-compact') ? 214 : 270;
      return { x0: 260 / W, x1: 1 - 260 / W, y0: 92 / H, y1: 1 - bottom / H };
    },
    startMatch(config) {
      hold();
      bus.emit('ui:start', config);
    },
    /** Emit a flow event and ignore further input until the engine shows the next screen. */
    emitAndWait(name) {
      const from = current;
      hold();
      bus.emit(name);
      // Resume and restart go straight back to the match even if the engine stays quiet.
      if ((name === 'ui:resume' || name === 'ui:restart') && current === from) {
        if (name === 'ui:restart') hud.reset();
        show('hud');
      }
    },
    quit() {
      ctx.sfx('ui_back');
      bus.emit('ui:quit');
      show('menu');
    },
  };

  /** The "screen shake" option also stills the UI's own rattles. */
  function applyShake() {
    stage.classList.toggle('dp-no-shake', ctx.settings.get('shake') === false);
  }

  function hold() {
    waiting = true;
    clearTimeout(waitTimer);
    waitTimer = setTimeout(() => {
      waiting = false;
    }, 5000);
  }

  const hud = createHUD(ctx);
  const banners = createBanners(ctx, () => hud.quake());
  const news = createNewsBox();
  const sparks = createSparks();
  const wipe = h('div', 'dp-wipe', '<i></i><i></i><i></i><i></i>');
  const touch = createTouch(input);
  const screenLayer = h('div', 'dp-screens');
  stage.append(hud.el, news.el, touch.el, screenLayer, banners.el, wipe);
  applyShake();

  const screens = {
    loading: loadingScreen(ctx),
    title: titleScreen(ctx),
    menu: menuScreen(ctx),
    select: selectScreen(ctx),
    city: cityScreen(ctx),
    storyIntro: storyScreen(ctx),
    howto: howtoScreen(ctx),
    options: optionsScreen(ctx),
    hud: null,
    pause: pauseScreen(ctx),
    results: resultsScreen(ctx),
  };

  function show(name, data) {
    if (!(name in screens)) {
      console.warn(`ui: unknown screen "${name}"`);
      return;
    }
    waiting = false;
    clearTimeout(waitTimer);
    if (name === current) {
      if (name === 'loading') screens.loading.refresh(data);
      else if (data !== undefined && screens[name]) {
        shownAt = performance.now();
        screens[name].enter(data);
        sparks.mount(screens[name].el.querySelector('.dp-fxslot'));
      }
      return;
    }
    const prev = current;
    current = name;
    shownAt = performance.now();
    const old = prev ? screens[prev] : null;
    if (old) {
      old.leave?.();
      old.el.remove();
    }

    if (name === 'howto' || name === 'options') {
      if (prev === 'pause' || prev === 'menu') returnTo = prev;
    } else {
      returnTo = null;
    }

    const inMatch = name === 'hud' || name === 'pause' || returnTo === 'pause';
    if (name === 'hud' && prev !== 'pause' && returnTo !== 'pause' && prev !== 'howto' && prev !== 'options') hud.reset();
    hud.el.classList.toggle('is-on', inMatch);
    hud.el.classList.toggle('is-paused', inMatch && name !== 'hud');
    touch.setVisible(name === 'hud' && touchSeen);
    stage.dataset.screen = name;
    if (!inMatch) {
      banners.clear();
      news.report(null);
    }

    bus.emit('ui:screen', { name });
    if (current !== name) return; // a listener already moved on

    const screen = screens[name];
    if (screen) {
      screenLayer.appendChild(screen.el);
      screen.enter(data);
    }
    sparks.mount(screen?.el.querySelector('.dp-fxslot'));
    // Turn the page, except in and out of the pause menu, which should feel instant.
    if (prev && prev !== 'pause' && name !== 'pause' && returnTo !== 'pause') {
      wipe.classList.toggle('is-back', DEPTH.indexOf(name) < DEPTH.indexOf(prev));
      pulse(wipe, 'is-on');
    }
    ctx.portraits.sweep();
  }

  bus.on('input:menu', (e) => {
    if (!e || waiting || !current || current === 'hud' || current === 'loading') return;
    const { action } = e;
    const slot = e.slot === 1 ? 1 : 0;
    const now = performance.now();
    if (action === 'confirm' || action === 'start' || action === 'back') {
      const guard = GUARD[current] || GUARD.default;
      if (now - shownAt < guard) return;
    }
    if (action === 'confirm' || action === 'start') {
      // Some keys arrive as both "confirm" and "start".
      if (now - lastOk[slot] < 30) return;
      lastOk[slot] = now;
    }
    screens[current].nav(action, slot);
  });

  // Browsers only allow sound after a gesture. (Navigation itself comes from input:menu.)
  const unlock = () => safe(() => audio?.unlock?.());
  addEventListener('keydown', unlock, { once: true, capture: true });
  addEventListener(
    'pointerdown',
    (e) => {
      unlock();
      if (e.pointerType === 'touch' && !touchSeen) {
        touchSeen = true;
        stage.classList.add('dp-is-touch');
        if (current === 'hud') touch.setVisible(true);
      }
    },
    { capture: true },
  );
  stage.classList.toggle('dp-is-touch', touchSeen);

  // A controller button does not count as a gesture, so pad-only players need telling.
  const soundHint = document.createElement('div');
  soundHint.className = 'dp-sound-hint';
  soundHint.textContent = 'Click the screen or press any key to turn on sound';
  soundHint.hidden = true;
  root.append(soundHint);
  setInterval(() => safe(() => {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    soundHint.hidden = !(pads.some((p) => p && p.connected) && audio?.waiting?.());
  }), 500);

  // Lay the UI out on a virtual stage and scale it to the window, so it looks the same everywhere.
  function layout() {
    const vw = root.clientWidth || innerWidth;
    const vh = root.clientHeight || innerHeight;
    const compact = vh < 540;
    const scale = Math.max(0.2, Math.min(vw / (compact ? 1100 : 1280), vh / (compact ? 600 : 720)));
    stage.style.width = `${vw / scale}px`;
    stage.style.height = `${vh / scale}px`;
    stage.style.transform = `scale(${scale})`;
    stage.classList.toggle('dp-compact', compact);
    stage.classList.toggle('dp-tall', vh / scale >= 860); // room for a TV window above the touch stick
    news.resize();
    rotate.classList.toggle('is-on', vh > vw * 1.15);
  }
  addEventListener('resize', layout);
  if (globalThis.ResizeObserver) new ResizeObserver(layout).observe(root);
  layout();

  return {
    show,
    updateHUD(data) {
      hud.update(data);
      if (touchSeen && data?.fighters?.[0]) {
        const f = data.fighters[0];
        touch.setReady(f.energy >= 0.999, f.rage >= 0.999);
      }
    },
    announce(text, opts) {
      banners.announce(text, opts);
    },
    /** The chopper reporter's TV window: { text, mood, cps, city, night }, or null to close it. */
    report(line) {
      news.report(line);
    },
    reportJolt(power) {
      news.jolt(power);
    },
    damageFlash(slot) {
      banners.flash(hud.hit(slot));
    },
    popup(text) {
      banners.popup(text);
    },
    update(dt = 0) {
      if (current === 'hud') {
        hud.tick(dt);
        news.tick(dt);
      }
      else if (current) {
        screens[current]?.update?.(dt);
        sparks.update(dt);
      }
      refreshClock += dt;
      if (refreshClock > 0.5) {
        refreshClock = 0;
        ctx.portraits.refresh(); // 3D portrait renders may arrive late
      }
    },
    get screen() {
      return current;
    },
  };
}
