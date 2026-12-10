import http from 'node:http';
import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';

const root = fileURLToPath(new URL('.', import.meta.url));
const data = join(root, '.broll-data');
const media = join(data, 'media');
const statePath = join(data, 'studio.json');
const port = Number(process.env.BROLL_PORT || 4783);
const maxUpload = 2 * 1024 ** 3;
const mediaTypes = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp',
  mp4: 'video/mp4', webm: 'video/webm', m4v: 'video/mp4', mov: 'video/quicktime',
};
const routes = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/output': ['output.html', 'text/html; charset=utf-8'],
  '/studio.js': ['studio.js', 'text/javascript; charset=utf-8'],
  '/player.js': ['player.js', 'text/javascript; charset=utf-8'],
  '/timeline.js': ['timeline.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
};

await mkdir(media, { recursive: true });
let state;
try {
  state = JSON.parse(await readFile(statePath, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  state = {
    revision: 0,
    channels: [{ id: 'channel', name: 'My channel', sections: [{
      id: 'section', name: 'Main sequence', items: [],
      transition: 'dissolve', motion: 'zoom-in', seconds: 5, transitionMs: 550, fit: 'cover',
    }] }],
    live: null,
  };
}

function json(response, code, value) {
  response.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}

async function readJSON(request) {
  let body = '';
  request.setEncoding('utf8');
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 4 * 1024 * 1024) throw new Error('Studio data is too large.');
  }
  return JSON.parse(body);
}

let writes = Promise.resolve();
function save(next, response) {
  const write = writes.then(async () => {
    if (next.revision !== state.revision) return json(response, 409, state);
    if (!Array.isArray(next.channels)) return json(response, 400, { error: 'Invalid studio data.' });
    next.revision += 1;
    await writeFile(statePath + '.tmp', JSON.stringify(next));
    await rename(statePath + '.tmp', statePath);
    state = next;
    json(response, 200, state);
  });
  writes = write.catch(() => {});
  return write;
}

async function upload(request, response, extension) {
  const type = Object.hasOwn(mediaTypes, extension) && mediaTypes[extension];
  if (!type) return json(response, 415, { error: 'Unsupported media format.' });
  const size = Number(request.headers['content-length']);
  if (!size || size > maxUpload) {
    return json(response, 413, { error: 'Choose a nonempty file under 2 GB.' });
  }
  const key = randomUUID() + '.' + extension;
  const path = join(media, key);
  let received = 0;
  const limit = new Transform({
    transform(chunk, encoding, done) {
      received += chunk.length;
      done(received > maxUpload ? new Error('Media file is too large.') : null, chunk);
    },
  });
  try {
    await pipeline(request, limit, createWriteStream(path + '.part', { flags: 'wx' }));
    await rename(path + '.part', path);
  } catch (error) {
    await rm(path + '.part', { force: true });
    throw error;
  }
  json(response, 201, { key, kind: type.startsWith('image/') ? 'image' : 'video' });
}

async function serveMedia(request, response, key, extension) {
  const type = Object.hasOwn(mediaTypes, extension) && mediaTypes[extension];
  if (!type) return json(response, 404, { error: 'Media not found.' });
  const path = join(media, key);
  const file = await stat(path);
  const headers = {
    'Content-Type': type, 'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=31536000, immutable',
  };
  let start = 0;
  let end = file.size - 1;
  const range = request.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match?.[1]) {
      start = Number(match[1]);
      if (match[2]) end = Math.min(end, Number(match[2]));
    } else if (match?.[2]) {
      start = Math.max(0, file.size - Number(match[2]));
    } else start = file.size;
    if (start > end) {
      response.writeHead(416, { 'Content-Range': 'bytes */' + file.size });
      return response.end();
    }
    headers['Content-Range'] = `bytes ${start}-${end}/${file.size}`;
  }
  headers['Content-Length'] = end - start + 1;
  response.writeHead(range ? 206 : 200, headers);
  if (request.method === 'HEAD') return response.end();
  await pipeline(createReadStream(path, { start, end }), response);
}

async function openOutputWindow(url, response) {
  const installRoots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA];
  const edge = installRoots.filter(Boolean)
    .map(directory => join(directory, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
    .find(existsSync);
  if (process.platform !== 'win32' || !edge) {
    return json(response, 503, { error: 'The dedicated output window requires Microsoft Edge. You can still use the OBS URL.' });
  }
  const local = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
  // Chromium applies these switches when the profile's first browser process starts.
  const profile = join(local, 'BrollStudio', 'Output-' + port);
  const output = spawn(edge, [
    '--user-data-dir=' + profile,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-features=CalculateNativeWinOcclusion,ApplyNativeOcclusionToCompositor',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    '--disable-background-media-suspend',
    '--window-size=960,540',
    '--app=' + url + '/output?window=1',
  ], { detached: true, stdio: 'ignore' });
  try {
    await new Promise((resolve, reject) => {
      output.once('spawn', resolve);
      output.once('error', reject);
    });
    output.unref();
    return json(response, 200, { opened: true });
  } catch (error) {
    console.error(error.message);
    return json(response, 503, { error: 'Could not open the dedicated output window. You can still use the OBS URL.' });
  }
}

http.createServer({ requestTimeout: 0 }, async (request, response) => {
  const host = '127.0.0.1:' + port;
  if (request.headers.host !== host) return json(response, 403, { error: 'Use the local studio URL.' });
  const { pathname } = new URL(request.url, 'http://' + host);
  const localWrite = request.headers.origin === 'http://' + host &&
    request.headers['x-broll-studio'] === '1';
  const uploadRoute = /^\/api\/media\/([a-z0-9]+)$/.exec(pathname);
  const mediaRoute = /^\/media\/([0-9a-f-]{36}\.([a-z0-9]+))$/.exec(pathname);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  try {
    if (request.method === 'GET' && pathname === '/api/state') return json(response, 200, state);
    if (request.method === 'POST' && localWrite && pathname === '/api/state') {
      return await save(await readJSON(request), response);
    }
    if (request.method === 'POST' && localWrite && pathname === '/api/output-window') {
      return await openOutputWindow('http://' + host, response);
    }
    if (request.method === 'PUT' && localWrite && uploadRoute) {
      return await upload(request, response, uploadRoute[1]);
    }
    if (['GET', 'HEAD'].includes(request.method) && mediaRoute) {
      return await serveMedia(request, response, mediaRoute[1], mediaRoute[2]);
    }
    if (request.method === 'GET' && Object.hasOwn(routes, pathname)) {
      const [filename, type] = routes[pathname];
      const contents = await readFile(join(root, 'web', filename));
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      return response.end(contents);
    }
    json(response, 404, { error: 'Route not found.' });
  } catch (error) {
    if (response.destroyed || response.headersSent) return response.destroy();
    if (error.code === 'ENOENT') return json(response, 404, { error: 'File not found.' });
    console.error(error.message);
    json(response, 500, { error: 'The studio could not complete that operation.' });
  }
}).listen(port, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + port;
  console.log('B-roll Studio  ' + url);
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    const launcher = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], {
      detached: true, stdio: 'ignore', windowsHide: true,
    });
    launcher.on('error', () => console.log('Open the studio URL in your browser.'));
    launcher.unref();
  }
});
