import assert from 'node:assert/strict';

// Synthetic devices only. No camera, microphone or OS-level permissions.
export async function installCaptureFixture(page) {
  await page.addInitScript(() => {
    const calls = [];
    window.captureCalls = calls;
    const devices = [
      { kind: 'videoinput', deviceId: 'card-video', label: 'USB2 Video' },
      { kind: 'audioinput', deviceId: 'card-audio', label: 'USB2 Digital Audio' }
    ];
    navigator.mediaDevices.enumerateDevices = async () => devices;
    navigator.mediaDevices.getUserMedia = async options => {
      if (options.video?.deviceId?.exact !== 'card-video' || options.audio?.deviceId?.exact !== 'card-audio') {
        throw new DOMException('Only the test capture card is available.', 'NotAllowedError');
      }
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 180;
      const context = canvas.getContext('2d');
      const stream = canvas.captureStream(15);
      const color = ['red', 'lime', 'blue'][calls.length];
      const timer = setInterval(() => {
        if (!stream.active) return clearInterval(timer);
        context.fillStyle = color;
        context.fillRect(0, 0, canvas.width, canvas.height);
      }, 65);
      const audio = new AudioContext();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      gain.gain.value = .025;
      const output = audio.createMediaStreamDestination();
      oscillator.connect(gain).connect(output);
      oscillator.start();
      stream.addTrack(output.stream.getAudioTracks()[0]);
      calls.push(stream);
      return stream;
    };
  });
}

export async function verifyCaptureRestart(page) {
  const click = selector => page.locator(selector).click();
  await click('#open-sources');
  await click('[data-add=device]');
  await page.waitForFunction(() => document.querySelector('#audio-device').value === 'card-audio');
  await click('#device-connect');
  await page.waitForSelector('.restart-source');
  const level = page.getByRole('slider', { name: 'Volumen de Captura PS5' });
  await level.fill('67');
  const monitor = page.getByRole('button', { name: 'Escuchar Captura PS5 en el computador' });
  await monitor.click();
  const check = async index => {
    await page.waitForFunction(i => {
      const canvases = document.querySelectorAll('.program-canvas');
      return canvases.length === 2 && [...canvases].every(canvas => {
        const pixel = canvas.getContext('2d').getImageData(canvas.width * .77, canvas.height * .76, 1, 1);
        return pixel.data[i] > 220 && pixel.data[(i + 1) % 3] < 40;
      });
    }, index);
    await page.waitForFunction(() => [...document.querySelectorAll('#mixer meter')].some(meter => meter.value > 0));
    assert.equal(await level.inputValue(), '67');
    assert.equal(await monitor.getAttribute('aria-pressed'), 'false');
    assert.deepEqual(await page.evaluate(() => window.captureCalls.map(stream =>
      stream.getTracks().map(track => track.readyState))), [
      ...Array.from({ length: index }, () => ['ended', 'ended']), ['live', 'live']
    ]);
    assert.equal(await page.locator('.output-status[data-state=active]').count(), 2);
  };
  await check(0);
  await click('.restart-source');
  await check(1);
  await page.evaluate(() => {
    const video = window.captureCalls.at(-1).getVideoTracks()[0];
    video.stop();
    video.dispatchEvent(new Event('ended'));
  });
  await click('.restart-source');
  await check(2);
  await page.locator('#sources .source').filter({ hasText: 'Captura PS5' }).click();
  await click('#remove');
  await page.click('.studio-question [data-accept]');
}
