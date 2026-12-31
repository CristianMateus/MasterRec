import { appendFile, mkdir, readFile, rename, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const messages = {
  startup: 'Broadcast inició.',
  kick_path: 'Destino Kick completado con la ruta /app.',
  destination_saved: 'Destino validado y guardado.',
  destination_invalid: 'El destino fue rechazado antes de conectar. Revisa el servidor y la clave.',
  destination_storage: 'Windows no pudo guardar o recuperar el destino cifrado.',
  output_requested: 'Se solicitó iniciar una salida.',
  clip_before: 'Ventana vertical en los 3 s previos al clic en REC.',
  clip_after: 'Ventana vertical en los 3 s posteriores al clic en REC.',
  clip_ready: 'Tiempo desde REC hasta arrancar el clip con codificador preparado.',
  clip_cold: 'Tiempo desde REC hasta arrancar el clip sin preparación previa.',
  clip_stop: 'Ventana vertical en los 3 s posteriores a Detener clip.',
  clip_failed: 'No se pudo iniciar el clip vertical.',
  output_invalid: 'No se pudo preparar la salida con los ajustes indicados.',
  output_active: 'El codificador empezó a enviar fotogramas.',
  stream_startup: 'Acumulado del codificador del directo al alcanzar tres segundos de video.',
  recording_rate: 'Ritmo reciente del archivo según los tiempos de FFmpeg.',
  stream_rate: 'Ritmo reciente del codificador del directo antes de RTMP, sin duplicados.',
  preview_rate: 'Promedio de la vista previa mientras Broadcast estuvo visible.',
  display_rate: 'Promedio de fotogramas de las ventanas o pestañas capturadas. Una imagen estática puede entregar menos cuadros.',
  camera_requested: 'Se solicitó iniciar OBS Virtual Camera.',
  camera_active: 'OBS Virtual Camera empezó a recibir fotogramas.',
  camera_h264: 'OBS Virtual Camera empezó a recibir fotogramas H.264 de baja latencia.',
  camera_delivery: 'Conteo de cuadros publicados por la cámara virtual.',
  output_finished: 'La salida terminó.',
  stop_both: 'Parada desde el botón de ambas salidas.',
  stop_single: 'Parada desde el botón individual de la barra superior.',
  stop_preview: 'Parada desde el botón bajo la vista previa.',
  stop_clip: 'Fin de la grabación rápida desde Detener clip.',
  stop_camera: 'Parada desde el control de cámara virtual.',
  stop_cancel: 'Inicio cancelado desde los controles.',
  stop_startup: 'Error durante el inicio de la captura.',
  stop_capture: 'Interrupción de la captura en el navegador.',
  stop_transfer: 'Falló el envío de video al servidor local.',
  stop_encoder: 'El servidor informó de un fallo de salida.',
  stop_shutdown: 'Parada por cierre de Broadcast.',
  stop_unknown: 'Solicitud de parada sin motivo reconocido.',
  output_failed: 'La salida terminó con un error.',
  output_stalled: 'Se detuvo una salida que dejó de producir fotogramas.',
  composition_gap: 'Mayor pausa entre cuadros enviados por el compositor durante esta salida.',
  desktop_timeout: 'La ventana de Broadcast dejó de enviar señales de actividad.',
  target_failed: 'Falló un destino de la salida.',
  target_congested: 'Se llenó la cola de un destino. Broadcast descartó paquetes para mantener las demás salidas.',
  target_reconnecting: 'FFmpeg está intentando restablecer la conexión con un destino.',
  target_recovered: 'FFmpeg restableció la conexión con un destino.',
  delivery_buffering: 'El codificador del directo está absorbiendo una ráfaga local. La grabación continúa.',
  delivery_drained: 'El codificador del directo recuperó el ritmo.',
  delivery_blocked: 'Se agotó la memoria reservada para la cola local del directo. La grabación continúa.',
  capture_backlog: 'Se llenó la cola local entre la composición y FFmpeg.',
  stream_frames: 'Conteo de cuadros del codificador de transmisión, antes de la entrega RTMP.',
  projector_scene: 'Se seleccionó la escena solicitada para la ventana vertical.',
  projector_missing: 'No se encontró una escena vertical única con ese nombre.',
  projector_blocked: 'El navegador bloqueó la apertura automática de la ventana vertical.',
  projector_rate: 'Composición de la ventana vertical y mayor intervalo entre fotogramas.',
  projector_paint: 'Repintados estimados de la ventana vertical.',
  projector_gpu: 'Cuadros entregados al reproductor nativo TikTok GPU.',
  encoder_prepare: 'Duración del intento de preparación del codificador local WebCodecs.',
  input_gaps: 'Máximos independientes en las pistas de vídeo del programa durante la muestra.',
  projector_input: 'Fotogramas recibidos de la capturadora o cámara visible en vertical.',
  projector_drops: 'Fotogramas descartados según las estadísticas de la pista de entrada.',
  dns: 'No se pudo resolver el nombre del servidor.',
  tls: 'Falló la negociación o verificación TLS.',
  authorization: 'El servidor rechazó la autorización. Revisa la clave.',
  connection: 'La conexión se rechazó, se interrumpió o agotó su tiempo de espera.',
  protocol: 'El servidor RTMP rechazó la publicación o cerró la conexión.',
  encoding: 'FFmpeg no pudo preparar el video, el audio o el archivo de salida.'
};

export function streamPlatform(value) {
  return ['youtube', 'twitch', 'kick', 'tiktok', 'facebook', 'custom'].includes(value) ? value : 'custom';
}

export function classifyOutputError(line) {
  if (/failed to resolve|name or service not known|getaddrinfo|could not resolve|no such host/i.test(line)) return 'dns';
  if (/SSL routine|TLS (?:alert|handshake|error)|certificate (?:verification|verify|has expired)|schannel|error in the pull function/i.test(line)) return 'tls';
  if (/NetStream\.Publish\.BadName|invalid (?:stream )?key|authentication failed|not authori[sz]ed|unauthori[sz]ed|access denied|publish denied/i.test(line)) return 'authorization';
  if (/connection (?:refused|reset|timed out|aborted|to .+ failed)|network is unreachable|broken pipe|operation timed out|forcibly closed/i.test(line)) return 'connection';
  if (/server error|failed to read RTMP packet|RTMP_Connect|cannot open connection|end of file/i.test(line)) return 'protocol';
  if (/error (?:initializing|opening) (?:encoder|output stream)|unsupported codec|no space left/i.test(line)) return 'encoding';
  return null;
}

export function createBroadcastLog(directory) {
  const file = join(directory, 'broadcast.log');
  let pending = Promise.resolve();
  let available = true;
  let size;
  function record(event, { format, platform, target, count, protocol, encoder, decoder, quality, streamQuality, bitrate, frames, duplicate, dropped, transport, gap, fps, pauses, readMs, sourceMs } = {}) {
    if (!Object.hasOwn(messages, event)) return;
    const tags = [
      ['horizontal', 'vertical'].includes(format) ? format : null,
      platform ? streamPlatform(platform) : null,
      Number.isInteger(target) && target >= 1 && target <= 8 ? `destino ${target}` : null,
      Number.isInteger(count) && count >= 0 && count <= 8 ? `${count} destinos` : null,
      ['rtmp:', 'rtmps:'].includes(protocol) ? protocol.slice(0, -1).toUpperCase() : null,
      ['NVIDIA NVENC', 'x264 (CPU)'].includes(encoder) ? encoder : null,
      decoder === 'NVIDIA NVDEC' ? decoder : null,
      [720, 1080].includes(quality) ? `${quality}p30` : null,
      [720, 1080].includes(streamQuality) ? `directo ${streamQuality}p30` : null,
      [2500, 3000, 3500, 4500, 5000, 5500, 6000].includes(bitrate) ? `${bitrate} kb/s de video por destino` : null,
      transport === 'mp4' ? 'captura H.264/AAC' : transport === 'avc-pcm' ? 'captura directa H.264/PCM' : transport === 'webm' ? 'captura VP8/Opus' : null,
      Number.isSafeInteger(frames) && frames >= 0 ? `${frames} fotogramas` : null,
      Number.isFinite(fps) && fps >= 0 && fps <= 1000 ? `${fps.toFixed(2)} fps` : null,
      Number.isSafeInteger(pauses) && pauses >= 0 ? `${pauses} pausas de 50 ms o más` : null,
      Number.isSafeInteger(duplicate) && duplicate >= 0 ? `${duplicate} duplicados` : null,
      Number.isSafeInteger(dropped) && dropped >= 0 ? `${dropped} descartados` : null,
      Number.isSafeInteger(readMs) && readMs>=0 ? `lectura ${readMs} ms` : null,
      Number.isSafeInteger(sourceMs) && sourceMs>=0 ? `marcas ${sourceMs} ms` : null,
      Number.isSafeInteger(gap) && gap > 0 ? `${gap} ms` : null
    ].filter(Boolean);
    // Only known messages and allowlisted tags reach disk. FFmpeg stderr and URLs stay out of the log.
    const line = `${new Date().toISOString()} ${tags.length ? `[${tags.join(', ')}] ` : ''}${messages[event]}\n`;
    pending = pending.then(async () => {
      if (size === undefined) {
        await mkdir(dirname(file), { recursive: true });
        size = await stat(file).then(info => info.size, error => { if (error.code === 'ENOENT') return 0; throw error; });
      }
      if (size >= 512 * 1024) {
        await rename(file, join(directory, 'broadcast.previous.log'));
        size = 0;
      }
      await appendFile(file, line, 'utf8');
      size += Buffer.byteLength(line);
      available = true;
    }).catch(() => { available = false; size = undefined; });
  }

  async function read() {
    await pending;
    if (!available) return { file, content: 'No se pudo escribir el registro local.' };
    const content = await readFile(file, 'utf8').catch(() => 'Todavía no hay entradas.');
    return { file, content: content.trimEnd().split('\n').slice(-150).join('\n') };
  }

  return { record, read, flush: () => pending };
}
