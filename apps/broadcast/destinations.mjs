import { spawn } from 'node:child_process';
import { join } from 'node:path';

const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const scripts = Object.fromEntries(['Protect', 'Unprotect'].map(action => {
  const source = `$ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName System.Security
    while ($null -ne ($line = [Console]::ReadLine())) {
      try {
        $value = [Convert]::FromBase64String($line)
        $result = [Security.Cryptography.ProtectedData]::${action}($value, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
        [Console]::WriteLine([Convert]::ToBase64String($result))
      } catch { [Console]::WriteLine('!') }
    }`;
  return [action.toLowerCase(), Buffer.from(source, 'utf16le').toString('base64')];
}));

export async function transformDestinations(action, values) {
  if (process.platform !== 'win32') throw Object.assign(new Error('El guardado seguro del destino requiere Windows.'), { status: 501 });
  if (!Array.isArray(values) || values.length < 1 || values.length > 8 || values.some(value =>
    typeof value !== 'string' || !value || value.length > 6000 || (action === 'unprotect' && /[\r\n]/.test(value)))) {
    throw Object.assign(new Error('Destino inválido.'), { status: 400 });
  }
  const input = action === 'protect' ? values.map(value => Buffer.from(value).toString('base64')) : values;
  const command = spawn(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', scripts[action]],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  return new Promise((resolve, reject) => {
    let result = '';
    const failure = () => reject(Object.assign(new Error('Windows no pudo recuperar o guardar el destino cifrado.'), { status: 503 }));
    const timeout = setTimeout(() => { command.kill(); failure(); }, 12000);
    command.stdout.setEncoding('utf8');
    command.stdout.on('data', chunk => { result += chunk; });
    command.stdin.on('error', () => {});
    command.once('error', () => { clearTimeout(timeout); failure(); });
    command.once('close', code => {
      clearTimeout(timeout);
      const lines = result.trim().split(/\r?\n/);
      if (code !== 0 || lines.length !== values.length || !result.trim()) return failure();
      resolve(lines.map(line => line === '!' ? null : action === 'protect' ? line : Buffer.from(line, 'base64').toString('utf8')));
    });
    command.stdin.end(input.join('\n') + '\n');
  });
}

export async function transformDestination(action, value) {
  const [result] = await transformDestinations(action, [value]);
  if (!result) throw Object.assign(new Error('Windows no pudo recuperar o guardar el destino cifrado.'), { status: 503 });
  return result;
}
