import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-voice-'));
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../', import.meta.url), windowsHide:true, stdio:['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT:'24893', MASTERREC_LOGS:folder, MASTERREC_RECORDINGS:folder }
});
let browser;
try {
  const [message] = await Promise.race([once(server.stdout,'data'),once(server,'exit')]);
  assert.match(String(message), /127\.0\.0\.1:24893/);
  browser = await chromium.launch({ channel:'msedge', headless:true, args:['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ permissions:[] });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const stream = canvas.captureStream(10);
      const ctx = canvas.getContext('2d');
      setInterval(() => ctx.fillRect(0,0,64,64), 100);
      const context = new AudioContext();
      const output = context.createMediaStreamDestination();
      const input = context.createOscillator();
      input.frequency.value = 347;
      const gain = context.createGain();
      gain.gain.value = 0;
      input.connect(gain).connect(output);
      input.start();
      window.extra = gain;
      stream.addTrack(output.stream.getAudioTracks()[0]);
      return stream;
    };
    const makeUrl = URL.createObjectURL.bind(URL);
    URL.createObjectURL = blob => {
      if (blob.type?.startsWith('audio/')) window.testBlob = blob;
      return makeUrl(blob);
    };
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      const output = context.createMediaStreamDestination();
      const input = context.createOscillator();
      input.frequency.value = 173;
      const gain = context.createGain();
      gain.gain.value = .91;
      input.connect(gain).connect(output);
      input.start();
      window.fixture = { gain, stream:output.stream };
      return output.stream;
    };
  });
  page.setDefaultTimeout(15000);
  await page.goto('http://127.0.0.1:24893');
  await page.click('[data-jump=mixer-panel]');
  await page.waitForFunction(() => document.querySelector('#voice-warning').textContent.includes('Reducción'));
  await page.evaluate(() => { fixture.gain.gain.value = 1; });
  await page.waitForFunction(() => document.querySelector('#voice-warning').textContent.includes('límite'));
  await page.evaluate(() => { fixture.gain.gain.value = .18; });
  await page.selectOption('#voice-effect','helium');
  await page.click('#voice-test');
  await page.waitForSelector('#voice-review:visible');
  const result = await page.evaluate(async () => {
    const audio = await new AudioContext().decodeAudioData(await window.testBlob.arrayBuffer());
    const data = audio.getChannelData(0);
    return { duration:audio.duration, hz:data.reduce((n,v,i) => n+Number(v>0 && data[i-1]<=0),0)/audio.duration };
  });
  assert.ok(result.duration > 4.7 && result.duration < 5.5 && result.hz > 210, JSON.stringify(result));
  await page.click('#voice-reset');
  assert.equal(await page.inputValue('#voice-effect'),'natural');
  await page.click('[data-jump=sources-panel]');
  await page.click('#open-sources');
  await page.click('[data-add=text]');
  await page.fill('#text-value','Prueba');
  await page.press('#text-value','Tab');
  await page.click('[data-output=horizontal]');
  assert.ok(await page.locator('#voice-review').isHidden());
  assert.ok(await page.isDisabled('#voice-test'));
  await page.click('[data-output=horizontal]');
  await page.waitForFunction(() => !document.getElementById('voice-test').disabled);
  await page.click('#open-sources');
  await page.selectOption('#source-scope','horizontal');
  await page.click('[data-add=screen]');
  await page.waitForFunction(() => document.querySelectorAll('#mixer .mixer-row').length === 2);
  await page.click('[data-jump=mixer-panel]');
  await page.locator('#mixer .mixer-row').last().getByRole('button',{name:'Activar', exact:true}).click();
  await page.uncheck('#rec-delay');
  await page.selectOption('[data-format=vertical] [data-field=mode]','record');
  await page.evaluate(() => { fixture.gain.gain.value = .95; });
  await page.click('[data-output=both]');
  await page.waitForFunction(() => [...document.querySelectorAll('.output-status')].every(s => s.dataset.state === 'active'));
  await page.evaluate(() => { window.extra.gain.value = .98; });
  await page.waitForTimeout(3000);
  await page.click('[data-output=both]');
  await page.waitForFunction(() => [...document.querySelectorAll('.output-status')].every(s => s.textContent.includes('Guardado')));
  const files = (await readdir(folder)).filter(file => file.endsWith('.mkv'));
  assert.equal(files.length, 2);
  for (const file of files) {
    const ffmpeg = process.env.MASTERREC_FFMPEG || fileURLToPath(new URL('../../potaje-clipper/.tools/ffmpeg/bin/ffmpeg.exe',import.meta.url));
    const raw = execFileSync(ffmpeg,['-v','error','-ss','1','-i',join(folder,file),'-t','1','-vn','-ac','1','-ar','16000','-f','f32le','pipe:1'],{windowsHide:true});
    const samples = new Float32Array(raw.buffer,raw.byteOffset,raw.byteLength/4);
    const peak = samples.reduce((peak,v)=>Math.max(peak,Math.abs(v)),0);
    assert.ok(peak > .25 && peak < .75, 'Unexpected microphone peak: ' + peak);
    console.log('Pico en grabación',file.includes('vertical')?'V':'H',peak);
    const stereo = execFileSync(ffmpeg,['-v','error','-sseof','-2','-i',join(folder,file),'-t','1','-vn','-ac','2','-f','f32le','pipe:1'],{windowsHide:true});
    const audio = new Float32Array(stereo.buffer,stereo.byteOffset,stereo.byteLength/4);
    const mixed = audio.reduce((max,n)=>Math.max(max,Math.abs(n)),0);
    assert.ok(file.includes('vertical') ? mixed > .42 && mixed < .59 : mixed > .69 && mixed < .99, String(mixed));
    console.log('Pico estéreo con sobrecarga horizontal', mixed);
  }
  await page.click('[data-jump=mixer-panel]');
  await page.uncheck('#voice-auto');
  await page.selectOption('#voice-effect','deep');
  await page.click('#mic');
  assert.equal(await page.evaluate(() => fixture.stream.getTracks()[0].readyState),'ended');
  assert.ok(await page.locator('#voice-review').isHidden());
  await page.reload();
  await page.waitForSelector('#scenes option',{ state:'attached' });
  assert.equal(await page.inputValue('#voice-effect'),'natural');
  assert.equal(await page.isChecked('#voice-auto'),false);
  assert.deepEqual(errors,[]);
  console.log('OK · Voz, saturación, prueba de cinco segundos, desconexión y recuperación',result);
} finally {
  await browser?.close();
  server.kill();
}
