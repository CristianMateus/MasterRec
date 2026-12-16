// Run with disposable Edge contexts, synthetic input and local servers only.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-avatar-'));
const children = [];
async function server(app, port) {
  const cwd = fileURLToPath(new URL('../../' + app + '/', import.meta.url));
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, AVATAR_STUDIO_PORT: '24880', MASTERREC_AVATAR_LINK_PORT: '24880',
      MASTERREC_BROADCAST_PORT: '24881', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
  });
  children.push(child);
  const url = 'http://127.0.0.1:' + port;
  const [data] = await Promise.race([once(child.stdout, 'data'), once(child, 'exit').then(() => { throw Error(app); })]);
  assert.ok(data.toString().includes(url));
  return url;
}

let browser;
try {
  const [studio, broadcast] = await Promise.all([server('avatar-screen', 24880), server('broadcast', 24881)]);
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const context = await browser.newContext({ permissions: [] });
  context.setDefaultTimeout(15000);
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
  await context.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:2488') ? route.continue() : route.abort());
  await context.addInitScript(() => {
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Test', 'NotAllowedError'); };
  });
  const avatar = await context.newPage();
  await avatar.goto(studio + '/?pin-controls=1&broadcast=1');
  await avatar.waitForTimeout(1000);
  assert.equal(context.pages().length, 1);
  const page = await context.newPage();
  await page.goto(broadcast);
  await page.waitForSelector('#scenes option', { state: 'attached' });
  await page.waitForSelector('#live-rail #avatar-controls[open]');
  assert.equal(await page.locator('#audio-setup [aria-labelledby=music-title]').count(), 1);
  const add = async () => {
    await page.click('#open-sources');
    await page.click('[data-add=avatar]');
    await page.waitForSelector('#avatar-controls[data-ready=true]');
  };
  await add();
  assert.ok(await page.isDisabled('#avatar-center'));
  const loop = page.getByRole('button', { name: 'Celebrar en bucle' });
  await loop.click();
  await page.waitForSelector('#avatar-effects [aria-pressed=true]');
  assert.equal(await loop.getAttribute('aria-pressed'), 'true');
  const opening = avatar.waitForEvent('popup');
  await avatar.click('#actions-window');
  const external = await opening;
  await external.waitForSelector('[data-reaction=celebrate].is-playing');
  await external.click('.live-stop');
  await page.waitForSelector('#avatar-stop:disabled');
  await page.getByRole('button', { name: 'Zoom una vez' }).click();
  await external.waitForSelector('[data-reaction=zoom].is-playing');
  await page.waitForSelector('#avatar-stop:disabled');
  await loop.click();
  await page.click('#avatar-stop');
  await external.waitForSelector('.live-stop:disabled');
  const gaming = page.getByRole('button', { name: 'Jugar PS5 en bucle' });
  if (await external.locator('[data-reaction=gaming]').count()) {
    await gaming.click();
    await external.waitForSelector('[data-reaction=gaming].is-playing');
    await page.click('#avatar-stop');
    await external.waitForSelector('.live-stop:disabled');
  } else {
    assert.equal(await gaming.count(), 0);
  }
  await page.getByRole('button', { name: 'DAMN. una vez' }).click();
  await external.waitForSelector('[data-reaction=damn].is-playing');
  await page.waitForSelector('#avatar-stop:disabled');
  await page.getByRole('button', { name: 'Laptop en bucle' }).click();
  await external.waitForSelector('[data-reaction=laptop].is-playing');
  await page.click('#avatar-stop');
  await external.waitForSelector('.live-stop:disabled');
  await page.click('#sources .source');
  await page.click('#remove');
  await page.waitForSelector('#avatar-controls[data-ready=false]');
  assert.ok(await loop.isDisabled());
  await add();
  assert.ok(await page.isDisabled('#avatar-stop'));
  await avatar.close();
  await page.waitForSelector('#avatar-controls[data-ready=false]');
  assert.deepEqual(errors, []);
  console.log('Avatar integrado, reacción temporal, bucle, parada, panel externo, reconexión y cierre correctos.');
} finally {
  await browser?.close();
  for (const child of children) child.kill();
}
