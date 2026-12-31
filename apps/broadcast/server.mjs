import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { recordingPath, pickRecordingFolder } from './recording-path.mjs';
import { convertVideo } from './video-convert.mjs';
import { programFps, keyframeFrames } from './web/video-profile.mjs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bitrates, uploadKbps, videoRateKbps } from './web/stream-rate.mjs';
import { deliveryInput } from './delivery-input.mjs';
import { streamClock } from './stream-clock.mjs';
import { launchApp } from './launch-app.mjs';
import { createHotkeys } from './hotkeys.mjs';
import { createTabFocus } from './tab-focus.mjs';
import { channelName, streamTikTok } from './tiktok-direct.mjs';
import { transformDestination, transformDestinations } from './destinations.mjs';
import { offerAvatar, getAvatarAnswer } from './avatar-link.mjs';
import { classifyOutputError, createBroadcastLog, streamPlatform } from './broadcast-log.mjs';
import { detectVirtualCamera, hasVirtualCamera, openVirtualCamera } from './virtual-camera.mjs';
import { closeTts, prepareTts, synthesize, ttsInfo } from './tts.mjs';
import { fetchFollowerPhoto } from './follower-photo.mjs';
import { analyzeFile, gpuSample, stopGpu, measureWindow } from './stream-diagnostics.mjs';
import { openGpuProjector } from './gpu-projector.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.MASTERREC_BROADCAST_PORT || 4790);
const host = `127.0.0.1:${port}`;
const origin = `http://${host}`;
const desktop = process.argv.includes('--open') && process.platform === 'win32';
const verticalScene = desktop && process.argv.find(arg=>arg.startsWith('--vertical-scene='))?.slice(17).trim();
const launchId = verticalScene ? randomUUID() : null;
let pendingLaunch = !!launchId;
const windows = new Map();
let closeAfter;
const token = randomUUID();
const recordings = resolve(process.env.MASTERREC_RECORDINGS || join(root, 'recordings'));
const log = createBroadcastLog(resolve(process.env.MASTERREC_LOGS || join(root, 'logs')));
const bundled = join(root, '../potaje-clipper/.tools/ffmpeg/bin/ffmpeg.exe');
const ffmpeg = process.env.MASTERREC_FFMPEG || (existsSync(bundled) ? bundled : 'ffmpeg');
const available = spawnSync(ffmpeg, ['-version'], { windowsHide: true, timeout: 5000 }).status === 0;
const probeOptions = { windowsHide: true, timeout: 5000 };
const timingTrace = process.env.MASTERREC_TEST_TIMING === '1';
const h264Probe = available && spawnSync(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=size=1920x1080:rate=30',
  '-frames:v', '1', '-c:v', 'h264_nvenc', '-preset', 'p4', '-f', 'h264', 'pipe:1'], probeOptions);
const nvenc = h264Probe?.status === 0;
const cudaDecode = ['-hwaccel', 'cuda', '-hwaccel_output_format', 'cuda'];
const earlyCuda = ['-init_hw_device', 'cuda=streamGPU:0', ...cudaDecode, '-hwaccel_device', 'streamGPU'];
// Keep the pacing filter on the GPU path without downloading surfaces. If
// this FFmpeg lacks the filter, probe standard NVDEC independently.
const videoPacing = ['-vf', 'realtime=limit=12', '-af', 'arealtime=limit=12'];
const canDecode = (options, filters = []) => nvenc && spawnSync(ffmpeg, ['-v', 'error', ...options, '-f', 'h264', '-i', 'pipe:0',
  ...filters, '-frames:v', '1', '-c:v', 'h264_nvenc', '-f', 'null', '-'], { ...probeOptions, input: h264Probe.stdout }).status === 0;
const earlyDecode = canDecode(earlyCuda, videoPacing);
const nvdec = earlyDecode || canDecode(cudaDecode);
const cudaScale = nvdec && spawnSync(ffmpeg, ['-v', 'error', ...cudaDecode, '-f', 'h264', '-i', 'pipe:0',
  '-vf', 'scale_cuda=1280:720:interp_algo=bicubic', '-frames:v', '1', '-c:v', 'h264_nvenc', '-f', 'null', '-'],
  { ...probeOptions, input: h264Probe.stdout }).status === 0;
const encoder = nvenc ? 'NVIDIA NVENC' : 'x264 (CPU)';
const sessions = new Map();
const hotkeys = createHotkeys();
// The desktop app runs in its own profile. Hand the paired site to Windows.
function openReader(url) {
  return new Promise((resolve,reject)=>{
    const opener = spawn(join(process.env.SystemRoot || 'C:\\Windows','System32','rundll32.exe'),
      ['url.dll,FileProtocolHandler',url], {stdio:'ignore',windowsHide:true});
    opener.once('error',reject);
    opener.once('exit',code=>code===0 ? resolve() : reject(new Error('No se pudo abrir el navegador.')));
  });
}
const tabFocus = createTabFocus(desktop ? openReader : undefined);
let directChat;
let synthesizing = false;
const sizes = { horizontal: { 720: [1280, 720], 1080: [1920, 1080] }, vertical: { 720: [720, 1280], 1080: [1080, 1920] } };
const assets = { '/': ['index.html', 'text/html'], '/studio.mjs': ['studio.mjs', 'text/javascript'], '/style.css': ['style.css', 'text/css'],
  '/recording-name.mjs': ['recording-name.mjs', 'text/javascript'],
  '/local-video.mjs': ['local-video.mjs', 'text/javascript'],
  '/video-profile.mjs': ['video-profile.mjs', 'text/javascript'],
  '/diagnostics.mjs': ['diagnostics.mjs', 'text/javascript'],
  '/cadence.mjs': ['cadence.mjs', 'text/javascript'],
  '/device-frames.mjs': ['device-frames.mjs', 'text/javascript'],
  '/local-recorder.mjs': ['local-recorder.mjs', 'text/javascript'],
  '/clip-watch.mjs': ['clip-watch.mjs', 'text/javascript'],
  '/voice.mjs': ['voice.mjs', 'text/javascript'],
  '/voice-processor.mjs': ['voice-processor.mjs', 'text/javascript'],
  '/project-store.mjs': ['project-store.mjs', 'text/javascript'], '/soundboard.mjs': ['soundboard.mjs', 'text/javascript'],
  '/capture-restart.mjs': ['capture-restart.mjs', 'text/javascript'],
  '/motion.mjs': ['motion.mjs', 'text/javascript'],
  '/song-bars.mjs': ['song-bars.mjs', 'text/javascript'],
  '/song-requests.mjs': ['song-requests.mjs', 'text/javascript'],
  '/live-goals.mjs': ['live-goals.mjs', 'text/javascript'],
  '/stream-rate.mjs': ['stream-rate.mjs', 'text/javascript'],
  '/alert-placement.mjs': ['alert-placement.mjs', 'text/javascript'],
  '/ticker.mjs': ['ticker.mjs', 'text/javascript'],
  '/social-handle.mjs': ['social-handle.mjs', 'text/javascript'],
  '/titles.mjs': ['titles.mjs', 'text/javascript'],
  '/sequences.mjs': ['sequences.mjs', 'text/javascript'],
  '/desk.mjs': ['desk.mjs', 'text/javascript'],
  '/episodes.mjs': ['episodes.mjs', 'text/javascript'],
  '/episode-content.mjs': ['episode-content.mjs', 'text/javascript'],
  '/episode-editor.mjs': ['episode-editor.mjs', 'text/javascript'],
  '/scene-manager.mjs': ['scene-manager.mjs', 'text/javascript'],
  '/dialogs.mjs': ['dialogs.mjs', 'text/javascript'],
  '/intro-playback.mjs': ['intro-playback.mjs', 'text/javascript'],
  '/potaje-news.mjs': ['potaje-news.mjs', 'text/javascript'],
  '/live-monitor.mjs': ['live-monitor.mjs', 'text/javascript'],
  '/tikfinity-chat.mjs': ['tikfinity-chat.mjs', 'text/javascript'],
  '/tiktok-chat.mjs': ['tiktok-chat.mjs', 'text/javascript'],
  '/tiktok-comment.mjs': ['tiktok-comment.mjs', 'text/javascript'],
  '/surprise.mjs': ['surprise.mjs', 'text/javascript'],
  '/multimedia.mjs': ['multimedia.mjs', 'text/javascript'],
  '/tab-focus-client.mjs': ['tab-focus-client.mjs', 'text/javascript'],
  '/segment-preview.mjs': ['segment-preview.mjs', 'text/javascript'],
  '/direction.mjs': ['direction.mjs', 'text/javascript'],
  '/cue-editor.mjs': ['cue-editor.mjs', 'text/javascript'],
  '/transforms.mjs': ['transforms.mjs', 'text/javascript'],
  '/media-effects.mjs': ['media-effects.mjs', 'text/javascript'],
  '/stream-destinations.mjs': ['stream-destinations.mjs', 'text/javascript'],
  '/chat-widget.mjs': ['chat-widget.mjs', 'text/javascript'],
  '/spoken-chat.mjs': ['spoken-chat.mjs', 'text/javascript'],
  '/chat-policy.mjs': ['chat-policy.mjs', 'text/javascript'],
  '/automatic-chat-speech.mjs': ['automatic-chat-speech.mjs', 'text/javascript'],
  '/neon-sign.mjs': ['../../neon-sign.mjs', 'text/javascript'],
  '/coin-jar.mjs': ['coin-jar.mjs', 'text/javascript'],
  '/alert-dancers.mjs': ['alert-dancers.mjs', 'text/javascript'],
  '/follower-alerts.mjs': ['follower-alerts.mjs', 'text/javascript'],
  '/wheel-midi.mjs': ['wheel-midi.mjs', 'text/javascript'],
  '/wheel-sound.mjs': ['wheel-sound.mjs', 'text/javascript'],
  '/audio-peaks.mjs': ['audio-peaks.mjs', 'text/javascript'],
  '/audio-wave.mjs': ['audio-wave.mjs', 'text/javascript'],
  '/audio-trim.mjs': ['audio-trim.mjs', 'text/javascript'],
  '/wheel-csv.mjs': ['wheel-csv.mjs', 'text/javascript'],
  '/alert-description.mjs': ['alert-description.mjs', 'text/javascript'],
  '/challenges.mjs': ['challenges.mjs', 'text/javascript'],
  '/stream-tools.mjs': ['stream-tools.mjs', 'text/javascript'],
  '/stream-tools-state.mjs': ['stream-tools-state.mjs', 'text/javascript'],
  '/text-to-speech.mjs': ['text-to-speech.mjs', 'text/javascript'],
  '/camera-frames.mjs': ['camera-frames.mjs', 'text/javascript'],
  '/gpu-window.mjs': ['gpu-window.mjs', 'text/javascript'],
  '/background-music.mjs': ['background-music.mjs', 'text/javascript'],
  '/avatar-link.mjs': ['avatar-link.mjs', 'text/javascript'],
  '/avatar-plaza.mjs': ['avatar-plaza.mjs', 'text/javascript'],
  '/plaza-editor.mjs': ['plaza-editor.mjs', 'text/javascript'],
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
  return data.length === 1 ? data[0] : Buffer.concat(data, length);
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

function videoRate(stats) {
  if (!stats) return;
  return stats.lastVideo && Date.now() - stats.lastVideo > 3500 ? 0 : stats.fps;
}

function summary(session) {
  return { id: session.id, state: session.state, file: session.file, message: session.message,
    fps: session.camera ? (session.cameraH264 && Date.now() - session.last > 3500 ? 0 : session.fps) : videoRate(session),
    streamFps: session.delivery ? videoRate(session.deliveryStats) : undefined,
    buffering: session.buffering, deliveryBlocked: session.deliveryBlocked,
    uploadKbps: session.uploadKbps, streamQuality: session.streamQuality, congested: session.congested, reconnecting: session.reconnecting,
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
  const { format, quality, streamQuality = quality, streamBitrate, record, camera = false, cameraH264 = false, input = 'webm',
    target, targets = target ? [target] : [], platforms } = config ?? {};
  if (!['horizontal', 'vertical'].includes(format) || ![720, 1080].includes(quality) ||
    ![720, 1080].includes(streamQuality) || streamQuality > quality || typeof record !== 'boolean' ||
    (streamBitrate !== undefined && !bitrates.includes(streamBitrate)) ||
    typeof camera !== 'boolean' || typeof cameraH264 !== 'boolean' || (cameraH264 && !camera) ||
    !['webm', 'mp4', 'avc-pcm'].includes(input) || (cameraH264 && input !== 'webm') ||
    (input==='avc-pcm' && (!record || camera || targets?.length))) {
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
  // Allow a standalone recording alongside a stream, with one owner of each resource.
  const conflicts = session => session.active && session.format === format && (
    camera ? session.camera : (record && session.file) || (destinations.length && session.targets.length)
  );
  if ([...sessions.values()].some(conflicts)) {
    throw new RequestError(409, 'Este formato ya tiene una salida abierta. Detén la anterior.');
  }
  if ([...sessions.values()].some(session => session.active && session.targets.some(url => destinations.includes(url)))) {
    throw new RequestError(409, 'La otra salida ya usa esa URL y clave. Guarda otra clave para transmitir ambos formatos a esa plataforma.');
  }
  const [width, height] = sizes[format][camera ? 720 : quality];
  const copyRecording = record && (input === 'mp4' || input==='avc-pcm');
  const separateRecording = copyRecording || (record && destinations.length > 0);
  const kick = providers.includes('kick');
  const videoKbps = videoRateKbps(streamQuality, kick, streamBitrate);
  const bitrate = `${videoKbps}k`;
  const gpuDecode = destinations.length > 0 && nvdec && input === 'mp4' && (streamQuality === quality || cudaScale);
  const id = randomUUID();
  const { file, path } = record ? await recordingPath(recordings, config.episode, format, id).catch(() => {
    throw new RequestError(400, 'Comprueba que la carpeta de grabación exista y permita escribir.');
  }) : { file: null, path: null };
  // Recheck after resolving the destination so concurrent starts cannot claim the same format.
  if ([...sessions.values()].some(conflicts)) {
    throw new RequestError(409, 'Este formato ya tiene una salida abierta. Detén la anterior.');
  }
  if ([...sessions.values()].some(session => session.active && session.targets.some(url => destinations.includes(url)))) {
    throw new RequestError(409, 'La otra salida ya usa esa URL y clave. Guarda otra clave para transmitir ambos formatos a esa plataforma.');
  }
  log.record(camera ? 'camera_requested' : 'output_requested', {
    format, count: destinations.length, encoder: camera || (copyRecording && !destinations.length) ? undefined : encoder, quality: camera ? 720 : quality,
    transport: !camera ? input : undefined, decoder: gpuDecode ? 'NVIDIA NVDEC' : undefined,
    bitrate: destinations.length ? videoKbps : undefined,
    streamQuality: destinations.length && record ? streamQuality : undefined
  });
  const args = ['-hide_banner', '-loglevel', 'warning', '-nostats', '-progress', 'pipe:2', '-nostdin'];
  if (record) args.push('-n');
  const paceVideo = earlyDecode && gpuDecode && streamQuality === 1080;
  const prepareGpu = paceVideo && !record;
  const needsProbe = camera || input === 'mp4' || input==='avc-pcm';
  const probe = ['-probesize', '32768', '-analyzeduration', '0'];
  // Let the paced reader see beyond the first one-second MP4 fragment.
  // This is an analysis budget, not a fixed delay for the recording writer.
  const videoProbe = ['-probesize', '8000000', '-analyzeduration', '1250000'];
  if (needsProbe) args.push(...(prepareGpu ? videoProbe : probe));
  if (cameraH264) args.push('-r', '30');
  if (camera) args.push('-threads', '2', '-filter_threads', '1', '-flags', 'low_delay');
  const color = camera ? ':in_range=auto:out_range=tv:in_color_matrix=auto:out_color_matrix=bt709' : '';
  const inputArgument = args.length;
  args.push('-protocol_whitelist', 'pipe', '-f', cameraH264 ? 'h264' : input === 'mp4' ? 'mov' : 'webm', '-i', 'pipe:0');
  const streamArgs = separateRecording && destinations.length ? [...args] : args;
  // Pace MediaRecorder bursts only on the RTMP reader, never on the MKV writer.
  if (destinations.length && input === 'mp4') {
    if (paceVideo && separateRecording) streamArgs.splice(inputArgument - probe.length, probe.length, ...videoProbe);
    // A backlog may predate FFmpeg's first packet, before its catch-up clock
    // starts. Give the independent delivery pipe headroom to drain it live.
    if (!paceVideo) streamArgs.splice(inputArgument, 0, '-readrate', separateRecording ? '1.1' : '1',
      '-readrate_initial_burst', '0.25', '-readrate_catchup', separateRecording ? '1.25' : '1.1');
    if (gpuDecode) streamArgs.splice(inputArgument, 0, ...(prepareGpu ? earlyCuda : cudaDecode), '-threads', '2');
  }
  if (copyRecording) {
    args.push('-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'copy',
      ...(input==='avc-pcm' ? ['-c:a','aac','-b:a','192k'] : ['-c:a','copy']),
      '-cluster_time_limit', '1000', '-flush_packets', '1', '-f', 'matroska', path);
  } else if (separateRecording) {
    args.push('-map', '0:v:0', '-map', '0:a:0?', '-vf', `scale=${width}:${height}:flags=fast_bilinear,setsar=1`,
      '-r', String(programFps), '-pix_fmt', 'yuv420p', '-g', String(keyframeFrames));
    configureH264(args, { destinations: [], record: true, path });
  }
  if (!separateRecording || destinations.length) {
    const [outWidth, outHeight] = destinations.length ? sizes[format][streamQuality] : [width, height];
    streamArgs.push('-map', '0:v:0');
    if (gpuDecode) {
      if (prepareGpu) streamArgs.push(...videoPacing);
      else if (streamQuality !== quality) streamArgs.push('-vf', `scale_cuda=${outWidth}:${outHeight}:interp_algo=bicubic`);
      streamArgs.push('-aspect', format === 'horizontal' ? '16:9' : '9:16');
    } else {
      const filter = streamQuality < quality ? 'bicubic' : 'fast_bilinear';
      streamArgs.push('-vf', `scale=${outWidth}:${outHeight}:flags=${filter}${color},setsar=1`);
    }
    if (camera) {
      args.push('-an', '-fps_mode', 'passthrough', '-c:v', 'rawvideo', '-threads:v', '1', '-pix_fmt', 'nv12', '-f', 'rawvideo', 'pipe:1');
    } else {
      streamArgs.push('-r', String(programFps), '-map', '0:a:0?', '-g', String(keyframeFrames));
      if (destinations.length) streamArgs.push('-fps_mode:v', 'cfr');
      if (!gpuDecode) streamArgs.push('-pix_fmt', 'yuv420p');
      if (timingTrace && destinations.length) streamArgs.push('-stats_mux_pre:v', 'pipe:1',
        '-stats_mux_pre_fmt:v', '{n},{t},{ti},{ni}', '-stats_mux_pre:a', 'pipe:1',
        '-stats_mux_pre_fmt:a', 'a,{n},{t}');
      configureH264(streamArgs, { bitrate, kick, destinations, path });
    }
  }
  const child = spawn(ffmpeg, args, { stdio: ['pipe', camera || (timingTrace && !record) ? 'pipe' : 'ignore', 'pipe'], windowsHide: true });
  const initiated = Date.now();
  const session = { id, format, camera, cameraH264, child, file, active: true, state: 'starting', last: initiated, initiated, sequence: 0,
    targets: destinations, failedTargets: new Set(), frames: 0, duplicate: 0, dropped: 0,
    delivery: null,
    streamQuality: destinations.length ? streamQuality : undefined,
    uploadKbps: uploadKbps(videoKbps, destinations.length) };
  const bridge = camera ? openVirtualCamera(width, height, {
    buffered: input === 'mp4',
    live() {
      if (session.state !== 'starting') return;
      session.state = 'active';
      log.record(cameraH264 || input === 'mp4' ? 'camera_h264' : 'camera_active', { format });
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
  function failedTarget(index) {
    if (index < 0 || index >= destinations.length || session.failedTargets.has(index)) return;
    session.failedTargets.add(index);
    log.record('target_failed', { format, platform: providers[index], target: index + 1 });
  }
  function observeOutput(process, primary) {
    const live = !camera && (!primary || !record);
    const clock = live && streamClock();
    const trace = timingTrace && live;
    if (trace) {
      let remainder = '';
      process.stdout.on('data', chunk => {
        const lines = (remainder + chunk).split(/\r?\n/);
        remainder = lines.pop();
        for (const line of lines) {
          if (line.startsWith('a,')) console.log('audio', format, Date.now(), line.slice(2));
          else console.log('video', format, Date.now(), line);
        }
      });
    }
    const stats = primary ? session : (session.deliveryStats = { frames: 0, duplicate: 0, dropped: 0 });
    let sample, startupReported = false;
    let mediaUs = 0, previousUs = 0, previousFrames = 0;
    process.stdin.on('error', () => {});
    process.stderr.setEncoding('utf8');
    let progress = '';
    process.stderr.on('data', data => {
      const lines = (progress + data).split(/[\r\n]+/);
      progress = lines.pop().slice(-1600);
      for (const line of lines) {
        if (/^out_time_us=\d+$/.test(line)) mediaUs = Number(line.slice(12));
        const stat = /^(frame|dup_frames|drop_frames)=\s*(\d+)$/.exec(line);
        if (stat) {
          const value = Number(stat[2]);
          if (stat[1] === 'frame' && value > stats.frames) stats.lastVideo = Date.now();
          stats[{ frame: 'frames', dup_frames: 'duplicate', drop_frames: 'dropped' }[stat[1]]] = value;
        }
        if (!camera && line.startsWith('progress=') && stats.lastVideo) {
          if (live) {
            const time = performance.now();
            const { rate, intervalRate } = clock(time, stats.frames, stats.duplicate);
            if (rate !== undefined) stats.fps = Math.round(rate);
            if (intervalRate !== undefined) log.record('stream_rate', { format, fps: intervalRate });
            if (trace) console.log('sample', format, Date.now(), mediaUs, stats.frames, stats.duplicate, stats.dropped, time, rate ?? '-');
            const videoMs = stats.frames * 1000 / programFps;
            if (stats.frames) stats.average = programFps * (stats.frames - stats.duplicate) / stats.frames;
            if (!startupReported && videoMs >= 3000) {
              startupReported = true;
              log.record('stream_startup', { format, frames: stats.frames, duplicate: stats.duplicate,
                dropped: stats.dropped, gap: Math.round(videoMs) });
            }
            continue;
          }
          // MP4 fragments arrive in batches. Measure the timeline rather than IPC bursts.
          const now = mediaUs / 1000;
          const unique = stats.frames - stats.duplicate;
          if (mediaUs > 0) stats.average = unique * 1e6 / mediaUs;
          if (mediaUs - previousUs >= 10000000) {
            log.record('recording_rate',
              { format, fps: (unique - previousFrames) * 1e6 / (mediaUs - previousUs) });
            previousUs = mediaUs;
            previousFrames = unique;
          }
          if (now > 0 && (!sample || now - sample.time >= 3000)) {
            if (sample) stats.fps = Math.max(0, Math.min(programFps, Math.round(1000 * (unique - sample.unique) / (now - sample.time))));
            sample = { time: now, unique };
          }
        }
        if (!session.congested && /fifo queue (?:full|overflow)/i.test(line)) {
          session.congested = true;
          log.record('target_congested', { format, platform: providers.length === 1 ? providers[0] : undefined });
        }
        if (/\[fifo @/i.test(line) && /recovery (?:attempt|successful|failed)/i.test(line)) {
          const successful = /recovery successful/i.test(line);
          session.reconnecting = !successful;
          if (successful) session.congested = false;
          log.record(successful ? 'target_recovered' : 'target_reconnecting', { format, platform: providers.length === 1 ? providers[0] : undefined });
        }
        if (primary && !camera && session.state === 'starting' && /^frame=\s*[1-9]\d*/.test(line)) {
          session.state = 'active';
          log.record('output_active', { format });
        }
        const reason = classifyOutputError(line);
        if (reason && !reported.has(reason)) {
          reported.add(reason);
          log.record(reason, { format, platform: providers.length === 1 ? providers[0] : undefined });
        }
        const failed = /Slave muxer #(\d+) failed/i.exec(line);
        if (failed) {
          failedTarget(Number(failed[1]));
          if (session.failedTargets.size === destinations.length) session.reconnecting = false;
        }
      }
    });
  }
  observeOutput(child, true);
  function startDelivery(paced) {
    // Only the independent delivery reader can start with a queue of media.
    // Anchoring realtime to an already delayed input would preserve that lag.
    if (paced) streamArgs.splice(streamArgs.indexOf('-c:a'), 0, ...videoPacing);
    else if (paceVideo) streamArgs.splice(inputArgument, 0, '-readrate', '1.1',
      '-readrate_initial_burst', '0.25', '-readrate_catchup', '1.25');
    const delivery = spawn(ffmpeg, streamArgs, { stdio: ['pipe', timingTrace ? 'pipe' : 'ignore', 'pipe'], windowsHide: true });
    session.delivery = delivery;
    observeOutput(delivery, false);
    session.deliveryInput = deliveryInput(delivery.stdin, event => {
      session.buffering = event === 'delivery_buffering';
      session.deliveryBlocked = event === 'delivery_blocked';
      log.record(event, { format });
    }, () => {
      delivery.stdin.destroy();
      delivery.kill();
    });
    delivery.on('error', () => {});
    session.deliveryClosed = new Promise(done => delivery.once('close', code => {
      session.deliveryInput.close();
      session.deliveryInput = null;
      session.buffering = false;
      session.delivery = null;
      if (code !== 0 || !session.closing) destinations.forEach((_, index) => failedTarget(index));
      if (session.deliveryStats) log.record('stream_frames', { format, ...session.deliveryStats, fps: session.deliveryStats.average });
      done();
    }));
  }
  if (streamArgs !== args) {
    if (!paceVideo) startDelivery(false);
    else {
      // The first write may contain only the MP4 header. Hold at most that
      // one block for the delivery reader. The MKV writer never waits for it.
      let first;
      session.prepareDelivery = chunk => {
        if (!first && chunk) {
          first = chunk;
          return;
        }
        session.prepareDelivery = null;
        if (!first) return;
        startDelivery(Date.now() - initiated < 3000);
        session.deliveryInput.push(first);
        if (chunk) session.deliveryInput.push(chunk);
      };
    }
  }
  child.once('exit', () => { decoderClosed = true; });
  session.closed = new Promise(done => {
    child.once('close', async code => {
      decoderClosed = true;
      session.prepareDelivery = null;
      const cameraExit = bridge ? await bridge.finish() : 0;
      if (session.delivery) {
        if (!session.closing) session.delivery.kill();
        const deadline = setTimeout(() => session.delivery?.kill(), 12000);
        await session.deliveryClosed;
        clearTimeout(deadline);
      }
      session.active = false;
      session.targets = [];
      session.last = Date.now();
      // FFmpeg reports EOF on an intentionally empty input. The cancellation
      // was already logged and no stream or recording was produced.
      if (session.cancelledBeforeInput) {
        session.state = 'finished';
        done();
        return;
      }
      session.state = code === 0 && cameraExit === 0 && session.closing && !session.message ? 'finished' : 'failed';
      if (session.state === 'failed' && !session.message) {
        session.message = camera ? 'Se interrumpió OBS Virtual Camera.' :
          'La salida se interrumpió. Revisa la captura, la conexión o el espacio en disco.';
      }
      log.record(session.state === 'finished' ? 'output_finished' : 'output_failed', {
        format, frames: session.frames, duplicate: session.duplicate, dropped: session.dropped, fps: session.average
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
    // Let the driver create its context before Chromium starts the media clock.
    // Limit the lead time to native 1080p streaming. Never delay a recording.
    if (prepareGpu) await Promise.race([session.closed, new Promise(resolve => setTimeout(resolve, 650))]);
  } catch (error) {
    child.kill();
    await session.closed;
    throw error;
  }
  return summary(session);
}

function configureH264(args, { bitrate, kick, destinations, path }) {
  if (nvenc) {
    args.push('-c:v', 'h264_nvenc', '-preset', 'p4');
    if (destinations.length) {
      args.push('-tune', 'll', '-zerolatency', '1', '-bf', '0', '-rc', 'cbr', '-b:v', bitrate, '-maxrate', bitrate,
        '-bufsize', bitrate, '-strict_gop', '1');
      if (kick) args.push('-cbr_padding', '1', '-spatial-aq', '1', '-aq-strength', '8');
    } else args.push('-rc', 'constqp', '-qp', '20');
  } else {
    args.push('-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-keyint_min', String(keyframeFrames), '-sc_threshold', '0');
    if (destinations.length) args.push('-b:v', bitrate, '-maxrate', bitrate, '-bufsize', bitrate);
    else args.push('-crf', '20');
    if (kick) args.push('-minrate', bitrate, '-x264-params', 'nal-hrd=cbr');
  }
  args.push('-c:a', 'aac', '-b:a', '128k', '-ar', '48000');
  if (destinations.length) {
    const failure = destinations.length === 1 ? 'abort' : 'ignore';
    const outputs = destinations.map(url => `[f=flv:onfail=${failure}:rw_timeout=8000000]${url}`);
    args.push('-loglevel', 'info');
    args.push('-flags', '+global_header', '-use_fifo', '1',
      '-fifo_options', 'queue_size=240:drop_pkts_on_overflow=1:attempt_recovery=1:max_recovery_attempts=8:recovery_wait_time=2:restart_with_keyframe=1',
      '-f', 'tee', outputs.join('|'));
  } else {
    args.push('-cluster_time_limit', '1000', '-flush_packets', '1', '-f', 'matroska', path);
  }
}

async function stop(session) {
  if (session.active && !session.closing) {
    session.closing = true;
    session.state = 'stopping';
    session.prepareDelivery?.();
    session.child.stdin.end();
    session.deliveryInput?.end();
    const deadline = setTimeout(() => session.child.kill(), 12000);
    session.closed.then(() => clearTimeout(deadline));
  }
  await session.closed;
  return summary(session);
}

let projectorHost;
function openProjectorHost({ id, width, inset, border, direct }) {
  if (process.platform !== 'win32' || typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id) ||
      ![720, 1080].includes(width) || !Number.isInteger(inset) || inset < 0 || inset > 512 ||
      !Number.isInteger(border) || border < 0 || border > 64) throw new RequestError(400, 'Ventana incompatible.');
  if (projectorHost) throw new RequestError(409, 'Cierra la ventana sin bordes anterior.');
  return new Promise((resolve, reject) => {
    const child = projectorHost = spawn(join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(root, 'vertical-window.ps1'),
        id, String(width), String(inset), String(border)], { windowsHide: true, stdio: ['ignore','pipe','ignore'],
          env:{...process.env,MASTERREC_DIRECT:direct===true?'1':'0'} });
    const fail = () => reject(new RequestError(503, 'Windows no pudo preparar la ventana sin bordes.'));
    const timeout = setTimeout(() => { fail(); child.kill(); }, 12000);
    let message = '';
    child.stdout.on('data', chunk => {
      message += chunk;
      const ready=message.match(/READY ([1-9]\d*)\r?\n/);
      if (ready) { child.hwnd=ready[1]; clearTimeout(timeout); resolve(child.pid); }
    });
    child.once('error', fail);
    child.once('close', () => { projectorHost = null; clearTimeout(timeout); fail(); });
  });
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' wss://io.socialstream.ninja ws://localhost:21213; img-src 'self' blob:; media-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; style-src 'self' 'unsafe-inline'");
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
    // Separate capability for the paired browser. No access to /api or project data.
    if (route === '/tab-link' && req.method === 'POST' && /^chrome-extension:\/\/[a-p]{32}$/.test(req.headers.origin ?? '')) {
      const message = JSON.parse((await body(req, 32768)).toString());
      const result = await tabFocus.extension(message, req.headers.origin, res);
      if (!res.destroyed) json(res, 200, result);
      return;
    }
    // Local server-to-server read. Never combine the direct room and a paired reader.
    if (route === '/avatar-likes' && req.method === 'GET' &&
        req.headers['x-masterrec-link'] === 'receiver' && !req.headers.origin) {
      return json(res, 200, { ...(directChat ? directChat.avatarLikes() : tabFocus.avatarLikes()), kick: tabFocus.avatarKick() });
    }
    if (req.headers['x-masterrec-token'] !== token || (req.method === 'POST' && req.headers.origin !== origin)) throw new RequestError(403, 'Sesión local inválida.');
    if (route === '/api/diagnostics/gpu' && req.method === 'GET') return json(res,200,{load:gpuSample()});
    if (route === '/api/gpu-window' && req.method === 'POST') {
      const {width,id} = JSON.parse((await body(req,256)).toString());
      if (process.platform !== 'win32' || ![720,1080].includes(width) || typeof id !== 'string' ||
          !/^[a-f0-9-]{36}$/.test(id)) throw new RequestError(400,'Ventana GPU incompatible.');
      if (projectorHost) throw new RequestError(409,'Cierra la ventana anterior y vuelve a intentar.');
      if (!existsSync(join(dirname(bundled),'ffplay.exe'))) throw new RequestError(503,'Falta FFplay. Usa TikTok sin bordes.');
      const child = projectorHost = openGpuProjector(dirname(bundled),id,width);
      child.once('close',()=>{ if (projectorHost===child) projectorHost=null; });
      return json(res,200,{ok:true});
    }
    if (route === '/api/gpu-frame' && req.method === 'POST') {
      const child = projectorHost, params = new URLSearchParams(query);
      if (!child?.nativeId || child.nativeId!==params.get('id') || child.killed || child.exitCode!==null)
        throw new RequestError(409,'Se cerró TikTok GPU. Puedes volver a abrirlo o usar TikTok sin bordes.');
      if (params.get('stop')==='1') {
        child.kill();
        return res.writeHead(204).end();
      }
      if (params.get('seq')!==String(child.sequence) || child.writing)
        throw new RequestError(409,'Secuencia GPU interrumpida.');
      child.writing=true;
      try {
        const packet = await body(req,4*1024*1024);
        // Prime once with three frames so the player can keep time across small
        // fluctuations in the encoder and local HTTP transfer.
        if (child.sequence < 2) (child.prefill ??= []).push(packet);
        else {
          const block = child.prefill ? Buffer.concat([...child.prefill,packet]) : packet;
          child.prefill=null;
          await new Promise((resolve,reject)=>child.stdin.write(block,error=>error?reject(error):resolve()));
        }
        child.sequence++;
        child.lastWrite=Date.now();
        return json(res,200,{ready:!!child.gpu,measurable:!!child.hwnd});
      } finally { child.writing=false; }
    }
    if (route === '/api/diagnostics/window' && req.method === 'POST') {
      if (!projectorHost?.pid || !available) throw new RequestError(409,'Abre TikTok sin bordes en esta sesión.');
      try { return json(res,200,await measureWindow(projectorHost,ffmpeg,res)); }
      catch { throw new RequestError(409,'No se pudo medir la ventana. Comprueba que siga abierta y que FFmpeg admita gfxcapture.'); }
    }
    if (route === '/api/diagnostics/file' && req.method === 'POST') {
      try { return json(res,200,await analyzeFile(req,res,ffmpeg)); }
      catch { throw new RequestError(400,'No se pudo analizar. Usa un MP4, MKV, MOV o WebM local de hasta 2 GB y espera a que termine el análisis anterior.'); }
    }
    if (route === '/api/vertical-window' && req.method === 'POST') {
      const pid = await openProjectorHost(JSON.parse((await body(req, 1024)).toString()));
      return json(res, 200, { pid });
    }
    if (route==='/api/projector-launch' && req.method==='POST' && pendingLaunch) {
      const input=JSON.parse((await body(req,256)).toString());
      if (!pendingLaunch || input.id!==launchId) throw new RequestError(400,'Solicitud de inicio no válida.');
      pendingLaunch=false;
      return json(res,200,{scene:verticalScene});
    }
    if (route==='/api/projector-sample' && req.method==='POST') {
      const sample=JSON.parse((await body(req,512)).toString());
      const tag={format:'vertical'};
      if (sample.event==='encoder_prepare') {
        log.record('encoder_prepare',{format:sample.format,gap:sample.gap});
      } else if (['clip_before','clip_after','clip_ready','clip_cold','clip_stop','clip_failed'].includes(sample.event)) {
        log.record(sample.event,{...tag,frames:sample.frames, fps:sample.fps, gap:sample.gap,pauses:sample.pauses});
      } else if (['scene','missing','blocked'].includes(sample.event)) log.record('projector_'+sample.event,tag);
      else if (Number.isFinite(sample.fps)) {
        log.record('projector_rate',{...tag,fps:sample.fps,gap:sample.gap,pauses:sample.pauses});
        const {readMs,sourceMs}=sample.inputGaps??{};
        if ([readMs,sourceMs].every(n=>Number.isSafeInteger(n) && n>=0) && Math.max(readMs,sourceMs)>=100)
          log.record('input_gaps',{readMs,sourceMs});
        if (Number.isSafeInteger(sample.dropped) && sample.dropped>0) log.record('projector_drops',{...tag,dropped:sample.dropped});
        log.record(sample.native===true?'projector_gpu':'projector_paint',{...tag,fps:sample.paints});
        for (const fps of (Array.isArray(sample.inputs)?sample.inputs:[]).filter(Number.isFinite).slice(0,4))
          log.record('projector_input',{...tag,fps});
      }
      return json(res,200,{ok:true});
    }
    if (route === '/api/recording-folder' && req.method === 'POST') {
      try { return json(res, 200, { folder: await pickRecordingFolder() }); }
      catch { throw new RequestError(400, 'Escribe la ruta de la carpeta manualmente.'); }
    }
    if (route === '/api/video-compatible' && req.method === 'POST') {
      if (!available) throw new RequestError(503, 'Este video requiere FFmpeg para convertirlo a MP4.');
      try { await convertVideo(req, res, ffmpeg); }
      catch (error) {
        if (error.message === 'busy') throw new RequestError(409, 'Hay otro video en conversión. Inténtalo cuando termine.');
        if (error.message === 'size') throw new RequestError(413, 'Elige un video de hasta 8 GiB para convertirlo.');
        if (!res.headersSent && !res.destroyed) throw new RequestError(422, 'No se pudo convertir el video. Prueba con un MP4 H.264 y audio AAC.');
      }
      return;
    }
    if (route === '/api/tiktok/chat' && req.method === 'POST') {
      const name = channelName(JSON.parse((await body(req, 1024)).toString())?.channel);
      if (!name) throw new RequestError(400, 'Usuario de TikTok inválido.');
      if (directChat) throw new RequestError(409, 'Ya hay una conexión directa.');
      if (res.destroyed) return;
      directChat = streamTikTok(name, res);
      res.once('close', () => { directChat = undefined; });
      return;
    }
    if (route === '/api/tab-focus' && req.method === 'POST') {
      return json(res, 200, await tabFocus.studio(JSON.parse((await body(req, 1024)).toString())));
    }
    if (req.method === 'GET' && route === '/api/info') return json(res, 200, { available, encoder, recordings, canLaunchApps: process.platform === 'win32' });
    if (req.method === 'POST' && route === '/api/follower-photo') {
      let photo;
      try {
        const payload = JSON.parse((await body(req, 4600)).toString());
        photo = await fetchFollowerPhoto(payload?.url, payload?.platform);
      } catch {}
      if (!photo) throw new RequestError(404, 'La foto del seguidor no está disponible.');
      res.writeHead(200, { 'Content-Type': photo.type, 'Content-Length': photo.data.length });
      res.end(photo.data);
      return;
    }
    if (req.method === 'GET' && route === '/api/tts') return json(res, 200, ttsInfo());
    if (req.method === 'POST' && route === '/api/tts/prepare') {
      const { style } = JSON.parse((await body(req, 256)).toString());
      const voices = ttsInfo();
      if (!['ald','classic','clara'].includes(style) || !(style === 'ald' ? voices.available : voices[style]))
        throw new RequestError(400, 'Elige una voz disponible.');
      if (!synthesizing) prepareTts(style);
      return res.writeHead(204).end();
    }
    if (req.method === 'POST' && route === '/api/tts') {
      let payload;
      try { payload = JSON.parse((await body(req, 4096)).toString()); }
      catch (error) { throw error.status ? error : new RequestError(400, 'Texto o velocidad inválidos.'); }
      const text = typeof payload?.text === 'string' ? payload.text.replace(/\s+/g, ' ').trim() : '';
      const rate = payload?.rate;
      if (!text || text.length > 250 || !Number.isFinite(rate) || rate < 0.65 || rate > 1.5) {
        throw new RequestError(400, 'Usa hasta 250 caracteres y una velocidad entre 0,65× y 1,5×.');
      }
      const style = payload.style ?? 'ald';
      if (!['ald','classic','clara'].includes(style)) throw new RequestError(400, 'Elige una voz disponible.');
      const voices = ttsInfo();
      if (!(style === 'ald' ? voices.available : voices[style])) throw new RequestError(503, 'Instala la voz local de Broadcast.');
      if (synthesizing) throw new RequestError(409, 'La voz está preparando otro mensaje.');
      const controller = new AbortController();
      const abort = () => controller.abort();
      res.once('close', abort);
      synthesizing = true;
      try {
        const wav = await synthesize(text, rate, controller.signal, style);
        if (!res.destroyed) {
          res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length });
          res.end(wav);
        }
      } catch (error) {
        if (!res.destroyed) throw new RequestError(503, error.message);
      } finally {
        synthesizing = false;
        res.off('close', abort);
      }
      return;
    }
    if (req.method === 'GET' && route === '/api/camera-check') {
      return json(res, 200, { detected: await detectVirtualCamera(ffmpeg) });
    }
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
    if (req.method === 'POST' && match[2] === 'stop') {
      const data = await body(req, 512);
      const sample = data.length ? JSON.parse(data.toString()) : null;
      const reasons = ['both', 'single', 'preview', 'clip', 'camera', 'cancel', 'startup', 'capture', 'transfer', 'encoder'];
      const reason = reasons.includes(sample?.reason) ? sample.reason : 'unknown';
      if (reason === 'cancel' && session.active && !session.closing && !session.writing &&
          !session.sequence && !session.file && !session.camera) session.cancelledBeforeInput = true;
      log.record('stop_' + reason, { format: session.format });
      if (data.length) {
        if (Number.isSafeInteger(sample?.maxFrameGap) && sample.maxFrameGap > 0) {
          log.record('composition_gap', { format: session.format, gap: sample.maxFrameGap, pauses: sample.pauses });
        }
        if (Number.isFinite(sample?.previewFps)) log.record('preview_rate', { format: session.format, fps: sample.previewFps });
        if (Number.isFinite(sample?.displayFps)) log.record('display_rate', { format: session.format, fps: sample.displayFps });
        if (sample?.inputBacklog === true) {
          session.message ??= 'Se llenó la cola de video entre Broadcast y FFmpeg.';
          log.record('capture_backlog', { format: session.format });
        }
      }
      return json(res, 200, await stop(session));
    }
    if (req.method === 'POST' && match[2] === 'chunk') {
      if (!session.active || session.closing || session.writing || query !== `seq=${session.sequence}`) {
        req.resume();
        throw new RequestError(409, 'La salida dejó de recibir video.');
      }
      session.writing = true;
      try {
        const chunk = await body(req, 8 * 1024 * 1024);
        if (!session.active || session.closing) throw new RequestError(409, 'La salida dejó de recibir video.');
        if (session.prepareDelivery) session.prepareDelivery(chunk);
        else session.deliveryInput?.push(chunk);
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
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (session.active && !session.closing && now - (session.lastVideo ?? session.initiated) > (session.lastVideo ? 14000 : 26000)) {
      session.message = 'Esta salida dejó de producir video. Se cerró para recuperar el control.';
      log.record('output_stalled', { format: session.format });
      void stop(session);
    } else if (!session.active && now - session.last > 60000) sessions.delete(id);
  }
}, 3000).unref();

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  stopGpu();
  if (projectorHost?.nativeId) projectorHost.kill();
  closeTts();
  directChat?.();
  server.close();
  for (const session of sessions.values()) {
    if (session.active && !session.closing) log.record('stop_shutdown', { format: session.format });
  }
  await Promise.all([hotkeys.stop(), ...[...sessions.values()].map(stop)]);
  await log.flush();
  process.exit(0);
}

if (desktop) setInterval(() => {
  const now = Date.now();
  const recentlyBusy = [...sessions.values()].some(session => session.active || now - session.last < 45000);
  const windowTimeout = recentlyBusy ? 45000 : 15000;
  for (const [id, seen] of windows) {
    if (now - seen > windowTimeout) {
      windows.delete(id);
      if (!windows.size) {
        log.record('desktop_timeout');
        closeAfter = now + 3000;
      }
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
    const windowUrl = `${origin}/?desktop=1`+(launchId?'#vertical='+launchId:'');
    const args = browser ? [`--app=${windowUrl}`, `--user-data-dir=${profile}`, '--no-first-run',
      '--start-maximized', '--disable-translate',
      '--disable-background-mode', '--autoplay-policy=no-user-gesture-required',
      '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
      '--disable-features=CalculateNativeWinOcclusion,Translate,msEdgeTranslate'] :
      ['url.dll,FileProtocolHandler', windowUrl];
    const opener = spawn(browser || 'rundll32.exe', args, { detached: true, stdio: 'ignore', windowsHide: true });
    opener.on('error', () => {});
    opener.unref();
    if (browser && (process.env.MASTERREC_WINDOW_GROUPS !== '0' || process.env.MASTERREC_WINDOW_ICONS === '1')) {
      const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      const watcher = resolve(root, '../../tools/windows/Watch-MasterRecWindows.ps1');
      const identity = spawn(powershell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', watcher, '-Application', 'Broadcast'],
        { detached: true, stdio: 'ignore', windowsHide: true });
      identity.on('error', error => console.error('Windows icons:', error.message));
      identity.unref();
    }
  }
});
