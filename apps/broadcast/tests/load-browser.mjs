// Local-only end-to-end test. Stub secret storage, exercise the real output pipeline.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, mkdir, statfs } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir, cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { installCaptureFixture } from './capture-browser.mjs';
import { checkTiming } from './check-timing.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const cwd = fileURLToPath(new URL('../', import.meta.url));
const bin = join(cwd, '../potaje-clipper/.tools/ffmpeg/bin');
const minutes = Number(process.argv.find(arg => arg.startsWith('--minutes='))?.split('=')[1] ?? 0);
assert.ok(Number.isInteger(minutes) && minutes >= 0 && minutes <= 120);
const base = minutes ? join(cwd, 'logs', 'synthetic') : tmpdir();
await mkdir(base, { recursive:true });
const disk = await statfs(base);
assert.ok(disk.bavail * disk.bsize > minutes * 500e6 + 2e9);
const folder = await mkdtemp(join(base, 'masterrec-load-'));
const target = 'rtmp://127.0.0.1:24883/live/test';
const verticalOnly = process.argv.includes('--vertical-voice');
const voices = verticalOnly || process.argv.includes('--voices');
const clips = process.argv.includes('--clips');
const streamsOnly = process.argv.includes('--streams-only');
assert.ok(!streamsOnly || (!clips && !verticalOnly), 'Use --streams-only separately from --clips and --vertical-voice');
const dual = streamsOnly || clips || process.argv.includes('--dual');
const mode = clips || streamsOnly ? 'stream' : 'both';
const secondTarget = 'rtmp://127.0.0.1:24885/live/vertical';
const timing = process.argv.includes('--timing');
const server = spawn(process.execPath, ['server.mjs'], {
  cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
  env: { ...process.env, MASTERREC_TEST_TIMING: timing ? '1' : '0', MASTERREC_BROADCAST_PORT: '24882', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
const arrivals = new Map();
function listen(file, url = target) {
  // A stream copy has no encoder stats. Flush one framecrc line per packet
  // and measure the arrival time independently from the timestamps in FLV.
  const monitor = timing ? ['-map', '0:v', '-c:v', 'copy', '-flush_packets', '1', '-f', 'framecrc', 'pipe:1'] : [];
  const child = spawn(join(bin, 'ffmpeg.exe'), ['-v', 'error', '-listen', '1', '-i', url,
    '-c', 'copy', join(folder, file), ...monitor], { windowsHide: true, stdio: ['ignore', timing ? 'pipe' : 'ignore', 'ignore'] });
  if (!timing) return child;
  const stats = { packets: 0, maxArrivalMs: 0, gaps250: 0 };
  arrivals.set(file, stats);
  let previous, partial = '';
  child.stdout.on('data', data => {
    const lines = (partial + data).split(/\r?\n/);
    partial = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('0,')) continue;
      const now = performance.now();
      if (++stats.packets > 90) {
        const gap = now - previous;
        stats.maxArrivalMs = Math.max(stats.maxArrivalMs, Math.round(gap));
        if (gap >= 250) stats.gaps250++;
      }
      previous = now;
    }
  });
  return child;
}
const reconnect = process.argv.includes('--recover');
const burst = process.argv.includes('--burst');
const tab = process.argv.includes('--tab');
const quality = process.argv.includes('--record720') ? 720 : 1080;
const title = 'MasterRec synthetic ' + crypto.randomUUID();
let browser, receiver, secondReceiver;
try {
  const [ready] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Servidor'); })]);
  assert.ok(ready.toString().includes('127.0.0.1:24882'));
  if (timing) {
    const { createWriteStream } = await import('node:fs');
    server.stdout.pipe(createWriteStream(join(folder, 'timing.txt')));
  }
  console.log(folder);
  receiver = listen(reconnect ? 'first.flv' : 'received.flv');
  if (dual) secondReceiver = listen('received-vertical.flv', secondTarget);
  const secondClosed = dual ? once(secondReceiver, 'close') : Promise.resolve();
  let closed = once(receiver, 'close');
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required',
    ...(tab ? ['--auto-select-tab-capture-source-by-title=' + title, '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'] : [])] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: [] });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await installCaptureFixture(page);
  if (tab) {
    const fixture = await page.context().newPage();
    await fixture.setViewportSize({ width:1920, height:1080 });
    await fixture.setContent('<title>' + title + '</title><body style="margin:0"><canvas width="1920" height="1080"></canvas>');
    await fixture.evaluate(() => {
      const ctx = document.querySelector('canvas').getContext('2d');
      ctx.font = 'bold 64px system-ui';
      let frame = 0;
      setInterval(() => {
        ctx.fillStyle = '#134062';
        ctx.fillRect(0,0,1920,1080);
        ctx.fillStyle = 'white';
        ctx.fillText('Browser ' + frame, 600, 480);
        ctx.fillRect(frame++ * 12 % 1920, 0, 30, 1080);
      }, 1000/30);
    });
    await page.addInitScript(() => {
      const capture = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getDisplayMedia = async options => {
        const stream = await capture({ ...options, audio:false });
        const track = stream.getVideoTracks()[0];
        if (track.getSettings().displaySurface !== 'browser') {
          track.stop();
          throw Error('Expected synthetic tab');
        }
        window.tabTrack = track;
        return stream;
      };
    });
  }
  await page.addInitScript(({ target, secondTarget, burst, voices, verticalOnly }) => {
    if (!navigator.mediaDevices) return;
    const fetchLocal = window.fetch;
    let horizontal, sent = 0;
    window.fetch = (url, options) => {
      if (url === '/api/destination/protect') return Response.json({ value: JSON.parse(options.body).key });
      if (url === '/api/destination/resolve') return Response.json({
        urls: JSON.parse(options.body).secrets.map(key => key === 'vertical' ? secondTarget : target)
      });
      if (url === '/api/output' && JSON.parse(options.body).targets.some(url => ![target,secondTarget].includes(url))) throw Error('Local only');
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
      if (voices && !options.video && options.audio?.autoGainControl === false) {
        const audio = new AudioContext();
        const oscillator = audio.createOscillator();
        oscillator.frequency.value = 200;
        const output = audio.createMediaStreamDestination();
        const gain = audio.createGain();
        gain.gain.value = .25;
        oscillator.connect(gain).connect(output);
        oscillator.start();
        window.testMic = oscillator;
        if (verticalOnly) {
          output.stream.getAudioTracks()[0].getSettings = () => ({deviceId:'card-audio'});
          window.duplicate = output.stream;
        }
        return output.stream;
      }
      const stream = await capture(options);
      if (verticalOnly) {
        for (const track of stream.getAudioTracks()) stream.removeTrack(track);
        const duplicate = window.duplicate.getAudioTracks()[0].clone();
        duplicate.getSettings = () => ({deviceId:'card-audio'});
        stream.addTrack(duplicate);
      }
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
      const [track] = canvas.captureStream(30).getVideoTracks();
      // CanvasCaptureMediaStreamTrack lacks the physical camera's delivery counters.
      // Simulate that API with the synthetic source clock for the status check only.
      if (!track.stats) Object.defineProperty(track, 'stats', { get: () => ({ deliveredFrames: frame }) });
      stream.addTrack(track);
      return stream;
    };
  }, { target, secondTarget, burst, voices, verticalOnly });
  await page.goto('http://127.0.0.1:24882');
  await page.waitForSelector('#scenes option', { state: 'attached' });
  await page.click('#open-sources');
  await page.click('[data-add=device]');
  await page.waitForFunction(() => document.querySelector('#audio-device').value === 'card-audio');
  await page.click('#device-connect');
  await page.waitForSelector('.restart-source');
  if (tab) {
    await page.click('#open-sources');
    await page.click('[data-add=multimedia]');
    await page.click('#multimedia-controls button:text("Ventana")');
    await page.click('#multimedia-controls button:text("Mostrar")');
    await page.waitForSelector('#multimedia-controls button:text("Ocultar")');
    console.log('Browser capture', await page.evaluate(() => {
      const { width,height,frameRate } = window.tabTrack.getSettings();
      return { width,height,frameRate, stats:window.tabTrack.stats?.toJSON?.() };
    }));
  }
  for (const format of ['horizontal', 'vertical']) {
    await page.selectOption(`[data-format=${format}] [data-field=mode]`, 'record');
    await page.selectOption(`[data-format=${format}] [data-field=quality]`, String(quality));
  }
  await page.click('#stream-destinations');
  await page.selectOption('#destination-platform', verticalOnly ? 'tiktok' : burst ? 'kick' : 'custom');
  await page.fill('#destination-name', 'RTMP local');
  await page.fill('#destination-server', 'rtmp://127.0.0.1:24883/live');
  await page.fill('#destination-key', 'test');
  await page.click('#stream-destination-form [type=submit]');
  await page.waitForSelector('.saved-destination');
  if (dual) {
    await page.click('#new-destination');
    await page.selectOption('#destination-platform', 'custom');
    await page.fill('#destination-name', 'Vertical local');
    await page.fill('#destination-server', 'rtmp://127.0.0.1:24885/live');
    await page.fill('#destination-key', 'vertical');
    await page.click('#stream-destination-form [type=submit]');
    await page.waitForSelector('.saved-destination:nth-child(2)');
  }
  await page.keyboard.press('Escape');
  await page.selectOption('[data-format=horizontal] [data-field=mode]', mode);
  await page.check('[data-format=horizontal] .destination-toggle input');
  if (dual) {
    await page.selectOption('[data-format=vertical] [data-field=mode]', mode);
    await page.locator('[data-format=vertical] .destination-toggle input').last().check();
  }
  if (process.argv.includes('--720')) {
    await page.click('[data-format=horizontal] .light-stream');
    assert.equal(await page.inputValue('[data-format=horizontal] [data-field=quality]'), '1080');
    assert.match(await page.textContent('#upload-estimate'), dual ? /8,8 Mb/ : /3,2 Mb/);
  }
  if (verticalOnly) {
    await page.selectOption('[data-format=horizontal] [data-field=mode]', 'off');
    await page.selectOption('[data-format=vertical] [data-field=mode]', 'stream');
    await page.check('[data-format=vertical] .destination-toggle input');
    await page.click('[data-jump=mixer-panel]');
    await page.getByRole('slider', {name:'Volumen de Micrófono',exact:true}).fill('45');
    await page.click('[data-output=vertical]');
    await page.waitForFunction(() => document.querySelector('[data-format=vertical] .output-status').textContent.includes('Transmitiendo'));
  } else {
    await page.click('[data-format=vertical] .vertical-window');
    if (streamsOnly) {
      // Keep the startup response pending until the operator cancels. An empty
      // encoder must release the format without publishing any media.
      await page.evaluate(() => {
        const original = window.fetch;
        window.fetch = async (url, options) => {
          if (url !== '/api/output') return original(url, options);
          window.fetch = original;
          const response = await original(url, options);
          await new Promise(resolve => { window.releaseStartup = resolve; });
          return response;
        };
      });
      const chunks = [];
      const inspect = request => { if (request.url().includes('/chunk?')) chunks.push(request.url()); };
      page.on('request', inspect);
      await page.click('[data-output=horizontal]');
      await page.waitForFunction(() => !!window.releaseStartup);
      await page.click('[data-output=horizontal]');
      await page.evaluate(() => window.releaseStartup());
      await page.waitForFunction(() => document.querySelector('[data-format=horizontal] .output-status').textContent.includes('Inicio cancelado'));
      page.off('request', inspect);
      assert.equal(chunks.length, 0);
    }
    await page.click('[data-output=both]');
    await page.waitForFunction(label => [...document.querySelectorAll('.output-status')].every(el => el.textContent.includes(label)), mode === 'stream' ? 'Transmitiendo' : 'Grabando');
    if (clips) {
      await page.check('#rec-delay');
      for (const format of ['vertical', 'horizontal']) {
        const view = page.locator('[data-format=' + format + ']');
        const start = view.locator('.clip-start');
        await start.press('Space');
        assert.ok(await start.isVisible());
        await start.click();
        await view.locator('.clip-stop').waitFor({ timeout: 4500 });
        assert.ok(await start.isHidden());
        assert.ok(await view.locator('.rec-count').isHidden());
        await view.locator('.clip-stop').press('Enter');
        assert.ok(await view.locator('.rec-badge').isVisible());
      }
    } else assert.equal(await page.locator('.clip-start:visible').count(), streamsOnly ? 2 : 0);
    if (tab) {
      await page.waitForSelector('.preview-priority:visible');
      const preview = page.locator('[data-format=horizontal] .program-canvas');
      await page.click('[data-format=horizontal] .pointer-tool');
      await preview.scrollIntoViewIfNeeded();
      const bounds = await preview.boundingBox();
      await page.mouse.move(bounds.x + bounds.width * .675, bounds.y + bounds.height * .5);
      await page.waitForFunction(() => [...document.querySelectorAll('.program-canvas')].every((c,i) => {
        const x = (i ? .50 : .675) * c.width, y = (i ? .69 : .50) * c.height;
        const pixels = c.getContext('2d').getImageData(x-10,y-10,20,20).data;
        return pixels.some((v,j) => j%4 === 0 && v > 200 && pixels[j+1] > 155 && pixels[j+2] < 110);
      }));
      await page.keyboard.press('Escape');
      console.log('Puntero verificado en ambas vistas');
    }
  }
  if (voices) {
    await page.click('[data-jump=mixer-panel]');
    for (const effect of ['helium','deep','robot','natural']) {
      await page.selectOption('#voice-effect', effect);
      await page.waitForTimeout(2300);
      if (verticalOnly) assert.ok((await page.textContent('[data-format=vertical] .output-status')).includes(await page.locator('#voice-effect option:checked').textContent()));
    }
  }
  if (verticalOnly) await page.click('#mic');
  if (burst) await page.waitForTimeout(12000);
  const cdp = await browser.newBrowserCDPSession();
  const sample = async () => (await cdp.send('SystemInfo.getProcessInfo')).processInfo;
  const before = await sample();
  const startMs = performance.now();
  await page.waitForTimeout(6000);
  const after = await sample();
  const seconds = (performance.now() - startMs) / 1000;
  const cpuSeconds = after.reduce((sum, p) => {
    const previous = before.find(item => item.id === p.id);
    return sum + (previous ? p.cpuTime - previous.cpuTime : 0);
  }, 0);
  console.log('CPU Edge (% del equipo, 6 s)', (100 * cpuSeconds / seconds / cpus().length).toFixed(1));
  await cdp.detach();
  if (reconnect || process.argv.includes('--drop')) receiver.kill();
  if (reconnect) {
    await closed;
    await page.waitForTimeout(3500);
    receiver = listen('received.flv');
    closed = once(receiver, 'close');
    await page.waitForTimeout(12000);
  }
  const sustained = process.argv.includes('--sustained');
  if (minutes) {
    for (let i=1; i<=minutes; i++) {
      await page.waitForTimeout(60000);
      console.log(i, await page.locator('.output-status').allTextContents(), await page.evaluate(() => performance.memory?.usedJSHeapSize));
      assert.equal(await page.locator('.rec-badge:visible').count(), streamsOnly ? 0 : 2);
      assert.equal(receiver.exitCode, null);
      if (dual) assert.equal(secondReceiver.exitCode, null);
    }
  } else await page.waitForTimeout(sustained ? 115000 : process.argv.includes('--minute') ? 54000 : 6500);
  console.log(await page.locator('.output-status, .window-size:not(:empty)').allTextContents());
  if (burst && sustained && !process.argv.includes('--drop')) {
    const liveLog = await readFile(join(folder, 'broadcast.log'), 'utf8');
    assert.match(liveLog, /recuperó el ritmo/, 'The queue must drain while still live');
    assert.doesNotMatch(await page.textContent('[data-format=horizontal] .output-status'), /Recuperando el ritmo/);
  }
  const activeFormat = verticalOnly ? 'vertical' : 'horizontal';
  if (!process.argv.includes('--drop')) {
    assert.match(await page.textContent(`[data-format=${activeFormat}] .output-status`),
      /Entrada USB\/cámara 1920×1080 · [1-9]\d* fps/);
  }
  const previews = await page.locator('.program-canvas').evaluateAll(items => items.map(c => [c.width, c.height]));
  console.log('Editor', previews);
  // Even the idle horizontal scene should use editor-sized pixels during a vertical stream.
  assert.ok(previews.every(([w, h]) => w * h < 1920 * 1080));
  if (verticalOnly) {
    await page.click('[data-format=vertical] .stop');
    await Promise.race([closed, new Promise(resolve => setTimeout(resolve, 4000))]);
  } else {
    if (clips) {
      for (const format of ['vertical', 'horizontal']) {
        const view = page.locator('[data-format=' + format + ']');
        await view.locator('.clip-stop').click();
        await view.locator('.clip-start').waitFor();
        assert.match(await view.locator('.clip-status').textContent(), /Guardado/);
        assert.match(await view.locator('.output-status').textContent(), /Transmitiendo/);
        assert.equal(await view.locator('[data-field=mode]').inputValue(), 'stream');
      }
      await page.waitForTimeout(2500);
      assert.equal(receiver.exitCode, null);
      assert.equal(secondReceiver.exitCode, null);
    } else if (streamsOnly && !process.argv.includes('--drop')) {
      for (const status of await page.locator('.output-status').allTextContents()) {
        assert.match(status, /Transmitiendo.*\d+ fps sin duplicar/);
      }
    } else if (!process.argv.includes('--drop')) assert.match(await page.textContent('[data-format=horizontal] .output-status'), /Codificador del directo: \d+ fps/);
    await page.click('[data-output=both]');
    await page.waitForFunction(label => [...document.querySelectorAll('.output-status')].every(e => e.textContent.includes(label)), mode === 'stream' ? 'finalizada' : 'Guardado');
    await Promise.race([Promise.all([closed,secondClosed]), new Promise(resolve => setTimeout(resolve, 2000))]);
  }
  const log = await readFile(join(folder, 'broadcast.log'), 'utf8');
  console.log(log.slice(-2000));
  if (streamsOnly && !process.argv.includes('--drop') && !reconnect) {
    const startup = log.split('\n').filter(line => line.includes('Acumulado del codificador'));
    assert.equal(startup.length, 2);
    for (const format of ['horizontal', 'vertical']) {
      const line = startup.find(item => item.includes(format));
      assert.match(line, /\d+ fotogramas, \d+ duplicados, \d+ descartados, \d+ ms/);
      console.log(line);
    }
  }
  if (tab) assert.match(log, /fps.*Promedio de fotogramas de las ventanas/);
  if (reconnect) assert.match(log, /restableció la conexión/);
  if (burst && !process.argv.includes('--drop')) {
    assert.doesNotMatch(log, /Falló un destino|Se agotó la memoria/);
    assert.match(log, /recuperó el ritmo/);
  }
  const files = (await readdir(folder)).filter(name => name.endsWith('.mkv') || name.endsWith('.flv'));
  assert.equal(files.filter(name => name.endsWith('.mkv')).length, verticalOnly || streamsOnly ? 0 : 2);
  if (!process.argv.includes('--drop')) assert.ok(files.includes('received.flv'));
  if (dual) assert.ok(files.includes('received-vertical.flv'));
  for (const file of files) {
    if (file === 'first.flv' || (file.endsWith('.flv') && process.argv.includes('--drop'))) continue;
    const { streams, format } = JSON.parse(execFileSync(join(bin, 'ffprobe.exe'), ['-v', 'error', '-count_packets',
      '-show_streams', '-show_format', '-of', 'json', join(folder, file)], { windowsHide: true }));
    const video = streams.find(s => s.codec_name === 'h264');
    const short = file === 'received.flv' && process.argv.includes('--720') ? 720 : quality;
    const long = short === 720 ? 1280 : 1920;
    assert.deepEqual([video.width, video.height], verticalOnly || file.includes('vertical') ? [short, long] : [long, short]);
    assert.ok(streams.some(s => s.codec_name === 'aac'));
    if (voices) {
      const pcm = execFileSync(join(bin,'ffmpeg.exe'), ['-v','error','-i',join(folder,file),'-vn','-ac','1','-ar','4000','-f','f32le','-'], { windowsHide:true, maxBuffer:8e6 });
      const samples = new Float32Array(pcm.buffer,pcm.byteOffset,pcm.length/4);
      if (verticalOnly) assert.ok(samples.slice(-8000).every(x => Math.abs(x) < .001), 'Dry microphone leak');
      const tones = [];
      for (let start=0; start+1000<samples.length; start+=1000) {
        const energy = hz => {
          const coeff = 2*Math.cos(2*Math.PI*hz/4000);
          let a=0,b=0;
          for (let i=start;i<start+1000;i++) [a,b]=[samples[i]+coeff*a-b,a];
          return a*a+b*b-coeff*a*b;
        };
        const levels = [310,144,135,200].map(energy);
        const peak = Math.max(...levels);
        if (peak>500) tones.push(levels.indexOf(peak));
      }
      console.log(file, tones.join(''));
      assert.match(tones.join(''), /0{4,}.*1{4,}.*2{4,}.*3{4,}/);
    }
    const min = minutes ? minutes * 60 : sustained ? 120 : process.argv.includes('--minute') ? 58 : 12;
    assert.ok(Number(format.duration) > (reconnect && file.endsWith('.flv') ? 4 : min));
    assert.ok(video.nb_read_packets / format.duration >= 27, 'Rendimiento inferior a 27 fps en ' + file);
    const times = execFileSync(join(bin, 'ffprobe.exe'), ['-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', join(folder, file)],
      { windowsHide: true, encoding: 'utf8', maxBuffer: 8e6 }).trim().split(/\r?\n/).map(Number).sort((a,b) => a-b);
    assert.ok(times.length > 1 && times.every(Number.isFinite));
    let maxGap = 0, pauses = 0;
    for (let i = 1; i < times.length; i++) {
      const gap = Math.round(1000 * (times[i] - times[i-1]));
      maxGap = Math.max(maxGap, gap);
      if (gap >= 50) pauses++;
    }
    console.log(file, format.duration, (video.nb_read_packets / format.duration).toFixed(1), 'fps', { maxGapMs: maxGap, pauses });
  }
  assert.deepEqual(errors, []);
  if (timing) {
    const trace = await readFile(join(folder, 'timing.txt'), 'utf8');
    const paced = streamsOnly && !burst && !reconnect && !process.argv.includes('--drop') &&
      quality === 1080 && !process.argv.includes('--720') && log.includes('NVIDIA NVDEC');
    for (const [file, stats] of arrivals) {
      console.log(file, stats);
      if (paced) {
        assert.ok(stats.packets > 90);
        assert.equal(stats.gaps250, 0, 'RTMP receiver stalled after startup');
      }
    }
    if (!verticalOnly) checkTiming(trace, 'horizontal', { paced });
    if (dual || verticalOnly) checkTiming(trace, 'vertical', { paced });
  }
} finally {
  await browser?.close();
  receiver?.kill();
  secondReceiver?.kill();
  server.kill();
}
