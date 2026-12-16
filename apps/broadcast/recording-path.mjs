import { constants } from 'node:fs';
import { access, lstat, mkdir, stat } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { recordingName } from './web/recording-name.mjs';

export async function recordingPath(root, episode, format, id) {
  const custom = episode?.folder?.trim();
  if (custom && (!isAbsolute(custom) || /[\x00-\x1f]/.test(custom) ||
      (process.platform === 'win32' && !/^[a-z]:[\\/]/i.test(custom)))) throw Error('folder');
  const folder = custom ? resolve(custom) : root;
  if (!custom) await mkdir(folder, { recursive: true });
  if (!(await stat(folder)).isDirectory()) throw Error('folder');
  await access(folder, constants.W_OK);
  const base = episode ? episode.name : new Date().toISOString().replace(/[:.]/g, '-') + '-' + id.slice(0, 8);
  for (let n = 1; n <= 9999; n++) {
    const file = recordingName(base, format, n);
    const path = join(folder, file);
    try { await lstat(path); }
    catch (error) {
      if (error.code === 'ENOENT') return { file, path, folder };
      throw error;
    }
  }
  throw Error('takes');
}

export async function pickRecordingFolder() {
  const script = [
    'Add-Type -AssemblyName System.Windows.Forms',
    '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
    '$d = New-Object System.Windows.Forms.FolderBrowserDialog',
    '$d.Description = "MasterRec - Carpeta de grabaciones del episodio"',
    'if ($d.ShowDialog() -eq "OK") { [Console]::WriteLine($d.SelectedPath) }',
    '$d.Dispose()'
  ].join('\n');
  const { stdout } = await promisify(execFile)(join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    ['-NoProfile','-STA','-NonInteractive','-Command',script], { windowsHide: true, timeout: 120000 });
  return stdout.trim();
}
