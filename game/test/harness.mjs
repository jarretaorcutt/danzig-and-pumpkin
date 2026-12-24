// Drives a built HTML file in the installed Chrome (headless, real GPU) for tests and screenshots.
//   import { open } from './harness.mjs';
//   const t = await open('test/out/x.html', { width: 1280, height: 720 });
//   await t.page.waitForFunction(() => window.__done);
//   await t.shot('test/out/x.png');  console.log(t.errors);  await t.close();
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].find((p) => p && existsSync(p));

export async function open(htmlPath, { width = 1280, height = 720, query = '', touch = false } = {}) {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    protocolTimeout: 300000,
    args: [
      ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio',
      '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
    ],
  });
  const page = await browser.newPage();
  await page.setViewport({ width, height, hasTouch: touch, isMobile: touch });
  const errors = [];
  const logs = [];
  page.on('console', (m) => {
    logs.push(`[${m.type()}] ${m.text()}`);
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`PAGEERROR ${e.message}\n${e.stack || ''}`));
  await page.goto(pathToFileURL(resolve(htmlPath)).href + query, { waitUntil: 'load' });
  return {
    browser, page, errors, logs,
    async shot(path) {
      mkdirSync(dirname(resolve(path)), { recursive: true });
      await page.screenshot({ path: resolve(path) });
      return resolve(path);
    },
    async close() { await browser.close(); },
  };
}
