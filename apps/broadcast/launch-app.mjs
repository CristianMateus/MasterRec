import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const appsDirectory = fileURLToPath(new URL('../', import.meta.url));
const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const brollPort = process.env.BROLL_PORT || '4783';
const apps = new Map([
  ['avatar', { name: 'Avatar Studio', entry: 'avatar-screen/Launch-Avatar-Studio.ps1', ports: [4173, 4174], probe: '/healthz', marker: /^avatar-studio-window-v1$/ }],
  ['b-roll', { name: 'B-roll Studio', entry: 'b-roll/Start Studio.cmd', ports: [/^\d{1,5}$/.test(brollPort) ? brollPort : 4783], probe: '/', marker: /<title>B-roll Studio<\/title>/i }],
  ['clipper', { name: 'Potaje Clipper', entry: 'potaje-clipper/start.bat', ports: [8765], probe: '/', marker: /<title>Potaje Clipper<\/title>/i,
    requires: ['potaje-clipper/.venv/Scripts/python.exe', 'potaje-clipper/frontend/dist/index.html'] }]
]);
const launching = new Map();

class LaunchError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function runningAddress(app) {
  const probes = app.ports.map(async port => {
    const address = `http://127.0.0.1:${port}`;
    try {
      const response = await fetch(`${address}${app.probe}`, { redirect: 'error', signal: AbortSignal.timeout(600) });
      return response.ok && app.marker.test((await response.text()).trim()) ? address : null;
    } catch {
      return null;
    }
  });
  return (await Promise.all(probes)).find(Boolean);
}

function openWithWindows(command, values) {
  return new Promise((resolve, reject) => {
    const script = Buffer.from(`$ErrorActionPreference = 'Stop'\n${command}`, 'utf16le').toString('base64');
    const child = spawn(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', script], {
      windowsHide: true, stdio: 'ignore', env: { ...process.env, ...values }
    });
    const fail = () => reject(new LaunchError(503, 'Windows no pudo abrir la aplicación.'));
    child.once('error', fail);
    child.once('close', code => code === 0 ? resolve() : fail());
  });
}

async function openApp(id, app) {
  // Avatar's launcher preserves its browser profile and reuses either of its ports.
  const running = await runningAddress(app);
  if (id !== 'avatar' && running) {
    await openWithWindows('Start-Process -FilePath $env:MASTERREC_APP_URL', { MASTERREC_APP_URL: running });
    return { message: `${app.name} ya estaba en ejecución. Abrí su página.` };
  }

  const entry = join(appsDirectory, app.entry);
  if (!existsSync(entry)) throw new LaunchError(404, `Falta el archivo de inicio de ${app.name}.`);
  if (app.requires?.some(file => !existsSync(join(appsDirectory, file)))) {
    throw new LaunchError(409, 'Potaje Clipper aún necesita instalación. Ejecuta setup.bat en su carpeta.');
  }
  const values = { MASTERREC_APP_ENTRY: entry, MASTERREC_APP_DIR: dirname(entry), MASTERREC_POWERSHELL: powershell };
  await openWithWindows(id === 'avatar' ?
    `$launcher = '-NoLogo -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}" -Broadcast -ShowStudio' -f $env:MASTERREC_APP_ENTRY
     Start-Process -FilePath $env:MASTERREC_POWERSHELL -ArgumentList $launcher -WorkingDirectory $env:MASTERREC_APP_DIR -WindowStyle Hidden` :
    'Start-Process -FilePath $env:MASTERREC_APP_ENTRY -WorkingDirectory $env:MASTERREC_APP_DIR', values);
  const deadline = Date.now() + 14000;
  do {
    if (await runningAddress(app)) return { message: `${app.name} listo.` };
    await delay(400);
  } while (Date.now() < deadline);
  throw new LaunchError(503, `${app.name} no respondió a tiempo. Revisa su ventana de inicio.`);
}

export async function launchApp(id) {
  const app = apps.get(id);
  if (!app) throw new LaunchError(404, 'Aplicación desconocida.');
  if (process.platform !== 'win32') throw new LaunchError(501, 'Estos accesos requieren Windows.');
  if (!launching.has(id)) launching.set(id, openApp(id, app).finally(() => launching.delete(id)));
  return launching.get(id);
}
