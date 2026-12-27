// Windows only. Sample a game region of the classic projector or the local
// LIVE Studio preview. No audio, saved images, credentials or streaming.
import {execFileSync,spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {cadence} from '../web/cadence.mjs';
import {once} from 'node:events';

const [, , target, region, duration='60'] = process.argv;
const seconds = Number(duration);
const studio = target==='studio';
if (!['studio','classic'].includes(target) || !Number.isInteger(seconds) || seconds<5 || seconds>120)
  throw Error('Uso: node game-region.mjs classic|studio x,y,ancho,alto [segundos] [x,y,ancho,alto] [--quarter]');
const reference = process.argv[5]?.startsWith('--') ? undefined : process.argv[5];
// With --quarter the caller must first verify the full window geometry.
const quarter = process.argv.includes('--quarter');
const resize = quarter ? (studio ? ':width=480:height=260' : ':width=270:height=480') + ':resize_mode=scale' : '';
function sample(rect,name) {
  const [x,y,w,h]=(rect??'').split(',').map(Number);
  if (!/^\d+,\d+,\d+,\d+$/.test(rect) || w<16 || h<16 || x+w>8192 || y+h>8192)
    throw Error('Recorte inválido. Usa x,y,ancho,alto en píxeles.');
  const crop=[w,h,x,y].map(n=>quarter?Math.floor(n/4):n).join(':');
  return `crop=${crop},scale=160:90:flags=fast_bilinear,format=gray,showinfo@${name}`;
}
const filters=reference ? `split[ref][game];[game]${sample(region,'game')};[ref]${sample(reference,'ref')}` : sample(region,'game');
const title = studio?'TikTok LIVE Studio':'MasterRec - TikTok 9x16';
const processName = studio?'TikTok LIVE Studio':'powershell';
const hwnd=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
  `$w=@(Get-Process -Name '${processName}' | Where-Object MainWindowTitle -eq '${title}'); if ($w.Count -eq 1) {$w[0].MainWindowHandle.ToInt64()}`],
  {windowsHide:true,encoding:'utf8'}).trim();
if (!/^[1-9]\d*$/.test(hwnd)) throw Error('Se necesita exactamente una ventana abierta de '+title+'.');
const ffmpeg=fileURLToPath(new URL('../../potaje-clipper/.tools/ffmpeg/bin/ffmpeg.exe',import.meta.url));
const graph = `gfxcapture=hwnd=${hwnd}:capture_cursor=0:max_framerate=60${resize},trim=duration=${seconds+1},hwdownload,format=bgra,${filters}`;
const start = Date.now();
const proc = spawn(ffmpeg,['-hide_banner','-nostdin','-nostats','-loglevel','verbose','-filter_complex',graph,'-an','-f','null','-'],
  {windowsHide:true,stdio:['ignore','ignore','pipe']});
const timer = setTimeout(()=>proc.kill(),(seconds+16)*1000);
let dimensions;
const game=[],ref=[];

createInterface({input:proc.stderr}).on('line',line=>{
  const size=line.match(/Parsed_crop.*?w:(\d+) h:(\d+) .*?->/);
  if(size) dimensions=size.slice(1).map(n=>Number(n)*(quarter?4:1));
  const match=line.match(/showinfo@(game|ref).*pts_time:([\d.e+-]+).* checksum:([A-F0-9]+)/);
  if (!match) return;
  const time=Number(match[2])-1;
  if(time<0 || time>=seconds) return;
  const frames = match[1]==='game'?game:ref;
  frames.push({time,key:match[3]});
});
const [code]=await once(proc,'close');
clearTimeout(timer);
function validate(frames,rect){
  const [left,top,width,height]=rect.split(',').map(Number);
  const last=frames.at(-1)?.time;
  if(code!==0 || !frames.length || last<seconds-0.5 || !dimensions || left+width>dimensions[0] || top+height>dimensions[1] ||
     (!studio && dimensions.join('x')!=='1080x1920'))
    throw Error('Muestra incompleta o recorte inválido '+JSON.stringify({code,dimensions,samples:frames.length,last}));
}
validate(game,region);
if(reference) validate(ref,reference);
function summarize(frames,other) {
  const trace=cadence(0);
  for(const f of frames) trace.frame(f.time*1000,f.key);
  const times = frames.filter((f,i)=>f.key!==frames[i-1]?.key).map(f=>f.time);
  const gaps=[],pauses=[];
  let previous=0;
  for(const time of [...times,seconds]){
    const ms=Math.round((time-previous)*1000);
    gaps.push(ms);
    if(ms>=100) pauses.push({at:+previous.toFixed(3),ms,
      otherChanges:other?.filter((f,i)=>f.time>previous && f.time<time && f.key!==other[i-1]?.key).length});
    previous=time;
  }
  gaps.sort((a,b)=>a-b);
  return {delivery:trace.finish(seconds*1000),samples:frames.length,changes:times.length,changesPerSecond:+(times.length/seconds).toFixed(2),
    p95ms:gaps[Math.ceil(gaps.length*.95)-1],maxMs:gaps.at(-1),pauses100:pauses.length,pauses};
}
console.log(JSON.stringify({target,quarter,dimensions,geometryVerified:!quarter,region,seconds,start:new Date(start),wallSeconds:(Date.now()-start)/1000,
  ...summarize(game,reference?ref:null),reference,other:reference?summarize(ref):undefined}));

