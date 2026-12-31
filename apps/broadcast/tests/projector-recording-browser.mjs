import { useLegacyTikTok } from './legacy-tiktok.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtemp, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { installCaptureFixture } from './capture-browser.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-projector-'));
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../', import.meta.url), windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: '24957', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
let browser;
try {
  const [message] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit')]);
  assert.match(String(message), /127\.0\.0\.1:24957/);
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--mute-audio',
    '--disable-background-timer-throttling','--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion'
  ] });
  const p = await browser.newPage({ viewport: {width:1600,height:960}, permissions: [] });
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
  await useLegacyTikTok(p);
  await p.goto('http://127.0.0.1:24957');
  await p.click('#open-sources');
  await p.click('[data-add=device]');
  await p.waitForFunction(() => document.querySelector('#audio-device').value === 'card-audio');
  await p.click('#device-connect');
  await p.waitForSelector('.restart-source');
  const errors = [], voice = [];
  await p.evaluate(()=>{
    window.pauses=[];
    new PerformanceObserver(list=>{
      for (const task of list.getEntries()) if (task.duration>=67) window.pauses.push([
        Math.round(performance.timeOrigin+task.startTime),Math.round(task.duration)
      ]);
    }).observe({type:'longtask'});
  });
  p.on('pageerror', e => errors.push(e.message));
  p.on('response', r => {
    if (r.url().endsWith('/api/tts') && r.request().method()==='POST') voice.push(r.status());
  });
  for (const format of ['horizontal','vertical']) {
    await p.selectOption('[data-format='+format+'] [data-field=mode]', 'record');
    await p.selectOption('[data-format='+format+'] [data-field=quality]', '1080');
  }
  await p.uncheck('#rec-delay');
  const opened = p.waitForEvent('popup');
  await p.click('.vertical-window:visible');
  const popup = await opened;
  await popup.waitForFunction(()=>document.querySelector('canvas')?.height===1920);
  await popup.evaluate(()=>{
    // Capture every paint. A second limiter can drop paints when its phase drifts.
    const stream = document.querySelector('canvas').captureStream();
    const recorder = window.encoder = new MediaRecorder(stream, {
      mimeType:'video/mp4;codecs=avc1',videoBitsPerSecond:6000000
    });
    window.bytes = 0;
    recorder.ondataavailable = e => window.bytes += e.data.size;
    recorder.start(500);
    const reader = new MediaStreamTrackProcessor({track:stream.getVideoTracks()[0].clone()}).readable.getReader();
    window.frames = [];
    (async()=>{
      for (;;) {
        const {value,done} = await reader.read();
        if (done) break;
        window.frames.push(value.timestamp/1000);
        value.close();
      }
    })();
  });
  let n=0;
  const results=[];
  const burst = process.argv.includes('--burst');
  for (const scope of burst ? ['both','chat'] : ['solo','horizontal','vertical','both','chat']) {
    if (scope==='chat') {
      await p.route('**/api/tab-focus', route => route.fulfill({json:route.request().postDataJSON().action==='pair'?
        {id:'test',code:'test'}:{ready:true,ok:true,events:Array.from({length:4},()=>({name:'Usuario '+n++,message:'Buena partida'}))}}));
      await p.click('#live-monitor summary');
      await p.click('#live-pair');
      await p.waitForFunction(()=>document.querySelector('#live-info').textContent.includes('Pestaña conectada'));
      await p.click('#open-sources');
      await p.click('[data-add=chat]');
      await p.selectOption('#quick-voice','all');
    } else if (scope!=='solo') {
      await p.click('[data-output='+scope+']');
      await p.waitForSelector('.rec-badge:visible');
    }
    await p.waitForTimeout(1200);
    await popup.evaluate(()=>{ window.frames=[]; window.bytes=0; });
    await p.waitForTimeout(scope==='chat'?18000:10000);
    const result=await popup.evaluate(()=>{
      const t=window.frames;
      const gaps=t.slice(1).map((x,i)=>x-t[i]).sort((a,b)=>a-b);
      return {fps:+((t.length-1)*1000/(t.at(-1)-t[0])).toFixed(2),frames:t.length,
        p95:Math.round(gaps[Math.floor(gaps.length*.95)]),max:Math.round(gaps.at(-1)),bytes:window.bytes};
    });
    results.push(result);
    console.log(scope,result,await p.textContent('[data-format=vertical] .window-size'),await p.evaluate(()=>window.pauses.splice(0)));
    if (scope==='chat') console.log(n,voice,await p.textContent('#tts-timing'));
    if (scope!=='solo' && scope!=='both') {
      const format=scope==='chat'?'':('[data-format='+scope+'] ');
      await p.click('[data-output='+(scope==='chat'?'both':scope)+']');
      await p.waitForFunction(sel=>[...document.querySelectorAll(sel)].every(el=>el.textContent.includes('Guardado')),format+'.output-status');
    }
  }
  assert.deepEqual(errors,[]);
  const bin = fileURLToPath(new URL('../../potaje-clipper/.tools/ffmpeg/bin/',import.meta.url));
  const files = (await readdir(folder)).filter(name=>name.endsWith('.mkv'));
  assert.equal(files.length,burst?2:4);
  for (const file of files) {
    const {streams:[v],format} = JSON.parse(execFileSync(process.env.FFPROBE || join(bin,'ffprobe.exe'),
      ['-v','error','-count_packets','-select_streams','v:0','-show_streams','-show_format','-of','json',join(folder,file)],{windowsHide:true}));
    assert.deepEqual([v.width,v.height],file.includes('vertical')?[1080,1920]:[1920,1080]);
    console.log('Archivo',v.width,v.height,(v.nb_read_packets/format.duration).toFixed(2));
    assert.ok(v.nb_read_packets/format.duration>=28);
    if (files.length===2 || format.duration>20) {
      const audio=execFileSync(join(bin,'ffmpeg.exe'),['-v','error','-i',join(folder,file),'-vn','-ac','1','-ar','8000','-f','s16le','pipe:1'],{windowsHide:true,maxBuffer:4000000});
      assert.ok(new Int16Array(audio.buffer,audio.byteOffset,audio.length/2).some(sample=>Math.abs(sample)>200),'Se esperaba voz en la grabación');
    }
  }
  assert.ok(voice.length>=2 && voice.every(code=>code===200));
  assert.ok(results.every(r=>r.bytes>0 && r.fps>=28 && r.max<200));
} finally {
  await browser?.close();
  server.kill();
}
