// Real-time speed: plays a computer-against-computer match at normal speed and counts frames.
//   node test/fps.mjs [--html file] [--quality high] [--size 1920x1080] [--secs 12] city:a,b ...
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const av = process.argv.slice(2), arg = (k, d) => { const i = av.indexOf(`--${k}`); return i < 0 ? d : av.splice(i, 2)[1]; };
const html = arg('html', 'test/out/look.html'), quality = arg('quality', 'high'), [W, H] = arg('size', '1920x1080').split('x').map(Number), secs = Number(arg('secs', 12));
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage(); await page.setViewport({ width: W, height: H });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.evaluateOnNewDocument((q) => localStorage.setItem('dp_settings_v1', JSON.stringify({ quality: q })), quality);
await page.goto(pathToFileURL(resolve(html)).href);
await page.evaluate(() => window.__game.ready);
for (const v of av.length ? av : ['reno:shiloh,danzig']) {
  const [city, pair] = v.split(':'), [p, q] = pair.split(',');
  const r = await page.evaluate(async (city, p, q, secs) => {
    const E = window.__game.engine; E.startGame({ mode: 'versus', city, players: [{ monster: p, control: 'cpu' }, { monster: q, control: 'cpu' }] });
    await new Promise((r) => setTimeout(r, 7000));
    const t = []; let last = performance.now(), end = last + secs * 1000;
    while (last < end) { await new Promise(requestAnimationFrame); const n = performance.now(); t.push(n - last); last = n; }
    t.sort((a, b) => a - b); const g = E.render.governor;
    return { fps: +(t.length / secs).toFixed(1), median: +t[t.length >> 1].toFixed(1), worst1pc: +t[Math.floor(t.length * 0.99)].toFixed(1), longest: +t.at(-1).toFixed(1), scale: g?.scale, gpuMs: g?.gpu?.ms ?? g?.gpuMs, extras: g?.extras };
  }, city, p, q, secs);
  console.log(quality, `${W}x${H}`, v, JSON.stringify(r));
}
await b.close();
