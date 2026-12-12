// Manual recovery must never borrow a "live" track. A stalled USB driver can
// keep reporting live until every track owned by this input has been stopped.
export function resolveInput(saved, kind, devices) {
  if (!saved?.id || saved.id === 'none') return null;
  if (saved.id === 'default') return 'default';
  const matches = devices.filter(item => item.kind === kind && item.deviceId &&
    !['default', 'communications'].includes(item.deviceId));
  if (matches.some(item => item.deviceId === saved.id)) return saved.id;
  const named = saved.label && matches.filter(item => item.label === saved.label);
  if (named?.length === 1) return named[0].deviceId;
  if (named?.length > 1) throw new Error('Hay varios dispositivos con el mismo nombre. Elige uno en Configurar dispositivo.');
  return null;
}

export function stopTracks(stream) {
  stream.getTracks().forEach(track => track.stop());
}

// getUserMedia cannot be aborted. Dispose of a late result rather than letting
// it hold the device open, or installing it over a subsequent successful retry.
export async function bounded(promise, ms, onLate = () => {}) {
  let expired = false, timer;
  try {
    return await Promise.race([
      promise.then(value => {
        if (expired) onLate(value);
        return value;
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          expired = true;
          reject(new Error('El dispositivo no respondió a tiempo.'));
        }, ms);
      })
    ]);
  } finally { clearTimeout(timer); }
}

export async function reopenCapture({ devices, video, enumerate, open, attach, current,
  wait = ms => new Promise(resolve => setTimeout(resolve, ms)) }) {
  const audio = Boolean(devices.audioinput?.id && devices.audioinput.id !== 'none');
  const delays = [250, 700, 1500, 2500];
  for (const [attempt, delay] of delays.entries()) {
    await wait(delay);
    if (!current()) return;
    const available = await bounded(enumerate(), 4000);
    if (!current()) return;
    const camera = video && resolveInput(devices.videoinput, 'videoinput', available);
    const input = audio && resolveInput(devices.audioinput, 'audioinput', available);
    const last = attempt === delays.length - 1;
    if ((video && !camera) || (audio && !input) || (!video && !audio)) {
      if (!last) continue;
      if (!camera) throw new Error('No se encuentra el dispositivo seleccionado.');
    }
    let stream;
    try {
      stream = await bounded(open(camera, input), 8000, stopTracks);
      if (!current()) return;
      if ((camera && !stream.getVideoTracks().length) || (input && !stream.getAudioTracks().length) ||
        stream.getTracks().some(track => track.readyState !== 'live')) {
        throw new DOMException('La señal se interrumpió al conectar.', 'NotReadableError');
      }
      await attach(stream);
      stream = undefined; // Ownership transferred to the existing source.
      return { missingAudio: audio && !input };
    } catch (error) {
      if (last || !['NotReadableError', 'AbortError', 'NotFoundError', 'OverconstrainedError'].includes(error.name)) throw error;
    } finally {
      if (stream) stopTracks(stream);
    }
  }
}
