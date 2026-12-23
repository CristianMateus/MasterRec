import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { recordingPath } from '../recording-path.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-record-'));
const dest = await mkdtemp(join(folder, 'vídeos '));
const bin = fileURLToPath(new URL('../../potaje-clipper/.tools/ffmpeg/bin/', import.meta.url));
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../', import.meta.url), windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: '24886', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
let browser;
try {
  const [message] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit')]);
  assert.match(String(message), /127\.0\.0\.1:24886/);
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const p = await browser.newPage({ permissions: [] });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('dialog', d => { console.error(d.message()); void d.dismiss(); });
  p.setDefaultTimeout(20000);
  await p.addInitScript(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{
      const ctx=new AudioContext();
      const tone=ctx.createOscillator(),gain=ctx.createGain(),out=ctx.createMediaStreamDestination();
      gain.gain.value=.15;
      tone.frequency.value=440;
      tone.connect(gain).connect(out);
      tone.start();
      document.addEventListener('click',()=>ctx.resume(),{once:true});
      return out.stream;
    };
  });
  await p.goto('http://127.0.0.1:24886');
  await p.waitForSelector('#scenes option', { state: 'attached' });
  await p.click('#rename-scene');
  await p.check('#scene-intro');
  await p.check('#intro-mute');
  await p.check('#intro-timed');
  await p.fill('#intro-minutes','0');
  await p.fill('#intro-seconds','5');
  const tone=execFileSync(join(bin,'ffmpeg.exe'),['-v','error','-f','lavfi','-i','sine=frequency=880:duration=1','-f','wav','pipe:1'],{windowsHide:true});
  await p.setInputFiles('#intro-file',{name:'Intro.wav',mimeType:'audio/wav',buffer:tone});
  await p.waitForFunction(()=>document.querySelector('#scene-intro-track').value!=='');
  await p.click('#scene-form [type=submit]');
  await p.waitForSelector('#mic[aria-pressed=true]');
  await p.click('#intro-start');
  assert.match(await p.textContent('#intro-live-status'),/silenciado/);
  await p.click('#intro-start');
  await p.waitForSelector('#intro-live-status',{state:'hidden'});
  await p.click('#open-sources');
  await p.click('[data-add=text]');
  await p.fill('#text-value', 'Ensayo');
  await p.press('#text-value', 'Tab');
  await p.selectOption('[data-format=vertical] [data-field=mode]', 'record');
  for (const format of ['horizontal','vertical']) {
    await p.selectOption('[data-format=' + format + '] [data-field=quality]', '1080');
  }
  await p.click('#setup-nav [aria-controls="episodes"]');
  await p.click('#ep-new');
  await p.fill('#ep-title', 'Análisis: IA?');
  await p.fill('#ep-script', 'Ensayo privado');
  await p.click('#ep-output summary');
  assert.match(await p.textContent('#ep-filenames'), /Análisis IA_vertical_raw.mkv/);
  await p.fill('#ep-folder', dest);
  await p.fill('#ep-recordName', 'Toma 1');
  const download = p.waitForEvent('download');
  await p.click('#ep-export');
  const data = await readFile(await (await download).path());
  assert.equal(JSON.parse(data).folder, undefined);
  await p.setInputFiles('#ep-json', { name: 'test.json', mimeType: 'application/json', buffer: data });
  await p.waitForSelector('#ep-library button:nth-child(2)');
  assert.equal(await p.inputValue('#ep-folder'), '');
  assert.equal(await p.inputValue('#ep-script'), 'Ensayo privado');
  await p.click('#ep-library button:nth-child(2)');
  await p.click('#ep-prepare');
  assert.ok(await p.isChecked('#rec-delay'));
  async function tryWithoutPointer(selector) {
    const button = p.locator(selector);
    await button.press('Enter');
    await button.press('Space');
    await button.evaluate(el => {
      el.click();
      el.dispatchEvent(new PointerEvent('click', { pointerType: 'mouse', detail: 1 }));
    });
  }
  for (const scope of ['both', 'horizontal', 'vertical']) {
    await tryWithoutPointer('[data-output=' + scope + ']');
    assert.equal(await p.locator('.rec-count:visible').count(), 0);
  }
  await p.dblclick('[data-output=both]');
  assert.deepEqual(await p.locator('.rec-count').allTextContents(), ['5','5']);
  await tryWithoutPointer('[data-output=both]');
  assert.equal(await p.locator('.rec-count:visible').count(), 2);
  assert.equal(await p.locator('.rec-badge:visible').count(), 0);
  await p.click('[data-output=both]');
  await p.waitForSelector('.rec-count:visible', { state:'hidden' });
  assert.deepEqual(await readdir(dest), []);
  const start = Date.now();
  await p.click('[data-output=both]');
  await p.waitForFunction(() => document.querySelectorAll('.rec-badge:not([hidden])').length === 2);
  assert.match(await p.textContent('#intro-live-status'),/silenciado/);
  assert.equal(await p.locator('.clip-start:visible').count(), 0);
  assert.ok(Date.now() - start >= 4900);
  await p.waitForFunction(() => [...document.querySelectorAll('.output-status')].every(item => item.dataset.state === 'active'),
    undefined, { timeout: 45000 }).catch(async e => { console.error(await p.locator('.output-status').allTextContents()); throw e; });
  for (const selector of ['[data-output=both]', '[data-output=horizontal]', '[data-output=vertical]',
    '[data-format=horizontal] .stop', '[data-format=vertical] .stop']) {
    await tryWithoutPointer(selector);
    assert.equal(await p.locator('.rec-badge:visible').count(), 2);
  }
  await p.waitForTimeout(10000);
  assert.ok(await p.isHidden('#intro-live-status'));
  await p.click('[data-output=both]');
  assert.equal(await p.locator('.rec-badge:visible').count(), 0);
  await p.waitForFunction(() => [...document.querySelectorAll('.output-status')].every(item => item.textContent.includes('Guardado')));
  assert.deepEqual((await readdir(dest)).sort(), ['Toma 1_horizontal_raw.mkv', 'Toma 1_vertical_raw.mkv']);
  for (const file of await readdir(dest)) {
    const { streams:[video], format, packets } = JSON.parse(execFileSync(process.env.FFPROBE || join(bin,'ffprobe.exe'),
      ['-v','error','-select_streams','v:0','-count_packets','-show_streams','-show_format','-show_packets','-show_entries','packet=pts_time','-of','json',join(dest,file)], { windowsHide:true }));
    const gaps=packets.slice(1).map((p,i) => p.pts_time - packets[i].pts_time);
    console.log('Mayor intervalo', Math.max(...gaps));
    assert.ok(Math.max(...gaps.slice(0,60))<.15,'Pausa en el arranque de la grabación dual');
    assert.equal(Math.min(video.width,video.height), 1080);
    console.log(file, 'fps FFprobe', (video.nb_read_packets / format.duration).toFixed(2));
    assert.equal(video.codec_name, 'h264');
    assert.equal(video.width > video.height, file.includes('horizontal'));
    const measure=second=>{
      const pcm=execFileSync(join(bin,'ffmpeg.exe'),['-v','error','-ss',String(second),'-i',join(dest,file),'-t','0.5','-vn','-ac','1','-ar','8000','-f','f32le','pipe:1'],{windowsHide:true});
      return [440,880].map(freq=>{
        let x=0,y=0;
        for(let i=0;i<pcm.length/4;i++){
          const v=pcm.readFloatLE(i*4),a=i*2*Math.PI*freq/8000;
          x+=v*Math.cos(a);y+=v*Math.sin(a);
        }
        return Math.hypot(x,y)/2000;
      });
    };
    const [muted,music]=measure(2),[mic,ended]=measure(7);
    console.log('Intro y programa · amplitudes',[muted,music,mic,ended]);
    assert.ok(music>.002 && muted<music*.08 && mic>.002 && ended<mic*.08);
  }
  assert.equal((await recordingPath(folder,{folder:dest,name:'Toma 1'},'vertical')).file, 'Toma 1 (2)_vertical_raw.mkv');
  console.log('OK dual recording');
  const log = await readFile(join(folder, 'broadcast.log'), 'utf8');
  assert.equal(log.match(/Parada desde el botón de ambas salidas/g)?.length, 2);
  assert.match(log, /fps.*Ritmo reciente/);
  assert.match(log, /fps.*Promedio de la vista previa/);
  assert.match(log, /fps.*La salida terminó/);
  console.log(log.split('\n').filter(line => line.includes('fps')).join('\n'));
  await p.uncheck('#rec-delay');
  await p.click('#ep-close');
  await p.click('#setup-nav [aria-controls="episodes"]');
  await p.click('#ep-library button:first-child');
  await p.click('#ep-prepare');
  await p.click('[data-output=horizontal]');
  await p.waitForSelector('[data-format=horizontal] .rec-badge:visible');
  assert.ok(await p.isHidden('[data-format=horizontal] .clip-start'));
  assert.ok(await p.isVisible('[data-format=vertical] .clip-start'));
  assert.equal(await p.locator('.rec-badge:visible').count(), 1);
  assert.equal(await p.locator('.rec-count:visible').count(), 0);
  await p.waitForSelector('[data-format=horizontal] .output-status[data-state=active]');
  await p.waitForTimeout(1200);
  await p.click('[data-format=horizontal] .stop');
  await p.waitForFunction(() => document.querySelector('[data-format=horizontal] .output-status').textContent.includes('Guardado'));
  assert.match(await readFile(join(folder, 'broadcast.log'), 'utf8'), /Parada desde el botón bajo la vista previa/);
  assert.ok((await readdir(folder)).includes('Análisis IA_horizontal_raw.mkv'));
  await p.selectOption('[data-format=vertical] [data-field=mode]', 'off');
  const popup = p.waitForEvent('popup');
  await p.click('[data-format=vertical] .vertical-window');
  for (const suffix of ['', ' (2)']) {
    await p.click('[data-format=vertical] .clip-start');
    await p.waitForSelector('[data-format=vertical] .clip-stop');
    await p.waitForTimeout(2400);
    await p.click('[data-format=vertical] .clip-stop');
    await p.waitForSelector('[data-format=vertical] .clip-start');
    assert.equal(await p.inputValue('[data-format=vertical] [data-field=mode]'), 'off');
    assert.equal(await p.getAttribute('[data-format=vertical] .vertical-window', 'aria-pressed'), 'true');
    assert.ok((await readdir(folder)).includes('Análisis IA' + suffix + '_vertical_raw.mkv'));
  }
  await (await popup).close();
  await p.click('#ep-close');
  await p.click('#open-sources');
  await p.setInputFiles('#media', join(dest, 'Toma 1_horizontal_raw.mkv'));
  await p.waitForFunction(() => document.querySelector('#feedback').textContent.includes('Archivo añadido'));
  await p.click('#setup-nav [aria-controls="episodes"]');
  await p.click('#ep-shared > summary');
  await p.click('#ep-widgets button:text("+ Widget")');
  const avi = execFileSync(process.env.MASTERREC_FFMPEG || join(bin,'ffmpeg.exe'), ['-v','error','-f','lavfi',
    '-i','color=blue:s=96x96:r=15:d=1','-an','-c:v','mpeg4','-f','avi','pipe:1'], { windowsHide:true });
  const converted = p.waitForResponse(r => r.url().endsWith('/api/video-compatible'));
  await p.setInputFiles('#ep-widgets input[type=file]', { name:'Blue.avi', mimeType:'application/octet-stream', buffer: avi });
  assert.equal((await converted).status(), 200);
  await p.waitForSelector('#ep-widgets button:text("Vista privada")');
  await p.click('#ep-widgets button:text("Vista privada")');
  await p.waitForFunction(() => document.querySelector('.media-review video')?.videoWidth === 96);
  assert.deepEqual(errors, []);
  console.log('OK Sources MKV and episode AVI');
} finally {
  await browser?.close();
  server.kill();
}
