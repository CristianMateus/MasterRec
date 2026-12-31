import { useLegacyTikTok } from './legacy-tiktok.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { installCaptureFixture } from './capture-browser.mjs';

import {installParallelClip,recordExtra,analyzeExtra} from './parallel-clip.mjs';
const parallel=process.argv.includes('--parallel-clip');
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
  if(parallel) await installParallelClip(p);
  await installCaptureFixture(p);
  await p.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement('canvas');
      c.width = 1920;
      c.height = 1080;
      const ctx = c.getContext('2d');
      let n = 0;
      setInterval(() => {
        const elapsed=performance.now()-window.injectStart;
        if(elapsed>=13000 && elapsed<13800) return; // no deliveries
        const still=elapsed>=4000 && elapsed<4800;
        const frozen=elapsed>=9000 && elapsed<9800;
        if(!still && !frozen) n++;
        ctx.fillStyle = '#1644ee';
        ctx.fillRect(0,0,c.width,c.height);
        ctx.fillStyle = 'white';
        ctx.fillRect(n * 13 % c.width,0,80,c.height);
      }, 1000/30);
      return c.captureStream();
    };
  });
  await useLegacyTikTok(p);
  await p.goto('http://127.0.0.1:24979');
  await p.click('#open-sources');
  await p.click('[data-add=device]');
  await p.waitForFunction(() => document.querySelector('#audio-device').value === 'card-audio');
  await p.click('#device-connect');
  await p.waitForSelector('.restart-source');
  const errors = [], inputs=[];
  p.on('request',r=>{if(r.url().endsWith('/api/output') && r.method()==='POST') inputs.push(r.postDataJSON().input);});
  p.on('pageerror',e=>{ if (!errors.length) console.error(e.message); errors.push(e.message); });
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
  const windowOnly=process.argv.includes('--window-only');
  if (process.argv.includes('--gpu')) {
    await p.evaluate(()=>{
      const send=window.fetch, encode=VideoEncoder.prototype.encode;
      const times=window.gpuTimes={encoded:0,requests:[],bytes:0};
      VideoEncoder.prototype.encode=function(...args){times.encoded++;return encode.apply(this,args);};
      window.fetch=async (url,opts)=>{
        if (!String(url).includes('gpu-frame?')) return send(url,opts);
        const start=performance.now();
        const res=await send(url,opts);
        times.requests.push(Math.round(performance.now()-start));
        times.bytes+=opts.body.byteLength??opts.body.size??0;
        return res;
      };
    });
    p.on('response',r=>{if (!r.ok() && r.url().includes('/gpu-')) console.error('GPU',r.status());});
    await p.click('.gpu-window:visible',{modifiers:['Shift']});
    await p.waitForFunction(()=>document.querySelector('[data-format=vertical] .window-size').textContent.includes('Captura MasterRec - TikTok GPU'));
    await p.waitForFunction(()=>document.querySelector('[data-format=vertical] .window-size').textContent.includes('Medición lista'),null,{timeout:25000});
  } else {
    const opened = p.waitForEvent('popup');
    await p.click(process.argv.includes('--direct') ? '.gpu-window:visible' : '.clean-window:visible');
    const popup=await opened;
    await p.waitForFunction(()=>document.querySelector('[data-format=vertical] .window-size').textContent.includes('Captura MasterRec'));
    assert.deepEqual(await popup.evaluate(()=>[innerWidth,innerHeight]),[1080,1920]);
    if (process.argv.includes('--direct')) {
      assert.match(await p.textContent('[data-format=vertical] .window-size'),/GPU Directo/);
      assert.ok(await popup.evaluate(()=>!!document.querySelector('canvas').getContext('bitmaprenderer')));
    }
  }
  await p.bringToFront();
  await p.waitForTimeout(2500);
  const clip=process.argv.includes('--clip'), camera=process.argv.includes('--camera');
  const scope=windowOnly?'window':process.argv.includes('--horizontal')?'horizontal':clip||process.argv.includes('--vertical')?'vertical':'both';
  if (camera) {
    await p.click('.virtual-camera:visible');
    await p.waitForFunction(()=>document.querySelector('[data-format=vertical] .camera-status').textContent.includes('fps'),null,{timeout:30000});
    inputs.length=0;
  }
  if (windowOnly) {
    assert.ok(!clip);
  } else if (clip) {
    await p.waitForTimeout(1500);
    await p.click('[data-format=vertical] .clip-start');
    await p.waitForFunction(()=>document.querySelector('[data-format=vertical] .clip-status').textContent.includes('Grabando clip'));
  } else {
    await p.click('[data-output='+scope+']');
    await p.waitForSelector('.rec-badge:visible');
    await p.waitForFunction(()=>[...document.querySelectorAll('.output-status')].some(el=>el.textContent.includes('Grabando')));
  }
  console.log('Captura',inputs);
  // Isolate the first three seconds from opening the diagnostics dialog and starting WGC.
  if (clip) await p.waitForFunction(()=>document.querySelector('#diag-clip').textContent.includes('REC ·'));
  assert.deepEqual(inputs,windowOnly?[]:scope==='both'?['avc-pcm','avc-pcm']:['avc-pcm']);
  if (windowOnly && process.argv.includes('--hold')) {
    console.log('Proyector de ensayo disponible durante 80 s');
    await p.waitForTimeout(80000);
  }
  await p.click('#diag-open');
  await p.click('#diagnostics details:has(#diag-chat) summary');
  if (!windowOnly) {
    await p.check('#diag-chat');
    await p.check('#diag-voice');
  }
  p.on('response',r=>{if(r.url().endsWith('/diagnostics/window')) console.log('Windows',r.status());});
  const inject=process.argv.includes('--inject');
  if(inject) await p.evaluate(()=>window.injectStart=performance.now());
  else await p.check('#diag-motion');
  await p.click('#diag-start');
  if(parallel) {
    assert.equal(scope,'both');
    await recordExtra(p);
  }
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
  const timing=await p.locator('#diag-timing p').allTextContents().then(rows=>rows.join('\n'));
  console.log(timing);
  assert.match(timing,/Lectura de pista/);
  assert.match(timing,/Cuadro utilizado/);
  if(inject) {
    const log=await readFile(join(folder,'broadcast.log'),'utf8');
    assert.ok(log.includes('preparación del codificador local WebCodecs'));
    assert.ok(/lectura [78]\d\d ms, marcas \d+ ms/.test(log),'Falta el corte de entrada en el registro');
    assert.match(timing,/Lectura de pista .*corte a 1[23]\.\d+ s durante [78]\d\d ms/);
    assert.match(timing,/Windows .*pausas visuales indeterminadas con entrega continua ≥100 ms [3-9]/);
  }
  if (camera) console.log(await p.textContent('#diag-compare'));
  const trace=await p.textContent('#diag-clip');
  if (clip) console.log(trace);
  await p.click('#diagnostics form button');
  if (process.argv.includes('--gpu')) console.log(await p.evaluate(()=>{
    const {encoded,requests,bytes}=gpuTimes;
    const sorted=requests.slice().sort((a,b)=>a-b);
    return {encoded,bytes,requests:sorted.length,ms:[.5,.95,.99,1].map(f=>sorted[Math.ceil(f*sorted.length)-1])};
  }));
  if (windowOnly) {
    assert.deepEqual(inputs,[]);
  } else if (clip) {
    await p.click('[data-format=vertical] .clip-stop');
    await p.waitForFunction(()=>document.querySelector('[data-format=vertical] .clip-status').textContent.includes('Guardado'));
    await p.waitForFunction(()=>document.querySelector('#diag-clip').textContent.includes('Detener clip'));
  } else {
    await p.click('[data-output='+scope+']');
    await p.waitForFunction(scope=>[...document.querySelectorAll('.output-status')].filter(el=>el.textContent.includes('Guardado')).length===(scope==='both'?2:1),scope);
  }
  if (camera) await p.click('.virtual-camera:visible');
  await p.click('.close-window:visible');
  await p.click('#diag-open');
  const files=(await readdir(folder)).filter(name=>name.endsWith('.mkv'));
  assert.equal(files.length,windowOnly?0:scope==='both'?2:1);
  for (const file of files) {
    const probe=fileURLToPath(new URL('../../potaje-clipper/.tools/ffmpeg/bin/ffprobe.exe',import.meta.url));
    const data=JSON.parse(execFileSync(process.env.FFPROBE || probe,['-v','error','-read_intervals','%+2.2',
      '-show_entries','packet=pts_time,stream_index:stream=codec_name,channels','-of','json',join(folder,file)],{windowsHide:true}));
    assert.deepEqual(data.streams.map(s=>s.codec_name),['h264','aac']);
    assert.equal(data.streams[1].channels,2);
    const ts=data.packets.filter(p=>p.stream_index===0).map(p=>Number(p.pts_time));
    const gap=Math.round(Math.max(...ts.slice(1).map((t,i)=>t-ts[i]))*1000);
    console.log('Primeros 2,2 s',ts.length,'fotogramas, máximo',gap,'ms');
    assert.ok(ts.length>=55 && gap<150);
    await p.setInputFiles('#diag-file',join(folder,file));
    await p.waitForFunction(()=>!document.querySelector('#diag-file').disabled,null,{timeout:60000});
    const stats=await p.textContent('#diag-result');
    console.log(file.includes('vertical')?'vertical':'horizontal',stats);
    assert.ok(Number(stats.match(/([\d.]+) fps/)?.[1])>=28);
  }
  if(parallel) await analyzeExtra(p);
  assert.deepEqual(errors,[]);
  if (clip && process.argv.includes('--native')) {
    await browser.close();
    const {nativeReference}=await import('./native-projector.mjs');
    console.log('Referencia nativa',await nativeReference(join(folder,files[0])));
  }
  if (clip) assert.match(trace,/REC · preparado/);
  if (camera) assert.ok(parseFloat(values[9])>0);
  if (external) assert.equal((await external)[0],0);
  assert.ok(parseFloat(values[1])>=29 && (inject || parseFloat(values[8])>=27));
} finally {
  await browser?.close();
  server.kill();
}
