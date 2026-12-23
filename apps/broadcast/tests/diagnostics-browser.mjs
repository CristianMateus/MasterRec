import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtemp, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { installCaptureFixture } from './capture-browser.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-projector-'));
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../', import.meta.url), windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: '24979', MASTERREC_TEST_PROJECTOR:'1', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
let browser;
try {
  const [message] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit')]);
  assert.match(String(message), /127\.0\.0\.1:24979/);
  browser = await chromium.launch({ channel: 'msedge', headless: false, args: ['--mute-audio',
    '--disable-background-timer-throttling','--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion'
  ] });
  const p = await browser.newPage({ viewport:null, permissions: [] });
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
      return c.captureStream();
    };
  });
  await p.goto('http://127.0.0.1:24979');
  await p.click('#open-sources');
  await p.click('[data-add=device]');
  await p.waitForFunction(() => document.querySelector('#audio-device').value === 'card-audio');
  await p.click('#device-connect');
  await p.waitForSelector('.restart-source');
  const errors = [], inputs=[];
  p.on('request',r=>{if(r.url().endsWith('/api/output') && r.method()==='POST') inputs.push(r.postDataJSON().input);});
  p.on('pageerror',e=>errors.push(e.message));
  await p.click('#rename-scene');
  await p.fill('#scene-name','PS5 · ensayo');
  await p.click('#scene-form [type=submit]');
  await p.evaluate(()=>{
    const send=window.fetch;
    window.fetch=(url,options)=>url==='/api/tab-focus'?
      Promise.resolve(Response.json(JSON.parse(options.body).action==='pair'?{id:'test',code:'test'}:{ready:true,ok:true,events:[]})):send(url,options);
  });
  await p.click('#live-monitor summary');
  await p.click('#live-pair');
  await p.waitForFunction(()=>document.querySelector('#live-info').textContent.includes('Pestaña conectada'));
  await p.click('#open-sources');
  await p.click('[data-add=chat]');
  for (const format of ['horizontal','vertical']) {
    await p.selectOption('[data-format='+format+'] [data-field=mode]', 'record');
    await p.selectOption('[data-format='+format+'] [data-field=quality]', '1080');
  }
  if (process.argv.includes('--instant')) await p.uncheck('#rec-delay');
  const opened = p.waitForEvent('popup');
  await p.click('.clean-window:visible');
  const popup=await opened;
  await p.waitForFunction(()=>document.querySelector('[data-format=vertical] .window-size').textContent.includes('Captura MasterRec'));
  assert.deepEqual(await popup.evaluate(()=>[innerWidth,innerHeight]),[1080,1920]);
  await p.bringToFront();
  await p.waitForTimeout(2500);
  const scope=process.argv.includes('--horizontal')?'horizontal':process.argv.includes('--vertical')?'vertical':'both';
  await p.click('[data-output='+scope+']');
  await p.waitForSelector('.rec-badge:visible');
  await p.waitForFunction(()=>[...document.querySelectorAll('.output-status')].some(el=>el.textContent.includes('Grabando')));
  console.log('Captura',inputs);
  assert.deepEqual(inputs,scope==='both'?['avc-pcm','avc-pcm']:['avc-pcm']);
  await p.click('#diag-open');
  await p.click('#diagnostics summary');
  await p.check('#diag-chat');
  await p.check('#diag-voice');
  p.on('response',r=>{if(r.url().endsWith('/diagnostics/window')) console.log('Windows',r.status());});
  await p.click('#diag-start');
  // Opt in only with a separate, already open projector. The test window has
  // a distinct title, so the external probe cannot select the synthetic feed.
  let external;
  if (process.argv.includes('--probe-existing')) {
    const probe=spawn(process.execPath,[fileURLToPath(new URL('projector-live-check.mjs',import.meta.url)),'20','direct','--7700','--sample'],
      {stdio:['ignore','inherit','inherit'],windowsHide:true});
    external=once(probe,'close');
  }
  await p.waitForFunction(()=>!document.querySelector('#diag-save').disabled,null,{timeout:42500});
  const values=await p.locator('#diag-grid strong').allTextContents();
  console.log(scope,await p.textContent('#diag-scene'),values,await p.textContent('#diag-advice'));
  await p.click('#diagnostics form button');
  await p.click('[data-output='+scope+']');
  await p.waitForFunction(scope=>[...document.querySelectorAll('.output-status')].filter(el=>el.textContent.includes('Guardado')).length===(scope==='both'?2:1),scope);
  await p.click('.close-window:visible');
  await p.click('#diag-open');
  const files=(await readdir(folder)).filter(name=>name.endsWith('.mkv'));
  assert.equal(files.length,scope==='both'?2:1);
  for (const file of files) {
    const probe=fileURLToPath(new URL('../../potaje-clipper/.tools/ffmpeg/bin/ffprobe.exe',import.meta.url));
    const data=JSON.parse(execFileSync(process.env.FFPROBE || probe,['-v','error','-read_intervals','%+2.2',
      '-show_entries','packet=pts_time,stream_index:stream=codec_name,channels','-of','json',join(folder,file)],{windowsHide:true}));
    assert.deepEqual(data.streams.map(s=>s.codec_name),['h264','aac']);
    assert.equal(data.streams[1].channels,2);
    const ts=data.packets.filter(p=>p.stream_index===0).map(p=>Number(p.pts_time));
    const gap=Math.round(Math.max(...ts.slice(1).map((t,i)=>t-ts[i]))*1000);
    console.log('Primeros 2 s',ts.length,'fotogramas, máximo',gap,'ms');
    assert.ok(ts.length>=55 && gap<150);
    await p.setInputFiles('#diag-file',join(folder,file));
    await p.waitForFunction(()=>!document.querySelector('#diag-file').disabled,null,{timeout:60000});
    const stats=await p.textContent('#diag-result');
    console.log(file.includes('vertical')?'vertical':'horizontal',stats);
    assert.ok(Number(stats.match(/([\d.]+) fps/)?.[1])>=28);
  }
  assert.deepEqual(errors,[]);
  if (external) assert.equal((await external)[0],0);
  assert.ok(parseFloat(values[1])>=29 && parseFloat(values[8])>=27);
} finally {
  await browser?.close();
  server.kill();
}
