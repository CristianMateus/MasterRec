import { execFile, spawn, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const script = fileURLToPath(new URL('./virtual-camera.ps1', import.meta.url));

// Listing devices opens no camera. Keep device names out of logs and HTTP responses.
let checking;
export function detectVirtualCamera(ffmpeg) {
  if (process.platform !== 'win32') return Promise.resolve(null);
  checking ??= new Promise(resolve => {
    execFile(ffmpeg, ['-hide_banner', '-list_devices', 'true', '-f', 'dshow', '-i', 'dummy'],
      { windowsHide: true, timeout: 8000, maxBuffer: 256 * 1024 }, (error, stdout, stderr) => {
        // FFmpeg exits nonzero even after a successful enumeration.
        if (error?.killed || !/\(video\)/i.test(stderr)) return resolve(null);
        resolve(/"OBS Virtual Camera"\s*\(video\)/i.test(stderr));
      });
  }).finally(() => { checking = undefined; });
  return checking;
}

export function hasVirtualCamera() {
  return process.platform === 'win32' && spawnSync('reg.exe', [
    'query', 'HKCR\\CLSID\\{A3FCE0F5-3493-419F-958A-ABA1250EC20B}\\InprocServer32', '/ve', '/reg:64'
  ], { stdio: 'ignore', windowsHide: true, timeout: 3000 }).status === 0;
}

export function openVirtualCamera(width, height, { live, report, buffered }) {
  const child = spawn(powershell, [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-Width', String(width), '-Height', String(height),
    ...(buffered ? ['-Buffered'] : [])
  ], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  child.stdin.on('error', () => {});
  const closed = new Promise(done => child.once('close', done));
  const ready = new Promise((resolve, reject) => {
    const failure = (message, status = 503) => reject(Object.assign(new Error(message), { status }));
    const deadline = setTimeout(() => {
      failure('La cámara virtual no respondió al iniciar.');
      child.kill();
    }, 12000);
    const progress = createInterface({ input: child.stdout });
    progress.on('line', line => {
      if (line === 'READY') {
        clearTimeout(deadline);
        resolve();
      }
      if (line === 'LIVE') live();
      const stats = /^STATS (\d+) (\d+) (\d+) (\d+)$/.exec(line);
      if (stats) report({ frames: Number(stats[1]), duplicate: Number(stats[2]), dropped: Number(stats[3]), milliseconds: Number(stats[4]) });
      if (line === 'BUSY') failure('OBS Virtual Camera está en uso. Detén la cámara en OBS y vuelve a intentar.', 409);
    });
    child.once('error', () => failure('No pude iniciar la cámara virtual de Windows.'));
    void closed.then(() => {
      clearTimeout(deadline);
      failure('No pude abrir OBS Virtual Camera.');
    });
  });
  async function finish() {
    child.stdin.end();
    const deadline = setTimeout(() => child.kill(), 2000);
    try { return await closed; }
    finally { clearTimeout(deadline); }
  }
  return { child, ready, closed, finish };
}
