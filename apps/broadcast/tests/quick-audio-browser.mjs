import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { installCaptureFixture } from './capture-browser.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-mix-'));
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../', import.meta.url), windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: '24897', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
let browser;
try {
  const [message] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit')]);
  assert.match(String(message), /127\.0\.0\.1:24897/);
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--mute-audio'] });
  const p = await browser.newPage({ permissions: [] });
  const errors = [];
  p.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  await installCaptureFixture(p);
  await p.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    window.routes = [];
    AudioNode.prototype.connect = function (to, ...rest) {
      if (this instanceof AnalyserNode && to instanceof GainNode) routes.push(to);
      return connect.call(this, to, ...rest);
    };
    navigator.mediaDevices.getDisplayMedia = async options => {
      if (options.systemAudio !== 'include') throw Error('Missing system audio');
      const stream = document.createElement('canvas').captureStream();
      if (!window.noTrack) stream.addTrack(new AudioContext().createMediaStreamDestination().stream.getAudioTracks()[0]);
      window.desktopFixture = stream;
      return stream;
    };
  });
  await p.goto('http://127.0.0.1:24897');
  await p.waitForSelector('#scenes option', { state: 'attached' });
  await p.click('#open-sources');
  await p.click('[data-add=device]');
  await p.waitForFunction(() => document.querySelector('#audio-device').value === 'card-audio');
  await p.click('#device-connect');
  const levels = () => p.evaluate(() => routes.map(node => Math.round(node.gain.value * 100)));
  const quick = p.locator('#quick-inputs');
  await p.click('[data-jump=preview-controls]');
  await quick.scrollIntoViewIfNeeded();
  assert.equal(await quick.locator('.audio-wave').count(), 2);
  const waitForWaves = expected => p.waitForFunction(expected => {
    const waves = [...document.querySelectorAll('#quick-inputs .audio-wave')];
    return waves.every((canvas, i) => {
      const last = canvas.getContext('2d').getImageData(canvas.width - 4, 0, 1, canvas.height).data;
      const height = last.filter((channel, j) => j % 4 === 3 && channel > 0).length;
      return (height > 2) === expected[i];
    });
  }, expected, { timeout: 5000 });
  await quick.locator('input').first().fill('33');
  await quick.locator('input').last().fill('79');
  assert.deepEqual(await levels(), [79,33,33]);
  await waitForWaves([true,true]);
  await quick.locator('button').first().click();
  assert.deepEqual(await levels(), [79,0,0]);
  await waitForWaves([false,true]);
  await quick.locator('.card-public').click();
  assert.deepEqual(await levels(), [79,33,33]);
  await quick.locator('input').first().fill('0');
  await quick.locator('.card-public').click();
  assert.deepEqual(await levels(), [79,79,79]);
  await quick.locator('input').first().fill('33');
  await quick.locator('button').first().click();
  // Simulate losing just the HDMI audio while both video and local monitoring remain enabled.
  await p.evaluate(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    const query = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = descriptor => descriptor.name === 'microphone' ?
      Promise.resolve({ state: 'granted' }) : query(descriptor);
    window.cardVideo = captureCalls[0].getVideoTracks()[0];
    window.reopened = [];
    navigator.mediaDevices.getUserMedia = async options => {
      if (options.video !== false) return open(options);
      if (window.inputBusy) throw new DOMException('Entrada ocupada', 'NotReadableError');
      if (options.audio.deviceId.exact !== 'card-audio') throw Error('Unexpected audio device');
      const ctx = new AudioContext();
      const tone = ctx.createOscillator();
      const dest = ctx.createMediaStreamDestination();
      tone.connect(dest);
      tone.start();
      reopened.push(dest.stream.getAudioTracks()[0]);
      return dest.stream;
    };
    const track = captureCalls[0].getAudioTracks()[0];
    track.stop();
    track.dispatchEvent(new Event('ended'));
  });
  await p.waitForFunction(() => reopened.length === 1 && captureCalls[0].getAudioTracks()[0] === reopened[0]);
  await quick.scrollIntoViewIfNeeded();
  await waitForWaves([false,true]);
  await p.locator('.repair-audio').click();
  await p.waitForFunction(() => reopened.length === 2 && reopened[0].readyState === 'ended');
  assert.ok(await p.evaluate(() => cardVideo.readyState === 'live' && captureCalls[0].getVideoTracks()[0] === cardVideo &&
    captureCalls[0].getAudioTracks().length === 1 && captureCalls[0].getAudioTracks()[0] === reopened[1]));
  await p.evaluate(() => { window.inputBusy = true; });
  await p.locator('.repair-audio').click();
  await p.locator('.restart-control').filter({hasText:'Entrada ocupada'}).waitFor();
  assert.ok(await p.evaluate(() => reopened[1].readyState === 'live' && cardVideo.readyState === 'live'));
  assert.deepEqual(await levels(), [79,0,0]);
  await quick.scrollIntoViewIfNeeded();
  await waitForWaves([false,true]);
  assert.equal(await p.locator('.screen .audio-wave').count(), 0);
  for (const id of ['#music-volume', '#wheel-volume', '[data-tts-setting=volume]']) {
    assert.ok(await p.locator(id).evaluate(input => input.previousElementSibling.matches('canvas.audio-wave')));
  }
  assert.equal(await p.inputValue('#mixer .mix-line input'), '33');
  await p.click('#desktop-connect');
  await p.waitForSelector('#desktop-send:enabled');
  assert.equal(await p.evaluate(() => desktopFixture.getVideoTracks()[0].readyState), 'ended');
  assert.deepEqual(await levels(), [79,0,0,0,0,0]);
  await p.fill('#desktop-level', '41');
  await p.click('#desktop-send');
  assert.deepEqual(await levels(), [79,0,0,0,41,41]);
  await p.click('#desktop-connect');
  assert.equal(await p.evaluate(() => desktopFixture.active), false);
  await p.evaluate(() => { window.noTrack = true; });
  await p.click('#desktop-connect');
  await p.waitForFunction(() => document.querySelector('#desktop-status').textContent.includes('Sin audio'));
  await p.click('#open-sources');
  await p.click('[data-add=nowPlaying]');
  await p.fill('#song-title', 'Prueba local');
  await p.fill('#song-artist', 'Artista de prueba');
  await p.click('#song-form button');
  assert.equal(await p.textContent('#song-info'), 'Prueba local · Artista de prueba');
  await p.check('#song-auto');
  await p.evaluate(() => document.dispatchEvent(new CustomEvent('masterrec-song-result', {
    detail: JSON.stringify({ title: 'Tema de prueba', artist: 'Ejemplo' })
  })));
  assert.equal(await p.textContent('#song-info'), 'Tema de prueba · Ejemplo');
  await p.waitForTimeout(500);
  const project = await p.evaluate(() => JSON.parse(localStorage.getItem('masterrec-broadcast-project')));
  const card = project.scenes.flatMap(s => s.layers).find(s => s.kind === 'device');
  assert.deepEqual([card.monitorLevel,card.level,card.audible,project.desktopLevel], [79,33,false,41]);
  assert.ok(!JSON.stringify(project).includes('Tema de prueba'));
  await p.click('#song-clear');
  await p.click('#open-sources');
  await p.selectOption('#source-scope', 'horizontal');
  await p.click('[data-add=wheel]');
  await p.fill('#wheel-options', 'Primero\nSegundo');
  await p.selectOption('#quick-wheel-delay', '0');
  assert.equal(await p.inputValue('#wheel-delay'), '0');
  await p.click('#preview-controls [data-manual-goal]');
  await p.fill('#manual-name', 'Anterior');
  await p.selectOption('#manual-scope', 'both');
  await p.click('#manual-submit');
  await p.waitForFunction(() => document.querySelectorAll('.alert-drag:not([hidden])').length === 2);
  await p.click('[data-action=wheel-spin]');
  await p.waitForSelector('[data-format=horizontal] .alert-drag', { state:'hidden', timeout: 2600 });
  assert.ok(await p.isVisible('[data-format=vertical] .alert-drag'));
  await p.waitForSelector('[data-format=horizontal] .alert-drag:visible');
  assert.match(await p.textContent('#quick-name'), /Primero|Segundo/);
  await p.waitForTimeout(5700);
  assert.ok(await p.isVisible('[data-action=wheel-hide]'));
  await p.click('[data-action=wheel-hide]');
  assert.ok(await p.isVisible('[data-format=horizontal] .alert-drag'));
  await p.selectOption('#quick-wheel-delay', '3');
  assert.equal(await p.inputValue('#wheel-delay'), '3');
  assert.deepEqual(errors, []);
  await p.click('[data-format=vertical] .camera-check');
  await p.waitForSelector('[data-format=vertical] .camera-check:enabled');
  console.log(await p.textContent('[data-format=vertical] .camera-diagnostic'));
  assert.ok(await p.isHidden('[data-format=horizontal] .camera-check'));
  assert.equal(await p.getAttribute('[data-format=vertical] .virtual-camera','aria-pressed'), 'false');
  console.log('OK monitor, público, escritorio, widget, ruleta y diagnóstico de cámara');
} finally {
  await browser?.close();
  server.kill();
}
