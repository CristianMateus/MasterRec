import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-peaks-'));
const port = '25816';
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../', import.meta.url), windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: port, MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
let browser;
try {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('server'); })]);
  browser = await chromium.launch({ channel: 'msedge', headless:true, args: ['--mute-audio','--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => { errors.push(error.message); console.error(error); });
  await page.route('**/studio.mjs', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() +
      '\nwindow.fixture = { getAudio, routeAudio, addSource, layouts, currentScene, holdProgram, applyVolume, updatePeaks };' });
  });
  await page.goto('http://127.0.0.1:' + port);
  await page.waitForSelector('#scenes option',{state:'attached'});
  const threshold = page.locator('#peak-limit');
  assert.equal(await threshold.inputValue(), '-3');
  await threshold.evaluate(el => { el.value = '-5'; el.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('masterrec-broadcast-project'))?.peakLimit === -5);
  await page.reload();
  await page.waitForSelector('#scenes option',{state:'attached'});
  assert.equal(Number(await threshold.inputValue()), -5);
  await page.evaluate(async () => {
    const {audio} = await fixture.getAudio();
    window.signals = [];
    for (const [name, formats] of [['A',['horizontal','vertical']], ['B',['horizontal']], ['C',['vertical']]]) {
      const node = audio.createConstantSource();
      node.offset.value = name === 'C' ? 0 : .6;
      const source = {kind:'audioinput', name, audio:node, audible:true, level:100};
      fixture.routeAudio(source);
      fixture.addSource(source, formats);
      signals.push(source);
      node.start();
    }
    fixture.applyVolume();
  });
  const expect = (name, state, text) => page.waitForFunction(([name,state,text]) =>
    [...document.querySelectorAll('#audio-peaks > div')].some(row =>
      row.firstChild.textContent === name && row.dataset.level === state && row.lastChild.textContent.includes(text)),
    [name,state,text], { timeout:4500 });
  await expect('A','warn','-4.4');
  await expect('B','warn','-4.4');
  await expect('C','ok','−∞');
  await expect('Mezcla horizontal','clip','1.6');
  await expect('Mezcla vertical','warn','-4.4');
  await page.evaluate(() => {
    fixture.holdProgram(fixture.layouts.get('vertical'), fixture.currentScene());
    signals[0].audible = signals[1].audible = false;
    fixture.applyVolume();
  });
  await page.waitForTimeout(400);
  await expect('Mezcla horizontal','clip','1.6');
  await expect('Mezcla horizontal','ok','−∞');
  await expect('Mezcla vertical','warn','-4.4');
  await page.evaluate(() => {
    signals[0].audio.offset.value = 0;
    signals[2].audio.offset.value = 1;
  });
  await expect('Mezcla vertical','clip','0.0');
  await expect('Mezcla horizontal','ok','−∞');
  console.log('ms por actualización estable, cinco medidores', await page.evaluate(() => {
    const start = performance.now();
    for (let i=0;i<2000;i++) fixture.updatePeaks();
    return (performance.now()-start)/2000;
  }));
  assert.deepEqual(errors,[]);
  console.log('OK umbral, entradas, suma, silencio, retención y mezclas independientes');
} finally {
  await browser?.close();
  server.kill();
}
