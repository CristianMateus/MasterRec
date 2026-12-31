import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { checkDancers } from './check-dancers.mjs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-gifts-'));
const port = '24967';
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../', import.meta.url), windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: port, MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
let browser;
try {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('server'); })]);
  browser = await chromium.launch({ channel: 'msedge', args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10000);
  const errors = [], lines = [], photos = [];
  await page.route('**/api/follower-photo', route => {
    photos.push(route.request().postDataJSON());
    return route.fulfill({ status: 404 });
  });
  page.on('pageerror', error => { errors.push(error.message); console.error(error); });
  await page.route('**/api/tts', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { available: true } });
    lines.push(route.request().postDataJSON().text);
    const wav = Buffer.alloc(8044);
    Buffer.from('52494646641f000057415645666d74201000000001000100401f0000803e00000200100064617461401f0000','hex').copy(wav);
    return route.fulfill({ contentType: 'audio/wav', body: wav });
  });
  await page.route('**/studio.mjs', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() +
      '\nwindow.holdTest = () => holdProgram(layouts.get("vertical"), currentScene());' });
  });
  await page.route('**/api/tiktok/chat', route => route.abort());
  await page.addInitScript(() => {
    const original = window.fetch;
    window.fetch = (url, options) => {
      if (url !== '/api/tiktok/chat') return original(url, options);
      return Promise.resolve(new Response(new ReadableStream({ start(controller) {
        window.sendTest = packet => controller.enqueue(new TextEncoder().encode(JSON.stringify(packet) + '\n'));
        window.sendTest({ state: 'connected' });
      } })));
    };
  });
  await page.goto('http://127.0.0.1:' + port);
  await page.waitForFunction(() => window.holdTest);
  const examples = await page.evaluate(checkDancers);
  await writeFile(join(folder, 'dancers.png'), Buffer.from(examples.split(',')[1], 'base64'));
  const click = selector => page.locator(selector).evaluate(element => element.click());
  assert.equal(await page.inputValue('#quick-voice'), 'off');
  await page.selectOption('#quick-voice', 'all');
  await click('#quick-silence');
  assert.equal(await page.inputValue('#quick-voice'), 'off');
  await click('[data-jump=live-monitor]');
  assert.equal(await page.isVisible('#live-source'), true);
  assert.equal(await page.isVisible('#live-extension'), false);
  assert.ok(await page.isVisible('#live-channel'));
  await page.fill('#live-channel', 'https://www.tiktok.com/@Nora/live?test=private');
  await page.click('#live-save');
  await page.fill('#live-channel', '@luna');
  await page.click('#live-save');
  await page.selectOption('#live-saved', 'nora');
  await page.click('#live-save');
  assert.equal(await page.locator('#live-saved option').count(), 2);
  await page.fill('#live-channel', 'otro canal');
  await page.click('#live-save');
  assert.match(await page.textContent('#live-saved-status'), /Revisa/);
  await page.reload();
  await page.waitForFunction(() => window.holdTest);
  assert.equal(await page.inputValue('#live-channel'), '@nora');
  assert.equal(await page.inputValue('#quick-voice'), 'off');
  assert.equal(await page.evaluate(() => typeof window.sendTest), 'undefined');
  await click('#live-forget');
  assert.equal(await page.inputValue('#live-channel'), '@luna');
  await click('#live-forget');
  assert.equal(await page.inputValue('#live-channel'), '');
  assert.equal(await page.evaluate(() => localStorage.getItem('masterrec-tiktok-channels')), null);
  await click('#open-sources');
  await click('[data-add=giftAlerts]');
  await page.waitForFunction(() => !document.querySelector('#gift-options').hidden);
  const visible = () => page.waitForFunction(() => {
    const canvases = [...document.querySelectorAll('.program-canvas')];
    return canvases.length === 2 && canvases.every(canvas => {
      const pixels = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      for (let i = 0; i < pixels.length; i += 16)
        if (pixels[i] === 255 && pixels[i+1] === 207 && pixels[i+2] === 128) return true;
      return false;
    });
  });
  await click('#gift-test');
  await visible();
  assert.deepEqual(lines, []);
  await click('#tts-gift');
  await click('#sources .source');
  await click('#gift-initials');
  assert.equal(await page.inputValue('#dancer-size'), '96');
  await page.locator('#dancer-size').evaluate(select => {
    select.value = '128';
    select.dispatchEvent(new Event('change'));
  });
  await page.locator('#gift-sample').evaluate(s => s.value = '12');
  await click('#gift-test');
  await page.waitForFunction(() => document.querySelector('#tts-status').textContent.includes('privado'));
  await visible();
  assert.deepEqual(lines, ['¡Muchas gracias por los regalos!']);
  for (const format of ['horizontal', 'vertical']) {
    await page.locator('[data-format=' + format + '] .program-canvas').screenshot({ path: join(folder, format + '.png') });
  }
  await page.waitForFunction(() => localStorage.getItem('masterrec-broadcast-project')?.includes('giftInitials'));
  const legacy = await page.evaluate(() => {
    const project = JSON.parse(localStorage.getItem('masterrec-broadcast-project'));
    delete project.direction;
    delete project.tts.gift;
    project.tts.monitor = false;
    return project;
  });
  assert.ok(JSON.stringify(legacy.scenes).includes('"giftInitials":true'));
  assert.ok(JSON.stringify(legacy.scenes).includes('"dancerSize":128'));
  await page.route('**/project-store.mjs', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('export async function loadProject() {',
      'export async function loadProject() { return ' + JSON.stringify(legacy) + ';') });
  });
  await page.reload();
  await page.waitForFunction(() => window.holdTest);
  assert.equal(await page.isChecked('#tts-gift'), false);
  assert.equal(await page.isChecked('#tts-monitor'), true);
  await click('#sources .source');
  assert.equal(await page.inputValue('#dancer-size'), '128');
  await page.evaluate(() => {
    window.holdTest();
    document.querySelector('#live-channel').value = '@synthetic';
    document.querySelector('#live-direct-connect').click();
    window.sendTest({ gift: { type: 'tiktok', name: 'Luna', giftName: 'Rosa', count: 3, photo: 'https://example.invalid/avatar' } });
  });
  await page.waitForSelector('#live-tts-prompt[open]');
  await page.keyboard.press('Escape');
  assert.equal(await page.inputValue('#quick-voice'), 'off');
  assert.equal(await page.isVisible('#tts-voice'), false);
  await visible();
  assert.equal(lines.length, 1);
  assert.deepEqual(photos, [{ url: 'https://example.invalid/avatar', platform: 'tiktok' }]);
  await page.click('[data-jump=live-monitor]');
  await page.click('#live-voice-settings');
  assert.ok(await page.isVisible('#quick-tts #tts-voice'));
  assert.equal(await page.locator('#audio-setup[open], #tools-tts').count(), 0);
  await page.screenshot({ path: join(folder, 'voice.png') });
  await page.click('[data-jump=live-monitor]');
  const movement = await page.evaluate(async () => {
    const rail = document.querySelector('#live-rail');
    const button = document.querySelector('#live-direct-connect');
    const position = () => [window.scrollY, rail.scrollTop, button.getBoundingClientRect().top];
    const start = position();
    let shift = 0;
    for (let i = 0; i < 60; i++) {
      window.sendTest({ comment: { name: 'Test', message: 'Prueba de desplazamiento ' + i,
        id: 'direct:1:test' + i }, receivedAt: Date.now() });
      await new Promise(resolve => requestAnimationFrame(resolve));
      shift = Math.max(shift, ...position().map((value, j) => Math.abs(value - start[j])));
    }
    return shift;
  });
  assert.equal(await page.locator('#tts-messages li').count(), 30);
  assert.ok(movement <= 1, 'Unexpected scroll shift in px: ' + movement);
  console.log('Maximum scroll and control movement (px)', movement);
  await click('#tts-gift');
  await page.selectOption('#quick-voice', 'all');
  await page.evaluate(() => {
    window.framesTest = [];
    requestAnimationFrame(function sample(now) {
      window.framesTest.push(now);
      if (now - window.framesTest[0] < 3000) requestAnimationFrame(sample);
    });
    for (let i = 0; i < 30; i++) window.sendTest({ gift: { type: 'tiktok', name: 'Luna', giftName: 'Sol', count: 1 } });
    window.sendTest({ comment: { name: 'Luna', message: 'Hola desde el chat', id: 'direct:1:1' } });
  });
  await page.waitForFunction(() => document.querySelector('#gift-status').textContent.includes('llena'));
  await page.waitForFunction(() => document.querySelector('#tts-messages').textContent.includes('Hola desde el chat'));
  await page.waitForFunction(() => document.querySelector('#quick-silence').getAttribute('aria-busy') === 'false', null, { timeout: 20000 });
  assert.ok(lines.includes('¡Muchas gracias por el regalo!'));
  assert.ok(lines.some(line => line.includes('Hola desde el chat')));
  assert.ok(lines.length <= 6);
  const ticks = await page.evaluate(() => window.framesTest);
  const gaps = ticks.slice(1).map((t,i) => t - ticks[i]).sort((a,b) => a-b);
  console.log('Edge animation frames, p95 and max interval (ms)', ticks.length, gaps[Math.floor(gaps.length*.95)], gaps.at(-1));
  assert.deepEqual(errors, []);
  console.log('OK H/V, preview, restore, held vertical, burst, chat', lines.length, folder);
} finally {
  await browser?.close();
  server.kill();
}
