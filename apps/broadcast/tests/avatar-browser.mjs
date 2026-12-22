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
  await avatar.waitForSelector('#keep-scene:checked');
  await page.selectOption('#avatar-character','robot');
  await avatar.waitForFunction(() => document.querySelector('#character').value === 'robot');
  assert.match(await page.textContent('#avatar-owner'), /Tabla de ruta/);
  await avatar.selectOption('#character','potaje');
  await page.waitForFunction(() => document.querySelector('#avatar-character').value === 'potaje');
  await avatar.uncheck('#keep-scene');
  await page.waitForFunction(() => !document.querySelector('#avatar-keep').checked);
  await page.selectOption('#avatar-character','route');
  await avatar.waitForFunction(() => document.querySelector('#character').value === 'route');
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
  await page.getByRole('button', { name: 'Saludar una vez' }).click();
  await external.waitForSelector('[data-reaction=wave].is-playing');
  await page.waitForSelector('#avatar-stop:disabled');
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
  await page.click('[data-sound=preview]');
  await page.waitForTimeout(350);
  assert.ok(await external.isVisible('[data-reaction=gaming].is-playing'));
  let binding;
  await page.route('**/api/hotkeys*', route => {
    const request = route.request();
    if (request.method() === 'POST') {
      binding = request.postDataJSON().bindings[0]?.id;
      return route.fulfill({json:{conflicts:[]}});
    }
    const initial = new URL(request.url()).searchParams.get('after') === '0';
    return route.fulfill({json:{active:true,events:initial ? [{id:binding,sequence:1}] : []}});
  });
  await page.click('[data-sound=key]');
  await page.keyboard.press('Control+Alt+K');
  await external.waitForSelector('[data-reaction=burst].is-playing');
  await external.waitForSelector('[data-reaction=gaming].is-playing');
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
  await page.selectOption('#ep-character','kilometro-12');
  await page.uncheck('#ep-news');
  await page.click('#ep-prepare');
  await page.click('#ep-next');
  await avatar.waitForFunction(() => document.querySelector('#character').value === 'potaje');
  assert.equal(await page.locator('#preview-controls #news-intro').count(), 0);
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
