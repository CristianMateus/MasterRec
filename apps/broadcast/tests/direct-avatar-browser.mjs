import { englishStudio, openPanel, simulate } from "../../avatar-screen/test-navigation.mjs";
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-direct-avatar-'));
const env = { ...process.env, MASTERREC_BROADCAST_PORT: '24968', AVATAR_STUDIO_PORT: '24969',
  MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder };
const studio = spawn(process.execPath, ['--import', './tests/direct-provider.mjs', 'server.mjs'], {
  cwd: new URL('../', import.meta.url), env, windowsHide: true, stdio: ['ignore','pipe','inherit','ipc']
});
const avatar = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../../avatar-screen/', import.meta.url), env, windowsHide: true, stdio: ['ignore','pipe','inherit']
});
let browser;
try {
  await Promise.all([studio, avatar].map(server => Promise.race([once(server.stdout,'data'),
    once(server,'exit').then(() => { throw Error('server'); })])));
  browser = await chromium.launch({ channel: 'msedge', args: ['--mute-audio'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  context.setDefaultTimeout(12000);
  const errors = [];
  context.on('page', page => page.on('pageerror', e => { console.error(e); errors.push(e.message); }));
  await context.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:')
    ? route.continue() : route.abort());
  const page = await context.newPage();
  const face = await context.newPage();
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    window.monitorPeak = 0;
    AudioNode.prototype.connect = function(target, ...args) {
      if (this instanceof AudioBufferSourceNode) target.fromBuffer = true;
      if (this.fromBuffer && target instanceof GainNode) target.fromBuffer = true;
      if (target === this.context.destination && this.fromBuffer) {
        const analyser = this.context.createAnalyser();
        connect.call(this, analyser);
        const samples = new Float32Array(analyser.fftSize);
        const timer = setInterval(() => {
          analyser.getFloatTimeDomainData(samples);
          for (const value of samples) window.monitorPeak = Math.max(window.monitorPeak, Math.abs(value));
        }, 20);
        setTimeout(() => clearInterval(timer), 12000);
      }
      return connect.call(this, target, ...args);
    };
    const start = AudioBufferSourceNode.prototype.start;
    window.cues = [];
    AudioBufferSourceNode.prototype.start = function(...args) {
      if (args.length === 3) window.cues.push(args[2]);
      return start.apply(this, args);
    };
  });
  await page.goto('http://127.0.0.1:24968');
  await englishStudio(face);
  await face.goto('http://127.0.0.1:24969/?pin-controls=1&broadcast=1');
  await face.selectOption('#character', 'bunuelo-celestial');
  assert.ok(await face.isChecked('#broadcast-likes'));
  assert.equal(await face.isChecked('#tikfinity'), false);
  const click = selector => page.locator(selector).evaluate(el => el.click());
  for (const kind of ['followers','giftAlerts']) {
    await click('#open-sources');
    await click('[data-add=' + kind + ']');
  }
  const wav = Buffer.alloc(8044);
  Buffer.from('52494646641f000057415645666d74201000000001000100401f0000803e00000200100064617461401f0000','hex').copy(wav);
  await page.setInputFiles('#gift-sound-file', { name: 'sample.wav', mimeType: 'audio/wav', buffer: wav });
  await page.waitForFunction(() => document.querySelector('#gift-sound').value === 'file');
  assert.equal(await page.inputValue('#wheel-sound'), 'off');
  await page.locator('#wheel-sound').evaluate(select => {
    select.value = 'chime';
    select.dispatchEvent(new Event('change'));
  });
  await click('#wheel-listen');
  await page.waitForFunction(() => window.cues.length === 1);
  assert.equal(await page.inputValue('#gift-sound'), 'file');
  await click('#gift-listen');
  await page.waitForFunction(() => window.cues.length === 2);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('masterrec-broadcast-project'))?.giftSound?.giftSound === 'file');
  assert.equal(await page.inputValue('#follower-sound'), 'off');
  await page.setInputFiles('#follower-sound-file', { name: 'follow.wav', mimeType: 'audio/wav', buffer: wav });
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('masterrec-broadcast-project'))?.followerSound?.followerSound === 'file');
  await click('#follower-test');
  await page.waitForFunction(() => window.cues.length === 3);
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#follower-sound').value === 'file');
  await page.waitForFunction(() => document.querySelector('#gift-sound').value === 'file');
  await page.click('[data-jump=live-monitor]');
  async function connect(name) {
    await page.fill('#live-channel', name);
    await page.click('#live-direct-connect');
    await page.waitForFunction(() => document.querySelector('#live-direct-status').textContent.includes('Conectado'));
  }
  await click('#tts-monitor');
  assert.equal(await page.isChecked('#tts-monitor'), false);
  await connect('@synthetic');
  await page.waitForSelector('#live-tts-prompt[open]');
  assert.equal(await page.inputValue('#quick-voice'), 'off');
  await page.click('#live-tts-enable');
  assert.equal(await page.inputValue('#quick-voice'), 'all');
  assert.ok(await page.isChecked('#tts-monitor'));
  assert.ok(await page.isVisible('#tts-voice'));
  const send = (event, data) => studio.send({ event, data });
  if (process.argv.includes('--voice')) {
    await page.selectOption('#quick-voice', 'fixed');
    await page.selectOption('#tts-voice', 'ald');
    const spoken = [];
    page.on('response', r => {
      if (r.url().endsWith('/api/tts') && r.request().method() === 'POST') {
        const { text, style } = r.request().postDataJSON();
        spoken.push([text, style, r.status()]);
      }
    });
    const chat = (msgId, content) => send('chat', { common: { msgId }, user: { nickname: 'Luna' }, content });
    chat('1', 'Hoy tenemos un bonito día');
    await page.waitForFunction(() => document.querySelector('#tts-messages').textContent.includes('Lectura manual'));
    const voiceResponse = page.waitForResponse(r => r.url().endsWith('/api/tts') && r.request().method() === 'POST',
      { timeout: 40000 });
    await page.evaluate(() => { window.monitorPeak = 0; });
    chat('2', 'Hola');
    const response = await voiceResponse;
    assert.equal(response.status(), 200, JSON.stringify(spoken));
    await page.waitForFunction(() => window.monitorPeak > 0.001);
    await page.waitForFunction(() => document.querySelector('#quick-silence').getAttribute('aria-busy') === 'false');
    assert.deepEqual(spoken, [['Hola', 'ald', 200]]);
    console.log('Ald monitor peak', await page.evaluate(() => window.monitorPeak));
    await page.selectOption('#quick-voice', 'all');
    chat('3', 'Hoy tenemos un bonito día');
    await page.waitForFunction(() => document.querySelector('#tts-status').textContent.includes('Leyendo al aire'));
    assert.deepEqual(spoken.at(-1), ['Hoy tenemos un bonito día', 'ald', 200]);
    await page.click('#quick-silence');
    assert.equal(await page.inputValue('#quick-voice'), 'off');
    await page.click('[data-jump=live-monitor]');
  }
  await openPanel(face, "transformations");
  await face.click('#sequence-new');
  await face.fill('#sequence-name', 'Coins');
  await face.selectOption('#sequence-event', 'coins');
  for (const [i, goal] of [100, 500, 1000].entries()) await face.fill('#form-' + (i + 1) + '-goal', String(goal));
  await face.selectOption('#power-rows select >> nth=0', 'Azul');
  await face.click('#phase-add');
  face.once('dialog', dialog => dialog.accept());
  await face.click('#power-rows fieldset:last-child button:last-child');
  await face.click('#power-save');
  await face.check('#sequence-enabled');
  await face.selectOption('#sequence', 'celestial-likes');
  const like = total => send('like', { total: String(total), count: 1 });
  const form = value => face.waitForFunction(name => document.querySelector('#active-form').textContent === name, value);
  await openPanel(face, "live");
  await face.selectOption('#power-mode', 'none');
  like(125);
  await face.waitForFunction(() => document.querySelector('#like-count').value.startsWith('125 /'));
  await form('Celestial');
  await face.selectOption('#power-mode', 'auto');
  await form('Super Saiyajin');
  assert.match(await face.textContent('#broadcast-likes-status'), /direct/);
  const follow = { user: { id: '77', nickname: 'Luna' }, common: { msgId: '22' } };
  send('follow', follow);
  send('follow', follow);
  const gift = { ...follow, giftId: '1', gift: { type: 1, name: 'Rosa' }, groupId: '88', repeatCount: 4 };
  send('gift', { ...gift, repeatEnd: 0 });
  send('gift', { ...gift, repeatEnd: 1 });
  send('gift', { ...gift, repeatEnd: 1 });
  await page.waitForFunction(() => window.cues.length === 2);
  assert.match(await page.textContent('#follower-status'), /Nuevo seguidor/);
  assert.match(await page.textContent('#live-direct-counts'), /125.*seguidores · 1$/);
  await openPanel(face, "transformations");
  await face.selectOption('#sequence', { label: 'Coins' });
  await face.waitForFunction(() => document.querySelector('#like-count').value.startsWith('100 / 500 coins'));
  await form('Super Saiyajin');
  await face.click('#sequence-up');
  await form('Azul');
  await simulate(face, "reset");
  await form('Super Saiyajin');
  await face.selectOption('#sequence', 'celestial-likes');
  await simulate(face, "reset");
  like(625);
  await form('Super Saiyajin 2');
  like(300);
  send('disconnected');
  await page.waitForFunction(() => document.querySelector('#live-direct-status').textContent.includes('Reconectando'));
  await page.waitForFunction(() => document.querySelector('#live-direct-status').textContent.includes('Conectado'));
  send('follow', follow);
  like(630);
  await face.waitForFunction(() => document.querySelector('#like-count').textContent.startsWith('505 /'));
  await face.selectOption('#sequence', { label: 'Coins' });
  assert.equal(await face.textContent('#like-count'), '0 / 100 coins');
  await face.selectOption('#sequence', 'celestial-likes');
  assert.equal(await page.isVisible('#live-tts-prompt'), false);
  assert.match(await page.textContent('#live-direct-counts'), /seguidores · 1$/);
  assert.deepEqual(await page.evaluate(() => window.cues), [0.5, 0.5]);
  await page.click('#live-direct-connect');
  await connect('@another');
  await page.click('#live-tts-skip');
  assert.equal(await page.inputValue('#quick-voice'), 'off');
  assert.equal(await page.isVisible('#tts-voice'), false);
  like(20);
  send('follow', follow);
  await page.waitForFunction(() => document.querySelector('#live-direct-counts').textContent.includes('seguidores · 1'));
  await form('Celestial');
  await face.waitForFunction(() => document.querySelector('#like-count').textContent.startsWith('20 /'));
  await page.click('#live-direct-connect');
  await openPanel(face, "live");
  await face.selectOption('#power-mode', 'none');
  await face.reload();
  await face.waitForSelector('#sequence option', { state: 'attached' });
  assert.equal(await face.inputValue('#power-mode'), 'none');
  assert.equal(await face.inputValue('#sequence'), 'celestial-likes');
  await openPanel(face, "transformations");
  await face.selectOption('#sequence', { label: 'Coins' });
  assert.equal(await face.inputValue('#sequence-name'), 'Coins');
  assert.equal(await face.inputValue('#sequence-unit'), 'coins');
  await face.click('#sequence-copy');
  assert.equal(await face.isChecked('#sequence-enabled'), true);
  face.once('dialog', dialog => dialog.accept());
  await face.click('#sequence-delete');
  assert.equal(await face.locator('#sequence option').count(), 2);
  await page.click('#open-sources');
  await page.click('[data-add=spokenChat]');
  await page.waitForFunction(() => !document.querySelector('#spoken-options').hidden);
  assert.equal(await page.inputValue('#spoken-history'), '1');
  await page.evaluate(() => {
    const history = document.querySelector('#spoken-history');
    history.value = '0';
    history.dispatchEvent(new Event('change'));
  });
  await page.waitForFunction(() => localStorage.getItem('masterrec-broadcast-project')?.includes('"spokenHistory":0'));
  assert.deepEqual(errors, []);
  console.log('OK direct likes, avatar forms/reset, follow, reconnect, room change, one cue per streak, saved WAV');
} finally {
  await browser?.close();
  studio.kill();
  avatar.kill();
}
