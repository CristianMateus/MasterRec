// Analyze a local copy of the S01 portrait recording. No audio or output files.
// Regions correspond to the PS5 scene documented in plan.md. YDIF is a
// sensitivity check, not proof of a repeated frame in a compressed video.
import {cadence} from '../web/cadence.mjs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

if (!process.argv[2]) throw Error('Uso: node s01-local.mjs copia-local.mkv');
const video=resolve(process.argv[2]);
const bin=name=>fileURLToPath(new URL('../../potaje-clipper/.tools/ffmpeg/bin/'+name+'.exe',import.meta.url));
const local=['-protocol_whitelist','file','-format_whitelist','matroska,webm'];
const options={encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024};
const metadata=JSON.parse(execFileSync(bin('ffprobe'),['-v','error',...local,'-select_streams','v:0',
  '-show_entries','stream=width,height,codec_name,avg_frame_rate:format=duration','-of','json',video],options));
const [stream]=metadata.streams;
assert.ok(stream?.width===1080 && stream.height===1920,'Se requiere vídeo vertical 1080 × 1920');
console.log(stream,'Duración',metadata.format.duration);

function measure(crop,seconds=120,height=144) {
  const log=execFileSync(bin('ffmpeg'),['-nostdin','-loglevel','error',...local,'-i',video,
    '-t',String(seconds),'-map','0:v:0','-an','-sn','-dn','-vf','crop='+crop+
    ',scale=160:'+height+':flags=fast_bilinear,format=yuv420p,signalstats,metadata=print:key=lavfi.signalstats.YDIF:file=-',
    '-fps_mode','passthrough','-f','null','-'],options);
  return [...log.matchAll(/pts_time:([\d.e+-]+)\s+lavfi.signalstats.YDIF=([\d.e+-]+)/g)]
    .map(m=>({time:Math.round(Number(m[1])*1000),diff:Number(m[2])}));
}
if(process.argv.includes('--console-only')) {
  const frames=measure('840:448:120:740',300,90);
  assert.ok(frames.length>1);
  for(const threshold of [.05,.1,.15,.25]) {
    let key=0;
    const stats=cadence();
    for(const f of frames) stats.frame(f.time,f.diff<=threshold?key:++key);
    console.log({threshold,...stats.finish()});
  }
  process.exit(0);
}
const game=measure('840:780:120:195');
const avatar=measure('840:640:120:1210');
assert.ok(game.length>1 && game.length===avatar.length && game.every((f,i)=>f.time===avatar[i].time),
  'No hay dos secuencias de vídeo comparables');

function stats(frames) {
  const gaps=frames.slice(1).map((f,i)=>f.time-frames[i].time);
  const pausesAtMs=frames.filter((_,i)=>gaps[i]>=100).map(f=>f.time);
  gaps.sort((a,b)=>a-b);
  return {p95ms:gaps[Math.ceil(gaps.length*.95)-1],maxMs:gaps.at(-1),pausesAtMs};
}
const elapsed=game.at(-1).time-game[0].time;
console.log({frames:game.length,elapsed,fps:1000*(game.length-1)/elapsed,...stats(game)});
for (const threshold of [.05,.1,.15,.25]) {
  const changed=game.filter((f,i)=>!i || f.diff>threshold || avatar[i].diff>threshold);
  const repeats=game.length-changed.length;
  const gameChanges=game.filter((f,i)=>i && f.diff>threshold).length;
  console.log({threshold,gameChangesPerSecond:1000*gameChanges/elapsed,
    bothStill:repeats,percent:100*repeats/(game.length-1),...stats(changed)});
}

