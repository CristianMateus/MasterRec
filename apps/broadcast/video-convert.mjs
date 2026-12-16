import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rmdir, stat, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

let busy = false;
export async function convertVideo(req, res, ffmpeg) {
  const size = Number(req.headers['content-length']);
  if (busy) throw Error('busy');
  if (!(size > 0 && size <= 8 * 1024 ** 3)) throw Error('size');
  busy = true;
  const controller = new AbortController();
  const { signal } = controller;
  res.once('close', () => controller.abort());
  let dir;
  try {
    dir = await mkdtemp(join(tmpdir(), 'masterrec-import-'));
    const input = join(dir, 'input');
    const output = join(dir, 'copy.mp4');
    await pipeline(req, createWriteStream(input, { flags: 'wx' }), { signal });
    // Only self-contained containers. Never accept a path, a playlist or a network protocol.
    await promisify(execFile)(ffmpeg, ['-nostdin', '-v', 'error', '-n', '-protocol_whitelist', 'file',
      '-format_whitelist', 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,asf,mpeg,mpegts,flv',
      '-i', input, '-map', '0:v:0', '-map', '0:a:0?', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-movflags', '+faststart', output], { signal, windowsHide: true, timeout: 1700000 });
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': (await stat(output)).size, 'Cache-Control': 'no-store' });
    await pipeline(createReadStream(output), res, { signal });
  } finally {
    busy = false;
    if (dir) {
      await Promise.allSettled(['input','copy.mp4'].map(file => unlink(join(dir, file))));
      await rmdir(dir).catch(() => {});
    }
  }
}
