import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const cwd = fileURLToPath(new URL('../', import.meta.url));
const extension = join(cwd, 'tab-extension');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-tabs-'));
const server = spawn(process.execPath, ['server.mjs'], {
  cwd, windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: '24885', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
let browser, ctx;
try {
  await Promise.race([once(server.stdout, 'data'), once(server,'exit').then(() => { throw Error('server'); })]);
  ctx = await chromium.launchPersistentContext(join(folder, 'browser'), {
    channel: 'msedge', headless: true, permissions: [],
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension]
  });
  const worker = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker', { timeout: 10000 });
  const popup = await ctx.newPage();
  await popup.goto(new URL('popup.html', worker.url()).href);
  const target = await ctx.newPage();
  await target.goto('data:text/html,<title>Video</title><p>video</p>');
  const other = await ctx.newPage();
  await other.goto('data:text/html,<title>Other</title>');
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const p = await browser.newPage({ permissions: [] });
  p.setDefaultTimeout(10000);
  p.on('pageerror', err => console.error(err.message));
  await p.addInitScript(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const c = document.createElement('canvas');
      const stream = c.captureStream(10);
      stream.getVideoTracks()[0].getSettings = () => ({ displaySurface: 'browser' });
      setInterval(() => c.getContext('2d').fillRect(0,0,100,100),100);
      return stream;
    };
  });
  await p.goto('http://127.0.0.1:24885');
  await p.waitForSelector('#scenes option', { state: 'attached' });
  await p.click('[aria-controls=episodes]');
  await p.click('#ep-new');
  await p.click('#ep-add');
  await p.click('#ep-widgets button:text("+ Widget")');
  await p.click('#ep-widgets button:text("Ventana")');
  await p.click('#ep-widgets button:text("Vincular pestaña")');
  const code = await p.inputValue('.tab-pair input');
  await target.bringToFront();
  await popup.evaluate(code => {
    document.querySelector('input').value = code;
    document.querySelector('form').requestSubmit();
  }, code);
  await popup.waitForFunction(() => document.querySelector('[role=status]').textContent.length, null, {timeout:5000});
  assert.match(await popup.innerText('[role=status]'), /^Vinculada/);
  await p.waitForSelector('.tab-pair', { state:'detached' });
  await other.bringToFront();
  await p.click('#ep-prepare');
  await p.click('#ep-next');
  assert.equal(await other.evaluate(() => document.visibilityState), 'visible');
  await p.click('#ep-next');
  await target.waitForFunction(() => document.visibilityState === 'visible', null, { timeout:5000 });
  await p.waitForSelector('#ep-playback button:text("Ir a pestaña")');
  assert.equal(await target.title(), 'Video');
  assert.equal(ctx.pages().length, 4);
  console.log('OK · Second segment activated the existing tab in a separate temporary browser.');
} finally {
  await ctx?.close();
  await browser?.close();
  server.kill();
}
