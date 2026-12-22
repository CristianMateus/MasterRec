import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { installCaptureFixture } from './capture-browser.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
assert.ok(process.env.WGC_PROBE, 'Define WGC_PROBE según REALIZACION.md');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-projector-'));
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../', import.meta.url), windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: '24887', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
let browser;
try {
  const [message] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit')]);
  assert.match(String(message), /127\.0\.0\.1:24887/);
  browser = await chromium.launch({ channel: 'msedge', headless: false, args: [
    '--disable-background-timer-throttling','--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion'
  ] });
  const p = await browser.newPage({ viewport: null, permissions: [] });
  p.setDefaultTimeout(15000);
  await installCaptureFixture(p);
  await p.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement('canvas');
      c.width = 1920;
      c.height = 1080;
      const ctx = c.getContext('2d');
      let n = 0;
      setInterval(() => {
        ctx.fillStyle = '#1644ee';
        ctx.fillRect(0,0,c.width,c.height);
        ctx.fillStyle = 'white';
        ctx.fillRect(n++ * 13 % c.width,0,80,c.height);
      }, 1000/30);
      return c.captureStream(30);
    };
  });
  await p.goto('http://127.0.0.1:24887');
  await p.click('#open-sources');
  await p.click('[data-add=device]');
  await p.waitForFunction(() => document.querySelector('#audio-device').value === 'card-audio');
  await p.click('#device-connect');
  await p.waitForSelector('.restart-source');
  await p.selectOption('[data-format=vertical] [data-field=quality]', '1080');
  const opened = p.waitForEvent('popup');
  const errors = [];
  p.on('pageerror', e=>errors.push(e.message));
  const ready = p.waitForResponse(r => r.url().endsWith('/vertical-window'));
  await p.click('.clean-window:visible');
  const popup = await opened;
  assert.equal(await popup.evaluate(() =>
    document.querySelector('canvas').getContext('2d').getContextAttributes().desynchronized), false);
  const status = p.locator('[data-format=vertical] .window-size');
  const { pid } = await (await ready).json();
  await p.waitForFunction(() => document.querySelector('[data-format=vertical] .window-size').textContent.includes('Captura MasterRec'));
  await popup.mouse.dblclick(250,250);
  await popup.waitForFunction(() => document.title.startsWith('MasterRec-Right-'), null, { timeout: 4000 });
  await popup.evaluate(() => {
    const ctx = document.querySelector('canvas').getContext('2d');
    const draw = ctx.drawImage.bind(ctx);
    let frame = 0;
    ctx.drawImage = (...args) => {
      draw(...args);
      ctx.save();
      ctx.resetTransform();
      ctx.fillStyle = 'blue';
      for (const x of [0,1040]) for (const y of [0,1880]) ctx.fillRect(x,y,40,40);
      ctx.fillStyle = 'rgb(' + (frame++ % 10 * 24) + ',0,0)';
      ctx.fillRect(100,100,80,80);
      ctx.fillRect(900,1740,80,80);
      ctx.restore();
    };
  });
  await p.bringToFront();
  const probe = spawn(process.env.WGC_PROBE, [String(pid), process.env.TEST_SECONDS || '15'],
    { windowsHide:true, stdio:['ignore','inherit','inherit'] });
  const [code] = await once(probe,'exit');
  console.log(await status.textContent());
  assert.equal(code,0);
  await p.click('.close-window:visible');
  await p.waitForFunction(() => !document.querySelector('[data-format=vertical] .window-size').textContent);
  await p.waitForTimeout(600);
  await p.selectOption('[data-format=vertical] [data-field=quality]', '720');
  const reopened = p.waitForEvent('popup');
  await p.click('.clean-window:visible');
  const small = await reopened;
  await p.waitForFunction(() => document.querySelector('[data-format=vertical] .window-size').textContent.includes('Captura MasterRec'));
  assert.deepEqual(await small.evaluate(() => [innerWidth,innerHeight]),[720,1280]);
  await small.keyboard.down('Escape').catch(error => { if (!small.isClosed()) throw error; });
  await p.waitForFunction(() => !document.querySelector('[data-format=vertical] .window-size').textContent);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.kill();
}
