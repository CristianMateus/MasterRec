import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { measureWindow } from '../stream-diagnostics.mjs';

// Offline reference only, using the same synthetic clip used for the browser test.
export async function nativeReference(file) {
  const bin=name=>fileURLToPath(new URL('../../potaje-clipper/.tools/ffmpeg/bin/'+name+'.exe',import.meta.url));
  const title='MasterRec-Ensayo-'+randomUUID();
  const player=spawn(bin('ffplay'),['-noborder','-an','-loop','0','-window_title',title,
    '-x','1080','-y','1920','-left','0','-top','0','-i',file],{windowsHide:true,stdio:'ignore'});
  try {
    await new Promise((resolve,reject)=>{
      player.once('spawn',resolve);
      player.once('error',reject);
    });
    const cmd=`$p=Get-Process -Id ${player.pid}; for($i=0;$i -lt 50;$i++){
      $p.Refresh()
      if ($p.MainWindowTitle -eq '${title}') { $p.MainWindowHandle.ToInt64(); break }
      Start-Sleep -Milliseconds 100
    }`;
    const {stdout}=await promisify(execFile)('powershell.exe',['-NoProfile','-Command',cmd],{windowsHide:true,timeout:15000});
    if (!/^[1-9]\d*$/.test(stdout.trim())) throw Error('Ventana de ensayo no disponible');
    player.hwnd=stdout.trim();
    return await measureWindow(player,bin('ffmpeg'),new EventEmitter());
  } finally {
    player.kill();
  }
}
