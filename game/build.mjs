// Bundles the game into ONE self-contained HTML file that runs by double-click (file://).
//   node build.mjs                      -> ../docs/play/index.html
//   node build.mjs --entry test/x.js --out test/out/x.html [--stubs monsters,world,fx,audio,ui] [--no-minify]
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const entry = resolve(root, opt('--entry', 'src/main.js'));
const out = resolve(root, opt('--out', '../docs/play/index.html'));
const stubs = (opt('--stubs', '') || '').split(',').filter(Boolean);
const minify = !args.includes('--no-minify');

const stubPlugin = {
  name: 'stubs',
  setup(build) {
    for (const mod of stubs) {
      const filter = new RegExp(`(^|/)${mod}/index\\.js$`);
      build.onResolve({ filter }, () => ({ path: join(root, 'src', '_stubs', `${mod}.js`) }));
    }
  },
};

const result = await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify,
  write: false,
  legalComments: 'none',
  loader: { '.png': 'dataurl', '.jpg': 'dataurl', '.mp3': 'dataurl', '.css': 'text' },
  plugins: [stubPlugin],
  logLevel: 'warning',
});

const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const template = readFileSync(resolve(root, 'src/index.html'), 'utf8');
const three = readFileSync(resolve(root, 'node_modules/three/LICENSE'), 'utf8').trim();
const notice = `<!--\nDanzig & Pumpkin: Biggest Little Monsters\nhttps://github.com/jarretaorcutt/danzig-and-pumpkin\n\nIncludes three.js (https://threejs.org):\n${three}\n-->\n`;
const html = template.replace('<!--BUNDLE-->', () => `${notice}<script>\n${js}\n</script>`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`built ${out} (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB)`);
