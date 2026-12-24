// Windows integration check. Only the synthetic player started here is sampled.
import assert from 'node:assert/strict';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {openGpuProjector} from '../gpu-projector.mjs';

process.env.MASTERREC_TEST_PROJECTOR='1';
const bin=fileURLToPath(new URL('../../potaje-clipper/.tools/ffmpeg/bin/',import.meta.url));
const ffmpeg=join(bin,'ffmpeg.exe');
for (const width of [1080,720]) {
  const height=width*16/9;
  const player=openGpuProjector(bin,'test',width);
  const input=spawn(ffmpeg,['-nostdin','-v','error','-re','-f','lavfi','-i',
    'color=c=blue:s='+width+'x'+height+':r=30:d=40,drawbox=x=0:y=ih*0.65:w=iw:h=ih*0.35:color=lime:t=fill',
    '-an','-c:v','libx264','-threads','2','-preset','ultrafast','-tune','zerolatency','-f','matroska','-'],
    {windowsHide:true,stdio:['ignore','pipe','inherit']});
  input.stdout.on('data',()=>{player.lastWrite=Date.now()});
  input.stdout.pipe(player.stdin);
  try {
    const deadline=Date.now()+25000;
    while (!player.hwnd && player.exitCode===null && Date.now()<deadline) await delay(100);
    assert.ok(player.hwnd && player.gpu,'Ventana GPU no disponible');
    await delay(600);
    const {stdout}=await promisify(execFile)(ffmpeg,['-nostdin','-v','error','-filter_complex',
      'gfxcapture=hwnd='+player.hwnd+':capture_cursor=0,hwdownload,format=bgra',
      '-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer',windowsHide:true,maxBuffer:10*1024*1024,timeout:10000});
    assert.equal(stdout.length,width*height*4);
    for (const y of [10,Math.floor(height/2),Math.floor(height*0.75),height-10]) {
      const offset=4*(y*width+width/2);
      const [blue,green,red]=stdout.subarray(offset,offset+3);
      console.log(width,height,'fila',y,{red,green,blue});
      assert.ok(y<height*.65 ? blue>150 && green<60 : green>150 && blue<60);
    }
  } finally {
    input.kill();
    player.kill();
  }
}
