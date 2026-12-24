// Finds long frames in a live match and says what they spent their time on.   node test/hitch.mjs [--html file] [--quality q] city:a,b
import puppeteer from 'puppeteer-core'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const av = process.argv.slice(2), arg = (k, d) => { const i = av.indexOf(`--${k}`); return i < 0 ? d : av.splice(i, 2)[1]; };
const cold = av.includes('--cold') && av.splice(av.indexOf('--cold'), 1);  // as on a first visit
const html = arg('html', 'test/out/rc.html'), quality = arg('quality', 'high'), [city, pair] = (av[0] || 'reno:shiloh,danzig').split(':');
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', ...(cold ? ['--disable-gpu-program-cache', '--disable-gpu-shader-disk-cache'] : []), '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage(); await page.setViewport({ width: 1600, height: 900 });
await page.evaluateOnNewDocument((q) => localStorage.setItem('dp_settings_v1', JSON.stringify({ quality: q })), quality);
await page.goto(pathToFileURL(resolve(html)).href); await page.evaluate(() => window.__game.ready);
const r = await page.evaluate(async (city, p, q) => {
  const E = window.__game.engine, R = E.render.renderer, gl = R.getContext(); let acc = {};
  const wrap = (o, k, n = k) => { const f = o[k]; o[k] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { acc[n] = (acc[n] || 0) + performance.now() - t; } }; };
  for (const k of ['linkProgram', 'getProgramParameter', 'texImage2D', 'texSubImage2D', 'texStorage2D', 'generateMipmap', 'bufferData', 'readPixels', 'getProgramInfoLog', 'getShaderInfoLog', 'getUniformLocation', 'getActiveUniform']) wrap(gl, k);
  const src = gl.shaderSource; const made = []; gl.shaderSource = function (sh, t) { if (/gl_FragColor|pc_fragColor/.test(t) && !/gl_Position/.test(t)) made.push((t.match(/SHADER_TYPE (\w+)/)?.[1] || 'raw') + ' ' + (t.match(/#define (USE_\w+|FLIP_SIDED|DOUBLE_SIDED|M[A-Z]+|OPAQUE|NUM_\w+ \d+)/g) || []).map((x) => x.slice(8).replace('USE_', '')).join(',') + ' ' + [...new Set((t.match(/uniform \w+ (u[A-Z]\w+)/g) || []).map((x) => x.split(' ')[2]))].slice(0, 7).join('/')); return src.call(this, sh, t); };
  wrap(E, 'tick'); wrap(E, 'draw');
  E.startGame({ mode: 'versus', city, players: [{ monster: p, control: 'cpu' }, { monster: q, control: 'cpu' }] });
  const t0 = performance.now(), out = []; let last = t0, progs = R.info.programs.length, tex = R.info.memory.textures, names = new Set(R.info.programs.map((p) => p.cacheKey)); const mats = new Set();
  const fresh = () => { const l = []; E.scene.traverseVisible((o) => { for (const m of [].concat(o.material || [])) if (!mats.has(m.uuid)) { mats.add(m.uuid); let n = '', q = o; for (let i = 0; i < 4 && q; i++, q = q.parent) n += (q.name || q.type) + '<'; l.push(`${m.type}:${m.name || Object.keys(m.uniforms || m.userData.uniforms || {}).slice(0, 4).join('/')}${m.transparent ? ' transp' : ''}${m.map ? ' map' : ''}${m.vertexColors ? ' vcol' : ''}${o.isInstancedMesh ? ' inst' + (o.instanceColor ? '+col' : '') : ''} [${n}]`); } }); return l; };
  while (last - t0 < 32000) {
    acc = {}; await new Promise(requestAnimationFrame); const n = performance.now(), P = R.info.programs;
    const f = fresh(); if (n - last > 45) out.push(`${((n - t0) / 1000).toFixed(1)}s ${(n - last).toFixed(0)}ms programs+${P.length - progs} textures+${R.info.memory.textures - tex} ${E.ui.screen}${E.holding ? '(preparing)' : ''} ${E.match?.fighters?.map((f) => f.action?.name ?? f.state)} | ${Object.entries(acc).filter((e) => e[1] > 4).map((e) => e[0] + ' ' + e[1].toFixed(0)).join(', ')} | ${P.filter((p) => !names.has(p.cacheKey)).length} new | ${P.length > progs ? f.slice(0, 4).join(' ; ') + ' >>> ' + made.slice(0, 5).join(' ;; ') : ''}`); made.length = 0;
    P.forEach((p) => names.add(p.cacheKey)); progs = P.length; tex = R.info.memory.textures; last = performance.now();
  }
  return out;
}, city, ...pair.split(','));
console.log([quality, html, city, pair].join(' ')); console.log(r.join('\n')); await b.close();
