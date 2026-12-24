import { execFile, spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

// Only accept a local Matroska stream from Broadcast. Never read a URL or file.
export function openGpuProjector(bin, id, width) {
  const title = process.env.MASTERREC_TEST_PROJECTOR === '1' ? 'MasterRec - Ensayo GPU' : 'MasterRec - TikTok GPU';
  const child = spawn(join(bin, 'ffplay.exe'), [
    '-loglevel','verbose','-nostats','-noborder','-an','-autoexit','-window_title',title,
    '-x',String(width),'-y',String(width*16/9),'-left','0','-top','0',
    '-protocol_whitelist','pipe','-f','matroska','-probesize','32','-analyzeduration','1',
    '-flags','low_delay','-threads','2','-filter_threads','1','-sync','video','-noframedrop','-i','pipe:0'
  // OpenGL can clip a tall window at the monitor boundary in Windows Graphics
  // Capture. Require a D3D11 swap chain for the entire 9:16 surface.
  ], { windowsHide:true, stdio:['pipe','ignore','pipe'], env:{...process.env,SDL_RENDER_DRIVER:'direct3d11'} });
  child.nativeId = id;
  child.sequence = 0;
  const started = Date.now();
  child.lastWrite = started;
  const stop = () => { if (child.exitCode === null && !child.killed) child.kill(); };
  child.on('error',stop);
  child.stdin.on('error',stop);
  // A lost tab or disconnected producer must not leave a frozen window open.
  const timer = setInterval(() => {
    if (child.gpu ? Date.now()-child.lastWrite > 6000 : Date.now()-started > 15000) stop();
  },1000);
  child.once('close',()=>clearInterval(timer));
  createInterface({input:child.stderr}).on('line',line=>{
    if (child.gpu || !line.includes('Initialized direct3d11 renderer.')) return;
    child.gpu = true;
    // Diagnostics can only inspect the process created here.
    execFile(join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),
      ['-NoProfile','-NonInteractive','-Command',
       `$p=Get-Process -Id ${child.pid}; for($i=0;$i -lt 50;$i++){ $p.Refresh(); if ($p.MainWindowTitle -eq '${title}') { $p.MainWindowHandle.ToInt64(); break }; Start-Sleep -Milliseconds 100 }`],
      {windowsHide:true,timeout:20000},(error,out)=>{
        if (!error && /^[1-9]\d*$/.test(out.trim())) child.hwnd=out.trim();
      });
  });
  return child;
}
