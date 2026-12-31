import { englishStudio, openPanel, simulate } from "../../avatar-screen/test-navigation.mjs";
import { useLegacyTikTok } from './legacy-tiktok.mjs';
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
const extensionBrowser = process.env.MASTERREC_TEST_EXTENSION_BROWSER || 'msedge';
const dashboardBrowser = process.env.MASTERREC_TEST_DASHBOARD_BROWSER || extensionBrowser;
const minimized = process.argv.includes('--minimized');
const background = minimized || process.argv.includes('--background') || process.argv.includes('--dashboard-background');
const nativeTimers = [
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'
];
const folder = await mkdtemp(join(tmpdir(), 'masterrec-tabs-'));
const server = spawn(process.execPath, ['server.mjs'], {
  cwd, windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: '24885', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
const avatarServer = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../../avatar-screen/', import.meta.url), windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, AVATAR_STUDIO_PORT: '24895', MASTERREC_BROADCAST_PORT: '24885' }
});
const avatarReady = Promise.race([once(avatarServer.stdout, 'data'),
  once(avatarServer,'exit').then(() => { throw Error('avatar server'); })]);
let browser, ctx;
try {
  await Promise.all([avatarReady, Promise.race([
    once(server.stdout, 'data'), once(server,'exit').then(() => { throw Error('server'); })
  ])]);
  ctx = await chromium.launchPersistentContext(join(folder, 'browser'), {
    channel: extensionBrowser, headless: !minimized, permissions: [],
    ignoreDefaultArgs: [
      ...(extensionBrowser === 'chrome' ? ['--disable-extensions'] : []),
      ...(minimized ? nativeTimers : [])
    ],
    args: extensionBrowser === 'chrome' ? ['--enable-unsafe-extension-debugging'] :
      ['--disable-extensions-except=' + extension, '--load-extension=' + extension]
  });
  let extensionId;
  if (extensionBrowser === 'chrome') {
    const cdp = await ctx.browser().newBrowserCDPSession();
    ({ id:extensionId } = await cdp.send('Extensions.loadUnpacked', { path:extension }));
    await cdp.detach();
  }
  const worker = ctx.serviceWorkers().find(item => !extensionId || new URL(item.url()).hostname === extensionId) ??
    await ctx.waitForEvent('serviceworker', { timeout: 10000,
      predicate:item => !extensionId || new URL(item.url()).hostname === extensionId });
  const popup = await ctx.newPage();
  await popup.goto(new URL('popup.html', worker.url()).href);
  const target = await ctx.newPage();
  await target.goto('data:text/html,<title>Video</title><p>video</p>');
  const other = await ctx.newPage();
  await other.goto('data:text/html,<title>Other</title>');
  browser = await chromium.launch({
    channel: dashboardBrowser, headless: !minimized, args:['--mute-audio'],
    ignoreDefaultArgs: background ? nativeTimers : []
  });
  const dashboard = await browser.newContext({ permissions: [] });
  const p = await dashboard.newPage();
  let tikfinitySocket;
  await p.routeWebSocket('ws://localhost:21213/', socket => { tikfinitySocket = socket; });
  const spoken = [];
  await p.route('**/api/tts', route => {
    if (route.request().method() === 'GET') return route.fulfill({json:{available:true,voice:'Test'}});
    spoken.push(route.request().postDataJSON().text);
    if (spoken.at(-1)==='Fallo simulado') return route.fulfill({status:503,json:{message:'Sin voz'}});
    const wav = Buffer.alloc(1644);
    wav.write('RIFF'); wav.writeUInt32LE(1636,4); wav.write('WAVEfmt ',8);
    wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
    wav.writeUInt32LE(8000,24); wav.writeUInt32LE(16000,28);
    wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(1600,40);
    return route.fulfill({contentType:'audio/wav',body:wav});
  });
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
  if (minimized) await p.addInitScript(() => {
    const schedule = window.setInterval;
    window.setInterval = (fn, ms, ...args) => schedule(
      fn?.name === 'requestSong' ? () => { if (!window.delayReaderPolling) fn(); } : fn, ms, ...args);
  });
  await useLegacyTikTok(p);
  await p.goto('http://127.0.0.1:24885');
  await p.waitForSelector('#scenes option', { state: 'attached' });
  await p.click('[aria-controls=episodes]');
  await p.click('#ep-new');
  await p.click('#ep-add');
  await p.fill('#ep-create-name','Nuevo segmento');
  await p.fill('#ep-create-detail','Descripción privada');
  await p.click('#ep-confirm');
  await p.click('#ep-shared > summary');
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
  assert.ok(await p.isDisabled('#song-volume'));
  const attachPlayer = () => music.evaluate(() => {
    const player = document.createElement('ytmusic-player');
    player.append(document.querySelector('video'));
    document.body.append(player);
  });
  await attachPlayer();
  const second = await ctx.newPage();
  await second.route('**/*', route => route.fulfill({contentType:'text/html',body:'<ytmusic-player><video></video></ytmusic-player>'}));
  await second.goto('https://music.youtube.com/watch?v=other');
  await other.bringToFront();
  const level = value => p.waitForFunction(n => document.querySelector('#song-level').value === n + '%',value);
  const setLevel = async value => {
    await p.locator('#song-volume').evaluate((slider,n) => {
      slider.value = n;
      slider.dispatchEvent(new Event('input'));
      slider.dispatchEvent(new Event('change'));
    },value);
    await music.waitForFunction(n => document.querySelector('ytmusic-player video').volume === n/100,value);
  };
  await level(100);
  await setLevel(0);
  await setLevel(100);
  await setLevel(37);
  await p.click('#song-mute');
  await p.waitForFunction(() => document.querySelector('#song-mute').textContent === 'Activar sonido');
  assert.ok(await music.locator('video').evaluate(v=>v.muted));
  await p.click('#song-mute');
  await music.waitForFunction(() => !document.querySelector('video').muted);
  assert.equal(await music.locator('video').evaluate(v=>v.volume),0.37);
  await music.locator('video').evaluate(v=>{v.volume=0.62; v.muted=true;});
  await level(62);
  assert.equal(await p.textContent('#song-mute'),'Activar sonido');
  assert.deepEqual(await second.locator('video').evaluate(v=>[v.volume,v.muted]),[1,false]);
  await second.close();
  await music.reload();
  await attachPlayer();
  await level(100);
  await setLevel(43);
  console.log('OK · Music volume, mute, restoration, external changes, isolated tabs and reload.');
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
  await music.evaluate(() => {
    const queue = document.createElement('ytmusic-player-queue');
    for (let i=0; i<14; i++) {
      const row = document.createElement('ytmusic-player-queue-item');
      if (i===1) row.setAttribute('selected','');
      row.innerHTML = '<span class="song-title">' + (i===1?'Prueba':'Tema '+i) + '</span><span class="byline">Grupo</span>';
      queue.append(row);
    }
    document.body.append(queue);
  });
  await p.waitForFunction(() => document.querySelector('#song-next').textContent.includes('Tema 2'));
  await p.click('#open-sources');
  await p.click('[data-add=songRequests]');
  await p.fill('#request-title','Petición manual');
  await p.click('#request-form button');
  await p.click('[aria-controls="music-screen"]');
  await p.selectOption('#song-content','youtube');
  assert.equal(await p.locator('#request-upcoming li').count(),10);
  assert.equal(await p.locator('#request-upcoming').evaluate(list => Math.round(list.clientHeight / list.firstElementChild.offsetHeight)),3);
  assert.ok(await p.locator('#request-upcoming').evaluate(list => list.scrollHeight > list.clientHeight));
  await music.evaluate(() => document.querySelector('ytmusic-player-queue-item[selected]').nextElementSibling.remove());
  await p.waitForFunction(() => document.querySelector('#request-upcoming li')?.textContent.includes('Tema 3'));
  await p.selectOption('#song-content','none');
  await p.click('[aria-controls="music-orders"]');
  assert.match(await p.innerText('#request-list'), /Petición manual/);
  assert.ok(!await p.evaluate(() => localStorage.getItem('masterrec-broadcast-project').includes('Tema 3')));
  // Search temporarily replaces the player bar and adds an unrelated video.
  await music.evaluate(() => {
    history.pushState(null, '', '/search?q=fixture');
    const player = document.createElement('ytmusic-player');
    player.append(document.querySelector('video'));
    document.body.prepend(document.createElement('video'), player);
    document.querySelector('.title').textContent = '';
  });
  await p.waitForFunction(() => document.querySelector('#song-help').textContent.includes('Reconectando'));
  assert.ok(await p.isDisabled('#song-volume'));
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
  await level(43);
  await setLevel(54);
  assert.equal(await music.locator('video').first().evaluate(v=>v.volume),1);
  assert.equal(await other.evaluate(() => document.visibilityState), 'visible');
  // Keep both capabilities active. Hold one music reply longer than the chat deadline.
  await p.click('#goal-new');
  await p.fill('#goal-form [name=title]', 'Reto inicial');
  await p.fill('#goal-form [name=hold]', '0');
  await p.click('#goal-form [type=submit]');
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
  await live.evaluate(() => document.body.insertAdjacentHTML('beforeend',
    '<div data-e2e="live-viewer-count">3</div><div data-e2e="live-like-count">1.2K</div><div hidden data-e2e="viewer-count">50</div>'));
  await p.waitForFunction(() => document.querySelector('#goal-list strong').textContent.includes('3 / 3'));
  assert.match(await p.textContent('#live-stats'), /Likes · ≈1200/);
  const avatarLikes = () => fetch('http://127.0.0.1:24885/avatar-likes', {
    headers: { 'x-masterrec-link': 'receiver' }
  }).then(response => response.json());
  assert.equal((await avatarLikes()).total, undefined);
  assert.equal((await avatarLikes()).estimate, 1200);
  const avatar = await browser.newPage();
  avatar.setDefaultTimeout(10000);
  await avatar.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:24895/')
    ? route.continue() : route.abort());
  await englishStudio(avatar);
  await avatar.goto('http://127.0.0.1:24895/?pin-controls=1&broadcast=1');
  await avatar.selectOption('#character','bunuelo-celestial');
  await openPanel(avatar, "settings");
  await avatar.check('#broadcast-likes');
  await avatar.waitForFunction(() => document.querySelector('#broadcast-likes-status').textContent.includes('≈1200'));
  assert.match(await avatar.textContent('#like-count'), /^0 /);
  await p.click('#goal-list .primary');
  assert.match(await p.textContent('#goal-list strong'), /3 \/ 5/);
  await live.evaluate(() => {
    document.querySelector('[data-e2e=live-viewer-count]').remove();
    document.querySelector('[data-e2e=live-like-count]').textContent = '125';
  });
  await p.waitForFunction(() => document.querySelector('#live-stats').textContent.includes('Likes · 125'));
  assert.equal((await avatarLikes()).total, 125);
  await avatar.waitForFunction(() => document.querySelector('#active-form').textContent === 'Super Saiyajin');
  assert.match(await avatar.textContent('#like-count'), /^125 /);
  await simulate(avatar, "reset");
  await live.evaluate(() => document.querySelector('[data-e2e=live-like-count]').textContent = '140');
  await avatar.waitForFunction(() => document.querySelector('#like-count').textContent.startsWith('15 /'));
  await avatar.close();
  assert.equal((await fetch('http://127.0.0.1:24885/avatar-likes')).status, 403);
  assert.match(await p.textContent('#goal-list strong'), /3 \/ 5/);
  await p.click('#open-sources');
  await p.selectOption('#source-scope', 'both');
  await p.click('[data-add=followers]');
  await p.evaluate(() => {
    const original = CanvasRenderingContext2D.prototype.drawImage;
    window.followerCardFormats = new Set();
    CanvasRenderingContext2D.prototype.drawImage = function(image, ...rest) {
      const format = this.canvas.closest('[data-format]')?.dataset.format;
      if (image instanceof OffscreenCanvas && image.width === 640 && image.height === 148 &&
          this.canvas.matches('.program-canvas') && format) window.followerCardFormats.add(format);
      return original.call(this, image, ...rest);
    };
  });
  await p.evaluate(() => document.querySelector('#follower-test').click());
  await p.waitForFunction(() => window.followerCardFormats.has('horizontal') && window.followerCardFormats.has('vertical'));
  assert.match(await p.textContent('#follower-status'), /Prueba/);
  await live.evaluate(() => document.body.insertAdjacentHTML('beforeend','<div id="audience">4</div>'));
  await live.bringToFront();
  assert.ok(await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active:true, currentWindow:true });
    return chrome.tabs.sendMessage(tab.id,{pick:'viewers'},{frameId:0});
  }));
  await live.click('#audience');
  await p.waitForFunction(() => document.querySelector('#goal-list strong').textContent.includes('4 / 5'));
  await live.evaluate(() => document.querySelector('#audience').textContent='2');
  await p.waitForFunction(() => document.querySelector('#goal-list strong').textContent.includes('2 / 5'));
  await worker.evaluate(() => {
    const original = chrome.tabs.sendMessage.bind(chrome.tabs);
    chrome.tabs.sendMessage = async (...args) => {
      if (args[1] === 'song') {
        chrome.tabs.sendMessage = original;
        self.musicPending = true;
        await new Promise(resolve => { self.finishMusic = resolve; });
        self.musicPending = false;
      }
      return original(...args);
    };
  });
  for (let i=0;i<60 && !await worker.evaluate(()=>self.musicPending);i++) await p.waitForTimeout(100);
  assert.ok(await worker.evaluate(()=>self.musicPending));
  await live.evaluate(() => {
    document.querySelector('span').textContent = 'Voto 1';
    document.body.insertAdjacentHTML('beforeend','<div data-e2e="follow-message"><b data-e2e="message-owner-name">Luis</b></div>');
  });
  await p.waitForFunction(() => document.querySelector('#live-info').textContent.includes('2 eventos'));
  assert.match(await p.innerText('#live-recent'), /Voto 1/);
  await p.waitForFunction(()=>document.querySelector('#tts-messages').textContent.includes('Voto 1'));
  assert.ok(await worker.evaluate(()=>self.musicPending));
  await worker.evaluate(()=>self.finishMusic());
  await music.evaluate(() => document.querySelector('.title').textContent = 'Con chat activo');
  await p.waitForFunction(() => document.querySelector('#song-info').textContent.includes('Con chat activo'));
  assert.doesNotMatch(await p.innerText('#live-recent'), /Anterior/);
  await live.evaluate(() => { document.body.innerHTML = document.body.innerHTML; });
  await p.waitForTimeout(1400);
  assert.match(await p.innerText('#live-info'), /2 eventos/);
  await live.evaluate(() => document.body.insertAdjacentHTML('beforeend',
    '<div data-e2e="social-message"><b data-e2e="user-name">Luis</b> ahora te sigue</div>'));
  await p.waitForTimeout(400);
  assert.match(await p.innerText('#live-activity'), /Seguidores · 1/);
  await p.evaluate(() => {
    document.querySelector('#tts').open = true;
  });
  await p.selectOption('#quick-voice', 'fixed');
  const say = text => live.evaluate(value => { document.querySelector('span').textContent = value; },text);
  await say('p.u.t.4');
  await p.waitForFunction(() => document.querySelector('#tts-messages li button')?.textContent==='Filtrado');
  assert.deepEqual(spoken,[]);
  await say('¡Hola!');
  await p.waitForFunction(() => document.querySelector('#tts-status').textContent.includes('Listo para leer'));
  await p.waitForTimeout(1800);
  assert.deepEqual(spoken,['Hola']);
  await say('Gracias');
  await p.waitForTimeout(1200);
  assert.deepEqual(spoken,['Hola']);
  await live.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend','<div data-e2e="chat-message"><b data-e2e="chat-message-user-name">Sara</b><span data-e2e="chat-message-content">Mensaje nuevo del chat</span></div>');
  });
  await p.waitForFunction(()=>document.querySelector('#tts-messages').textContent.includes('Mensaje nuevo del chat'));
  assert.match(await p.textContent('#tts-messages li:first-child'),/Lectura manual/);
  await p.click('#tts-messages li:first-child button');
  await p.waitForFunction(()=>document.querySelector('#quick-silence').getAttribute('aria-busy') === 'false');
  assert.deepEqual(spoken,['Hola','Mensaje nuevo del chat']);
  await p.selectOption('#quick-voice','all');
  assert.equal(await p.inputValue('#quick-voice'), 'all');
  await live.evaluate(() => {
    for (const [index, text] of ['Qué buena partida hoy','h1ju3put4','Vamos por otra ronda','Visita www.ejemplo.com'].entries()) {
      const row = document.querySelector('[data-e2e=chat-message]').cloneNode(true);
      row.querySelector('b').textContent = 'Cuenta de prueba ' + index;
      row.querySelector('span').textContent = text;
      document.body.append(row);
    }
  });
  await p.waitForFunction(()=>document.querySelector('#tts-messages').textContent.includes('Vamos por otra ronda'));
  await p.waitForFunction(()=>document.querySelector('#quick-silence').getAttribute('aria-busy') === 'false');
  assert.deepEqual(spoken.slice(2),['Qué buena partida hoy','Vamos por otra ronda']);
  await live.evaluate(() => {
    for (const [index, text] of ['Fallo simulado','Seguimos 👋'].entries()) {
      const row = document.querySelector('[data-e2e=chat-message]').cloneNode(true);
      row.querySelector('b').textContent = 'Otra cuenta ' + index;
      row.querySelector('span').textContent = text;
      document.body.append(row);
    }
  });
  await p.waitForFunction(()=>document.querySelector('#tts-timing').textContent.includes('Errores de voz'));
  await p.waitForFunction(()=>document.querySelector('#quick-silence').getAttribute('aria-busy') === 'false');
  assert.deepEqual(spoken.slice(-2),['Fallo simulado','Seguimos']);
  await p.click('#quick-silence');
  assert.equal(await p.inputValue('#quick-voice'),'off');
  const start = Date.now();
  await live.evaluate(()=>{
    const rows = document.createDocumentFragment();
    for (let i=0;i<24;i++) {
      const row = document.querySelector('[data-e2e=chat-message]').cloneNode(true);
      row.querySelector('span').textContent = 'Ráfaga '+i;
      rows.append(row);
    }
    document.body.append(rows);
  });
  await p.waitForFunction(()=>document.querySelector('#tts-messages').textContent.includes('Ráfaga 23'));
  console.log('24 comentarios hasta la lista (ms)',Date.now()-start);
  assert.equal(await p.locator('#tts-messages li').filter({hasText:'Ráfaga'}).count(),24);
  await music.evaluate(() => document.querySelector('ytmusic-player video').pause());
  await p.waitForFunction(() => document.querySelector('#song-info').textContent.includes('en pausa'));
  if (minimized) await music.evaluate(() => document.querySelector('ytmusic-player video').play());
  else {
    await music.close();
    await p.waitForFunction(() => document.querySelector('#song-volume').disabled);
    const reopened = await ctx.newPage();
    await reopened.route('**/*',route=>route.fulfill({contentType:'text/html',
      body:'<ytmusic-player><video></video></ytmusic-player><script>document.querySelector("video").volume=.29</script>'}));
    await reopened.goto('https://music.youtube.com/watch?v=reopened');
    await level(29);
    await p.click('#song-mute');
    await reopened.waitForFunction(()=>document.querySelector('video').muted);
    await p.locator('[aria-controls=now-playing]').evaluate(el=>el.click());
    await p.uncheck('#song-auto');
    await reopened.close();
    assert.ok(await p.isDisabled('#song-mute') && await p.isDisabled('#song-volume'));
    assert.equal(await p.textContent('#song-info'), 'Sin canción');
  }
  // The popup is closed, another tab is selected, and the reader misses several polls.
  await popup.close();
  await other.bringToFront();
  const liveId = await worker.evaluate(async () => {
    const {links} = await chrome.storage.session.get('links');
    const item = links.find(([,v])=>v.tiktok)[1];
    const tab = await chrome.tabs.get(item.tabId);
    if (tab.autoDiscardable || tab.active) throw Error('Expected protected background LIVE');
    const original = chrome.tabs.sendMessage.bind(chrome.tabs);
    let failures = 4;
    chrome.tabs.sendMessage = async (...args) => {
      if (args[1]?.readLive && failures-- > 0) throw Error('temporary failure');
      return original(...args);
    };
    return item.tabId;
  });
  await p.waitForFunction(()=>document.querySelector('#live-info').textContent.includes('Reconectando'));
  await p.waitForFunction(()=>document.querySelector('#live-info').textContent.includes('Pestaña conectada'));
  await live.reload();
  await other.bringToFront();
  await p.waitForTimeout(1600);
  if (process.argv.includes('--background')) {
    await p.waitForTimeout(65000);
    assert.match(await p.textContent('#live-info'),/Pestaña conectada/);
    assert.equal(await worker.evaluate(async id=>(await chrome.tabs.get(id)).active,liveId),false);
  }
  await p.check('#tts-join');
  await p.check('#tts-follow');
  assert.equal(await p.isChecked('#tts-names'),false);
  await p.check('#tts-names');
  await p.selectOption('#quick-voice','all');
  const marker = spoken.length;
  await say('P U H y ta');
  const rejected = p.locator('#tts-messages li').filter({hasText:'P U H y ta'}).locator('button');
  await rejected.waitFor({state:'attached'});
  assert.equal(await rejected.textContent(),'Filtrado');
  assert.ok(await rejected.isDisabled());
  await say('Comentario desde otra pestaña');
  await p.waitForFunction(()=>document.querySelector('#tts-messages').textContent.includes('Comentario desde otra pestaña'));
  await p.waitForFunction(()=>document.querySelector('#quick-silence').getAttribute('aria-busy') === 'false');
  await live.evaluate(()=>document.body.insertAdjacentHTML('beforeend',
    '<div data-e2e="social-message"><b data-e2e="user-name">Luna</b> se unió al LIVE</div>'+
    '<div data-e2e="social-message"><b data-e2e="user-name">Sol</b> joined</div>'+
    '<div data-e2e="follow-message"><b data-e2e="user-name">Marta</b></div>'));
  await p.waitForFunction(()=>document.querySelector('#live-recent').textContent.includes('Se unió al LIVE'));
  await p.waitForFunction(()=>document.querySelector('#quick-silence').getAttribute('aria-busy') === 'false');
  assert.deepEqual(spoken.slice(marker),['Comentario desde otra pestaña','Luna se unió al directo.','¡Nuevo seguidor! Gracias, Marta.']);
  assert.doesNotMatch(await p.textContent('#tts-messages'), /Luna|Marta|Anterior/);
  assert.equal(await worker.evaluate(async id=>(await chrome.tabs.get(id)).active,liveId),false);
  let expectedSpeech = marker + 3;
  if (background) {
    await p.evaluate(() => {
      document.querySelector('#tts').open = false;
      document.querySelector('#live-monitor').open = false;
    });
    const focus = await dashboard.newCDPSession(p);
    await focus.send('Emulation.setFocusEmulationEnabled', {enabled:false});
    if (!minimized) {
      const musicControls = await dashboard.newPage();
      await musicControls.goto('data:text/html;charset=utf-8,' + encodeURIComponent('<title>Controles de música de prueba</title><button>Cambiar canción</button>'));
      await musicControls.bringToFront();
      await musicControls.getByRole('button', {name:'Cambiar canción'}).click();
      await p.waitForFunction(() => !document.hasFocus(), null, {polling:250});
      // The synthetic author also sent the previous comment. Respect the configured cooldown.
      await p.waitForTimeout(Number(await p.inputValue('[data-tts-limit="cooldown"]')) * 1000 + 100);
      const text = 'Voz con Broadcast en segundo plano';
      const synthesis = p.waitForResponse(resp => resp.url().endsWith('/api/tts') &&
        resp.request().method() === 'POST' && resp.request().postDataJSON().text === text && resp.ok());
      await say(text);
      await synthesis;
      await p.waitForFunction(() => !document.hasFocus() && document.querySelector('#quick-silence').getAttribute('aria-busy') === 'false' &&
        document.querySelector('#tts-status').textContent === 'Listo para leer.', null, {polling:250});
      assert.equal(spoken.at(-1), text);
      expectedSpeech++;
      await musicControls.close();
      console.log('OK · Chrome finished TTS with Broadcast out of focus and the music tab active.');
    }
    if (minimized) {
      const readerWindow = await worker.evaluate(async tabId => (await chrome.tabs.get(tabId)).windowId, liveId);
      const cdp = await browser.newBrowserCDPSession();
      const {targetInfo} = await focus.send('Target.getTargetInfo');
      const {windowId} = await cdp.send('Browser.getWindowForTarget', {targetId: targetInfo.targetId});
      const setReaderState = state => worker.evaluate(async ({windowId,state}) => {
        await chrome.windows.update(windowId,{state});
        return (await chrome.windows.get(windowId)).state;
      },{windowId:readerWindow,state});
      await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'minimized'}});
      try {
        assert.equal(await setReaderState('minimized'),'minimized');
        assert.equal((await cdp.send('Browser.getWindowBounds',{windowId})).bounds.windowState,'minimized');
        // Exercise delayed renderer timers without waiting for intensive Chrome throttling.
        await p.evaluate(() => {
          const original = window.setTimeout;
          window.setTimeout = (fn, ms, ...args) => original(fn,
            typeof fn === 'function' && fn.toString().includes('poll(current)') ? 60000 : ms, ...args);
          window.delayReaderPolling = true;
          window.restoreReaderTimers = () => {
            window.setTimeout = original;
            window.delayReaderPolling = false;
          };
        });
        await p.waitForTimeout(1200); // Let any already scheduled page poll complete.
        const minimizedText = 'El lector sigue conectado con ambas ventanas minimizadas';
        const played = p.waitForResponse(resp => resp.url().endsWith('/api/tts') &&
          resp.request().method() === 'POST' && resp.request().postDataJSON().text === minimizedText && resp.ok());
        await say(minimizedText);
        await music.evaluate(() => document.querySelector('.title').textContent = 'Canción de prueba en segundo plano');
        await played;
        await p.waitForFunction(() => document.querySelector('#song-info').textContent.startsWith('Canción de prueba en segundo plano'),
          null, {polling:250});
        await p.waitForFunction(() => document.querySelector('#quick-silence').getAttribute('aria-busy') === 'false' &&
          document.querySelector('#tts-status').textContent === 'Listo para leer.', null, {polling:250});
        assert.equal(spoken.at(-1), minimizedText);
        assert.equal((await cdp.send('Browser.getWindowBounds',{windowId})).bounds.windowState,'minimized');
        assert.equal(await worker.evaluate(async id => (await chrome.windows.get(id)).state, readerWindow),'minimized');
        expectedSpeech++;
        console.log('OK · TikTok, TTS and music metadata worked with both Chrome windows minimized and page poll timers delayed.');

        await p.locator('#live-source').evaluate(source => {
          source.value = 'tikfinity';
          source.dispatchEvent(new Event('change'));
        });
        await p.waitForFunction(() => document.querySelector('#live-tikfinity-status').textContent.includes('esperando comentarios'),
          null,{polling:250});
        assert.equal(await p.inputValue('#quick-voice'),'off');
        await p.evaluate(() => {
          const mode = document.querySelector('#quick-voice');
          mode.value = 'all';
          mode.dispatchEvent(new Event('change'));
        });
        const ignored = 'Este comentario de la extensión queda pausado';
        const observed = p.waitForResponse(async response => response.url().endsWith('/api/tab-focus') &&
          response.ok() && (await response.json()).events?.some(item => item.message === ignored));
        await say(ignored);
        await observed;

        const first = {event:'chat',data:{nickname:'Nora',comment:'La voz por TikFinity sigue activa',msgId:'prueba-1'}};
        const base = spoken.length;
        const spokenByTikfinity = text => p.waitForResponse(response => response.url().endsWith('/api/tts') &&
          response.request().method() === 'POST' && response.request().postDataJSON().text === text && response.ok());
        const playedFirst = spokenByTikfinity(first.data.comment);
        tikfinitySocket.send(JSON.stringify(first));
        tikfinitySocket.send(JSON.stringify(first));
        tikfinitySocket.send(JSON.stringify({event:'chat',data:{nickname:'Nora',comment:'h1ju3put4',msgId:'filtrado'}}));
        await playedFirst;
        const previousSocket = tikfinitySocket;
        previousSocket.close();
        await p.waitForFunction(() => document.querySelector('#live-tikfinity-status').textContent.includes('esperando comentarios'),
          null,{polling:250});
        assert.notEqual(tikfinitySocket, previousSocket);
        tikfinitySocket.send(JSON.stringify(first));
        const second = {event:'chat',data:{user:{nickname:'Luna'},content:'La voz vuelve tras reconectar',common:{msgId:'prueba-2'}}};
        const playedSecond = spokenByTikfinity(second.data.content);
        tikfinitySocket.send(JSON.stringify(second));
        tikfinitySocket.send(JSON.stringify({event:'chat',data:{nickname:'Nora',comment:'musica-cancion:"Tema de prueba"',msgId:'peticion'}}));
        await playedSecond;
        await p.waitForFunction(() => document.querySelector('#quick-silence').getAttribute('aria-busy') === 'false' &&
          document.querySelector('#tts-status').textContent === 'Listo para leer.' &&
          document.querySelector('#request-list').textContent.includes('Tema de prueba'), null,{polling:250});
        assert.deepEqual(spoken.slice(base),[first.data.comment,second.data.content]);
        assert.equal((await cdp.send('Browser.getWindowBounds',{windowId})).bounds.windowState,'minimized');
        assert.equal(await worker.evaluate(async id => (await chrome.windows.get(id)).state, readerWindow),'minimized');
        expectedSpeech+=2;
        console.log('OK · TikFinity comments reached moderation, TTS and song requests while Chrome stayed minimized.');
      } finally {
        await p.locator('#live-source').evaluate(source => {
          source.value = 'extension';
          source.dispatchEvent(new Event('change'));
        });
        await p.evaluate(() => window.restoreReaderTimers?.());
        await setReaderState('normal');
        await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'normal'}});
        await cdp.detach();
      }
    }
    await focus.detach();
    await p.bringToFront();
    await p.evaluate(() => document.querySelector('#live-monitor').open = true);
  }
  await p.click('#quick-silence');
  await p.waitForFunction(()=>{
    const tts = JSON.parse(localStorage.getItem('masterrec-broadcast-project'))?.tts;
    return tts?.join && tts.follow && tts.names;
  });
  await live.evaluate(() => history.pushState(null, '', '/@another/live'));
  assert.equal(await worker.evaluate(id => chrome.tabs.sendMessage(id, 'live-ready', {frameId:0}), liveId), '/@another/live');
  await p.waitForFunction(()=>document.querySelector('#live-unlink').disabled);
  assert.ok(await worker.evaluate(async id=>(await chrome.tabs.get(id)).autoDiscardable,liveId));
  assert.equal(spoken.length,expectedSpeech);
  if (minimized) {
    await p.locator('[aria-controls=now-playing]').evaluate(el=>el.click());
    await p.uncheck('#song-auto');
    assert.equal(await p.textContent('#song-info'), 'Sin canción');
  }
  await p.click('#live-voice-test');
  await p.waitForFunction(() => document.querySelector('#live-voice-status').textContent === 'Listo para leer.');
  assert.equal(spoken.at(-1), 'Prueba local de voz de MasterRec.');
  assert.equal(await p.inputValue('#quick-voice'), 'off');
  console.log('OK · Exact likes reached Avatar Studio, rounded likes stayed informational, and the follower sample rendered in H/V.');
  console.log('OK · TikTok background, transient failures, same-room reload, joins, follows and room isolation.');
  console.log('OK · Music metadata across profiles, pause, focus and disconnect.');
} finally {
  await ctx?.close();
  await browser?.close();
  server.kill();
  avatarServer.kill();
}
