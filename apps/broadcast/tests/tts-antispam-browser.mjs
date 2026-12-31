import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--mute-audio'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const index = await readFile(new URL('../web/index.html', import.meta.url), 'utf8');
  await page.route('http://broadcast.test/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({
      contentType: 'text/html', body: index.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    });
    if (/^\/[a-z-]+\.mjs$/.test(path)) return route.fulfill({
      contentType: 'text/javascript', body: await readFile(new URL('../web' + path, import.meta.url))
    });
    return route.fulfill({ status: 404 });
  });
  const reference = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time: reference });
  await page.clock.pauseAt(new Date(+reference + 1000));
  await page.goto('http://broadcast.test/');
  await page.evaluate(async () => {
    const { createTextToSpeech } = await import('/text-to-speech.mjs');
    window.requests = [];
    window.spoken = [];
    const audio = {
      get currentTime() { return performance.now() / 1000; },
      destination: {},
      decodeAudioData: async duration => ({ duration }),
      createGain: () => ({ gain: {}, connect() {}, disconnect() {}, fftSize: 32,
        getFloatTimeDomainData(samples) { samples.fill(0); } }),
      createBufferSource() {
        const source = new EventTarget();
        let timer;
        const end = () => source.dispatchEvent(new Event('ended'));
        return Object.assign(source, {
          connect() {}, disconnect() {},
          start(at) { timer = setTimeout(end, Math.round((at - audio.currentTime) * 1000) + source.buffer.duration); },
          stop() { clearTimeout(timer); end(); }
        });
      }
    };
    window.tts = createTextToSpeech({
      getAudio: async () => ({ audio, mix: {} }),
      request: async (endpoint, method, payload) => {
        if (endpoint !== 'tts') return;
        if (!method) return { classic: true };
        requests.push(payload.text);
        return payload.text === 'Presentación larga' ? 16000 : 100;
      },
      save() {}, onSpoken: (_, text) => spoken.push(text)
    });
    window.mode = value => {
      const input = document.querySelector('#quick-voice');
      input.value = value;
      input.dispatchEvent(new Event('change'));
    };
    window.send = (type, name, message, extra) => tts.receive({ type, name, message, ...extra });
  });
  const requests = () => page.evaluate(() => window.requests.slice());
  await page.evaluate(() => {
    mode('all');
    send('tiktok', 'Nora', '¡Qué buena partida!', { senderId: '123' });
  });
  await page.evaluate(() => {
    send('tiktok', 'Nora nueva', 'Vamos al siguiente nivel', { senderId: '123' });
    send('kick', 'Nora', 'Qué buena partida mañana', { voter: '123' });
    send('tiktok', 'Santi', 'Antes de salir miren el mapa');
    send('kick', 'Luna', 'Podemos regresar por el puente');
    for (let i = 0; i < 30; i++) send('kick', 'Cuenta ' + i, 'Comentario de ráfaga ' + i);
  });
  await page.clock.runFor(7000);
  assert.deepEqual(await requests(), ['¡Qué buena partida!', 'Qué buena partida mañana',
    'Antes de salir miren el mapa', 'Podemos regresar por el puente']);
  assert.deepEqual(await page.evaluate(() => window.spoken), await requests());

  await page.evaluate(() => {
    tts.disconnectChat();
    mode('all');
    send('tiktok', 'Nora', 'Que bueeena partida!!! 👋', { senderId: '123' });
    send('tiktok', 'Nora', 'Qué buena partida ahora', { senderId: '123' });
    send('kick', 'Fede', 'holaaaaaa desde casa');
    send('tiktok', 'Fede', 'vamos vamos vamos vamos');
    send('kick', 'Fede', 'salto alto salto alto salto alto salto alto');
    send('kick', 'Fede', 'Qué bien 👋👋👋👋👋👋');
    send('tiktok', 'Fede', 'musica-cancion:"Tema de ensayo"');
    send('kick', 'Fede', '/music:“ ”');
    send('kick', 'Fede', 'p.u.t.4');
    send('kick', 'Fede', 'Hola');
    send('tiktok', 'Julia', 'Hola');
  });
  await page.clock.runFor(6500);
  assert.deepEqual((await requests()).slice(4), ['Qué buena partida ahora', 'Hola', 'Hola']);

  await page.evaluate(() => {
    const input = document.querySelector('[data-tts-limit="perMinute"]');
    input.value = 2;
    input.dispatchEvent(new Event('change'));
    send('kick', 'Fede', 'Nos vemos en la siguiente ronda');
  });
  await page.clock.runFor(100);
  assert.equal((await requests()).length, 7);
  assert.match(await page.textContent('#tts-timing'), /Omitidos por límite · 1/);
  await page.clock.fastForward(60000);
  await page.evaluate(() => send('kick', 'Fede', 'Nos vemos en la siguiente ronda'));
  await page.evaluate(() => {
    const textarea = document.querySelector('#tts textarea');
    textarea.value = 'Presentación larga';
    textarea.form.dispatchEvent(new Event('submit', { cancelable: true }));
    send('tiktok', 'Julia', 'Esta pregunta habrá caducado');
    const gift = document.querySelector('#tts-gift');
    gift.checked = true;
    gift.dispatchEvent(new Event('change'));
  });
  await page.clock.runFor(3500);
  assert.deepEqual((await requests()).slice(7), ['Nos vemos en la siguiente ronda', 'Presentación larga']);
  await page.clock.runFor(20000);
  assert.equal((await requests()).includes('Esta pregunta habrá caducado'), false);
  assert.match(await page.textContent('#tts-timing'), /Omitidos por atraso/);
  // The expiry policy for gift announcements is independent. Send a fresh one.
  await page.evaluate(() => tts.thankGift({ count: 2 }));
  await page.clock.runFor(3000);
  assert.equal((await requests()).at(-1), '¡Muchas gracias por los regalos!');

  await page.evaluate(() => {
    send('tiktok', 'Julia', 'Ya podemos seguir hablando');
    const limits = tts.serialize().chatLimits;
    tts.restore({ chatLimits: { ...limits, maxAge: -3 } });
    tts.setMessages([{ type: 'kick', name: 'Fede', message: 'vamos vamos vamos vamos' },
      { type: 'tiktok', name: 'Julia', message: 'p.u.t.4' }]);
  });
  await page.clock.runFor(3500);
  assert.equal((await requests()).at(-1), 'Ya podemos seguir hablando');
  assert.deepEqual(await page.evaluate(() => window.tts.serialize().chatLimits),
    { cooldown: 5, perMinute: 2, queue: 3, maxAge: 12, duplicateWindow: 30 });
  const buttons = page.locator('#tts-messages li button');
  assert.equal(await buttons.first().isDisabled(), true);
  await buttons.last().evaluate(button => button.click());
  await page.clock.runFor(3500);
  assert.equal((await requests()).at(-1), 'vamos vamos vamos vamos');
  assert.deepEqual(errors, []);
  console.log('OK · TikTok y Kick sintéticos, ráfagas, variantes, cupos, reconexión, caducidad, lectura manual y regalos.');
} finally {
  await browser.close();
}
