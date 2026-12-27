import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import {fileURLToPath} from 'node:url';
import { mkdtemp, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

import {installParallelClip,recordExtra,analyzeExtra} from './parallel-clip.mjs';
const s02=process.argv.includes('--s02');
const seconds = Number(process.argv[2]);
const existing = process.argv[3]==='--analyze' && process.argv[4];
assert.ok((existing || process.argv.includes('--usb2-video')) && Number.isInteger(seconds) && seconds >= 10 && seconds <= 120,
  'Uso: node tests/ps5-window.mjs 30 --usb2-video');

const folder = existing ? resolve(existing) : await mkdtemp(join(tmpdir(), 'masterrec-s01-'));
let browser;
console.log('Carpeta temporal',folder);
const probe = fileURLToPath(new URL('../../potaje-clipper/.tools/ffmpeg/bin/ffprobe.exe',import.meta.url));
function report(file) {
  const {streams,packets}=JSON.parse(execFileSync(probe,['-v','error','-protocol_whitelist','file','-format_whitelist','matroska,webm','-show_entries',
    'stream=index,codec_name,width,height:packet=stream_index,pts_time','-of','json',join(folder,file)],{windowsHide:true,maxBuffer:8*1024*1024}));
  const video=streams.find(s=>s.codec_name==='h264');
  assert.ok(video && streams.some(s=>s.codec_name==='aac'));
  const pts=packets.filter(p=>p.stream_index===video.index).map(p=>Math.round(1000*Number(p.pts_time))).sort((a,b)=>a-b);
  const gaps=pts.slice(1).map((t,i)=>t-pts[i]);
  const first=Math.max(...gaps.filter((_,i)=>pts[i]-pts[0]<2200));
  gaps.sort((a,b)=>a-b);
  const elapsed=pts.at(-1)-pts[0];
  console.log({size:[video.width,video.height],frames:pts.length,fps:+(1000*(pts.length-1)/elapsed).toFixed(2),
    first,max:gaps.at(-1),p95:gaps[Math.ceil(gaps.length*.95)-1],pauses:gaps.filter(g=>g>=100).length});
  assert.ok(elapsed>=(seconds-1)*1000);
  const portrait = file.endsWith('_vertical_raw.mkv');
  assert.deepEqual([video.width,video.height],portrait?[1080,1920]:[1920,1080]);
  // The physical fixture fits a centered 16:9 source inside the portrait window.
  // A low YDIF can also be a stationary game scene, so never fail on it alone.
  const crop=portrait?'840:448:120:740':'1494:796:212:236';
  const ffmpeg=fileURLToPath(new URL('../../potaje-clipper/.tools/ffmpeg/bin/ffmpeg.exe',import.meta.url));
  const log=execFileSync(ffmpeg,['-nostdin','-v','error','-protocol_whitelist','file','-format_whitelist','matroska,webm',
    '-i',join(folder,file),'-map','0:v:0','-an','-sn','-dn','-vf','crop='+crop+
    ',scale=160:90:flags=fast_bilinear,format=yuv420p,signalstats,metadata=print:key=lavfi.signalstats.YDIF:file=-',
    '-enc_time_base','1:1000','-fps_mode','passthrough','-f','null','-'],{windowsHide:true,encoding:'utf8',maxBuffer:8*1024*1024});
  const diffs=[...log.matchAll(/lavfi.signalstats.YDIF=([\d.e+-]+)/g)].map(match=>Number(match[1]));
  assert.equal(diffs.length,pts.length);
  for(const threshold of [.05,.1]){
    let repeats=0,previous=pts[0],max=0,holds=0;
    for(let i=1;i<pts.length;i++){
      if(diffs[i]<=threshold){
        repeats++;
        if(i<pts.length-1) continue;
      }
      const gap=pts[i]-previous;
      if(gap>=100) holds++;
      max=Math.max(max,gap);
      previous=pts[i];
    }
    console.log({threshold,repeats,max,holds});
  }
}
if(existing){
  const files=(await readdir(folder)).filter(name=>/_(horizontal|vertical)_raw\.mkv$/.test(name)).sort();
  assert.ok(files.length);
  for(const file of files) report(file);
  process.exit(0);
}
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../', import.meta.url), windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT:'24979', MASTERREC_LOGS:folder, MASTERREC_RECORDINGS:folder }
});

try {
  const [message] = await Promise.race([once(server.stdout,'data'),once(server,'exit')]);
  assert.match(String(message), /127\.0\.0\.1:24979/);
  browser = await chromium.launch({channel:'msedge',headless:false,args:['--mute-audio',
    '--disable-background-timer-throttling','--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion']});
  const p = await browser.newPage({viewport:null});
  if(s02) await installParallelClip(p);
  const origin = 'http://127.0.0.1:24979';
  await p.context().grantPermissions(['camera'], {origin});
  const starts=[];
  await p.context().route('**/api/output', route => {
    const req=route.request();
    if(req.method()!=='POST') return route.continue();
    const body=req.postDataJSON();
    if(body.record!==true || body.camera || body.targets?.length!==0 || body.quality!==1080 ||
        body.input!=='avc-pcm') return route.abort();
    starts.push(body.format);
    return route.continue();
  });
  await p.addInitScript(()=>{
    window.direct=0;
    window.VideoFrame=new Proxy(VideoFrame,{construct(target,args){
      if(args[0]?.getAttribute?.('aria-label')==='Salida vertical de MasterRec') window.direct++;
      return Reflect.construct(target,args);
    }});
  });
  await p.goto(origin);
  await p.click('#open-sources');
  await p.click('[data-add=device]');
  await p.waitForFunction(()=>/USB2 Video/i.test(document.querySelector('#video-device').selectedOptions[0]?.textContent), null, {timeout:5000});
  await p.selectOption('#audio-device','none');
  await p.evaluate(()=>{
    const media = navigator.mediaDevices;
    const get = media.getUserMedia.bind(media);
    const id = document.querySelector('#video-device').value;
    media.getUserMedia = async options => {
      if(options.audio || options.video?.deviceId?.exact !== id) throw Error('Solo USB2 Video');
      const stream = await get(options);
      window.usb = stream.getVideoTracks()[0];
      return stream;
    };
  });
  await p.click('#device-connect');
  await p.waitForSelector('.restart-source',{timeout:10000}).catch(async e=>{console.error(await p.textContent('#device-status'));throw e;});
  const input=await p.evaluate(()=>{const {width,height,frameRate}=usb.getSettings();return {width,height,frameRate};});
  console.log(input);
  assert.ok(input.width===1920 && input.height===1080 && Math.abs(input.frameRate-30)<0.1);
  for(const format of ['horizontal','vertical']){
    await p.selectOption('[data-format='+format+'] [data-field=mode]','record');
    await p.selectOption('[data-format='+format+'] [data-field=quality]','1080');
  }
  p.on('request', r=>{
    if(r.url().endsWith('/api/projector-sample') && r.method()==='POST'){
      const {fps,gap,pauses,dropped,paints,inputs}=r.postDataJSON();
      if(Number.isFinite(fps) && Number.isFinite(paints) && Array.isArray(inputs)) console.log('sample',fps.toFixed(2),gap,pauses,dropped,paints.toFixed(2),inputs.map(n=>n.toFixed(2)));
    }
  });
  const opened = p.waitForEvent('popup');
  await p.click('.clean-window:visible');
  const popup = await opened;
  await p.waitForFunction(()=>document.querySelector('[data-format=vertical] .window-size').textContent.includes('Captura MasterRec'));
  assert.deepEqual(await popup.evaluate(()=>[innerWidth,innerHeight]),[1080,1920]);
  await p.bringToFront();
  console.log('MasterRec - TikTok 9x16',seconds);
  const reports=[];
  const current=async()=> (await readdir(folder)).filter(name=>name.endsWith('.mkv'));
  if(s02) {
    assert.equal(seconds,30);
    console.log('Esperando la selección local en LIVE Studio (90 s)');
  }
  await p.waitForTimeout(s02?90000:20000);
  for(const [mode,delay] of s02 ? [['dual',false],['clip',false]] : [['dual',true],['clip',true],['clip',false],['dual',false]]){
    const clip=mode==='clip';
    const label=mode+(delay?' countdown':' instant');
    const previous=await current();
    starts.length=0;
    await p.setChecked('#rec-delay',delay);
    console.log('start',label,new Date().toISOString());
    const before=await p.evaluate(()=>window.direct);
    if(clip){
      await p.click('[data-format=vertical] .clip-start');
      await p.waitForFunction(()=>document.querySelector('[data-format=vertical] .clip-status').textContent.includes('Grabando clip'));
    }else{
      await p.click('[data-output=both]');
      await p.waitForFunction(()=>[...document.querySelectorAll('.output-status')].filter(el=>el.textContent.includes('Grabando')).length===2);
    }
    assert.deepEqual(starts.sort(),clip?['vertical']:['horizontal','vertical']);
    if(s02) {
      await p.click('#diag-open');
      await p.click('#diag-start');
      if(!clip) {
        await recordExtra(p);
      }
      await p.waitForFunction(()=>!document.querySelector('#diag-save').disabled,null,{timeout:42500});
      console.log(await p.locator('#diag-grid strong').allTextContents());
      console.log(await p.locator('#diag-timing p').allTextContents());
      await p.click('#diagnostics form button');
    } else await p.waitForTimeout(seconds*1000);
    if(clip){
      await p.click('[data-format=vertical] .clip-stop');
      await p.waitForFunction(()=>document.querySelector('[data-format=vertical] .clip-status').textContent.includes('Guardado'));
    }else{
      await p.click('[data-output=both]');
      await p.waitForFunction(()=>[...document.querySelectorAll('.output-status')].filter(el=>el.textContent.includes('Guardado')).length===2);
    }
    const direct=await p.evaluate(()=>window.direct)-before;
    console.log('stop',label,new Date().toISOString(),{direct});
    assert.ok(direct>seconds*20);
    const files=(await current()).filter(name=>!previous.includes(name));
    assert.equal(files.length,starts.length);
    reports.push({label,files});
    await p.waitForTimeout(5000);
  }
  for(const {label,files} of reports){
    console.log(label);
    for(const file of files) report(file);
  }
  if(s02) {
    await p.click('#diag-open');
    await analyzeExtra(p);
    await p.click('#diagnostics form button');
  }
  if(process.argv.includes('--hold')) {
    console.log('Ventana disponible 540 s');
    await popup.waitForEvent('close',{timeout:540000}).catch(e=>{if(e.name!=='TimeoutError') throw e;});
  }
} finally {
  try { await browser?.close(); } finally { server.kill(); }
}

