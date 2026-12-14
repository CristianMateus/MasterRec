// Local-only end-to-end test. Stub secret storage, exercise the real output pipeline.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { installCaptureFixture } from './capture-browser.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const cwd = fileURLToPath(new URL('../', import.meta.url));
const bin = join(cwd, '../potaje-clipper/.tools/ffmpeg/bin');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-load-'));
const target = 'rtmp://127.0.0.1:24883/live/test';
const server = spawn(process.execPath, ['server.mjs'], {
  cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: '24882', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
const listen = file => spawn(join(bin, 'ffmpeg.exe'), ['-v', 'error', '-listen', '1', '-i', target,
  '-c', 'copy', join(folder, file)], { windowsHide: true, stdio: 'ignore' });
const reconnect = process.argv.includes('--recover');
const burst = process.argv.includes('--burst');
let browser, receiver;
try {
  const [ready] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Servidor'); })]);
  assert.ok(ready.toString().includes('127.0.0.1:24882'));
  console.log(folder);
  receiver = listen(reconnect ? 'first.flv' : 'received.flv');
  let closed = once(receiver, 'close');
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, permissions: [] });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await installCaptureFixture(page);
  await page.addInitScript(({ target, burst }) => {
    if (!navigator.mediaDevices) return;
    const fetchLocal = window.fetch;
    let horizontal, sent = 0;
    window.fetch = (url, options) => {
      if (url === '/api/destination/protect') return Response.json({ value: 'test' });
      if (url === '/api/destination/resolve') return Response.json({ urls: [target] });
      if (url === '/api/output' && JSON.parse(options.body).targets.some(url => url !== target)) throw Error('Local only');
      if (burst && url === '/api/output' && JSON.parse(options.body).format === 'horizontal') {
        return fetchLocal(url, options).then(async response => {
          horizontal = (await response.clone().json()).id;
          return response;
        });
      }
      // Hold a burst at the browser boundary, preserving byte order and media timestamps.
      if (burst && horizontal && url.startsWith('/api/output/' + horizontal + '/chunk') && ++sent === 2) {
        return new Promise(resolve => setTimeout(resolve, 6500)).then(() => fetchLocal(url, options));
      }
      return fetchLocal(url, options);
    };
    const capture = navigator.mediaDevices.getUserMedia;
    navigator.mediaDevices.getUserMedia = async options => {
      const stream = await capture(options);
      stream.getVideoTracks().forEach(track => { track.stop(); stream.removeTrack(track); });
      const canvas = document.createElement('canvas');
      canvas.width = 1920;
      canvas.height = 1080;
      const ctx = canvas.getContext('2d');
      const texture = document.createElement('canvas');
      if (burst) {
        texture.width = 2048;
        texture.height = 1080;
        const pixels = texture.getContext('2d').createImageData(2048, 1080);
        const rgba = new Uint32Array(pixels.data.buffer);
        for (let i = 0; i < rgba.length; i++) rgba[i] = 0xff000000 | (Math.random() * 0xffffff);
        texture.getContext('2d').putImageData(pixels, 0, 0);
      }
      ctx.font = 'bold 60px system-ui';
      let frame = 0;
      setInterval(() => {
        ctx.fillStyle = '#163042';
        ctx.fillRect(0, 0, 1920, 1080);
        if (burst) ctx.drawImage(texture, -(frame * 73 % 128), 0);
        ctx.fillStyle = '#a6fbd0';
        for (let i = 0; i < 100; i++) ctx.fillRect((frame * 9 + i * 131) % 1920, (i * 71) % 1080, 60, 24);
        ctx.fillText('MasterRec ' + frame++, 660, 550);
      }, 1000 / 30);
      stream.addTrack(canvas.captureStream(30).getVideoTracks()[0]);
      return stream;
    };
  }, { target, burst });
  await page.goto('http://127.0.0.1:24882');
  await page.waitForSelector('#scenes option', { state: 'attached' });
  await page.click('#open-sources');
  await page.click('[data-add=device]');
  await page.waitForFunction(() => document.querySelector('#audio-device').value === 'card-audio');
  await page.click('#device-connect');
  await page.waitForSelector('.restart-source');
  for (const format of ['horizontal', 'vertical']) {
    await page.selectOption(`[data-format=${format}] [data-field=mode]`, 'record');
    await page.selectOption(`[data-format=${format}] [data-field=quality]`, '1080');
  }
  await page.click('#stream-destinations');
  await page.selectOption('#destination-platform', burst ? 'kick' : 'custom');
  await page.fill('#destination-name', 'RTMP local');
  await page.fill('#destination-server', 'rtmp://127.0.0.1:24883/live');
  await page.fill('#destination-key', 'test');
  await page.click('#stream-destination-form [type=submit]');
  await page.waitForSelector('.saved-destination');
  await page.keyboard.press('Escape');
  await page.selectOption('[data-format=horizontal] [data-field=mode]', 'both');
  await page.check('[data-format=horizontal] .destination-toggle input');
  if (process.argv.includes('--720')) {
    await page.click('[data-format=horizontal] .light-stream');
    assert.equal(await page.inputValue('[data-format=horizontal] [data-field=quality]'), '1080');
    assert.match(await page.textContent('#upload-estimate'), /3,2 Mb/);
  }
  await page.click('[data-format=vertical] .vertical-window');
  await page.click('[data-output=both]');
  await page.waitForFunction(() => [...document.querySelectorAll('.output-status')].every(el => el.textContent.includes('Grabando')));
  if (burst) await page.waitForTimeout(12000);
  await page.waitForTimeout(6000);
  if (reconnect || process.argv.includes('--drop')) receiver.kill();
  if (reconnect) {
    await closed;
    await page.waitForTimeout(3500);
    receiver = listen('received.flv');
    closed = once(receiver, 'close');
    await page.waitForTimeout(12000);
  }
  const sustained = process.argv.includes('--sustained');
  await page.waitForTimeout(sustained ? 115000 : process.argv.includes('--minute') ? 54000 : 6500);
  console.log(await page.locator('.output-status, .window-size:not(:empty)').allTextContents());
  const previews = await page.locator('.program-canvas').evaluateAll(items => items.map(c => [c.width, c.height]));
  console.log('Editor', previews);
  assert.ok(previews.every(([w, h]) => w * h < 1920 * 1080));
  if (!process.argv.includes('--drop')) assert.match(await page.textContent('[data-format=horizontal] .output-status'), /Codificador del directo: \d+ fps/);
  await page.click('[data-output=both]');
  await page.waitForFunction(() => [...document.querySelectorAll('.output-status')].every(e => e.textContent.includes('Guardado')));
  await Promise.race([closed, new Promise(resolve => setTimeout(resolve, 2000))]);
  const log = await readFile(join(folder, 'broadcast.log'), 'utf8');
  console.log(log);
  if (reconnect) assert.match(log, /restableció la conexión/);
  if (burst && !process.argv.includes('--drop')) {
    assert.doesNotMatch(log, /Falló un destino|Se agotó la memoria/);
    assert.match(log, /recuperó el ritmo/);
  }
  const files = (await readdir(folder)).filter(name => name.endsWith('.mkv') || name.endsWith('.flv'));
  assert.equal(files.filter(name => name.endsWith('.mkv')).length, 2);
  if (!process.argv.includes('--drop')) assert.ok(files.includes('received.flv'));
  for (const file of files) {
    if (file === 'first.flv' || (file.endsWith('.flv') && process.argv.includes('--drop'))) continue;
    const { streams, format } = JSON.parse(execFileSync(join(bin, 'ffprobe.exe'), ['-v', 'error', '-count_packets',
      '-show_streams', '-show_format', '-of', 'json', join(folder, file)], { windowsHide: true }));
    const video = streams.find(s => s.codec_name === 'h264');
    const short = file.endsWith('.flv') && process.argv.includes('--720') ? 720 : 1080;
    const long = short === 720 ? 1280 : 1920;
    assert.deepEqual([video.width, video.height], file.includes('vertical') ? [short, long] : [long, short]);
    assert.ok(streams.some(s => s.codec_name === 'aac'));
    const min = sustained ? 120 : process.argv.includes('--minute') ? 58 : 12;
    assert.ok(Number(format.duration) > (reconnect && file.endsWith('.flv') ? 4 : min));
    assert.ok(video.nb_read_packets / format.duration >= 27, 'Rendimiento inferior a 27 fps en ' + file);
    console.log(file, format.duration, (video.nb_read_packets / format.duration).toFixed(1), 'fps');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  receiver?.kill();
  server.kill();
}
