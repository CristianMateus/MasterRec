import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-plaza-'));
const env = { ...process.env, MASTERREC_BROADCAST_PORT: '24976', AVATAR_STUDIO_PORT: '24977', MASTERREC_AVATAR_LINK_PORT: '24977',
  MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder };
const studio = spawn(process.execPath, ['--import', './tests/direct-provider.mjs', 'server.mjs'], {
  cwd: new URL('../', import.meta.url), env, windowsHide: true, stdio: ['ignore','pipe','inherit','ipc']
});
const avatar = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../../avatar-screen/', import.meta.url), env, windowsHide: true, stdio: ['ignore','pipe','inherit']
});
let browser;
try {
  await Promise.all([studio, avatar].map(server => Promise.race([once(server.stdout,'data'),
    once(server,'exit').then(() => { throw Error('server'); })])));
  browser = await chromium.launch({ channel: 'msedge', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  context.setDefaultTimeout(12000);
  const errors = [];
  context.on('page', page => page.on('pageerror', e => { console.error(e); errors.push(e.message); }));
  await context.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:')
    ? route.continue() : route.abort());
  const page = await context.newPage();
  const face = await context.newPage();
  const photo = 'https://synthetic.tiktokcdn.com/visitor-pp02.png';
  const latePhoto = 'https://synthetic.tiktokcdn.com/late-pp02.png';
  const invalidPhoto = 'https://example.invalid/invalid-pp02.png';
  let releaseLatePhoto;
  const lateGate = new Promise(resolve => { releaseLatePhoto = resolve; });
  const photoRequests = [];
  await page.addInitScript(() => {
    window.closedPlazaPhotos = 0;
    const close = ImageBitmap.prototype.close;
    ImageBitmap.prototype.close = function () {
      if (this.width === 83 && this.height === 45) window.closedPlazaPhotos++;
      return close.call(this);
    };
  });
  // Expose the real compositor only in this isolated page, without starting any output.
  await page.route('**/studio.mjs', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      window.samplePlaza = held => [...layouts.values()].map(layout => {
        const canvas = document.createElement('canvas');
        canvas.width = layout.format === 'horizontal' ? 960 : 540;
        canvas.height = layout.format === 'horizontal' ? 540 : 960;
        const ctx = canvas.getContext('2d');
        const labels = [];
        const photos = [];
        const limbs = [];
        const blooms = [];
        let eyes = 0;
        const drawImage = ctx.drawImage.bind(ctx);
        ctx.drawImage = (image, ...args) => {
          if (image instanceof ImageBitmap && image.width === 83 && image.height === 45) {
            const transform = ctx.getTransform();
            photos.push({ args, x: transform.e, y: transform.f });
          }
          drawImage(image, ...args);
        };
        const ellipse = ctx.ellipse.bind(ctx);
        ctx.ellipse = (x, y, rx, ...args) => {
          if (rx === .09) eyes++;
          if (rx === .22 && args[0] === .20) blooms.push(labels.at(-1));
          ellipse(x, y, rx, ...args);
        };
        let endpoint;
        const lineTo = ctx.lineTo.bind(ctx);
        ctx.lineTo = (x, y) => {
          endpoint = ctx.getTransform().transformPoint({ x, y }).toJSON();
          lineTo(x, y);
        };
        const stroke = ctx.stroke.bind(ctx);
        ctx.stroke = (...args) => {
          if (Math.abs(ctx.lineWidth - .21) < .0001 && endpoint) limbs.push(endpoint);
          stroke(...args);
        };
        const original = ctx.fillText.bind(ctx);
        ctx.fillText = (text, ...args) => {
          labels.push(text);
          original(text, ...args);
        };
        const previous = layout.program;
        try {
          if (held) holdProgram(layout, currentScene());
          draw(layout, ctx, false);
          const box = ordered(layout.format).find(source => source.kind === 'avatar')?.boxes[layout.format] ?? { y: 0, h: 0 };
          const top = Math.max(0, box.y) * canvas.height / 100;
          const bottom = Math.min(100, box.y + box.h) * canvas.height / 100;
          return [layout.format, { labels, photos, eyes, limbs, blooms, top, bottom }];
        } finally { layout.program = previous; }
      });
      window.observePlazaWindow = () => {
        const ctx = layouts.get('vertical').projector.context;
        const fillText = ctx.fillText.bind(ctx);
        window.plazaWindowVisits = [];
        ctx.fillText = (text, ...args) => {
          if (text === 'Nora') window.plazaWindowVisits.push(layouts.get('vertical').program?.scene.name ?? '');
          fillText(text, ...args);
        };
      };
    ` });
  });
  await face.goto('http://127.0.0.1:24977/?pin-controls=1&broadcast=1');
  await face.selectOption('#character', 'bunuelo-celestial');
  const samplePng = Buffer.from(await face.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 83;
    canvas.height = 45;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ff0055';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL().split(',')[1];
  }), 'base64');
  await page.route('**/api/follower-photo', async route => {
    const data = route.request().postDataJSON();
    photoRequests.push(data);
    if (data.url === latePhoto) await lateGate;
    if (data.url === photo || data.url === latePhoto) {
      await route.fulfill({ contentType: 'image/png', body: samplePng });
    } else {
      await route.continue();
    }
  });
  await page.goto('http://127.0.0.1:24976');
  const click = selector => page.locator(selector).evaluate(el => el.click());
  await page.click('#open-sources');
  await page.click('[data-add=avatar]');
  await page.waitForSelector('#avatar-controls[data-ready=true]');
  await click('#avatar-plaza summary');
  await click('#plaza-names');
  await click('#plaza-demo');
  await click('#plaza-h');
  await click('#plaza-v');
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#avatar-plaza canvas');
    return canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data.some(Boolean);
  });
  async function check(horizontal, vertical, held = false) {
    const frames = await page.evaluate(flag => window.samplePlaza(flag), held);
    assert.deepEqual(Object.fromEntries(frames.map(([format, frame]) => [format, frame.labels])), { horizontal, vertical });
  }
  await check([], []);
  assert.equal(photoRequests.length, 0);
  await page.click('[data-jump=live-monitor]');
  async function connect(name) {
    await page.fill('#live-channel', name);
    await page.click('#live-direct-connect');
    await page.click('#live-tts-skip');
  }
  const count = n => page.waitForFunction(value =>
    document.querySelector('#plaza-status').textContent.startsWith(value + ' de 6'), n);
  const send = (event, data) => studio.send({ event, data });
  const user = { id: '9007199254740995', nickname: 'Nora' };
  await connect('@synthetic');
  send('member', { user, action: 1 });
  await count(1);
  send('chat', { user: { ...user, avatarThumb: { urlList: [photo] } }, content: 'Hola', msgId: '12' });
  await page.waitForFunction(() => document.querySelector('#live-direct-status').textContent.includes('1 comentarios'));
  await check(['Nora'], ['Nora']);
  await page.waitForFunction(() => window.samplePlaza(false).every(([, frame]) => frame.photos.length === 1));
  const frames = await page.evaluate(() => window.samplePlaza(false));
  for (const [, { photos, limbs, top, bottom }] of frames) {
    assert.deepEqual(photos[0].args.slice(0, 4), [19, 0, 45, 45]);
    assert.ok(photos[0].y > bottom - (bottom - top) / 5);
    assert.equal(limbs.length, 4);
    const [leftFoot, leftHand, rightFoot, rightHand] = limbs;
    assert.ok(leftFoot.y > leftHand.y && rightFoot.y > rightHand.y);
    assert.ok(limbs.every(point => point.y < bottom));
  }
  await page.waitForFunction(before => window.samplePlaza(false).every(([, frame], i) =>
    Math.abs(frame.limbs[0].y - before[i][1].limbs[0].y) > 0.5), frames);
  const rejected = page.waitForResponse(r => r.url().endsWith('/api/follower-photo') && r.status() === 404);
  send('member', { user: { ...user, id: '9007199254740996', profilePictureUrl: invalidPhoto }, action: 1 });
  await rejected;
  await count(2);
  const pair = ['Nora', 'Nora'];
  await check(pair, pair, true);
  assert.ok((await page.evaluate(() => window.samplePlaza(true))).every(([, frame]) =>
    frame.photos.length === 1 && frame.eyes === 2 && frame.limbs.length === 8));
  await click('#plaza-v');
  await check(pair, []);
  await click('#plaza-v');
  await click('#plaza-h');
  await check([], pair);
  send('disconnected');
  await page.waitForFunction(() => document.querySelector('#plaza-status').textContent.includes('Reconectando'));
  await count(2);
  await check([], pair);
  const closedRose = {
    user: { id: '9007199254740998', nickname: 'Rosalía' },
    gift: { id: '5655', name: 'Rose', type: 1 }, giftId: '5655',
    groupId: '2201', repeatCount: 4
  };
  send('gift', { ...closedRose, repeatEnd: false, msgId: '2202' });
  send('chat', { user, content: 'Racha abierta', msgId: '2203' });
  await page.waitForFunction(() => document.querySelector('#live-direct-status').textContent.includes('2 comentarios'));
  await count(2);
  assert.ok((await page.evaluate(() => window.samplePlaza(false))).every(([, frame]) => frame.blooms.length === 0));
  send('gift', { ...closedRose, repeatEnd: true, msgId: '2204' });
  send('gift', { ...closedRose, repeatEnd: true, msgId: '2205' });
  await page.waitForFunction(() => window.samplePlaza(false).some(([format, frame]) =>
    format === 'vertical' && frame.blooms.length === 3));
  await check([], [...pair, 'Rosalía']);
  const bouquet = Object.fromEntries(await page.evaluate(() => window.samplePlaza(true)));
  assert.deepEqual(bouquet.vertical.blooms, ['Rosalía', 'Rosalía', 'Rosalía']);
  assert.deepEqual(bouquet.horizontal.blooms, []);
  await click('#plaza-h');
  const both = await page.evaluate(() => window.samplePlaza(false));
  assert.ok(both.every(([, frame]) => frame.blooms.length === 3 && frame.blooms.every(name => name === 'Rosalía')));
  await page.waitForFunction(() => window.samplePlaza(false).every(([, frame]) => frame.blooms.length === 0));
  await click('#plaza-h');
  await count(3);
  const lateRequest = page.waitForRequest(req => req.url().endsWith('/api/follower-photo') &&
    req.postDataJSON().url === latePhoto);
  send('member', { user: { ...user, id: '9007199254740997', profilePictureUrl: latePhoto }, action: 1 });
  await count(4);
  await lateRequest;
  assert.deepEqual(photoRequests, [photo, invalidPhoto, latePhoto].map(url => ({ url, platform: 'tiktok' })));
  await page.click('#live-direct-connect');
  await connect('@another');
  await count(0);
  await check([], []);
  send('chat', { user, content: 'Otra sala', msgId: '13' });
  await count(1);
  await check([], ['Nora']);
  releaseLatePhoto();
  await page.waitForFunction(() => window.closedPlazaPhotos === 2);
  assert.ok((await page.evaluate(() => window.samplePlaza(false))).every(([, frame]) => frame.photos.length === 0));

  const originalScene = await page.inputValue('#scenes');
  const originalName = await page.locator('#scenes option:checked').textContent();
  await click('#plaza-h');
  const opened = page.waitForEvent('popup');
  await page.click('.vertical-window:visible');
  const popup = await opened;
  await popup.waitForSelector('canvas', { state: 'attached' });
  await page.evaluate(() => window.observePlazaWindow());
  await page.waitForFunction(() => window.plazaWindowVisits.includes(''));
  await page.click('#new-scene');
  await page.fill('#scene-name', 'PP04 solo horizontal sin avatar');
  await page.setChecked('#scene-horizontal', true);
  await page.setChecked('#scene-vertical', false);
  await page.click('#scene-form [type=submit]');
  await page.waitForFunction(name => window.plazaWindowVisits.includes(name), originalName);
  await check([], ['Nora']);
  await popup.close();
  await page.waitForFunction(() => window.samplePlaza(false).every(([, frame]) => frame.labels.length === 0));
  await page.selectOption('#scenes', originalScene);
  await page.waitForFunction(() => window.samplePlaza(false).every(([, frame]) => frame.labels.includes('Nora')));
  await click('#plaza-h');
  await click('#plaza-v');
  await check([], []);
  await click('#plaza-h');
  await count(0);
  send('member', { user, action: 1 });
  await count(1);
  await check(['Nora'], []);
  await click('#plaza-bubbles');
  await click('#plaza-gestures');
  send('chat', { user, content: 'Excelente partida', msgId: '701' });
  await page.waitForFunction(() => window.samplePlaza(false).some(([, frame]) => frame.labels.includes('Excelente partida')));
  await check(['Nora', 'Excelente partida'], []);
  await click('#plaza-dismiss');
  await check(['Nora'], []);
  for (const msgId of ['712', '712', '713', '714']) send('share', { user, msgId });
  await page.waitForFunction(() => window.samplePlaza(false).some(([, frame]) => frame.labels.includes('×3')));
  await check(['Nora', '×3'], []);
  await click('#plaza-gestures');
  await check(['Nora'], []);
  await click('#plaza-clear');
  await count(0);
  await check([], [], true);
  await page.click('#live-direct-connect');
  assert.ok(await page.evaluate(() => !JSON.stringify(localStorage).includes('visitor-pp02')));
  assert.deepEqual(errors, []);
  console.log('OK plaza: H/V and both, private demo, photos, confirmed Rose, retry, room change, scene without Avatar Capture, retained vertical window, off and clear');
} finally {
  await browser?.close();
  studio.kill();
  avatar.kill();
}
