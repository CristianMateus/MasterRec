import { spawn } from 'node:child_process';
import { join } from 'node:path';

const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const scripts = Object.fromEntries(['Protect', 'Unprotect'].map(action => {
  const source = `$ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName System.Security
    $value = [Convert]::FromBase64String([Console]::ReadLine())
    $result = [Security.Cryptography.ProtectedData]::${action}($value, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
    [Console]::WriteLine([Convert]::ToBase64String($result))`;
  return [action.toLowerCase(), Buffer.from(source, 'utf16le').toString('base64')];
}));

export async function transformDestination(action, value) {
  if (process.platform !== 'win32') throw Object.assign(new Error('El guardado seguro del destino requiere Windows.'), { status: 501 });
  if (typeof value !== 'string' || !value || value.length > 6000) throw Object.assign(new Error('Destino inválido.'), { status: 400 });
  const input = action === 'protect' ? Buffer.from(value).toString('base64') : value;
  const command = spawn(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', scripts[action]],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  return new Promise((resolve, reject) => {
    let result = '';
    const failure = () => reject(Object.assign(new Error('Windows no pudo recuperar o guardar el destino cifrado.'), { status: 503 }));
    const timeout = setTimeout(() => { command.kill(); failure(); }, 6500);
    command.stdout.setEncoding('utf8');
    command.stdout.on('data', chunk => { result += chunk; });
    command.stdin.on('error', () => {});
    command.once('error', () => { clearTimeout(timeout); failure(); });
    command.once('close', code => {
      clearTimeout(timeout);
      if (code !== 0 || !result.trim()) return failure();
      resolve(action === 'protect' ? result.trim() : Buffer.from(result.trim(), 'base64').toString('utf8'));
    });
    command.stdin.end(input + '\n');
  });
}
