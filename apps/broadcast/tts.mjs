import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./.tts/', import.meta.url));
const model = join(root, 'es_MX-ald-medium.onnx');
const dependencies = join(root, 'python');
const program = fileURLToPath(new URL('./tts.py', import.meta.url));
let worker;
let workerStyle;
let finish;

export function ttsInfo() {
  const variant = name => existsSync(join(dependencies, 'piper_tts', 'espeakbridge.pyd')) &&
    existsSync(join(dependencies, 'piper_tts', 'espeak-ng-data', 'voices', '!v', name));
  return {
    available: existsSync(model) && existsSync(`${model}.json`) && existsSync(join(dependencies, 'piper_tts', '__init__.py')),
    voice: 'Ald · Español (México)',
    classic: variant('m3'),
    clara: variant('f3')
  };
}

function openWorker(style) {
  const child = spawn('py.exe', ['-3.10', '-I', '-B', program, dependencies, model, style],
    { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  const failed = () => { if (worker === child) closeTts(); };
  child.on('error', failed);
  child.on('exit', failed);
  child.stdin.on('error', failed);
  createInterface({ input: child.stdout }).on('line', line => {
    if (worker !== child) return;
    const wav = Buffer.from(line, 'base64');
    finish?.(wav.subarray(0, 4).toString() === 'RIFF' && wav.length <= 4 * 1024 * 1024 ? wav : null);
  });
  return child;
}

export function closeTts() {
  const child = worker;
  worker = undefined;
  child?.kill();
  finish?.(null);
}

// Start loading the selected voice without sending any audio or viewer text.
let firstRequest;
export function prepareTts(style) {
  if (finish || (worker && workerStyle === style)) return;
  if (worker) closeTts();
  workerStyle = style;
  firstRequest = true;
  worker = openWorker(style);
}

export function synthesize(text, rate, signal, style = 'ald') {
  return new Promise((resolve, reject) => {
    prepareTts(style);
    const deadline = setTimeout(closeTts, firstRequest ? 30000 : 15000);
    firstRequest = false;
    finish = wav => {
      finish = undefined;
      clearTimeout(deadline);
      signal?.removeEventListener('abort', closeTts);
      if (wav) resolve(wav);
      else reject(new Error('No se pudo generar la voz en español.'));
    };
    if (signal?.aborted) closeTts();
    else {
      signal?.addEventListener('abort', closeTts, { once: true });
      worker.stdin.write(JSON.stringify({ text, rate }) + '\n', 'utf8');
    }
  });
}
