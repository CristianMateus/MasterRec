// Windows, video only. The DirectShow leg copies packets to framecrc without
// decoding. Arrival here includes FFmpeg and pipe scheduling, unlike source PTS.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {cadence} from '../web/cadence.mjs';

const [mode,duration,device]=process.argv.slice(2);
const seconds=Number(duration);
if(!['dshow','edge'].includes(mode) || !Number.isInteger(seconds) || seconds<10 || seconds>300 || device!=='--usb2-video')
  throw Error('Uso: node tests/usb-delivery.mjs dshow|edge 90 --usb2-video');

async function direct() {
  const ffmpeg=fileURLToPath(new URL('../../potaje-clipper/.tools/ffmpeg/bin/ffmpeg.exe',import.meta.url));
  const proc=spawn(ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-f','dshow',
    '-video_size','1920x1080','-framerate','30','-i','video=USB2 Video','-an','-t',String(seconds+3),
    '-c:v','copy','-copytb','1','-flush_packets','1','-f','framecrc','pipe:1'],
    {windowsHide:true,stdio:['ignore','pipe','inherit']});
  const timer=setTimeout(()=>proc.kill(),(seconds+20)*1000);
  const pts=cadence(), arrival=cadence();
  let scale,codec,first;
  createInterface({input:proc.stdout}).on('line',line=>{
    const tb=line.match(/^#tb 0: (\d+)\/(\d+)/);
    if(tb) scale=1000*Number(tb[1])/Number(tb[2]);
    if(line.startsWith('#codec_id 0:')) codec=line.split(':')[1].trim();
    if(!line.startsWith('0,') || !scale) return;
    const t=Number(line.split(',')[2])*scale;
    first??=t;
    if(t-first<3000) return;
    pts.frame(t);
    arrival.frame(performance.now());
  });
  try {
    const [code]=await once(proc,'close');
    if(code!==0) throw Error('No se pudo completar DirectShow');
    return {codec,scale,pts:pts.finish(),arrival:arrival.finish()};
  } finally {clearTimeout(timer);}
}

async function edge() {
  const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
  const browser=await chromium.launch({channel:'msedge',headless:false,args:['--disable-renderer-backgrounding','--disable-background-timer-throttling']});
  try {
    const p=await browser.newPage();
    const origin='http://127.0.0.1:24979';
    const code=await readFile(new URL('../web/cadence.mjs',import.meta.url),'utf8');
    await p.context().grantPermissions(['camera'],{origin});
    await p.route('**/*',r=>r.request().url()===origin+'/'?
      r.fulfill({contentType:'text/html',body:'<title>MasterRec S03</title>USB2 Video · prueba local de cadencia en Edge'}):
      r.request().url()===origin+'/cadence.mjs'?r.fulfill({contentType:'text/javascript',body:code}):r.abort());
    await p.goto(origin);
    return await p.evaluate(async seconds=>{
      const {cadence}=await import('/cadence.mjs');
      const media=navigator.mediaDevices;
      const cameras=(await media.enumerateDevices()).filter(d=>d.kind==='videoinput' && /USB2 Video/i.test(d.label));
      if(cameras.length!==1) throw Error('Se necesita una USB2 Video');
      const stream=await media.getUserMedia({audio:false,video:{deviceId:{exact:cameras[0].deviceId},
        width:{exact:1920},height:{exact:1080},frameRate:{min:29.97,ideal:30,max:30},resizeMode:{exact:'none'}}});
      const [track]=stream.getVideoTracks();
      const reader=new MediaStreamTrackProcessor({track,maxBufferSize:2}).readable.getReader();
      const pts=cadence(),start=performance.now()+3000,arrival=cadence(start);
      const timeout=setTimeout(()=>reader.cancel().catch(()=>{}),seconds*1000+3000);
      try {
        while(true) {
          const {done,value}=await reader.read();
          if(done) break;
          const now=performance.now(),t=value.timestamp/1000;
          value.close();
          if(now>=start) {pts.frame(t);arrival.frame(now);}
          if(now>=start+seconds*1000-1) break;
        }
        return {pts:pts.finish(),arrival:arrival.finish(performance.now())};
      } finally {clearTimeout(timeout);track.stop();await reader.cancel();}
    },seconds);
  } finally {await browser.close();}
}
const stats=await (mode==='edge'?edge():direct());
console.log(mode,JSON.stringify(stats));
if(stats.arrival.seconds<seconds-1 || stats.pts.seconds<seconds-1) throw Error('Muestra incompleta');
