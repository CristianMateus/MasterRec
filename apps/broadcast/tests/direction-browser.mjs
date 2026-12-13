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
  await click('#direction summary');
  await add('text');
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
  await click('#challenge-clear');
  await copy('Horizontal', true, false);
  assert.equal(await page.inputValue('#edit-format'), 'horizontal');
  await copy('Vertical', false, true);
  assert.equal(await page.inputValue('#edit-format'), 'vertical');
  assert.equal(await page.isDisabled('#wheel-show'), true);
  await click('#wheel-add');
  await page.fill('#wheel-options', 'Primer desafío\nSegundo desafío | 01:30');
  await click('#challenge-editor summary');
  await page.getByLabel('Minutos de la opción 1').fill('1');
  await page.getByLabel('Segundos de la opción 1').fill('30');
  await page.getByLabel('Segundos de la opción 1').press('Tab');
  assert.equal(await page.inputValue('#wheel-options'), 'Primer desafío | 01:30\nSegundo desafío | 01:30');
  await click('#wheel-spin');
  await page.waitForFunction(() => document.querySelector('#wheel-status').textContent.includes('Ruleta oculta'));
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
  await click('#direction summary');
  await click('[data-desk=wheel]');
  assert.equal(await page.inputValue('#wheel-delay'), '3');
  assert.equal(await page.inputValue('#wheel-options'), list);
  assert.equal(await page.inputValue('#wheel-sound'), 'file');
  assert.match(await page.textContent('#wheel-round'), /1999 de 2000/);
  await click('[data-output=both]');
  console.log('Esperando el inicio de ambas grabaciones');
  await page.waitForFunction(() => [...document.querySelectorAll('.output-status')].every(item => item.dataset.state === 'active'),
    undefined, { timeout: 45000 }).catch(async error => {
    console.error(await page.locator('.output-status').allTextContents(), errors);
    throw error;
  });
  console.log('Grabaciones activas');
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
  await click('#direction summary');
  await click('[data-desk=wheel]');
  assert.equal(await page.inputValue('#wheel-options'), imported);
  assert.equal(await page.inputValue('#challenge-collapse'), '5');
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
  assert.deepEqual(errors, []);
  console.log('Verificación correcta. Grabaciones de prueba en', folder);
} finally {
  await browser?.close();
  server.kill();
}
