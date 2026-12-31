import { trackPeak } from './audio-peaks.mjs';
import { addMedia } from './project-store.mjs';
import { audioWave } from './audio-wave.mjs';
import { interval, trimButton } from './audio-trim.mjs';
import { midiNotes, synthesize } from './wheel-midi.mjs';

const $ = id => document.getElementById(id);

async function decode(file) {
  if (!file) throw new Error('El sonido guardado no está disponible. Vuelve a elegirlo.');
  if (file.size > 10 * 1024 * 1024) throw new Error('Usa un efecto corto de hasta 10 MB.');
  const data = await file.arrayBuffer();
  if (/\.midi?$/i.test(file.name)) return synthesize(midiNotes(data, 120));
  return new OfflineAudioContext(1, 1, 44100).decodeAudioData(data);
}

export function createAlertSound({ getAudio, layouts, library, monitor, save }, prefix) {
  const soundKey = prefix + 'Sound';
  const volumeKey = prefix + 'Volume';
  const fileKey = prefix + 'SoundFile';
  const trimKey = prefix + 'Trim';
  let editor;
  const choice = $(prefix + '-sound');
  const volume = $(prefix + '-volume');
  const fileInput = $(prefix + '-sound-file');
  const message = $(prefix + '-sound-status');
  const cache = new WeakMap();
  let settings = {}, revision = 0, playId = 0, playing, chime;
  volume.before(audioWave(() => playing?.gain));

  function stop() {
    playId++;
    playing?.source.stop();
    playing = undefined;
  }

  function buffer() {
    if (choice.value === 'chime') {
      chime ??= synthesize([72, 76, 79, 84].map((key, i) => ({
        key, velocity: 105, start: i * .085, end: i * .085 + .21
      })));
      return chime;
    }
    const file = library.get(settings[fileKey])?.file;
    if (!file) return decode(file);
    if (!cache.has(file)) cache.set(file, decode(file));
    return cache.get(file);
  }

  function refresh() {
    const file = library.get(settings[fileKey]);
    const custom = choice.querySelector('[value=file]');
    custom.disabled = !file;
    custom.textContent = file?.name ?? 'Mi archivo';
    choice.value = settings[soundKey] ?? 'off';
    editor?.remove();
    if (choice.value === 'file' && file) {
      const owner = settings;
      editor = trimButton(file.file, owner[trimKey], value => {
        owner[trimKey] = value;
        save();
      }, buffer, 3.3);
      $(prefix + '-listen').after(editor);
    }
    volume.value = settings[volumeKey] ?? 50;
    volume.disabled = $(prefix + '-listen').disabled = choice.value === 'off';
    message.textContent = '';
    if (choice.value !== 'off') {
      const stamp = revision;
      buffer().catch(error => { if (stamp === revision) message.textContent = error.message; });
    }
  }

  async function play(formats, preview = false) {
    stop();
    if (choice.value === 'off') return;
    const stamp = playId;
    const start = performance.now();
    try {
      const [{ audio }, clip] = await Promise.all([getAudio(), buffer()]);
      if (stamp !== playId || (!preview && performance.now() - start > 500)) return;
      const source = audio.createBufferSource();
      const gain = audio.createGain();
      source.buffer = clip;
      gain.gain.value = Number(volume.value) / 100;
      source.connect(gain);
      const stopPeak = preview ? null : trackPeak(gain, { wheel:'Ruleta', gift:'Regalos', follower:'Seguidores' }[prefix]);
      if (preview || monitor()) gain.connect(audio.destination);
      if (!preview) {
        for (const format of formats) {
          const layout = layouts.get(format);
          if (layout?.audioOutput && (prefix !== 'wheel' || !layout.program)) gain.connect(layout.audioOutput);
        }
      }
      source.onended = () => {
        stopPeak?.();
        source.disconnect();
        gain.disconnect();
        if (playing?.source === source) playing = undefined;
      };
      playing = { source, gain };
      const range = interval(choice.value === 'file' && settings[trimKey] || { end: 3.3 }, clip.duration);
      source.start(0, range.start, range.end - range.start);
    } catch (error) {
      if (stamp === playId) message.textContent = 'No se pudo reproducir el sonido. ' + error.message;
    }
  }

  $(prefix + '-listen').onclick = () => void play([], true);
  $(prefix + '-upload').onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const stamp = ++revision;
    message.textContent = 'Preparando sonido…';
    try {
      const clip = await decode(file);
      if (stamp !== revision) return;
      const asset = await addMedia(file, prefix);
      library.set(asset.id, asset);
      if (stamp !== revision) return;
      cache.set(file, Promise.resolve(clip));
      settings[fileKey] = asset.id;
      delete settings[trimKey];
      settings[soundKey] = 'file';
      refresh();
      save();
    } catch (error) {
      if (stamp === revision) message.textContent = 'No se pudo importar. ' + error.message;
    }
  };
  choice.onchange = () => {
    revision++;
    stop();
    settings[soundKey] = choice.value;
    refresh();
    save();
  };
  volume.oninput = () => {
    settings[volumeKey] = Number(volume.value);
    if (playing) playing.gain.gain.value = settings[volumeKey] / 100;
    save();
  };

  return {
    configure(value) {
      revision++;
      stop();
      settings = value;
      refresh();
    },
    serialize: () => ({ ...settings }),
    play, stop
  };
}
