// Optional integration test for Windows. Use a separate port and disposable browser profile.
import assert from 'node:assert/strict';
import { installCaptureFixture, verifyCaptureRestart } from './capture-browser.mjs';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';

async function verifySoundPicker(page) {
  await page.click('#setup-nav [aria-controls="audio-setup"]');
  const wav = Buffer.from('524946462400000057415645666d74201000000001000100401f0000803e0000020010006461746100000000', 'hex');
  wav.writeUInt32LE(1636, 4);
  wav.writeUInt32LE(1600, 40);
  const buffer = Buffer.concat([wav, Buffer.alloc(1600)]);
  async function chooseFile(name, data = buffer) {
    const opened = page.waitForEvent('filechooser');
    await page.click('#sound-local');
    await (await opened).setFiles({ name, mimeType: 'audio/wav', buffer: data });
  }
  const slot = page.locator('.sound-slot');
  const name = slot.locator('[data-sound=name]');
  await page.click('#add-sound');
  await chooseFile('Explosión.wav');
  await slot.locator('[data-sound=reaction]').selectOption('burst');
  await slot.locator('[data-sound=loop]').check();
  await slot.locator('[data-sound=change]').click();
  await chooseFile('error.wav', Buffer.from('invalid'));
  await page.waitForSelector('#sound-feedback:text("compatible")');
  assert.equal(await name.inputValue(), 'Explosión');
  await chooseFile('otro.wav');
  await page.waitForSelector('#sound-picker', { state: 'hidden' });
  assert.equal(await name.inputValue(), 'otro');
  assert.ok(await slot.locator('[data-sound=loop]').isChecked());
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('masterrec-broadcast-project'))?.sounds?.recent?.length === 2);
  await page.reload();
  await page.click('#setup-nav [aria-controls="audio-setup"]');
  await slot.locator('[data-sound=change]').click();
  await page.fill('#sound-search', 'ausente');
  assert.equal(await slot.locator('[data-sound=reaction]').inputValue(), 'burst');
  assert.equal(await page.locator('#sound-recent button').count(), 0);
  await page.fill('#sound-search', 'EXPLOSION');
  await page.click('#sound-recent button:text("Explosión.wav")');
  await page.waitForSelector('#sound-picker', { state: 'hidden' });
  assert.equal(await name.inputValue(), 'Explosión');
  await verifyHotkeyRecovery(page, slot);
  await slot.locator('[data-sound=remove]').click();
  await page.click('#audio-setup > summary');
}

async function verifyHotkeyRecovery(page, slot) {
  let registrations = 0;
  let id;
  const route = '**/api/hotkeys*';
  await page.route(route, async request => {
    const req = request.request();
    if (req.method() === 'POST') {
      const { bindings } = req.postDataJSON();
      if (!bindings.length) return request.fulfill({ json: { conflicts: [] } });
      if (++registrations === 1) {
        return request.fulfill({ status: 503, json: { message: 'Windows no pudo registrar los atajos.' } });
      }
      id = bindings[0].id;
      return request.fulfill({ json: { conflicts: [] } });
    }
    const after = new URL(req.url()).searchParams.get('after');
    return request.fulfill({ json: { active: true, events: after === '0' ? [{ id, sequence: 1 }] : [] } });
  });
  await slot.locator('[data-sound=key]').click();
  await page.keyboard.press('Control+Alt+K');
  await page.waitForSelector('#sound-status:text("Reintentando")');
  await page.waitForSelector('#sound-status:text("Reproduciendo")');
  assert.equal(registrations, 2);
  assert.equal(await page.getAttribute('#sound-monitor', 'aria-pressed'), 'true');
  assert.equal(await slot.locator('[data-sound=play]').textContent(), 'Detener');
  await page.click('#sound-stop');
  await page.click('#sound-arm');
  await page.waitForSelector('#sound-status:text("en pausa")');
  await page.unroute(route);
}

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const cwd = fileURLToPath(new URL('../', import.meta.url));
const folder = await mkdtemp(join(tmpdir(), 'masterrec-direction-'));
const port = '24879';
const server = spawn(process.execPath, ['server.mjs'], {
  cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: port, MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
let browser;
try {
  const ready = await Promise.race([
    once(server.stdout, 'data').then(([chunk]) => chunk.toString()),
    once(server, 'exit').then(() => { throw new Error('No se pudo iniciar el servidor de prueba.'); })
  ]);
  const url = 'http://127.0.0.1:' + port;
  assert.ok(ready.includes(url));
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1350, height: 900 }, permissions: [] });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(15000);
  await installCaptureFixture(page);
  await page.goto(url);
  const click = selector => page.locator(selector).first().click();
  const select = (selector, value) => page.selectOption(selector, value);
  const wait = ms => page.waitForTimeout(ms);
  const pixels = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.program-canvas')].map(canvas => {
    const color = canvas.getContext('2d').getImageData(canvas.width * .74, canvas.height * .45, 1, 1);
    return [canvas.closest('[data-format]').dataset.format, [...color.data].join()];
  })));
  async function add(kind, scope) {
    await click('#open-sources');
    if (scope) await select('#source-scope', scope);
    await click('[data-add=' + kind + ']');
  }
  async function copy(name, horizontal, vertical) {
    await click('#copy-scene');
    await page.fill('#scene-name', name);
    await page.setChecked('#scene-horizontal', horizontal);
    await page.setChecked('#scene-vertical', vertical);
    await click('#scene-form [type=submit]');
    await page.waitForFunction(value => document.querySelector('#scenes').selectedOptions[0].text === value, name);
    await wait(750);
  }

  await page.waitForSelector('#scenes option', { state: 'attached' });
  await verifySoundPicker(page);
  await page.waitForSelector('#scenes option', { state: 'attached' });
  await click('#preview-controls [data-manual-goal]');
  await page.fill('#manual-name', 'Meta del chat');
  await page.fill('#manual-prize', '10 mil dólares');
  await select('#manual-scope', 'vertical');
  await click('#manual-submit');
  await page.waitForSelector('#quick-result:visible');
  assert.equal(await page.textContent('#quick-prize'), 'Premio · 10 mil dólares');
  await click('#surprise summary');
  await page.fill('#surprise-list', 'Cambia a una cicla');
  await click('#surprise-fire');
  await page.waitForSelector('#surprise-info:text("Cambia a una cicla")');
  assert.equal(await page.textContent('#challenge-name'), 'Meta del chat');
  await click('#surprise-end');
  await click('#surprise summary');
  assert.equal(await page.textContent('#quick-name'), 'Meta del chat');
  assert.equal(await page.textContent('#quick-scope'), 'Vertical');
  const manualCard = page.locator('[data-format=vertical] .alert-drag');
  await manualCard.hover();
  const initial = await manualCard.boundingBox();
  await manualCard.locator('[data-resize="-1"]').hover();
  await page.mouse.down();
  await page.mouse.move(initial.x - 24, initial.y - 10, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction(height => document.querySelector('[data-format=vertical] .alert-drag').getBoundingClientRect().height > height + 1, initial.height);
  assert.ok(Number(await page.inputValue('#alert-scale')) > 100);
  await click('#undo-layout');
  assert.equal(await page.inputValue('#alert-scale'), '100');
  await click('[data-action=challenge-expand]');
  await page.waitForSelector('[data-format=vertical] .alert-drag[data-phase=expanded]');
  await click('[data-action=challenge-expand]');
  await click('#preview-controls [data-manual-goal]');
  await page.fill('#manual-description', 'Una frase breve');
  await click('#manual-submit');
  await click('[data-action=challenge-expand]');
  assert.equal(await page.textContent('#quick-description'), 'Una frase breve');
  await click('[data-action=challenge-clear]');
  await click('#setup-nav [aria-controls="direction"]');
  await add('text');
  await page.fill('#text-value', 'Primera línea\nSegunda línea');
  const quickVertical = '#quick-widgets [data-visibility=vertical]';
  await click(quickVertical);
  assert.equal(await page.getAttribute('#sources [data-visibility=vertical]', 'aria-pressed'), 'false');
  assert.equal(await page.getAttribute('#quick-widgets [data-visibility=horizontal]', 'aria-pressed'), 'true');
  await click(quickVertical);
  await select('#title-align', 'center');
  await select('#title-style', 'dark');
  const quality = '[data-format=vertical] [data-field=quality]';
  await select(quality, '1080');
  const opened = page.waitForEvent('popup');
  await click('[data-format=vertical] .vertical-window');
  const projector = await opened;
  await page.waitForSelector('[data-format=vertical] .external-audio:visible');
  await projector.waitForFunction(() => document.querySelector('canvas')?.height === 1920);
  assert.equal(await projector.locator('body > *').count(), 1);
  assert.equal(await projector.locator('canvas').evaluate(canvas => canvas.width), 1080);
  await projector.setViewportSize({ width: 720, height: 1280 });
  await page.waitForFunction(() => document.querySelector('[data-format=vertical] .window-size').textContent.includes('720 × 1280'));
  await page.waitForFunction(() => document.querySelector('[data-format=vertical] .window-size').textContent.includes('fps'));
  console.log(await page.textContent('[data-format=vertical] .window-size'));
  await select(quality, '720');
  await projector.waitForFunction(() => document.querySelector('canvas').height === 1280);
  await projector.close();
  await page.waitForFunction(() => !document.querySelector('[data-format=vertical] .window-size').textContent);
  await page.fill('#text-value', 'Título en pantalla');
  await click('[data-desk=motion]');
  await select('#motion-in', 'pop');
  await select('#motion-out', 'fade');
  await click('#animate');
  await click('[data-desk=scenes]');
  await click('[data-style=smart]');
  await click('#close-rehearsal');
  await select('[data-format=vertical] [data-field=mode]', 'record');
  await add('wheel', 'horizontal');
  const list = Array.from({ length: 2000 }, (_, i) => 'Premio ' + (i + 1)).join('\n');
  console.time('Lista de 2000 opciones');
  const elapsed = await page.locator('#wheel-options').evaluate((field, text) => {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    const start = performance.now();
    field.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, cancelable: true }));
    return performance.now() - start;
  }, list);
  console.log('Procesamiento de la lista en Edge (ms)', elapsed);
  assert.equal(await page.textContent('#wheel-count'), '2000 opciones');
  console.timeEnd('Lista de 2000 opciones');
  await select('#wheel-delay', '3');
  await click('#wheel-audio summary');
  await page.setInputFiles('#wheel-sound-file', {
    name: 'campana.mid', mimeType: 'audio/midi',
    buffer: Buffer.from('4d546864000000060000000100604d54726b0000000d00904560814080450000ff2f00', 'hex')
  });
  await page.waitForFunction(() => document.querySelector('#wheel-sound').value === 'file');
  await click('#wheel-listen');
  await wait(200);
  assert.equal(await page.textContent('#wheel-sound-status'), '');
  await wait(750);
  const sampleRow = y => page.evaluate(row => Object.fromEntries([...document.querySelectorAll('.program-canvas')].map(canvas => {
    const pixel = canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height * row, 1, 1);
    return [canvas.closest('[data-format]').dataset.format, [...pixel.data].join()];
  })), y);
  const top = () => sampleRow(.055);
  const bottom = () => sampleRow(.945);
  const beforeBottom = await bottom();
  const beforeTop = await top();
  const before = await pixels();
  await click('#wheel-show');
  await page.waitForSelector('#resume-cue:enabled');
  const during = await pixels();
  assert.notEqual(during.horizontal, before.horizontal);
  assert.equal(during.vertical, before.vertical);
  await click('#resume-cue');
  await page.waitForFunction(() => document.querySelector('#direction-status').textContent.startsWith('Resultado'));
  await page.waitForSelector('#stop-cue', { state: 'hidden' });
  await wait(250);
  assert.deepEqual(await pixels(), before);
  await page.waitForSelector('#challenge-live');
  assert.match(await page.textContent('#challenge-name'), /^Premio /);
  const firstWinner = await page.textContent('#challenge-name');
  assert.match(await page.textContent('#wheel-round'), /1999 de 2000/);
  const afterTop = await top();
  assert.notEqual(afterTop.horizontal, beforeTop.horizontal);
  assert.equal(afterTop.vertical, beforeTop.vertical);
  assert.deepEqual(await bottom(), beforeBottom);
  assert.equal(await page.isVisible('#challenge-pause'), false);
  assert.equal(await page.isVisible('#challenge-expand'), false);
  await click('[data-pane=wheel] [data-manual-goal]');
  assert.equal(await page.inputValue('#manual-name'), firstWinner);
  assert.equal(await page.inputValue('#manual-scope'), 'horizontal');
  await page.fill('#manual-name', 'Objetivo nuevo');
  await page.fill('#manual-description', 'Juega con el chat. '.repeat(24));
  await page.fill('#manual-minutes', '2');
  await click('#manual-submit');
  assert.equal(await page.textContent('#challenge-name'), 'Objetivo nuevo');
  assert.match(await page.textContent('#wheel-round'), /1999 de 2000/);
  await click('#challenge-pause');
  assert.match(await page.textContent('#challenge-time'), /Pausa/);
  assert.ok(await page.isVisible('#challenge-expand'));
  await click('#challenge-clear');
  await copy('Horizontal', true, false);
  assert.equal(await page.inputValue('#edit-format'), 'horizontal');
  await copy('Vertical', false, true);
  assert.equal(await page.inputValue('#edit-format'), 'vertical');
  assert.equal(await page.isDisabled('#wheel-show'), true);
  await click('#wheel-add');
  await page.fill('#wheel-options', 'Primer desafío\nSegundo desafío | 01:30');
  await click('#challenge-editor summary');
  await page.getByLabel('Premio de la opción 1').fill('Un yate');
  await page.getByLabel('Premio de la opción 2').fill('Un carro');
  await page.getByLabel('Minutos de la opción 1').fill('1');
  await page.getByLabel('Segundos de la opción 1').fill('30');
  await page.getByLabel('Segundos de la opción 1').press('Tab');
  assert.equal(await page.inputValue('#wheel-options'), 'Primer desafío | 01:30\nSegundo desafío | 01:30');
  await click('#wheel-spin');
  await page.waitForFunction(() => document.querySelector('#wheel-status').textContent.includes('Ruleta oculta'));
  assert.equal(await page.textContent('#challenge-prize'), (await page.textContent('#challenge-name')) === 'Primer desafío' ? 'Premio · Un yate' : 'Premio · Un carro');
  assert.deepEqual(await pixels(), before);
  assert.equal((await top()).vertical, beforeTop.vertical);
  assert.notEqual((await bottom()).vertical, beforeBottom.vertical);
  await click('#challenge-pause');
  assert.match(await page.textContent('#challenge-time'), /Pausa/);
  await click('#challenge-reset');
  assert.match(await page.textContent('#challenge-time'), /01:30|01:29/);
  await click('#challenge-clear');
  await wait(200);
  assert.deepEqual(await top(), beforeTop);
  assert.deepEqual(await bottom(), beforeBottom);
  await click('[data-desk=scenes]');
  await select('#scenes', { index: 0 });
  await wait(750);
  await click('#pin-scene');
  await page.keyboard.press('Escape');
  await wait(450);
  await page.reload();
  await page.waitForSelector('#scenes option', { state: 'attached' });
  assert.equal(await page.inputValue('#transition'), 'smart');
  assert.equal(await page.locator('#cue-buttons button').count(), 7);
  await click('#setup-nav [aria-controls="direction"]');
  await click('[data-desk=wheel]');
  assert.equal(await page.inputValue('#wheel-delay'), '3');
  assert.equal(await page.inputValue('#wheel-options'), list);
  assert.equal(await page.inputValue('#wheel-sound'), 'file');
  assert.match(await page.textContent('#wheel-round'), /1999 de 2000/);
  await click('#rename-scene');
  await page.check('#scene-intro');
  await page.fill('#scene-subtitle','Ensayo privado');
  await click('#scene-preview');
  await click('#intro-close');
  await click('#scene-form [type=submit]');
  await page.evaluate(() => {
    window.intros = new Set();
    const paint = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(text,...args) {
      if (text === 'Ensayo privado' && this.canvas.width >= 720)
        window.intros.add(this.canvas.width > this.canvas.height ? 'horizontal' : 'vertical');
      return paint.call(this,text,...args);
    };
  });
  await click('[data-output=both]');
  console.log('Esperando el inicio de ambas grabaciones');
  await page.waitForFunction(() => [...document.querySelectorAll('.output-status')].every(item => item.dataset.state === 'active'),
    undefined, { timeout: 45000 }).catch(async error => {
    console.error(await page.locator('.output-status').allTextContents(), errors);
    throw error;
  });
  console.log('Grabaciones activas');
  await page.waitForFunction(() => window.intros.size === 2);
  await click('#show-preview-controls');
  await click('[data-action=wheel-spin]');
  await page.waitForSelector('#quick-result:visible');
  assert.notEqual(await page.textContent('#challenge-name'), firstWinner);
  assert.match(await page.textContent('#wheel-round'), /1998 de 2000/);
  assert.equal(await page.textContent('#wheel-sound-status'), '');
  await click('[data-action=wheel-hide]');
  await click('[data-action=challenge-clear]');
  await verifyCaptureRestart(page);
  await click('#quick-settings');
  await click('[data-desk=scenes]');
  await page.locator('#scene-pads button').nth(1).click();
  await click('[data-desk=cues]');
  await wait(850);
  const base = await pixels();
  await page.locator('#cue-buttons button').nth(1).click();
  await wait(1000);
  const title = await pixels();
  assert.notEqual(base.horizontal, title.horizontal);
  assert.equal(base.vertical, title.vertical);
  await wait(1350);
  await select('#scenes', { index: 0 });
  await wait(850);
  await click('[data-output=both]');
  await page.waitForFunction(() => [...document.querySelectorAll('.output-status')].every(item => item.textContent.includes('Guardado')),
    undefined, { timeout: 45000 });
  const files = (await readdir(folder)).filter(file => file.endsWith('.mkv'));
  assert.equal(files.length, 2);
  const probe = process.env.FFPROBE || join(cwd, '../potaje-clipper/.tools/ffmpeg/bin/ffprobe.exe');
  for (const file of files) {
    const { streams } = JSON.parse(execFileSync(probe, ['-v', 'error', '-show_streams', '-of', 'json', join(folder, file)],
      { windowsHide: true, encoding: 'utf8' }));
    const video = streams.find(stream => stream.codec_name === 'h264');
    assert.deepEqual([video.width, video.height], file.includes('horizontal') ? [1280, 720] : [720, 1280]);
    assert.ok(streams.some(stream => stream.codec_name === 'aac'));
  }
  await click('[data-desk=wheel]');
  const upload = csv => page.setInputFiles('#wheel-file', {
    name: 'desafios.csv', mimeType: 'text/csv', buffer: Buffer.from(csv)
  });
  const rule = ' Sigue el camino hasta el puente y regresa a la plaza sin salir del recorrido.'.repeat(3);
  await select('#challenge-collapse', '5');
  await click('#alert-position summary');
  await select('#alert-format', 'vertical');
  await page.locator('#alert-y').press('Home');
  await select('#alert-format', 'horizontal');
  await page.locator('#alert-x').press('End');
  await upload('objetivo;descripción;minutero;URL\nSin saltar;Regla A' + rule + ';02:30;https://example.org/a\nSolo caminar;Regla B' + rule + ';5;https://example.org/b');
  await page.waitForFunction(() => document.querySelector('#wheel-import-status').textContent.includes('Lista reemplazada'));
  const imported = 'Sin saltar | 02:30\nSolo caminar | 05:00';
  assert.equal(await page.inputValue('#wheel-options'), imported);
  await upload('objetivo,descripcion,minutero\nUno,,2\nDos,,00:99');
  await page.waitForFunction(() => document.querySelector('#wheel-import-status').textContent.includes('Fila 3'));
  assert.equal(await page.inputValue('#wheel-options'), imported);
  await wait(500);
  await page.reload();
  await page.waitForSelector('#scenes option', { state: 'attached' });
  await click('#setup-nav [aria-controls="direction"]');
  await click('[data-desk=wheel]');
  assert.equal(await page.inputValue('#wheel-options'), imported);
  assert.equal(await page.inputValue('#challenge-collapse'), '5');
  assert.equal(await page.inputValue('#alert-x'), '100');
  await click('#alert-position summary');
  await select('#alert-format', 'vertical');
  assert.equal(await page.inputValue('#alert-y'), '0');
  await click('#alert-reset');
  assert.equal(await page.inputValue('#alert-y'), '100');
  await select('#alert-format', 'horizontal');
  assert.equal(await page.inputValue('#alert-x'), '100');
  await click('#alert-reset');
  await click('#show-preview-controls');
  await click('[data-action=wheel-show]');
  await page.waitForSelector('[data-action=resume-cue]:visible');
  const scroll = await page.evaluate(() => scrollY);
  await click('[data-action=resume-cue]');
  await page.waitForSelector('#quick-result:visible');
  assert.equal(await page.evaluate(() => scrollY), scroll);
  const winner = await page.textContent('#challenge-name');
  assert.equal(await page.textContent('#challenge-description'), (winner === 'Sin saltar' ? 'Regla A' : 'Regla B') + rule);
  const toggle = '[data-action=challenge-expand]';
  assert.equal(await page.textContent(toggle), 'Contraer alerta');
  await page.waitForFunction(() => document.querySelector('#challenge-expand').textContent === 'Expandir alerta');
  await wait(250);
  const compact = await sampleRow(.19);
  await click(toggle);
  await wait(250);
  assert.notEqual((await sampleRow(.19)).horizontal, compact.horizontal);
  await click(toggle);
  await wait(250);
  assert.deepEqual(await sampleRow(.19), compact);
  // Sample on the page clock so a delayed Playwright round trip cannot consume the 4 s hold.
  const [still, held, scrolling] = await page.locator('[data-format=horizontal] .program-canvas').evaluate(async canvas => {
    const sample = () => {
      const scale = canvas.height / 720;
      const pixels = canvas.getContext('2d').getImageData(canvas.width / 2 - 180 * scale,
        89 * scale, 360 * scale, 21 * scale).data;
      return pixels.reduce((sum, n, index) => (sum + n * index) % 1000000007, 0);
    };
    const start = sample();
    await new Promise(resolve => setTimeout(resolve, 900));
    const held = sample();
    await new Promise(resolve => setTimeout(resolve, 3600));
    return [start, held, sample()];
  });
  assert.equal(held, still);
  assert.notEqual(scrolling, still);
  const card = page.locator('[data-format=horizontal] .alert-drag');
  await card.scrollIntoViewIfNeeded();
  const original = await card.boundingBox();
  const moveCard = async (dy) => {
    // Center the hit target below the sticky live controls.
    await card.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await card.hover();
    const box = await card.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    assert.ok(await card.evaluate(el => el.closest('.screen').hasAttribute('data-alert-drag')));
    await page.mouse.move(x, y + dy, { steps: 6 });
    await page.mouse.up();
    await wait(250);
    return card.evaluate(el => parseFloat(el.style.top));
  };
  assert.equal(await card.getAttribute('data-phase'), 'compact');
  assert.ok(original.width > 0);
  const compactTop = await moveCard(100);
  assert.ok(compactTop > 15, JSON.stringify({ compactTop, errors }));
  await click(toggle);
  await page.waitForSelector('[data-format=horizontal] .alert-drag[data-phase=expanded]');
  assert.ok(await card.evaluate(el => parseFloat(el.style.top) < 4));
  assert.ok(await moveCard(55) > 8);
  await click(toggle);
  await page.waitForSelector('[data-format=horizontal] .alert-drag[data-phase=compact]');
  assert.equal(await card.evaluate(el => parseFloat(el.style.top)), compactTop);
  await click('#undo-layout');
  await click('#undo-layout');
  await wait(250);
  assert.ok(await card.evaluate(el => parseFloat(el.style.top) < 4));
  const guide = page.locator('#quick-result [data-guide]');
  const expected = 'https://example.org/' + (winner === 'Sin saltar' ? 'a' : 'b');
  assert.equal(await guide.getAttribute('href'), expected);
  assert.equal(await guide.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(page.context().pages().length, 1);
  await page.context().route('https://example.org/**', route => route.fulfill({ contentType: 'text/html', body: '<title>Guía</title>' }));
  const opening = page.waitForEvent('popup');
  await guide.click();
  const popup = await opening;
  await popup.waitForLoadState();
  assert.equal(popup.url(), expected);
  await popup.close();
  await click('[data-action=challenge-clear]');
  assert.equal(await guide.isVisible(), false);
  await add('ticker', 'both');
  await select('#edit-format', 'vertical');
  const rows = page.locator('#sources .source');
  const verticalOrder = await rows.allTextContents();
  await select('#edit-format', 'horizontal');
  const order = await rows.allTextContents();
  await page.locator('#sources').evaluate(el => el.scrollIntoView({ block: 'center' }));
  const targetHeight = await rows.nth(1).evaluate(el => el.clientHeight);
  await rows.first().dragTo(rows.nth(1), { targetPosition: { x: 12, y: targetHeight - 5 } });
  assert.deepEqual(await rows.allTextContents(), [order[1], order[0], ...order.slice(2)]);
  await select('#edit-format', 'vertical');
  assert.deepEqual(await rows.allTextContents(), verticalOrder);
  await select('#edit-format', 'horizontal');
  await click('#undo-layout');
  assert.deepEqual(await rows.allTextContents(), order);
  const message = 'Gracias por acompañarnos\nObjetivo de hoy · 10 victorias';
  await page.fill('#ticker-text', message);
  await click('#ticker-apply');
  await select('#ticker-direction', 'right');
  await select('#ticker-theme', 'red');
  const stripe = () => page.locator('[data-format=horizontal] .program-canvas').evaluate(canvas => {
    const data = canvas.getContext('2d').getImageData(0, Math.floor(canvas.height * .94), canvas.width, 1).data;
    return data.reduce((sum, n, index) => (sum + n * index) % 1000000007, 0);
  });
  await wait(300);
  const moving = await stripe();
  await wait(400);
  assert.notEqual(await stripe(), moving);
  await click('#ticker-pause');
  await wait(250);
  const frozen = await stripe();
  await wait(400);
  assert.equal(await stripe(), frozen);
  await select('#edit-format', 'vertical');
  assert.equal(await page.inputValue('#ticker-direction'), 'left');
  assert.equal(await page.textContent('#ticker-pause'), 'Pausar cinta');
  await page.reload();
  await page.waitForSelector('#ticker-options:visible');
  await select('#edit-format', 'horizontal');
  assert.equal(await page.inputValue('#ticker-text'), message);
  assert.equal(await page.inputValue('#ticker-theme'), 'red');
  assert.equal(await page.textContent('#ticker-pause'), 'Reanudar cinta');
  await click('#ticker-pause');
  assert.equal(await page.isVisible('#quick-result'), false);
  assert.deepEqual(errors, []);
  console.log('Verificación correcta. Grabaciones de prueba en', folder);
} finally {
  await browser?.close();
  server.kill();
}
