import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { startServer, launchBrowser, sleep, ROOT } from './lib.mjs';
const out = 'output/playwright/pwa';
mkdirSync(out, { recursive: true });
const server = await startServer(), browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'es-AR' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${server.url}/?lang=es&seed=42`);
  assert.equal(await page.locator('#install-panel').isVisible(), true);
  await page.screenshot({ path: `${out}/invitation.png` });
  await sleep(3200);
  assert.equal(await page.locator('#install-panel').isVisible(), false);
  await page.locator('#install').tap();
  assert.equal(await page.locator('#install-panel').isVisible(), true);
  await page.evaluate(() => {
    window.installCalls = 0;
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = async () => { window.installCalls++; };
    event.userChoice = Promise.resolve({ outcome: 'dismissed' });
    dispatchEvent(event);
  });
  assert.equal(await page.evaluate(() => window.installCalls), 0);
  await page.locator('#install-action').tap();
  assert.equal(await page.evaluate(() => window.installCalls), 1);
  await page.locator('#install').tap();
  assert.equal(await page.locator('#install-action').isVisible(), false);
  await page.locator('#install-close').tap();
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active);
  await page.reload();
  assert.equal(await page.locator('#install-panel').isVisible(), false);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  const manifest = await page.evaluate(async () => (await fetch('manifest.webmanifest')).json());
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.theme_color, '#131c26');
  assert.equal(manifest.background_color, '#131c26');
  for (const [scheme, color] of [['dark', '#131c26'], ['light', '#eef3f7']]) {
    await page.emulateMedia({ colorScheme: scheme });
    const colors = await page.evaluate(() => {
      const meta = [...document.querySelectorAll('meta[name="theme-color"]')].find(el => !el.media || matchMedia(el.media).matches);
      const sample = document.createElement('span');
      sample.style.color = meta.content;
      document.body.append(sample);
      const value = { theme: meta.content, bar: getComputedStyle(sample).color, background: getComputedStyle(document.body).backgroundColor };
      sample.remove();
      return value;
    });
    assert.equal(colors.theme, color);
    assert.equal(colors.bar, colors.background);
  }
  for (const icon of manifest.icons) {
    assert.equal(await page.evaluate(async src => {
      const image = new Image(); image.src = src; await image.decode(); return `${image.width}x${image.height}`;
    }, icon.src), icon.sizes);
  }
  await page.locator('#play').tap(); await page.locator('#begin').tap();
  await page.waitForFunction(() => window.dailyRed?.emulator, null, { timeout: 60000 });
  await sleep(8000);
  assert.equal(await page.locator('#capture, #record, #capture-result').count(), 0);
  await page.screenshot({ path: `${out}/playing.png` });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  // Cached ROM/core boot when offline, preserving the same practice URL.
  await page.context().setOffline(true);
  await page.reload();
  await page.locator('#play').tap(); await page.locator('#begin').tap();
  await page.waitForFunction(() => window.dailyRed?.emulator, null, { timeout: 60000 });
  await page.context().setOffline(false);
  await page.evaluate(() => dispatchEvent(new Event('appinstalled')));
  assert.equal(await page.locator('#install').isVisible(), false);
  assert.deepEqual(errors, []);
  const fallback = await browser.newPage();
  await fallback.addInitScript(() => {
    const native = window.matchMedia.bind(window);
    window.matchMedia = query => query === '(display-mode: standalone)'
      ? { matches: true, addEventListener() {} } : native(query);
  });
  await fallback.goto(`${server.url}/?lang=en`);
  assert.equal(await fallback.locator('#install').isVisible(), false);
  assert.equal(await fallback.locator('#install-panel').isVisible(), false);
  await page.close();
  await fallback.close();
  // Automatic SW update reloads when idle (title), never while choosing/playing.
  let swVersion = 'v-test-1';
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
  const updateServer = createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
    const file = join(ROOT, 'web', rel);
    try {
      let body = readFileSync(file);
      if (rel === 'sw.js') body = Buffer.from(body.toString('utf8').replace(/const CACHE = '[^']+';/, `const CACHE = 'dailyred-${swVersion}';`));
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => updateServer.listen(0, '127.0.0.1', resolve));
  const updateUrl = `http://127.0.0.1:${updateServer.address().port}`;
  try {
    const updater = await browser.newPage();
    await updater.goto(`${updateUrl}/?lang=es`);
    await updater.evaluate(() => navigator.serviceWorker.ready);
    await updater.goto(`${updateUrl}/?lang=es&v=2`);
    await updater.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 10000 });
    // While choosing/playing, an incoming SW update must wait instead of reloading.
    await updater.click('#play');
    await updater.evaluate(() => { window.__marker = 'before-update'; });
    swVersion = 'v-test-2';
    await updater.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg.update();
    });
    await updater.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting));
    assert.equal(await updater.evaluate(() => window.__marker), 'before-update', 'active session is never reloaded mid-flow');
    // Returning to title activates the waiting SW and reloads automatically.
    const reloaded = updater.waitForNavigation({ waitUntil: 'load', timeout: 15000 });
    await updater.click('#choice-back');
    await reloaded;
    assert.equal(await updater.evaluate(() => window.__marker), undefined, 'returning to title activates new SW and reloads automatically');
    await updater.close();
  } finally { updateServer.close(); }
  console.log('PASS: 3s invitation/reopen/native-event consumption; standalone; manifest/icons; offline real ROM boot; safe auto-update on new SW; mobile layout without capture/record controls; no page errors.');
} finally { await browser.close(); server.close(); }
