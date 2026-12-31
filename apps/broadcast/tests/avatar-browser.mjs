import { englishStudio, openPanel, simulate } from "../../avatar-screen/test-navigation.mjs";
// Run with disposable Edge contexts, synthetic input and local servers only.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setEffects } from '../../avatar-screen/effects-benchmark.mjs';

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
    window.RTCPeerConnection = class extends RTCPeerConnection {
      constructor(...args) {
        super(...args);
        window.avatarPeer = this;
        window.pieceCommands = [];
        this.addEventListener('datachannel', ({channel}) => channel.addEventListener('message', ({data}) => {
          if (data.startsWith('piece:')) window.pieceCommands.push(data);
        }));
      }
    };
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Test', 'NotAllowedError'); };
  });
  const avatar = await context.newPage();
  let feed;
  await avatar.routeWebSocket('ws://localhost:21213/', socket => { feed = socket; });
  await englishStudio(avatar);
  await avatar.goto(studio + '/?pin-controls=1&broadcast=1');
  await avatar.waitForTimeout(1000);
  for (const width of [1280, 520]) {
    await avatar.setViewportSize({width, height:600});
    assert.ok(await avatar.evaluate(() => {
      const preview = document.querySelector('.preview');
      const before = preview.getBoundingClientRect().top;
      window.scrollBy(0, 350);
      const moved = before - preview.getBoundingClientRect().top;
      window.scrollTo(0, 0);
      return Math.abs(moved) < 2 && preview.getBoundingClientRect().bottom > 0;
    }), 'preview remains available at width ' + width);
  }
  await avatar.setViewportSize({width:1280, height:720});
  assert.equal(context.pages().length, 1);
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.RTCPeerConnection = class extends RTCPeerConnection {
      constructor(...args) {
        super(...args);
        this.addEventListener('track', ({ track }) => {
          if (track.kind === 'video') window.avatarReceiver = this;
        });
      }
    };
    const play = HTMLVideoElement.prototype.play;
    HTMLVideoElement.prototype.play = function (...args) {
      if (this.srcObject instanceof MediaStream) window.avatarVideo = this;
      return play.apply(this, args);
    };
  });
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
  for (const name of ['cat', 'cat2']) {
    await page.check('#avatar-' + name);
    await page.selectOption('#avatar-graphic', name);
    await page.check('#avatar-flipX');
    await avatar.waitForFunction(key => JSON.parse(localStorage.getItem('avatar-studio-widgets')).route[key]?.flipX, name);
    await openPanel(avatar, "widgets");
    await avatar.selectOption('#scene-layer', name);
    await avatar.click('[data-flip=flipY]');
    await page.waitForSelector('#avatar-flipY:checked');
    await page.uncheck('#avatar-' + name);
    await avatar.waitForFunction(key => !JSON.parse(localStorage.getItem('avatar-studio-widgets')).route[key].enabled, name);
  }
  const png = await avatar.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1]);
  await avatar.setInputFiles('#background-file',{name:'fondo.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.waitForFunction(() => document.querySelector('#avatar-background').options.length === 2);
  await page.selectOption('#avatar-background','');
  await avatar.waitForFunction(() => document.querySelector('#background-choice').value === '');
  await page.selectOption('#avatar-background',{index:1});
  await avatar.waitForFunction(() => !!document.querySelector('#background-choice').value);
  await avatar.evaluate(() => {
    const rotate = CanvasRenderingContext2D.prototype.rotate;
    CanvasRenderingContext2D.prototype.rotate = function(angle) {
      if (this.strokeStyle === '#492b23') window.cheemsAngle = angle;
      return rotate.call(this, angle);
    };
  });
  await openPanel(avatar, "widgets");
  await avatar.click('[aria-label="Add Cheems"]');
  await avatar.waitForFunction(() => window.cheemsAngle === -.11);
  const reportSong = title => page.evaluate(title => {
    const auto = document.querySelector('#song-auto');
    if (!auto.checked) auto.click();
    document.dispatchEvent(new CustomEvent('masterrec-song-result', { detail: JSON.stringify({ title }) }));
  }, title);
  await reportSong('Prueba local');
  await avatar.waitForFunction(() => window.cheemsAngle < -.17);
  await reportSong('');
  await avatar.waitForTimeout(500);
  await avatar.waitForFunction(() => window.cheemsAngle === -.11);
  await page.evaluate(() => document.querySelector('#song-auto').click());
  assert.ok(await page.isDisabled('#avatar-center'));
  await page.check('#avatar-keep');
  await openPanel(avatar, "character");
  await avatar.waitForSelector('#keep-scene:checked');
  await page.selectOption('#avatar-character','robot');
  await avatar.waitForFunction(() => document.querySelector('#character').value === 'robot');
  assert.match(await page.textContent('#avatar-owner'), /Tabla de ruta/);
  await openPanel(avatar, "live");
  await avatar.selectOption('#character','potaje');
  await page.waitForFunction(() => document.querySelector('#avatar-character').value === 'potaje');
  await openPanel(avatar, "character");
  await avatar.uncheck('#keep-scene');
  await page.waitForFunction(() => !document.querySelector('#avatar-keep').checked);
  await page.selectOption('#avatar-character','route');
  await avatar.waitForFunction(() => document.querySelector('#character').value === 'route');
  const original = await avatar.inputValue('#background-choice');
  await page.selectOption('#avatar-character', 'bunuelo-celestial');
  await page.waitForSelector('#avatar-wings:checked');
  await openPanel(avatar, "settings");
  await avatar.check('#broadcast-likes');
  await page.waitForSelector('#avatar-form:text("TikTok · esperando likes exactos")');
  await avatar.check('#tikfinity');
  assert.ok(!await avatar.isChecked('#broadcast-likes'));
  await page.waitForSelector('#avatar-form:text("TikFinity")');
  feed.send(JSON.stringify({ event: 'like', data: { totalLikeCount: 100 } }));
  await page.waitForSelector('#avatar-likes:text("100 / 500")');
  await avatar.uncheck('#tikfinity');
  await page.waitForSelector('#avatar-form:text("Simulador local")');
  await simulate(avatar, "reset");
  await page.waitForSelector('#avatar-likes:text("0 / 100")');
  await page.uncheck('#avatar-wings');
  await openPanel(avatar, "character");
  await avatar.waitForSelector('#celestial-wings:not(:checked)');
  await avatar.uncheck('#celestial-halo');
  await page.waitForSelector('#avatar-halo:not(:checked)');
  await page.check('#avatar-halo');
  await page.check('#avatar-wings');
  await avatar.waitForSelector('#celestial-wings:checked');
  await avatar.waitForSelector('#celestial-halo:checked');
  await page.click('#avatar-power [data-power="99"]');
  await openPanel(avatar, "live");
  await avatar.waitForSelector('#like-count:text("99 / 100")');
  await simulate(avatar, "1");
  await page.waitForSelector('#avatar-likes:text("100 / 500 likes · Activo")');
  await page.click('#avatar-power [data-power="1"]');
  await openPanel(avatar, "live");
  await avatar.waitForSelector('#like-count:text("101 / 500 likes · Active")');
  await page.click('#avatar-power [data-power=reset]');
  await openPanel(avatar, "transformations");
  await avatar.waitForSelector('[data-power=transform]:enabled', { state: 'attached' });
  assert.equal(await avatar.textContent('#like-count'), '0 / 100 likes');
  await page.click('#avatar-power [data-power=transform]');
  await openPanel(avatar, "live");
  await avatar.waitForSelector('#like-count:text("0 / 100 likes · Active")');
  await page.selectOption('#avatar-mode', 'form:5');
  await avatar.waitForFunction(() => document.querySelector('#power-mode').value === 'form:5');
  await page.click('#avatar-power [data-power="1000"]');
  await avatar.waitForSelector('#active-form:text("Azul")');
  await avatar.selectOption('#power-mode', 'auto');
  await page.waitForSelector('#avatar-form:text("Super Saiyajin Dios")');
  await page.selectOption('#avatar-mode', 'form:5');
  await avatar.waitForSelector('#active-form:text("Azul")');
  await openPanel(avatar, "settings");
  await avatar.check('#tikfinity');
  await page.waitForSelector('#avatar-form:text("TikFinity")');
  let total = 1200;
  if (process.env.AVATAR_NEON === '1') {
    await openPanel(avatar, "widgets");
    await avatar.click('[aria-label="Add Neon Sign 1"]');
    await avatar.selectOption('[data-neon=preset]', 'rgb');
    await avatar.check('[data-neon=pulse]');
    await avatar.click('#widget-editor-close');
    await avatar.click('[aria-label="Add Neon Sign 2"]');
    await avatar.fill('[data-neon=text]', 'EN DIRECTO');
    await avatar.click('#widget-editor-close');
    assert.equal(await page.locator('#sources .source').count(), 1);
  }
  const stream = setInterval(() => feed.send(JSON.stringify({
    event: 'like', data: { totalLikeCount: ++total }
  })), 100);
  try {
    if (process.argv.includes('--controls-only')) {
      await openPanel(avatar, "live");
      await avatar.waitForSelector('#active-form:text("Azul")');
      await page.waitForFunction(() => parseInt(document.querySelector('#avatar-likes').textContent) > 1100);
    } else if (process.env.AVATAR_COMPARE === '1') {
      for (const enabled of [false, true]) {
        await setEffects(avatar, enabled);
        await verifyCapture(avatar, page, enabled ? 'on' : 'off');
      }
    } else {
      await verifyCapture(avatar, page);
    }
    assert.ok(parseInt(await page.textContent('#avatar-likes')) > 1100);
    assert.equal(await avatar.textContent('#active-form'), 'Azul');
  } finally {
    clearInterval(stream);
    await openPanel(avatar, "settings");
    await avatar.uncheck('#tikfinity');
  }
  await simulate(avatar, "reset");
  await page.waitForSelector('#avatar-power [data-power=transform]:enabled');
  await page.selectOption('#avatar-character', 'route');
  await avatar.waitForFunction(id => document.querySelector('#background-choice').value === id, original);
  assert.ok(original);
  await avatar.waitForSelector('#scene-layer option[value=cheems]', { state: 'attached' });
  await page.waitForSelector('#avatar-celestial', { state: 'hidden' });
  await avatar.click('#sequence-new');
  await page.waitForSelector('#avatar-sequence option[value="1"]', { state: 'attached' });
  await page.check('#avatar-enabled');
  await avatar.waitForSelector('#sequence-enabled:checked');
  await page.selectOption('#avatar-mode', 'form:2');
  await openPanel(avatar, "live");
  await avatar.waitForSelector('#active-form:text("Super Saiyajin 2")');
  await page.selectOption('#avatar-mode', 'none');
  await avatar.waitForFunction(() => document.querySelector('#power-mode').value === 'none');
  await page.selectOption('#avatar-mode', 'auto');
  await avatar.waitForFunction(() => document.querySelector('#power-mode').value === 'auto');
  await page.click('#avatar-power [data-power=reset]');
  await page.selectOption('#avatar-sequence', '0');
  await avatar.waitForFunction(() => document.querySelector('#sequence').value === 'celestial-likes');
  const loop = page.getByRole('button', { name: 'Celebrar en bucle' });
  await loop.click();
  await page.waitForSelector('#avatar-effects [aria-pressed=true]');
  assert.equal(await loop.getAttribute('aria-pressed'), 'true');
  const opening = avatar.waitForEvent('popup');
  await avatar.click('#actions-window');
  const external = await opening;
  await external.waitForSelector('[data-reaction=celebrate].is-playing');
  const peer = await avatar.evaluateHandle(() => window.avatarPeer);
  for (const language of ['es', 'en']) {
    await avatar.selectOption('header [data-language]', language);
    await external.waitForSelector('[data-reaction=celebrate].is-playing');
    assert.equal(await external.getAttribute('html', 'lang'), language);
    assert.ok(await avatar.evaluate(previous => previous === window.avatarPeer && previous.connectionState === 'connected', peer));
    assert.equal(await loop.getAttribute('aria-pressed'), 'true');
  }
  await peer.dispose();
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
  await avatar.selectOption('#character','bunuelo-celestial');
  await page.waitForFunction(() => document.querySelector('#avatar-character').value === 'bunuelo-celestial');
  await page.getByRole('button', { name: 'Saludar una vez' }).click();
  await external.waitForSelector('[data-reaction=wave].is-playing');
  await page.waitForSelector('#avatar-stop:disabled');
  await page.selectOption('#avatar-character','route');
  await avatar.waitForFunction(() => document.querySelector('#character').value === 'route');
  for (const [name, kind] of [['Asentir', 'nod'], ['Negar', 'shake'], ['Saludar', 'wave']]) {
    await page.getByRole('button', { name: name + ' en bucle' }).click();
    await external.waitForSelector('[data-reaction=' + kind + '].is-playing');
  }
  await page.click('#avatar-stop');
  await external.waitForSelector('.live-stop:disabled');
  await page.getByRole('button', { name: 'DAMN. una vez' }).click();
  await external.waitForSelector('[data-reaction=damn].is-playing');
  await page.waitForSelector('#avatar-stop:disabled');
  await page.getByRole('button', { name: 'Laptop en bucle' }).click();
  await external.waitForSelector('[data-reaction=laptop].is-playing');
  await page.click('#avatar-stop');
  await external.waitForSelector('.live-stop:disabled');
  await page.click('#sources .source');
  await page.selectOption('#avatar-base', 'gaming');
  await external.waitForSelector('[data-reaction=gaming].is-playing');
  await page.click('#setup-nav [aria-controls="audio-setup"]');
  const wav = Buffer.from('524946462400000057415645666d74201000000001000100401f0000803e0000020010006461746100000000', 'hex');
  wav.writeUInt32LE(1636, 4);
  wav.writeUInt32LE(1600, 40);
  await page.click('#add-sound');
  const opened = page.waitForEvent('filechooser');
  await page.click('#sound-local');
  await (await opened).setFiles({name:'silencio.wav',mimeType:'audio/wav',buffer:Buffer.concat([wav,Buffer.alloc(1600)])});
  await page.selectOption('[data-sound=reaction]','burst');
  assert.equal(await page.inputValue('[data-sound=piece]'), '');
  await page.selectOption('[data-sound=piece]', 'glasses');
  await page.fill('[data-sound=seconds]', '4.5');
  await page.click('[data-sound=preview]');
  await avatar.waitForFunction(() => pieceCommands.some(s => s.endsWith(':glasses:4500:1')));
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('masterrec-broadcast-project'))?.sounds?.slots
    .some(slot => slot.piece === 'glasses' && slot.seconds === 4.5));
  await page.waitForTimeout(350);
  assert.ok(await external.isVisible('[data-reaction=gaming].is-playing'));
  let binding, repeat = false;
  await page.route('**/api/hotkeys*', route => {
    const request = route.request();
    if (request.method() === 'POST') {
      binding = request.postDataJSON().bindings[0]?.id;
      return route.fulfill({json:{conflicts:[]}});
    }
    const initial = new URL(request.url()).searchParams.get('after') === '0';
    return route.fulfill({json:{active:true,events:initial ? [{id:binding,sequence:1}] : repeat && new URL(request.url()).searchParams.get("after") === "1" ? [{id:binding,sequence:2}] : []}});
  });
  await page.click('[data-sound=key]');
  await page.keyboard.press('Control+Alt+K');
  await external.waitForSelector('[data-reaction=burst].is-playing');
  repeat = true;
  await avatar.waitForFunction(() => pieceCommands.filter(s => s.endsWith(':glasses:4500:0')).length === 2);
  await external.waitForSelector('[data-reaction=gaming].is-playing');
  await avatar.waitForFunction(() => pieceCommands.some(s => s.endsWith(':glasses:4500:0')));
  await page.click('#sound-stop');
  await avatar.waitForFunction(() => pieceCommands.filter(s => s.endsWith(':glasses:4500:0')).every(s => pieceCommands.includes(s.slice(0,22))));
  await page.click('[data-sound=remove]');
  await page.click('.studio-question [data-accept]');
  await page.selectOption('#avatar-base', '');
  await page.waitForSelector('#avatar-stop:disabled');
  await page.click('#setup-nav [aria-controls="episodes"]');
  await page.click('#ep-new');
  await page.selectOption('#ep-character','potaje');
  await page.check('#ep-news');
  await page.click('#ep-add');
  await page.fill('#ep-create-name','Nuevo segmento');
  await page.fill('#ep-create-detail','Descripción privada');
  await page.click('#ep-confirm');
  await page.selectOption('#ep-character','bunuelo-celestial');
  await page.uncheck('#ep-news');
  await page.click('#ep-add');
  await page.fill('#ep-create-name','Regreso');
  await page.fill('#ep-create-detail','Volver a la calle');
  await page.click('#ep-confirm');
  await page.selectOption('#ep-character','kilometro-12');
  await page.click('#ep-prepare');
  assert.equal(await avatar.inputValue('#character'), 'route');
  await page.click('#ep-next');
  await avatar.waitForFunction(() => document.querySelector('#character').value === 'potaje');
  assert.equal(await page.locator('#preview-controls #news-intro').count(), 0);
  await page.click('#ep-next');
  await avatar.waitForFunction(() => document.querySelector('#character').value === 'bunuelo-celestial');
  await page.waitForFunction(() => document.querySelector('#avatar-character').value === 'bunuelo-celestial');
  await page.click('#ep-next');
  await avatar.waitForFunction(() => document.querySelector('#character').value === 'kilometro-12');
  await page.click('#ep-close');
  await page.click('#sources .source');
  await page.click('#remove');
  await page.click('.studio-question [data-accept]');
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

async function verifyCapture(avatar, page, effects = 'default') {
  const opened = avatar.waitForEvent('popup');
  await avatar.click('#avatar-window');
  const capture = await opened;
  const sample = source => {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source, 0, 0, 96, 96);
    return Array.from(ctx.getImageData(0, 0, 96, 96).data);
  };
  const video = await page.evaluateHandle(() => window.avatarVideo);
  for (const [format, width, height] of [['landscape', 1920, 1080], ['portrait', 1080, 1920]]) {
    await openPanel(avatar, "settings");
    await avatar.selectOption('#capture-format', format);
    const canvas = capture.locator('canvas').first();
    assert.deepEqual(await canvas.evaluate(c => [c.width, c.height]), [width, height]);
    await page.waitForFunction(wide => avatarVideo.readyState >= 2 &&
      (avatarVideo.videoWidth > avatarVideo.videoHeight) === wide, width > height);
    // Let the encoder adapt to the new aspect ratio before measuring steady state.
    await page.waitForTimeout(5000);
    const [local, remote] = await Promise.all([canvas.evaluate(sample), video.evaluate(sample)]);
    const error = local.reduce((sum, value, i) => sum + Math.abs(value - remote[i]), 0) / local.length;
    assert.ok(local.filter((v, i) => i % 4 === 0 && v > 210).length > 100);
    assert.ok(error < 10, format + ' mismatch: ' + error);
    const program = page.locator('[data-format="' + (width > height ? 'horizontal' : 'vertical') + '"] .program-canvas');
    const firstProgram = await program.evaluate(sample);
    const counters = async () => {
      const stats = [...(await window.avatarPeer.getStats()).values()];
      const out = stats.find(s => s.type === 'outbound-rtp');
      return { sent: out.framesSent, source: stats.find(s => s.id === out.mediaSourceId)?.frames,
        limitation: out.qualityLimitationReason };
    };
    const before = await avatar.evaluate(counters);
    const metrics = await video.evaluate(async v => {
      // The video feeds a canvas, not the DOM. Edge can report all decoded
      // frames as dropped by the video element even while drawImage works.
      const inbound = async () => {
        const stats = await window.avatarReceiver.getStats();
        return [...stats.values()].find(s => s.type === 'inbound-rtp' && s.kind === 'video');
      };
      const initial = await inbound();
      await new Promise(resolve => setTimeout(resolve, 20000));
      const final = await inbound();
      const seconds = (final.timestamp - initial.timestamp) / 1000;
      const decoded = final.framesDecoded - initial.framesDecoded;
      return { width: v.videoWidth, height: v.videoHeight, decoded,
        dropped: final.framesDropped - initial.framesDropped, decodedFps: decoded / seconds };
    });
    const after = await avatar.evaluate(counters);
    console.log(format, effects, { error, ...metrics, sent: after.sent - before.sent,
      source: after.source - before.source, limitation: after.limitation });
    assert.ok(metrics.decodedFps >= 28, format + ' ' + effects + ' decoding');
    assert.notDeepEqual(await video.evaluate(sample), remote, 'Frozen avatar input');
    assert.notDeepEqual(await program.evaluate(sample), firstProgram, 'Frozen program in ' + format);
  }
  await capture.close();
  await openPanel(avatar, "settings");
  await avatar.selectOption('#capture-format', 'landscape');
}
