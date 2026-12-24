import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

export function samples() {
  let count=0, changes=0, first, last, changed, key, maxGap=0, gapAt=0, laterGap=0, maxStill=0, holds=0;
  function hold(ms) {
    maxStill=Math.max(maxStill,ms);
    if (ms>=99.9) holds++;
  }
  return {
    frame(t,hash) {
      if (!Number.isFinite(t) || t<last) return;
      first ??= t;
      if (count && t-last>maxGap) { maxGap=t-last; gapAt=last-first; }
      if (last-first>=2000) laterGap=Math.max(laterGap,t-last);
      count++;
      last=t;
      if (hash!==key) {
        if (changes) hold(t-changed);
        changes++;
        changed=t;
        key=hash;
      }
    },
    finish() {
      if (count<2 || last<=first) throw Error('Sin vídeo medible');
      hold(last-changed);
      const fps=(count-1)*1000/(last-first);
      return {count, repeated:count-changes, fps:+fps.toFixed(2), seconds:+((last-first)/1000).toFixed(2),
        maxGap:Math.round(maxGap), gapAt:+(gapAt/1000).toFixed(2), laterGap:Math.round(laterGap), maxStill:Math.round(maxStill), holds};
    }
  };
}

let gpu, timer, load;
export function gpuSample() {
  if (process.platform!=='win32') return null;
  if (!gpu) {
    const child=gpu=spawn('nvidia-smi.exe',['--query-gpu=utilization.gpu,utilization.encoder','--format=csv,noheader,nounits','-l','2'],
      {windowsHide:true,stdio:['ignore','pipe','ignore']});
    child.on('error',()=>{});
    child.once('close',()=>{ if (gpu===child) { gpu=undefined; load=null; } });
    createInterface({input:child.stdout}).on('line',line=>{
      const [graphics,encoder]=line.split(',').map(Number);
      if (Number.isFinite(graphics)) load={graphics,encoder:Number.isFinite(encoder)?encoder:null};
    });
  }
  clearTimeout(timer);
  timer=setTimeout(()=>gpu?.kill(),6500);
  timer.unref();
  return load ?? null;
}
export function stopGpu() { clearTimeout(timer); gpu?.kill(); }

// Only accept the operator's selected file. Never accept a path, URL or command.
let busy=false;
// Bound to this server's own projector. No caller-supplied handle or desktop fallback.
export async function measureWindow(host,ffmpeg,res) {
  if (!host.hwnd || host.check || host.exitCode!==null) throw Error('Sin ventana');
  const child=host.check=spawn(ffmpeg,['-nostdin','-hide_banner','-nostats','-filter_complex_threads','1',
    '-filter_complex','gfxcapture=hwnd='+host.hwnd+':capture_cursor=0:max_framerate=30:width=180:height=320:resize_mode=scale,trim=duration=21,hwdownload,format=bgra,showinfo[out]',
    '-map','[out]','-t','21','-an','-fps_mode','passthrough','-f','null','-'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
  const abort=()=>child.kill();
  // A Windows capture process may hang while releasing the GPU. Return the
  // samples already read even if its stderr pipe takes longer to close.
  let deadline;
  const timeout=new Promise(resolve=>{
    deadline=setTimeout(()=>{ resolve([null,true]); abort(); },27000);
  });
  res.once('close',abort);
  host.once('exit',abort);
  try {
    const stats=samples();
    createInterface({input:child.stderr}).on('line',line=>{
      const m=line.match(/showinfo.*pts_time:([\d.e+-]+).* checksum:([A-F0-9]+)/);
      if (m && Number(m[1])>=1) stats.frame(Number(m[1])*1000,m[2]);
    });
    const [code,timedOut]=await Promise.race([once(child,'close').then(([status])=>[status,false]),timeout]);
    if (code!==0 && !timedOut) throw Error('Medición interrumpida');
    const result=stats.finish();
    return {...result,partial:timedOut || result.seconds<19};
  } finally {
    clearTimeout(deadline);
    host.off('exit',abort);
    res.off('close',abort);
    host.check=null;
  }
}

export async function analyzeFile(req,res,ffmpeg) {
  const size=Number(req.headers['content-length']);
  if (!Number.isSafeInteger(size) || size<=0 || size>2**31 || busy) throw Error('Archivo incompatible u ocupado');
  busy=true;
  let dir, child, timeout;
  const abort=()=>child?.kill();
  res.once('close',abort);
  try {
    dir=await mkdtemp(join(tmpdir(),'masterrec-check-'));
    const file=join(dir,'video');
    await pipeline(req,createWriteStream(file,{flags:'wx'}));
    if (res.destroyed) throw Error('Cancelado');
    child=spawn(ffmpeg,['-nostdin','-hide_banner','-nostats','-protocol_whitelist','file','-format_whitelist','matroska,webm,mov,mp4,m4a,3gp,3g2,mj2,avi',
      '-threads','2','-i',file,'-t','120','-map','0:v:0','-an','-filter_threads','1','-vf','scale=160:90:flags=fast_bilinear,format=gray,showinfo',
      '-fps_mode','passthrough','-f','null','-'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
    timeout=setTimeout(abort,150000);
    const stats=samples();
    createInterface({input:child.stderr}).on('line',line=>{
      const m=line.match(/showinfo.*pts_time:([\d.e+-]+).* checksum:([A-F0-9]+)/);
      if (m) stats.frame(Number(m[1])*1000,m[2]);
    });
    const [code]=await once(child,'close');
    if (code!==0) throw Error('No se pudo leer');
    return stats.finish();
  } finally {
    clearTimeout(timeout);
    res.off('close',abort);
    busy=false;
    if (dir) await rm(dir,{recursive:true,force:true,maxRetries:3});
  }
}
