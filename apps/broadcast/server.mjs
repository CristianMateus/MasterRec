import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchApp } from './launch-app.mjs';
import { createHotkeys } from './hotkeys.mjs';
import { transformDestination, transformDestinations } from './destinations.mjs';
import { offerAvatar, getAvatarAnswer } from './avatar-link.mjs';
import { classifyOutputError, createBroadcastLog, streamPlatform } from './broadcast-log.mjs';
import { hasVirtualCamera, openVirtualCamera } from './virtual-camera.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.MASTERREC_BROADCAST_PORT || 4790);
const host = `127.0.0.1:${port}`;
const origin = `http://${host}`;
const desktop = process.argv.includes('--open') && process.platform === 'win32';
const windows = new Map();
let closeAfter;
const token = randomUUID();
const recordings = resolve(process.env.MASTERREC_RECORDINGS || join(root, 'recordings'));
const log = createBroadcastLog(resolve(process.env.MASTERREC_LOGS || join(root, 'logs')));
const bundled = join(root, '../potaje-clipper/.tools/ffmpeg/bin/ffmpeg.exe');
const ffmpeg = process.env.MASTERREC_FFMPEG || (existsSync(bundled) ? bundled : 'ffmpeg');
const available = spawnSync(ffmpeg, ['-version'], { windowsHide: true, timeout: 5000 }).status === 0;
const nvenc = available && spawnSync(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=size=1920x1080:rate=30',
  '-frames:v', '1', '-c:v', 'h264_nvenc', '-preset', 'p4', '-f', 'null', '-'],
  { windowsHide: true, timeout: 5000 }).status === 0;
const encoder = nvenc ? 'NVIDIA NVENC' : 'x264 (CPU)';
const sessions = new Map();
const hotkeys = createHotkeys();
const sizes = { horizontal: { 720: [1280, 720], 1080: [1920, 1080] }, vertical: { 720: [720, 1280], 1080: [1080, 1920] } };
const assets = { '/': ['index.html', 'text/html'], '/studio.mjs': ['studio.mjs', 'text/javascript'], '/style.css': ['style.css', 'text/css'],
  '/project-store.mjs': ['project-store.mjs', 'text/javascript'], '/soundboard.mjs': ['soundboard.mjs', 'text/javascript'],
  '/transforms.mjs': ['transforms.mjs', 'text/javascript'],
  '/stream-destinations.mjs': ['stream-destinations.mjs', 'text/javascript'],
  '/chat-widget.mjs': ['chat-widget.mjs', 'text/javascript'],
  '/camera-frames.mjs': ['camera-frames.mjs', 'text/javascript'],
  '/background-music.mjs': ['background-music.mjs', 'text/javascript'],
  '/avatar-link.mjs': ['avatar-link.mjs', 'text/javascript'],
  '/favicon.ico': ['../../../tools/windows/icons/Broadcast.ico', 'image/x-icon'] };
// Keep the UI and its API on the same version while an older server is still running.
const frontend = new Map(await Promise.all(Object.entries(assets).filter(([, [, mime]]) => mime.startsWith('text/'))
  .map(async ([route, [file]]) => [route, await readFile(join(root, 'web', file), 'utf8')])));

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

async function body(req, max) {
  const length = Number(req.headers['content-length']);
  if (!Number.isSafeInteger(length) || length < 1 || length > max) {
    req.resume();
    throw new RequestError(413, 'Tamaño de datos no admitido.');
  }
  const data = [];
  for await (const chunk of req) data.push(chunk);
  return Buffer.concat(data, length);
}

function rtmp(value) {
  if (!value) return null;
  try {
    if (typeof value !== 'string' || /[\s\[\]|\\'\x00-\x1f]/.test(value)) throw new Error();
    const url = new URL(value);
    if (!['rtmp:', 'rtmps:'].includes(url.protocol) || !url.hostname || url.hash || url.username || url.password || url.pathname.split('/').filter(Boolean).length < 2) throw new Error();
    return url.href;
  } catch {
    throw new RequestError(400, 'Usa una URL RTMP o RTMPS con la ruta de publicación y la clave de transmisión.');
  }
}

function joinDestination(server, key, platform) {
  let url;
  try {
    url = new URL(server);
    if (typeof server !== 'string' || /[\s\x00-\x1f]/.test(server) || !['rtmp:', 'rtmps:'].includes(url.protocol) ||
      !url.hostname || url.hash || url.search || url.username || url.password) throw new Error();
  } catch {
    throw new RequestError(400, 'Escribe la URL del servidor RTMP o RTMPS sin la clave.');
  }
  const streamKey = typeof key === 'string' ? key.trim().replace(/^\/+/, '') : '';
  if (!streamKey) throw new RequestError(400, 'Escribe la clave de transmisión.');
  if (platform === 'kick') {
    if (!url.pathname.replace(/\//g, '')) {
      url.pathname = '/app';
      log.record('kick_path', { platform, protocol: url.protocol });
    }
    if (url.protocol === 'rtmps:' && !url.port) url.port = '443';
  }
  const base = url.href.replace(/\/+$/, '');
  return { address: rtmp(`${base}/${streamKey}`), serverLength: base.length, protocol: url.protocol };
}

function summary(session) {
  return { id: session.id, state: session.state, file: session.file, message: session.message,
    fps: (session.cameraH264 || !session.camera) && session.state === 'active' &&
      Date.now() - (session.camera ? session.last : session.lastProgress) > 3500 ? 0 : session.fps,
    uploadKbps: session.uploadKbps, congested: session.congested,
    cameraFps: session.cameraFps,
    failedTargets: [...session.failedTargets] };
}

async function start(req) {
  let config;
  try {
    config = JSON.parse((await body(req, 32768)).toString());
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(400, 'Configuración inválida.');
  }
  const { format, quality, record, camera = false, cameraH264 = false, input = 'webm',
    target, targets = target ? [target] : [], platforms } = config ?? {};
  if (!['horizontal', 'vertical'].includes(format) || ![720, 1080].includes(quality) || typeof record !== 'boolean' ||
    typeof camera !== 'boolean' || typeof cameraH264 !== 'boolean' || (cameraH264 && !camera) ||
    !['webm', 'mp4'].includes(input) || (camera && input !== 'webm')) {
    throw new RequestError(400, 'Formato de salida inválido.');
  }
  if (!available) throw new RequestError(503, 'No encontré FFmpeg. Instálalo o configura MASTERREC_FFMPEG.');
  if (!Array.isArray(targets) || targets.length > 8 || targets.some(url => typeof url !== 'string' || !url || url.length > 3100) ||
    targets.reduce((length, url) => length + url.length, 0) > 12000) throw new RequestError(400, 'Elige hasta ocho destinos RTMP válidos por formato.');
  const destinations = targets.map(rtmp);
  const providers = destinations.map((_, index) => streamPlatform(Array.isArray(platforms) ? platforms[index] : undefined));
  if (new Set(destinations).size !== destinations.length) throw new RequestError(400, 'Hay dos destinos configurados con la misma URL y clave.');
  if (camera) {
    if (format !== 'vertical' || record || destinations.length) throw new RequestError(400, 'La cámara virtual usa una salida vertical dedicada.');
    if (!hasVirtualCamera()) throw new RequestError(503, 'No encontré OBS Virtual Camera registrada en Windows.');
  } else if (!record && !destinations.length) throw new RequestError(400, 'Elige grabar o activa un destino.');
  if ([...sessions.values()].some(session => session.format === format && session.camera === camera && session.active)) {
    throw new RequestError(409, 'Este formato ya tiene una salida abierta. Detén la anterior.');
  }
  if ([...sessions.values()].some(session => session.active && session.targets.some(url => destinations.includes(url)))) {
    throw new RequestError(409, 'La otra salida ya usa esa URL y clave. Guarda otra clave para transmitir ambos formatos a esa plataforma.');
  }
  const [width, height] = sizes[format][camera ? 720 : quality];
  const kick = providers.includes('kick');
  const bitrate = quality === 1080 ? (kick ? '6000k' : '5500k') : '3500k';
  const id = randomUUID();
  const file = record ? `${new Date().toISOString().replace(/[:.]/g, '-')}-${format}-${id.slice(0, 8)}.mkv` : null;
  const path = file ? join(recordings, file) : null;
  if (record) await mkdir(recordings, { recursive: true });
  // Recheck after mkdir so two simultaneous requests cannot claim the same format.
  if ([...sessions.values()].some(session => session.format === format && session.camera === camera && session.active)) {
    throw new RequestError(409, 'Este formato ya tiene una salida abierta. Detén la anterior.');
  }
  if ([...sessions.values()].some(session => session.active && session.targets.some(url => destinations.includes(url)))) {
    throw new RequestError(409, 'La otra salida ya usa esa URL y clave. Guarda otra clave para transmitir ambos formatos a esa plataforma.');
  }
  log.record(camera ? 'camera_requested' : 'output_requested', {
    format, count: destinations.length, encoder: camera ? undefined : encoder, quality: camera ? 720 : quality,
    transport: !camera ? input : undefined
  });
  const args = ['-hide_banner', '-loglevel', 'warning', '-nostats', '-progress', 'pipe:2', '-nostdin'];
  if (camera || input === 'mp4') args.push('-probesize', '32768', '-analyzeduration', '0');
  if (input === 'mp4' && destinations.length) args.push('-readrate', '1', '-readrate_initial_burst', '0.25', '-readrate_catchup', '1.1');
  if (cameraH264) args.push('-r', '30', '-threads', '2', '-flags', 'low_delay');
  const color = camera ? ':in_range=auto:out_range=tv:in_color_matrix=auto:out_color_matrix=bt709' : '';
  args.push('-protocol_whitelist', 'pipe', '-f', cameraH264 ? 'h264' : input === 'mp4' ? 'mov' : 'webm', '-i', 'pipe:0', '-map', '0:v:0',
    '-vf', `scale=${width}:${height}:flags=fast_bilinear${color},setsar=1`, '-r', '30');
  if (camera) {
    args.push('-an', '-c:v', 'rawvideo', '-threads:v', '1', '-pix_fmt', 'nv12', '-f', 'rawvideo', 'pipe:1');
  } else {
    args.push('-map', '0:a:0?', '-pix_fmt', 'yuv420p', '-g', '60');
    configureH264(args, { bitrate, kick, destinations, record, path });
  }
  const child = spawn(ffmpeg, args, { stdio: ['pipe', camera ? 'pipe' : 'ignore', 'pipe'], windowsHide: true });
  const session = { id, format, camera, cameraH264, child, file, active: true, state: 'starting', last: Date.now(), sequence: 0,
    targets: destinations, failedTargets: new Set(), frames: 0, duplicate: 0, dropped: 0,
    uploadKbps: destinations.length * (parseInt(bitrate, 10) + 128) };
  const bridge = camera ? openVirtualCamera(width, height, {
    live() {
      if (session.state !== 'starting') return;
      session.state = 'active';
      log.record(cameraH264 ? 'camera_h264' : 'camera_active', { format });
    },
    report(sample) {
      const base = session.cameraStats ?? { frames: 0, duplicate: 0, milliseconds: 0 };
      const written = sample.frames - base.frames;
      const elapsed = sample.milliseconds - base.milliseconds;
      if (elapsed >= 1000) session.cameraFps = Math.min(30, Math.round(1000 * (written - (sample.duplicate - base.duplicate)) / elapsed));
      session.cameraStats = sample;
    }
  }) : null;
  let decoderClosed = false;
  if (bridge) {
    child.stdout.pipe(bridge.child.stdin);
    void bridge.closed.then(code => {
      if (!decoderClosed && (code !== 0 || !session.closing)) child.kill();
    });
  }
  const reported = new Set();
  sessions.set(id, session);
  child.stdin.on('error', () => {});
  child.stderr.setEncoding('utf8');
  let progress = '';
  child.stderr.on('data', data => {
    const lines = (progress + data).split(/[\r\n]+/);
    progress = lines.pop().slice(-1600);
    for (const line of lines) {
      const stat = /^(frame|dup_frames|drop_frames)=\s*(\d+)$/.exec(line);
      if (stat) session[{ frame: 'frames', dup_frames: 'duplicate', drop_frames: 'dropped' }[stat[1]]] = Number(stat[2]);
      if (!camera && line.startsWith('progress=')) {
        session.lastProgress = Date.now();
        const now = performance.now();
        const unique = session.frames - session.duplicate;
        if (session.fpsTime === undefined || now - session.fpsTime >= 2500) {
          const frameCount = session.frames - (session.fpsTotal ?? session.frames);
          if (frameCount > 0) session.fps = Math.round(30 * (unique - session.fpsFrames) / frameCount);
          session.fpsTime = now;
          session.fpsFrames = unique;
          session.fpsTotal = session.frames;
        }
      }
      if (!session.congested && /fifo queue (?:full|overflow)/i.test(line)) {
        session.congested = true;
        log.record('target_congested', { format });
      }
      if (!camera && session.state === 'starting' && /^frame=\s*[1-9]\d*/.test(line)) {
        session.state = 'active';
        log.record('output_active', { format });
      }
      const reason = classifyOutputError(line);
      if (reason && !reported.has(reason)) {
        reported.add(reason);
        log.record(reason, { format, platform: providers.length === 1 ? providers[0] : undefined });
      }
      const failed = /Slave muxer #(\d+) failed/i.exec(line);
      if (!failed) continue;
      const index = Number(failed[1]) - Number(record);
      if (index >= 0 && index < destinations.length && !session.failedTargets.has(index)) {
        session.failedTargets.add(index);
        log.record('target_failed', { format, platform: providers[index], target: index + 1 });
      }
    }
  });
  child.once('exit', () => { decoderClosed = true; });
  session.closed = new Promise(done => {
    child.once('close', async code => {
      decoderClosed = true;
      const cameraExit = bridge ? await bridge.finish() : 0;
      session.active = false;
      session.targets = [];
      session.last = Date.now();
      session.state = code === 0 && cameraExit === 0 && session.closing ? 'finished' : 'failed';
      if (session.state === 'failed') session.message = camera ? 'Se interrumpió OBS Virtual Camera.' :
        'La salida se interrumpió. Revisa el destino RTMP, la conexión o el espacio en disco.';
      log.record(session.state === 'finished' ? 'output_finished' : 'output_failed', {
        format, frames: session.frames, duplicate: session.duplicate, dropped: session.dropped
      });
      if (session.cameraStats) log.record('camera_delivery', { format, ...session.cameraStats });
      done();
    });
  });
  const spawned = new Promise((ok, fail) => {
    child.once('error', () => fail(new RequestError(503, 'No pude iniciar FFmpeg.')));
    child.once('spawn', ok);
  });
  try {
    await Promise.all([spawned, bridge?.ready]);
  } catch (error) {
    child.kill();
    await session.closed;
    throw error;
  }
  return summary(session);
}

function configureH264(args, { bitrate, kick, destinations, record, path }) {
  if (nvenc) {
    args.push('-c:v', 'h264_nvenc', '-preset', 'p4');
    if (destinations.length) {
      args.push('-tune', 'll', '-zerolatency', '1', '-bf', '0', '-rc', 'cbr', '-b:v', bitrate, '-maxrate', bitrate,
        '-bufsize', bitrate, '-strict_gop', '1');
      if (kick) args.push('-cbr_padding', '1');
    } else args.push('-rc', 'constqp', '-qp', '20');
  } else {
    args.push('-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-keyint_min', '60', '-sc_threshold', '0');
    if (destinations.length) args.push('-b:v', bitrate, '-maxrate', bitrate, '-bufsize', bitrate);
    else args.push('-crf', '20');
    if (kick) args.push('-minrate', bitrate, '-x264-params', 'nal-hrd=cbr');
  }
  args.push('-c:a', 'aac', '-b:a', '128k', '-ar', '48000');
  if (destinations.length > 1 || (record && destinations.length)) {
    const outputs = destinations.map(url => `[f=flv:onfail=ignore:rw_timeout=8000000]${url}`);
    if (record) {
      const escapedPath = path.replaceAll('\\', '/').replaceAll("'", "'\\''");
      outputs.unshift(`[f=matroska:use_fifo=0]'${escapedPath}'`);
    }
    args.push('-flags', '+global_header', '-use_fifo', '1',
      '-fifo_options', 'queue_size=240:drop_pkts_on_overflow=1:restart_with_keyframe=1', '-f', 'tee', outputs.join('|'));
  } else if (record) {
    args.push('-f', 'matroska', path);
  } else {
    args.push('-f', 'flv', destinations[0]);
  }
}

async function stop(session) {
  if (session.active && !session.closing) {
    session.closing = true;
    session.state = 'stopping';
    session.child.stdin.end();
    const deadline = setTimeout(() => session.child.kill(), 12000);
    session.closed.then(() => clearTimeout(deadline));
  }
  await session.closed;
  return summary(session);
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' wss://io.socialstream.ninja; img-src 'self' blob:; media-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; style-src 'self' 'unsafe-inline'");
  try {
    if (req.headers.host !== host) throw new RequestError(403, 'Usa la dirección local de Broadcast.');
    const [route, query = ''] = req.url.split('?');
    if (req.method === 'GET' && Object.hasOwn(assets, route)) {
      const [file, mime] = assets[route];
      const text = mime.startsWith('text/');
      const value = text ? frontend.get(route) : await readFile(join(root, 'web', file));
      res.writeHead(200, { 'Content-Type': text ? `${mime}; charset=utf-8` : mime });
      res.end(route === '/' ? value.replace('__MASTERREC_TOKEN__', token) : value);
      return;
    }
    if (req.headers['x-masterrec-token'] !== token || (req.method === 'POST' && req.headers.origin !== origin)) throw new RequestError(403, 'Sesión local inválida.');
    if (req.method === 'GET' && route === '/api/info') return json(res, 200, { available, encoder, recordings, canLaunchApps: process.platform === 'win32' });
    if (req.method === 'GET' && route === '/api/logs') return json(res, 200, await log.read());
    if (desktop && req.method === 'POST' && route === '/api/desktop') {
      const { id, open } = JSON.parse((await body(req, 256)).toString());
      if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id) || typeof open !== 'boolean') throw new RequestError(400, 'Ventana inválida.');
      if (open) {
        windows.set(id, Date.now());
        closeAfter = undefined;
      } else if (windows.delete(id) && !windows.size) closeAfter = Date.now() + 3000;
      res.writeHead(204).end();
      return;
    }
    if (req.method === 'POST' && route === '/api/avatar-link/offer') {
      return json(res, 201, await offerAvatar((await body(req, 20000)).toString()));
    }
    const avatarAnswer = /^\/api\/avatar-link\/(\d{1,5})\/([a-f0-9-]{36})$/.exec(route);
    if (req.method === 'GET' && avatarAnswer) return json(res, 200, await getAvatarAnswer(Number(avatarAnswer[1]), avatarAnswer[2]));
    const chat = /^\/api\/chat\/(protect|unprotect)$/.exec(route);
    if (req.method === 'POST' && chat) {
      const { value } = JSON.parse((await body(req, 8192)).toString());
      const valid = input => typeof input === 'string' && /^[A-Za-z0-9_-]{4,100}$/.test(input);
      if (chat[1] === 'protect' && !valid(value)) throw new RequestError(400, 'ID de sesión de chat inválido.');
      const result = await transformDestination(chat[1], value);
      if (chat[1] === 'unprotect' && !valid(result)) throw new RequestError(400, 'Sesión de chat inválida.');
      return json(res, 200, { value: result });
    }
    if (req.method === 'POST' && route === '/api/destination/resolve') {
      const { secrets } = JSON.parse((await body(req, 50000)).toString());
      try {
        const urls = (await transformDestinations('unprotect', secrets)).map(value => {
          try { return rtmp(value); } catch { return null; }
        });
        return json(res, 200, { urls });
      } catch (error) {
        log.record('destination_storage');
        throw error;
      }
    }
    const destination = /^\/api\/destination\/(protect|unprotect)$/.exec(route);
    if (req.method === 'POST' && destination) {
      const { value, server, key, platform: label } = JSON.parse((await body(req, 8192)).toString());
      const platform = streamPlatform(label);
      let details;
      try {
        if (destination[1] === 'protect') details = server !== undefined ? joinDestination(server, key, platform) : { address: rtmp(value) };
      } catch (error) {
        log.record('destination_invalid', { platform });
        throw error;
      }
      try {
        const result = await transformDestination(destination[1], details ? details.address : value);
        if (details) log.record('destination_saved', { platform, protocol: details.protocol });
        return json(res, 200, { value: result, serverLength: details?.serverLength });
      } catch (error) {
        log.record('destination_storage', { platform });
        throw error;
      }
    }
    if (req.method === 'POST' && route === '/api/hotkeys') {
      const config = JSON.parse((await body(req, 16384)).toString());
      return json(res, 200, await hotkeys.configure(config));
    }
    if (req.method === 'GET' && route === '/api/hotkeys') {
      const params = new URLSearchParams(query);
      return json(res, 200, hotkeys.poll(params.get('client'), Number(params.get('after')) || 0));
    }
    const app = /^\/api\/apps\/([a-z-]+)\/open$/.exec(route);
    if (req.method === 'POST' && app) return json(res, 200, await launchApp(app[1]));
    if (req.method === 'POST' && route === '/api/output') {
      try { return json(res, 201, await start(req)); }
      catch (error) { log.record('output_invalid'); throw error; }
    }
    const match = /^\/api\/output\/([a-f0-9-]{36})(?:\/(chunk|stop))?$/.exec(route);
    const session = match && sessions.get(match[1]);
    if (!session) throw new RequestError(404, 'Salida inexistente.');
    if (req.method === 'GET' && !match[2]) return json(res, 200, summary(session));
    if (req.method === 'POST' && match[2] === 'stop') return json(res, 200, await stop(session));
    if (req.method === 'POST' && match[2] === 'chunk') {
      if (!session.active || session.closing || session.writing || query !== `seq=${session.sequence}`) {
        req.resume();
        throw new RequestError(409, 'La salida dejó de recibir video.');
      }
      session.writing = true;
      try {
        const chunk = await body(req, 8 * 1024 * 1024);
        await new Promise((ok, fail) => session.child.stdin.write(chunk, error => error ? fail(error) : ok()));
        session.sequence += 1;
        session.last = Date.now();
        if (session.cameraH264) {
          const now = performance.now();
          session.rateStart ??= now;
          session.rateFrames ??= session.sequence;
          if (now - session.rateStart >= 2000) {
            session.fps = Math.round((session.sequence - session.rateFrames) * 1000 / (now - session.rateStart));
            session.rateStart = now;
            session.rateFrames = session.sequence;
          }
        }
      } finally {
        session.writing = false;
      }
      res.writeHead(204).end();
      return;
    }
    throw new RequestError(404, 'Ruta inexistente.');
  } catch (error) {
    json(res, error.status || 500, { message: error.status ? error.message : 'Error en la salida local.' });
  }
});

setInterval(() => {
  for (const [id, session] of sessions) {
    if (Date.now() - session.last < 45000) continue;
    if (session.active) void stop(session);
    else sessions.delete(id);
  }
}, 5000).unref();

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close();
  await Promise.all([hotkeys.stop(), ...[...sessions.values()].map(stop)]);
  await log.flush();
  process.exit(0);
}

if (desktop) setInterval(() => {
  const now = Date.now();
  for (const [id, seen] of windows) {
    if (now - seen > 15000) {
      windows.delete(id);
      if (!windows.size) closeAfter = now + 3000;
    }
  }
  if (closeAfter && now >= closeAfter) void shutdown();
}, 800).unref();

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
server.on('error', error => {
  if (error.code === 'EADDRINUSE') console.error(`Ya hay un servidor en ${origin}. Si es MasterRec Broadcast, abre esa dirección.`);
  else console.error(error.message);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  log.record('startup', { encoder: available ? encoder : undefined });
  console.log(`MasterRec Broadcast: ${origin}`);
  if (desktop) {
    const installRoots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
    const browser = installRoots.flatMap(folder => ['Microsoft/Edge/Application/msedge.exe', 'Google/Chrome/Application/chrome.exe']
      .map(application => join(folder, application))).find(existsSync);
    const profile = join(process.env.LOCALAPPDATA || root, 'MasterRecBroadcast', 'Browser');
    const windowUrl = `${origin}/?desktop=1`;
    const args = browser ? [`--app=${windowUrl}`, `--user-data-dir=${profile}`, '--no-first-run',
      '--disable-background-mode', '--autoplay-policy=no-user-gesture-required',
      '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
      '--disable-features=CalculateNativeWinOcclusion'] :
      ['url.dll,FileProtocolHandler', windowUrl];
    const opener = spawn(browser || 'rundll32.exe', args, { detached: true, stdio: 'ignore', windowsHide: true });
    opener.on('error', () => {});
    opener.unref();
    if (browser) {
      const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      const watcher = resolve(root, '../../tools/windows/Watch-MasterRecWindows.ps1');
      const identity = spawn(powershell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', watcher],
        { detached: true, stdio: 'ignore', windowsHide: true });
      identity.on('error', error => console.error('Windows icons:', error.message));
      identity.unref();
    }
  }
});
