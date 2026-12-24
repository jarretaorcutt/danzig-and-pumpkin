// Entry point: creates the engine, exposes the test hook and boots to the title screen.
import { Engine } from './game/engine.js';
import { createDebugHook } from './game/debug.js';

const errors = [];
const record = (text) => { if (errors.length < 60) errors.push(String(text).slice(0, 600)); };
window.addEventListener('error', (e) => record(e.error?.stack || e.message));
window.addEventListener('unhandledrejection', (e) => record(e.reason?.stack || e.reason));
const consoleError = console.error.bind(console);
console.error = (...args) => {
  record(args.map((a) => a?.stack || a).join(' '));
  consoleError(...args);
};

function fail(err) {
  console.error(err);
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:32px;color:#fff;background:#07060b;font:18px/1.5 "Segoe UI",system-ui,sans-serif;z-index:99';
  box.textContent = 'This game needs WebGL 2. Try the latest Chrome, Edge or Firefox with hardware acceleration turned on.';
  document.body.appendChild(box);
}

try {
  const autotest = new URLSearchParams(location.search).has('autotest');
  const engine = new Engine({
    canvas: document.getElementById('game'),
    uiRoot: document.getElementById('ui'),
    autotest,
  });
  let done;
  const ready = new Promise((resolve) => { done = resolve; });
  window.__game = createDebugHook(engine, ready, errors);
  engine.boot().then(done, fail);
} catch (err) {
  fail(err);
}
