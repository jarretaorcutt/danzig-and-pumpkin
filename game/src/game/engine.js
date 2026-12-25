// Application shell: boot, main loop, screen flow (menus, story, matches), pause and settings.
import * as THREE from 'three';
import { createUI } from '../ui/index.js';
import { createFX } from '../fx/index.js';
import { createAudio } from '../audio/index.js';
import { prewarmMonster } from '../monsters/index.js';
import { ROSTER, rosterById } from '../monsters/roster.js';
import { cpuCostume, recordMatch } from '../monsters/wardrobe.js';
import { CITIES, cityById } from '../world/cities.js';
import { STORY } from '../core/constants.js';
import { createBus } from '../core/events.js';
import { createInput } from '../core/input.js';
import { createRng } from '../core/rng.js';
import { loadSettings, storeSettings, getHiScore } from '../core/settings.js';
import { createRenderSystem } from './render.js';
import { createCameraDirector } from './camera.js';
import { createMarks } from './marks.js';
import { createStage } from './stage.js';
import { createPortraits } from './portraits.js';
import { Match } from './match.js';
import { makeSpares } from './models.js';

const EXPOSURE = 1.05;
const MENU_SCREENS = new Set(['title', 'menu', 'howto', 'options', 'select', 'city']);
const PAUSABLE = new Set(['intro', 'fight', 'ko', 'roundEnd', 'ending']);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class Engine {
  constructor({ canvas, uiRoot, autotest = false }) {
    this.autotest = autotest;
    this.settings = loadSettings();
    this.bus = createBus();
    this.input = createInput(this.bus);
    this.render = createRenderSystem(canvas, this.settings.quality);
    this.scene = new THREE.Scene();
    this.fxQuality = this.settings.quality;
    this.fx = createFX(this.scene, this.render.camera, { quality: this.fxQuality });
    this.audio = createAudio();
    this.audio.setVolumes({ music: this.settings.music, sfx: this.settings.sfx, voice: this.settings.voice });
    this.cameraDir = createCameraDirector(this.render.camera);
    this.marks = createMarks(this.scene);
    this.rng = createRng(1);
    this.portraits = createPortraits(this.render.renderer);
    this.stage = createStage(this.settings.quality);
    this.ui = createUI({
      root: uiRoot, bus: this.bus, audio: this.audio, input: this.input,
      portraits: (id) => this.portraits.get(id), settings: this.settings,
      saveSettings: (partial) => this.saveSettings(partial),
    });

    this.match = null;
    this.view = 'boot'; // boot | attract | preview | city | match
    this.config = null;
    this.storyStage = 0;
    this.retries = 0; // losses on the current story stage
    this.paused = false;
    this.manual = false;
    this.booted = false;
    this.matchCount = 0;
    this.exposurePulse = 0;
    this.previewTime = 0;
    this.previewCityId = null;
    this.musicName = null;
    this.staleAttract = false; // the city behind the menus was built for another quality setting
    this.fps = 60;
    this.last = performance.now();

    this.bindBus();
    this.bindWindow();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  // ---- boot ----------------------------------------------------------------------------------------
  async boot() {
    this.onResize();
    const steps = ROSTER.length + 3;
    let done = 0;
    const progress = (label) => this.ui.show('loading', { progress: ++done / steps, label });
    progress('Waking the pets');
    await wait(30);
    for (const def of ROSTER) {
      try { prewarmMonster(def.id, this.settings.quality); } catch (err) { console.error(`prewarm ${def.id} failed`, err); }
      progress(`Summoning ${def.name}`);
      await wait(10);
    }
    for (const id of this.portraits.ids) this.portraits.get(id);
    progress('Building Reno');
    await wait(10);
    this.startAttract('reno');
    await this.compile(this.scene, this.render.camera);
    progress('Ready');
    this.booted = true;
    this.ui.show('title', { cities: CITIES });
    this.playMusic('title');
  }

  // ---- wiring --------------------------------------------------------------------------------------
  bindBus() {
    const on = (name, fn) => this.bus.on(name, fn);
    on('ui:start', (config) => this.startGame(config));
    on('ui:resume', () => this.resume());
    on('ui:restart', () => this.restart());
    on('ui:rematch', () => this.restart());
    on('ui:next', () => this.next());
    on('ui:quit', () => this.quit());
    on('ui:screen', (e) => this.onScreen(e?.name));
    on('ui:preview', (e) => this.setPreview(e?.slots || null, e?.frame, e?.costumes));
    on('ui:previewCity', (e) => this.setPreviewCity(e?.cityId || null, !!e?.night));
    on('input:menu', () => this.unlockAudio());
  }

  bindWindow() {
    const unlock = () => this.unlockAudio();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !this.manual && !this.autotest) this.pause();
      this.last = performance.now();
    });
  }

  unlockAudio() {
    if (this.unlocked) return;
    this.unlocked = true;
    this.audio.unlock();
    if (this.musicName) this.audio.music(this.musicName);
  }

  onResize() {
    this.render.resize();
    this.stage.resize(this.render.camera.aspect);
    if (this.booted && (this.paused || this.manual)) this.draw();
  }

  playMusic(name) {
    this.musicName = name;
    this.audio.music(name);
  }

  saveSettings(partial) {
    const before = this.settings.quality;
    storeSettings(this.settings, partial || {});
    this.audio.setVolumes({ music: this.settings.music, sfx: this.settings.sfx, voice: this.settings.voice });
    if (this.settings.quality !== before) {
      this.render.setQuality(this.settings.quality);
      if (this.view === 'preview') {
        this.stage.setQuality(this.settings.quality);
        this.staleAttract = true;
        this.warm(this.stage.scene, this.stage.camera);
      }
    }
    return this.settings;
  }

  /** Effects and city detail follow the quality setting from the next scene that is built; the select screen at once. */
  refreshEffects() {
    if (this.fxQuality === this.settings.quality) return;
    this.fx.dispose();
    this.fxQuality = this.settings.quality;
    this.fx = createFX(this.scene, this.render.camera, { quality: this.fxQuality });
  }

  // ---- scenes --------------------------------------------------------------------------------------
  teardown() {
    this.match?.dispose();
    this.match = null;
    this.paused = false;
    this.audio.pause(false);
  }

  async compile(scene, camera) {
    const spares = scene === this.scene ? makeSpares(this.settings.quality) : null;
    if (spares) scene.add(spares);
    let done;
    try { done = this.render.renderer.compileAsync(scene, camera); } catch { /* built at first use instead */ }
    if (spares) scene.remove(spares);
    try { await Promise.race([done, wait(25000)]); } catch { /* same */ }
  }

  /** Draws everything once behind the loading screen, on or off camera: the graphics card finishes its own setup at first use. */
  async rehearse(scene, camera) {
    const spares = makeSpares(this.settings.quality), culled = [], loose = this.match?.city.props?.spare?.();
    scene.add(spares);
    if (loose) scene.add(loose);
    scene.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    try { this.render.render(scene, camera); this.render.chain?.warm(); } catch (err) { console.error(err); }
    for (const o of culled) o.frustumCulled = true;
    scene.remove(spares);
    if (loose) scene.remove(loose);
    const gl = this.render.renderer.getContext(), fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    for (const end = performance.now() + 8000; performance.now() < end;) {
      const s = gl.clientWaitSync(fence, 0, 0);
      if (s !== gl.TIMEOUT_EXPIRED) break;
      await wait(16);
    }
    gl.deleteSync(fence);
  }

  /**
   * Builds the shaders of a new scene before it is first drawn. On a first visit that can take seconds, so the
   * match waits (`holding`) while the menus keep running. Resolves to false if another scene took over.
   */
  async warm(scene = this.scene, camera = this.render.camera) {
    if (this.manual || this.autotest || !this.booted) return true;
    const ticket = this.ticket = (this.ticket || 0) + 1;
    this.holding = true;
    await this.compile(scene, camera);
    if (ticket !== this.ticket) return false;
    if (scene === this.scene && this.view === 'match') {
      await this.rehearse(scene, camera);
      if (ticket !== this.ticket) return false;
    }
    this.holding = false;
    this.last = performance.now();
    return true;
  }

  startAttract(cityId, night = false) {
    // a change on the select screen also counts for the city that waits behind it
    if (this.match?.mode === 'attract' && this.match.cityId === cityId && this.match.night === night && !this.staleAttract) {
      this.view = 'attract';
      this.match.cameraOverride = null;
      return;
    }
    this.staleAttract = false;
    this.teardown();
    this.refreshEffects();
    this.match = new Match(this, { mode: 'attract', city: cityId, night }, { seed: 977 });
    this.match.begin();
    this.view = 'attract';
    this.warm();
  }

  /** costumes: per slot null or { id, locked }; a locked one shows as a dark shape. */
  setPreview(slots, area, costumes) {
    if (this.liveMatch()) return;
    if (!slots || !slots.length) {
      this.stage.clear();
      if (this.view === 'preview' && this.ui.screen !== 'select') this.startAttract(this.match?.cityId || 'reno');
      return;
    }
    this.stage.setQuality(this.settings.quality); // may have changed since the last visit
    this.stage.set(slots, area, costumes);
    this.view = 'preview';
    this.warm(this.stage.scene, this.stage.camera);
  }

  setPreviewCity(cityId, night = false) {
    if (this.liveMatch()) return;
    if (!cityId) {
      if (this.match?.mode === 'attract') {
        this.match.cameraOverride = null;
        this.view = 'attract';
      }
      return;
    }
    const id = cityById(cityId).id;
    this.stage.clear();
    this.startAttract(id, night);
    this.previewCityId = id;
    this.previewTime = 0;
    this.match.cameraOverride = (camera) => {
      const shot = this.match.city.getPreviewCamera(this.previewTime);
      camera.position.copy(shot.position);
      camera.lookAt(shot.target);
      camera.updateMatrixWorld();
    };
    this.view = 'city';
  }

  /** A real (non-attract) match that the player is still in. */
  liveMatch() {
    const m = this.match;
    return !!m && m.mode !== 'attract' && m.phase !== 'ended' && m.phase !== 'card';
  }

  onScreen(name) {
    if (!name || !this.booted) return;
    if (!MENU_SCREENS.has(name)) return;
    if (this.paused || this.liveMatch()) return; // options / how-to opened on top of a match
    if (name === 'select' || name === 'city') this.playMusic('select');
    else this.playMusic('title');
    if (name === 'select') {
      if (this.match && this.match.mode !== 'attract') this.startAttract('reno');
      return; // waits for ui:preview
    }
    if (name === 'city') {
      if (this.match && this.match.mode !== 'attract') this.startAttract('reno');
      return; // waits for ui:previewCity
    }
    this.stage.clear();
    this.startAttract(this.match?.mode === 'attract' ? this.match.cityId : 'reno');
  }

  // ---- game flow -----------------------------------------------------------------------------------
  startGame(config) {
    if (!config || !config.mode) return;
    this.config = {
      mode: config.mode,
      players: (config.players || []).map((p) => ({ ...p })),
      city: config.city || 'reno',
      night: !!config.night,
      difficulty: config.difficulty || this.settings.difficulty,
    };
    this.stage.clear();
    this.input.reset();
    this.retries = 0;
    if (config.mode === 'story') {
      this.storyStage = Math.max(0, Math.min(STORY.length - 1, config.stage | 0));
      this.openStoryCard();
    } else this.launch();
  }

  nextSeed() {
    this.matchCount++;
    return this.autotest ? 1000 + this.matchCount * 7919 : (Date.now() & 0x7fffffff) ^ (this.matchCount * 7919);
  }

  buildMatch() {
    this.teardown();
    this.refreshEffects();
    const config = this.config.mode === 'story' ? { ...this.config, stage: this.storyStage, mercy: this.retries } : this.config;
    this.match = new Match(this, config, { seed: this.config.seed ?? this.nextSeed() });
    this.view = 'match';
    const def = this.match.stageDef;
    this.playMusic(def ? (def.boss ? 'boss' : def.city) : this.match.cityId);
  }

  launch() {
    this.buildMatch();
    const match = this.match;
    const go = () => {
      this.ui.show('hud');
      this.ui.updateHUD(match.buildHud());
      match.begin();
    };
    if (this.manual || this.autotest || !this.booted) { go(); return; }
    this.ui.show('loading', { label: `Welcome to ${cityById(match.cityId).name}` });
    this.warm().then((mine) => { if (mine && this.match === match) go(); });
  }

  openStoryCard() {
    this.buildMatch();
    const match = this.match;
    const def = STORY[this.storyStage];
    match.card();
    this.warm();
    const player = match.fighters[0];
    const foe = match.fighters.find((f) => f.team === 1);
    const ally = match.fighters.find((f) => f.ally);
    this.ui.show('storyIntro', {
      title: def.title, text: def.text, stage: this.storyStage + 1, stageTotal: STORY.length,
      playerId: player.id, foeId: foe.id, allyId: ally ? ally.id : null, city: def.city,
    });
  }

  next() {
    const m = this.match;
    if (!m) return;
    if (m.phase === 'card') {
      this.input.reset();
      this.ui.show('hud');
      this.ui.updateHUD(m.buildHud());
      m.begin();
    } else if (m.mode === 'story' && m.phase === 'ended' && m.results?.canContinue) {
      this.storyStage++;
      this.retries = 0;
      this.openStoryCard();
    }
  }

  restart() {
    if (!this.config) return;
    // Each loss makes the story rival a little softer, so nobody gets stuck on a stage.
    if (this.match?.mode === 'story' && this.match.phase === 'ended' && !this.match.results?.won) this.retries++;
    this.input.reset();
    this.launch();
  }

  quit() {
    this.teardown();
    this.input.reset();
    this.stage.clear();
    this.startAttract('reno');
    this.playMusic('title');
    // The UI normally switches screens itself; this covers it staying on an in-game screen.
    if (['pause', 'results', 'hud', 'storyIntro'].includes(this.ui.screen)) this.ui.show('menu');
  }

  /** What a computer player that nobody dressed turns up in. Automatic tests always get the normal look. */
  cpuCostume(id) { return this.autotest ? null : cpuCostume(id, this.settings.progress); }

  /** A finished match counts towards the costumes; the results say what it unlocked. */
  recordProgress(match, results, winner) {
    const humans = match.fighters.filter((f) => f.human);
    if (match.mode === 'attract' || !humans.length) return;
    const sum = (key) => humans.reduce((n, f) => n + (f.stats[key] || 0), 0);
    results.unlocked = recordMatch(this.settings.progress, {
      mode: match.mode, city: match.cityId, stage: match.stage + 1, won: results.won, difficulty: match.difficulty, score: match.score,
      winners: results.won ? humans.filter((f) => match.mode === 'story' || f === winner).map((f) => f.id) : [],
      buildings: sum('buildings'), throws: sum('throws'), ultimates: sum('ultimates'),
    });
    this.saveSettings({ progress: this.settings.progress });
    const list = results.unlocked, shown = list.length > 3 ? 2 : 3;
    for (const u of list.slice(0, shown)) results.stats.push({ label: `New costume for ${rosterById(u.monster).name}`, value: u.name, kind: 'unlock' });
    if (list.length > shown) results.stats.push({ label: 'More new costumes', value: list.length - shown, kind: 'unlock' });
  }

  showResults(results) {
    this.ui.show('results', results);
  }

  pause() {
    if (this.paused || this.holding || this.view !== 'match' || !this.match || !PAUSABLE.has(this.match.phase)) return;
    this.paused = true;
    this.audio.pause(true);
    this.ui.show('pause', { mode: this.match.mode });
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.input.reset();
    this.audio.pause(false);
    this.ui.show('hud');
  }

  pulse(amount) { this.exposurePulse = Math.max(this.exposurePulse, amount); }

  // ---- loop ----------------------------------------------------------------------------------------
  tick(dt) {
    const wasPaused = this.paused;
    const screenBefore = this.ui.screen;
    this.input.update();
    const pausePressed = this.input.get(0).pressed.pause || this.input.get(1).pressed.pause;
    if (pausePressed) {
      if (!wasPaused && !this.paused) this.pause();
      else if (wasPaused && this.paused && screenBefore === 'pause' && this.ui.screen === 'pause') this.resume();
    }
    if (!this.paused) {
      if (this.view === 'preview') this.stage.update(dt);
      else if (this.match) {
        this.previewTime += dt;
        this.match.update(dt);
        if (this.match && this.view === 'match' && this.match.phase !== 'card' && this.match.phase !== 'ended') {
          this.ui.updateHUD(this.match.buildHud());
        }
      }
      if (this.exposurePulse > 0) this.exposurePulse = Math.max(0, this.exposurePulse - dt * 1.8);
      this.render.renderer.toneMappingExposure = EXPOSURE + this.exposurePulse;
    }
    this.ui.update(dt);
    this.audio.update(dt);
  }

  draw() {
    if (this.view === 'preview') this.render.render(this.stage.scene, this.stage.camera);
    else {
      this.render.render(this.scene, this.render.camera);
      this.match?.news?.shoot(this.render.renderer.domElement);
    }
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    if (elapsed > 0 && elapsed < 0.5) this.fps += (1 / elapsed - this.fps) * 0.05;
    if (this.manual) {
      this.input.flushMenu();
      return;
    }
    const dt = Math.min(0.05, Math.max(0, elapsed));
    if (!this.booted || this.holding) {
      if (this.booted) { this.input.update(); this.audio.update(dt); }
      this.ui.update(dt);
      return;
    }
    this.tick(dt);
    this.draw();
  }

  hiScore(cityId) { return getHiScore(cityId); }
}
