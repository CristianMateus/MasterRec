// Windows only. Opt-in measurement of the existing projector, never the desktop.
// Only numeric timing summaries leave the process. No network, audio or output files.
import {execFileSync,spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
const ffmpeg=fileURLToPath(new URL('../../potaje-clipper/.tools/ffmpeg/bin/ffmpeg.exe',import.meta.url));
const seconds=Number(process.argv[2]??30);
const mode=process.argv[3]??'nvenc';
if (process.platform!=='win32' || !Number.isInteger(seconds) || seconds<5 || seconds>120 || !['nvenc','baseline','direct','nvenc60'].includes(mode))
  throw Error('Uso en Windows: node tests/projector-live-check.mjs 30 baseline|nvenc|direct|nvenc60');
const title=process.argv.includes('--gpu-direct')?'MasterRec - TikTok GPU Directo':'MasterRec - TikTok 9x16';
const hwnd=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
  `$w=@(Get-Process -Name powershell | Where-Object MainWindowTitle -eq '${title}'); if ($w.Count -eq 1) {$w[0].MainWindowHandle.ToInt64()}`],
  {windowsHide:true,encoding:'utf8'}).trim();
if (!/^[1-9]\d*$/.test(hwnd)) throw Error('Se necesita exactamente una ventana abierta de '+title+'.');
const encode=mode!=='baseline';
const rate=mode==='nvenc60'?60:30;
const capture=mode==='direct'?30:60;
const hardware='gfxcapture=hwnd='+hwnd+':capture_cursor=0:max_framerate='+capture+',trim=duration='+seconds;
const src=hardware+',hwdownload,format=bgra';
const sample='scale=90:160:flags=fast_bilinear,format=gray,showinfo@';
const small=encode && process.argv.includes('--sample');
const graph=small ?
  src+',fps='+rate+',split[out][small];[small]'+sample+'paced[analysis]':
  encode?src+',fps='+rate+',format=nv12,showinfo@paced[out]':
  src+','+sample+'raw[out]';
const encoder=encode?['-c:v','h264_nvenc','-preset','p3','-rc','cbr','-b:v',process.argv.includes('--7700')?'7700k':'6000k','-g',String(rate*2)]:[];
const start=Date.now();
const proc=spawn(ffmpeg,['-hide_banner','-nostdin','-nostats','-filter_complex',graph,'-map','[out]','-t',String(seconds),'-an',...encoder,'-f','null','-',
  ...(small?['-map','[analysis]','-t',String(seconds),'-f','null','-']:[])],
  {windowsHide:true,stdio:['ignore','ignore','pipe']});
const timer=setTimeout(()=>proc.kill(),(seconds+15)*1000);
const stats={raw:{},paced:{}};
let outputFrames,resolution;
const tail=[];
const lines=createInterface({input:proc.stderr});
lines.on('line',line=>{
  const m=line.match(/showinfo@(raw|paced).*pts_time:([\d.e+-]+).* checksum:([A-F0-9]+)/);
  if (!m) {
    if (!line.includes('showinfo')) {tail.push(line.slice(0,180));if(tail.length>6) tail.shift();}
    if (line.startsWith('frame=')) outputFrames=Number(line.match(/frame=\s*(\d+)/)?.[1]);
    if (line.includes('Video: h264')) resolution=line.match(/\b\d{3,4}x\d{3,4}\b/)?.[0];
    if (line.includes('Error') && !line.includes('checksum')) console.error(line.slice(0,180));
    return;
  }
  const [,which,time,key]=m;
  const t=Number(time);
  if (t<1 || t>=seconds) return;
  const s=stats[which];
  if (!s.gaps) Object.assign(s,{first:t,frames:0,changes:0,gaps:[]});
  s.frames++;
  s.last=t;
  if (s.key===key) return;
  if (s.changes) s.gaps.push((t-s.prev)*1000);
  s.key=key;
  s.prev=t;
  s.changes++;
});
const [code]=await once(proc,'close');
clearTimeout(timer);
if(code!==0 || !outputFrames) {console.error(tail);throw Error('Prueba incompleta. Código '+code+', muestras '+stats.raw.frames+', procesadas '+stats.paced.frames);}
console.log({mode,seconds,outputFrames,resolution,wallSeconds:(Date.now()-start)/1000});
for(const [name,s] of Object.entries(stats)) {
  if(!s.gaps) continue;
  s.gaps.sort((a,b)=>a-b);
  const round=v=>Math.round(v*100)/100;
  console.log(name,{samples:s.frames,changes:s.changes,changesPerSecond:round(s.changes/(seconds-1)),
    repeatedSamples:s.frames-s.changes,p95ms:round(s.gaps[Math.floor(s.gaps.length*.95)]??0),
    maxMs:round(Math.max(0,...s.gaps,(seconds-s.prev)*1000)),gapsOver51ms:s.gaps.filter(v=>v>51).length});
}
