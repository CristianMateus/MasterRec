import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const script = fileURLToPath(new URL('hotkeys.ps1', import.meta.url));
const uuid = /^[a-f0-9-]{36}$/;
const code = /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|F(?:[1-9]|1[01]|1[3-9]|2[0-4]))$/;

export function createHotkeys() {
  let current;

  function stop() {
    const old = current;
    current = undefined;
    if (!old || old.child.exitCode !== null || old.child.signalCode !== null || !old.child.pid) return Promise.resolve();
    return new Promise(resolve => {
      old.child.once('close', resolve);
      old.child.kill();
    });
  }

  async function configure(config) {
    if (process.platform !== 'win32') throw Object.assign(new Error('Los atajos globales requieren Windows.'), { status: 501 });
    if (!uuid.test(config?.client) || !Array.isArray(config.bindings) || config.bindings.length > 64 ||
      config.bindings.some(item => !item || !uuid.test(item.id) || !code.test(item.key) || ![0, 1, 2, 3, 5, 6, 7].includes(item.modifiers) ||
        (!item.modifiers && !/^(F|Numpad)/.test(item.key)))) {
      throw Object.assign(new Error('Atajo inválido. Usa una tecla de función, el teclado numérico o una combinación con Alt o Ctrl.'), { status: 400 });
    }
    if (current && current.client !== config.client) throw Object.assign(new Error('Los atajos están activos en otra ventana de Broadcast.'), { status: 409 });
    await stop();
    if (!config.bindings.length) return { conflicts: [] };
    const child = spawn(powershell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-Owner', String(process.pid)],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    const state = { child, client: config.client, events: [], last: Date.now(), sequence: 0 };
    current = state;
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(config.bindings) + '\n');
    const lines = createInterface({ input: child.stdout });
    return new Promise((resolve, reject) => {
      const failure = message => {
        clearTimeout(deadline);
        if (current === state) stop();
        reject(Object.assign(new Error(message), { status: 503 }));
      };
      const deadline = setTimeout(() => failure('Windows tardó demasiado en iniciar los atajos.'), 12000);
      child.once('error', () => failure('Windows no pudo iniciar PowerShell para los atajos.'));
      child.once('close', code => failure(`El proceso de atajos se cerró antes de iniciar (código ${code ?? 'desconocido'}).`));
      lines.on('line', line => {
        if (line === 'READY' || line.startsWith('READY ')) {
          clearTimeout(deadline);
          resolve({ conflicts: line.slice(6).trim().split(' ').filter(Boolean) });
        } else if (line.startsWith('KEY ') && uuid.test(line.slice(4))) {
          state.events.push({ sequence: ++state.sequence, id: line.slice(4) });
          if (state.events.length > 64) state.events.shift();
        }
      });
    });
  }

  function poll(client, after) {
    if (!current || current.client !== client) return { active: false, events: [] };
    current.last = Date.now();
    return { active: true, events: current.events.filter(event => event.sequence > after) };
  }

  setInterval(() => {
    if (current && Date.now() - current.last > 20000) stop();
  }, 5000).unref();
  return { configure, poll, stop };
}
