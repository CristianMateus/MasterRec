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
  await select('#motion-in', 'pop');
  await select('#motion-out', 'fade');
  await click('#animate');
  await select('#transition', 'smart');
  await select('[data-format=vertical] [data-field=mode]', 'record');
  await add('wheel', 'horizontal');
  await page.fill('#wheel-options', 'Uno\nDos\nTres');
  await wait(750);
  const before = await pixels();
  await click('#wheel-show');
  await page.waitForSelector('#resume-cue:enabled');
  const during = await pixels();
  assert.notEqual(during.horizontal, before.horizontal);
  assert.equal(during.vertical, before.vertical);
  await click('#resume-cue');
  await page.waitForFunction(() => document.querySelector('#direction-status').textContent.startsWith('Resultado'));
  await click('#stop-cue');
  await wait(250);
  assert.deepEqual(await pixels(), before);
  await copy('Horizontal', true, false);
  assert.equal(await page.inputValue('#edit-format'), 'horizontal');
  await copy('Vertical', false, true);
  assert.equal(await page.inputValue('#edit-format'), 'vertical');
  await click('#wheel-show');
  assert.match(await page.textContent('#direction-status'), /visible/);
  await select('#scenes', { index: 0 });
  await wait(750);
  await click('#pin-scene');
  await wait(450);
  await page.reload();
  await page.waitForSelector('#scenes option', { state: 'attached' });
  assert.equal(await page.inputValue('#transition'), 'smart');
  assert.equal(await page.locator('#cue-buttons button').count(), 7);
  await click('#direction summary');

  await click('[data-output=both]');
  await page.waitForFunction(() => [...document.querySelectorAll('.output-status')].every(item => item.dataset.state === 'active'));
  await verifyCaptureRestart(page);
  await select('#scenes', { index: 1 });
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
  await page.waitForFunction(() => [...document.querySelectorAll('.output-status')].every(item => item.textContent.includes('Guardado')));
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
  assert.deepEqual(errors, []);
  console.log('Verificación correcta. Grabaciones de prueba en', folder);
} finally {
  await browser?.close();
  server.kill();
}
