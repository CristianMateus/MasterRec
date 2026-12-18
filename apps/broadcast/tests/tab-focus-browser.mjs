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
  await popup.waitForFunction(() => !document.querySelector('button').disabled, null, {timeout:5000});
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
  await p.click('#ep-close');
  await p.click('#open-sources');
  await p.click('[data-add=nowPlaying]');
  await p.check('#song-auto');
  await p.click('#song-pair');
  await p.waitForSelector('#song-code:visible');
  const musicCode = await p.inputValue('#song-code');
  assert.match(musicCode, /^MR-MUSIC-24885-/);
  const music = await ctx.newPage();
  // Hold a parser-blocking script so pairing must work before the player is ready.
  let finishLoading;
  const blocked = new Promise(resolve => { finishLoading = resolve; });
  await music.route('**/*', async route => {
    if (route.request().url().endsWith('slow.js')) {
      await blocked;
      return route.fulfill({ contentType: 'application/javascript', body: '' });
    }
    return route.fulfill({ contentType: 'text/html', body:
      '<script src="/slow.js"></script><ytmusic-player-bar><span class="title">Prueba</span><span class="byline"><a>Artista</a></span></ytmusic-player-bar><video></video>' });
  });
  await music.goto('https://music.youtube.com/playlist?list=fixture', { waitUntil: 'commit' });
  await popup.reload();
  await music.bringToFront();
  const submitMusic = async code => {
    await popup.evaluate(value => {
      document.querySelector('input').value = value;
      document.querySelector('form').requestSubmit();
    }, code);
    await popup.waitForFunction(() => !document.querySelector('button').disabled);
  };
  await submitMusic('MR-MUSIC-24885-bad');
  assert.match(await popup.innerText('[role=status]'), /incompleto/);
  await submitMusic('MR-MUSIC-24885-' + crypto.randomUUID());
  assert.match(await popup.innerText('[role=status]'), /vencido/);
  await submitMusic(musicCode);
  assert.match(await popup.innerText('[role=status]'), /^Vinculada a Ahora suena/);
  assert.equal(await music.evaluate(() => document.readyState), 'loading');
  finishLoading();
  await music.waitForLoadState();
  await other.bringToFront();
  await p.waitForFunction(() => document.querySelector('#song-info').textContent.includes('en pausa'));
  assert.ok(await p.isHidden('#song-code'));
  // A synthetic DOM media element reports playback without loading any media.
  await music.evaluate(() => {
    const video = document.querySelector('video');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    video.srcObject = canvas.captureStream(5);
    video.muted = true;
    const draw = setInterval(() => ctx.fillRect(0, 0, 20, 20), 200);
    const timeout = new Promise((_, reject) => setTimeout(() => reject(Error('No synthetic frame')), 5000));
    return Promise.race([video.play(), timeout]).finally(() => clearInterval(draw));
  });
  await p.waitForFunction(() => document.querySelector('#song-info').textContent === 'Prueba · Artista');
  // Search temporarily replaces the player bar and adds an unrelated video.
  await music.evaluate(() => {
    history.pushState(null, '', '/search?q=fixture');
    const player = document.createElement('ytmusic-player');
    player.append(document.querySelector('video'));
    document.body.prepend(document.createElement('video'), player);
    document.querySelector('.title').textContent = '';
  });
  await p.waitForFunction(() => document.querySelector('#song-help').textContent.includes('Reconectando'));
  assert.equal(await p.textContent('#song-info'), 'Prueba · Artista');
  await p.waitForFunction(() => document.querySelector('#song-info').textContent.includes('Esperando respuesta'));
  await p.waitForTimeout(5000);
  assert.ok(await p.isHidden('#song-code'));
  assert.match(await p.textContent('#song-help'), /Reconectando/);
  // Drop exactly one local acknowledgment. The next poll must reuse the key.
  await worker.evaluate(() => {
    const original = self.fetch;
    self.fetch = (url, init) => {
      if (JSON.parse(init.body).action === 'ack') {
        self.fetch = original;
        throw new TypeError('Synthetic transport failure');
      }
      return original(url, init);
    };
  });
  await music.evaluate(() => {
    history.pushState(null, '', '/watch?v=synthetic');
    document.querySelector('.title').textContent = 'Segunda prueba';
  });
  await p.waitForFunction(() => document.querySelector('#song-info').textContent === 'Segunda prueba · Artista', null, { timeout: 18000 });
  assert.equal(await other.evaluate(() => document.visibilityState), 'visible');
  await music.evaluate(() => document.querySelector('ytmusic-player video').pause());
  await p.waitForFunction(() => document.querySelector('#song-info').textContent.includes('en pausa'));
  await p.uncheck('#song-auto');
  assert.equal(await p.textContent('#song-info'), 'Sin canción');
  await p.click('#live-monitor summary');
  await p.click('#live-pair');
  await p.waitForSelector('#live-code:visible');
  const liveCode = await p.inputValue('#live-code');
  const live = await ctx.newPage();
  await live.route('**/*', route => route.fulfill({contentType:'text/html', body:
    '<div data-e2e="chat-message"><b data-e2e="message-owner-name">Ana</b><span data-e2e="message-text">Anterior</span></div>'}));
  await live.goto('https://www.tiktok.com/@fixture/live');
  await popup.reload();
  await live.bringToFront();
  await submitMusic(liveCode);
  await p.waitForFunction(() => document.querySelector('#live-info').textContent.includes('Pestaña conectada'));
  await live.evaluate(() => {
    document.querySelector('span').textContent = 'Voto 1';
    document.body.insertAdjacentHTML('beforeend','<div data-e2e="follow-message"><b data-e2e="message-owner-name">Luis</b></div>');
  });
  await p.waitForFunction(() => document.querySelector('#live-info').textContent.includes('2 eventos'));
  assert.match(await p.innerText('#live-recent'), /Voto 1/);
  assert.doesNotMatch(await p.innerText('#live-recent'), /Anterior/);
  await p.click('#live-unlink');
  console.log('OK · Music metadata across profiles, pause, focus and disconnect.');
} finally {
  await ctx?.close();
  await browser?.close();
  server.kill();
}
