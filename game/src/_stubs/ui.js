// Minimal UI: records calls so engine tests can inspect them. Same interface as ui/index.js.
export function createUI() {
  const calls = [];
  return {
    calls,
    screen: null,
    lastHUD: null,
    show(name, data) { this.screen = name; calls.push(['show', name, data]); },
    updateHUD(hud) { this.lastHUD = hud; },
    announce(text, opts) { calls.push(['announce', text, opts]); },
    damageFlash() {},
    popup(text) { calls.push(['popup', text]); },
    update() {},
  };
}
