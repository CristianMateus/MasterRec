import { addMedia } from './project-store.mjs';
import { audioWave } from './audio-wave.mjs';
import { midiNotes, synthesize } from './wheel-midi.mjs';

const $ = id => document.getElementById(id);

async function decode(file) {
  if (!file) throw new Error('El sonido guardado no está disponible. Vuelve a elegirlo.');
  if (file.size > 10 * 1024 * 1024) throw new Error('Usa un efecto corto de hasta 10 MB.');
  const data = await file.arrayBuffer();
  if (/\.midi?$/i.test(file.name)) return synthesize(midiNotes(data));
  return new OfflineAudioContext(1, 1, 44100).decodeAudioData(data);
}

export function createWheelSound({ getAudio, layouts, library, monitor, save }) {
  const choice = $('wheel-sound');
  const volume = $('wheel-volume');
  const fileInput = $('wheel-sound-file');
  const message = $('wheel-sound-status');
  const cache = new WeakMap();
  let settings, revision = 0, playId = 0, playing, chime;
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
    const file = library.get(settings.wheelSoundFile)?.file;
    if (!file) return decode(file);
    if (!cache.has(file)) cache.set(file, decode(file));
    return cache.get(file);
  }

  function refresh() {
    const file = library.get(settings.wheelSoundFile);
    const custom = choice.querySelector('[value=file]');
    custom.disabled = !file;
    custom.textContent = file?.name ?? 'Mi archivo';
    choice.value = settings.wheelSound ?? 'off';
    volume.value = settings.wheelVolume ?? 50;
    volume.disabled = $('wheel-listen').disabled = choice.value === 'off';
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
      if (preview || monitor()) gain.connect(audio.destination);
      if (!preview) {
        for (const format of formats) {
          const layout = layouts.get(format);
          if (layout?.audioOutput && !layout.program) gain.connect(layout.audioOutput);
        }
      }
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (playing?.source === source) playing = undefined;
      };
      playing = { source, gain };
      source.start(0, 0, Math.min(clip.duration, 3.3));
    } catch (error) {
      if (stamp === playId) message.textContent = 'No se pudo reproducir el sonido. ' + error.message;
    }
  }

  $('wheel-listen').onclick = () => void play([], true);
  $('wheel-upload').onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const stamp = ++revision;
    message.textContent = 'Preparando sonido…';
    try {
      const clip = await decode(file);
      if (stamp !== revision) return;
      const asset = await addMedia(file, 'wheel');
      library.set(asset.id, asset);
      if (stamp !== revision) return;
      cache.set(file, Promise.resolve(clip));
      settings.wheelSoundFile = asset.id;
      settings.wheelSound = 'file';
      refresh();
      save();
    } catch (error) {
      if (stamp === revision) message.textContent = 'No se pudo importar. ' + error.message;
    }
  };
  choice.onchange = () => {
    revision++;
    stop();
    settings.wheelSound = choice.value;
    refresh();
    save();
  };
  volume.oninput = () => {
    settings.wheelVolume = Number(volume.value);
    if (playing) playing.gain.gain.value = settings.wheelVolume / 100;
    save();
  };

  return {
    activate(scene) {
      revision++;
      stop();
      settings = scene.streamTools;
      refresh();
    },
    play, stop
  };
}
