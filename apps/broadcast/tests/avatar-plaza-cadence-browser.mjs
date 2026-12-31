// Compare the real 1080 × 1920 projector with zero and six synthetic visitors.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cadence } from '../web/cadence.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-plaza-cadence-'));
const broadcastURL = 'http://127.0.0.1:24978';
const avatarURL = 'http://127.0.0.1:24979';
const env = {
  ...process.env, MASTERREC_BROADCAST_PORT: '24978', AVATAR_STUDIO_PORT: '24979',
  MASTERREC_AVATAR_LINK_PORT: '24979', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder
};
const studio = spawn(process.execPath, ['--import', './tests/direct-provider.mjs', 'server.mjs'], {
  cwd: new URL('../', import.meta.url), env, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit', 'ipc']
});
const avatar = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../../avatar-screen/', import.meta.url), env, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit']
});
let browser;
try {
  await Promise.all([[studio, broadcastURL], [avatar, avatarURL]].map(async ([server, url]) => {
    const [message] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit')]);
    assert.ok(String(message).includes(url), 'Expected server at ' + url);
  }));
  browser = await chromium.launch({ channel: 'msedge', args: [
    '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'
  ] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  context.setDefaultTimeout(15000);
  const errors = [];
  context.on('page', tab => tab.on('pageerror', error => errors.push(error.message)));
  await context.route('**/*', route => {
    const origin = new URL(route.request().url()).origin;
    return [broadcastURL, avatarURL].includes(origin) ? route.continue() : route.abort();
  });
  const face = await context.newPage();
  await face.goto(avatarURL + '/?pin-controls=1&broadcast=1');
  await face.selectOption('#character', 'bunuelo-celestial');
  const png = Buffer.from(await face.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#d43768';
    ctx.fillRect(0, 0, 96, 96);
    return canvas.toDataURL().split(',')[1];
  }), 'base64');
  const page = await context.newPage();
  await page.route('**/api/follower-photo', route => route.fulfill({ contentType: 'image/png', body: png }));
  await page.addInitScript(() => {
    const decode = window.createImageBitmap.bind(window);
    window.loadedPhotos = 0;
    window.createImageBitmap = async (...args) => {
      const image = await decode(...args);
      if (image.width === 96 && image.height === 96) window.loadedPhotos++;
      return image;
    };
  });
  await page.route('**/studio.mjs', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      const drawForCadence = draw;
      let sample;
      draw = function (layout, ctx, ...args) {
        if (!sample || ctx !== layout.projector?.context) return drawForCadence(layout, ctx, ...args);
        const start = performance.now();
        drawForCadence(layout, ctx, ...args);
        sample.push([start, performance.now() - start]);
      };
      window.measurePlaza = async milliseconds => {
        sample = [];
        await new Promise(resolve => setTimeout(resolve, milliseconds));
        const frames = sample;
        sample = undefined;
        return frames;
      };
    ` });
  });
  await page.goto(broadcastURL);
  await page.click('#open-sources');
  await page.click('[data-add=avatar]');
  await page.waitForSelector('#avatar-controls[data-ready=true]');
  const click = selector => page.locator(selector).evaluate(el => el.click());
  await click('#plaza-v');
  await click('#plaza-names');
  await page.click('[data-jump=live-monitor]');
  await page.fill('#live-channel', '@synthetic');
  await page.click('#live-direct-connect');
  await page.click('#live-tts-skip');
  await page.selectOption('[data-format=vertical] [data-field=quality]', '1080');
  const opened = page.waitForEvent('popup');
  await page.click('.vertical-window:visible');
  const popup = await opened;
  await popup.waitForFunction(() => {
    const canvas = document.querySelector('canvas');
    return canvas?.width === 1080 && canvas.height === 1920;
  });
  const count = n => page.waitForFunction(value =>
    document.querySelector('#plaza-status').textContent.startsWith(value + ' de 6'), n);
  const results = [];
  for (const visitors of [0, 6, 6, 0]) {
    await click('#plaza-clear');
    if (visitors) {
      const target = await page.evaluate(n => window.loadedPhotos + n, visitors);
      for (let id = 1; id <= visitors; id++) {
        studio.send({ event: 'member', data: {
          action: 1, user: { id: String(id), nickname: 'Visitante ' + id, profilePictureUrl: 'https://tiktokcdn.com/photo/' + id }
        } });
      }
      await page.waitForFunction(n => window.loadedPhotos === n, target);
    }
    await count(visitors);
    await popup.bringToFront();
    await new Promise(resolve => setTimeout(resolve, 2000));
    const frames = await page.evaluate(() => window.measurePlaza(10000));
    await count(visitors);
    const timing = cadence();
    const costs = [];
    for (const [time, cost] of frames) {
      timing.frame(time);
      costs.push(cost);
    }
    costs.sort((a, b) => a - b);
    const { count: framesDrawn, fps, p95, maxGap, gaps } = timing.finish();
    assert.ok(framesDrawn >= 200, 'Expected at least 200 composition frames in ten seconds');
    const result = { visitors, framesDrawn, fps, p95GapMs: p95, maxGapMs: maxGap, gapsAtLeast100ms: gaps,
      p50DrawMs: +costs[Math.ceil(costs.length * .5) - 1].toFixed(2),
      p95DrawMs: +costs[Math.ceil(costs.length * .95) - 1].toFixed(2) };
    results.push(result);
    console.log(JSON.stringify(result));
  }
  assert.equal(results.length, 4);
  assert.deepEqual(errors, []);
  console.log('Node ' + process.version + ' · Edge ' + browser.version() + ' · 1080 × 1920 · Ventana vertical · objetivo 30 FPS');
} finally {
  await browser?.close();
  studio.kill();
  avatar.kill();
}
