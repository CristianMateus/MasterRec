import { addMedia } from './project-store.mjs';

export function createBackgroundMusic({ library, getAudio, save }) {
  const fileInput = document.querySelector('#music-file');
  const choose = document.querySelector('#music-choose');
  const track = document.querySelector('#music-track');
  const playback = document.querySelector('#music-play');
  const volume = document.querySelector('#music-volume');
  const loop = document.querySelector('#music-loop');
  const status = document.querySelector('#music-status');
  const player = new Audio();
  let assetId;
  let objectUrl;
  let gain;
  let changing = false;

  function render() {
    const asset = library.get(assetId);
    track.textContent = asset?.name ?? 'Ninguna pista seleccionada.';
    playback.textContent = player.paused ? 'Reproducir música' : 'Pausar música';
    playback.disabled = !asset || changing;
    choose.disabled = changing;
  }

  function setTrack(id) {
    player.pause();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    const asset = library.get(id);
    assetId = asset?.id;
    objectUrl = asset ? URL.createObjectURL(asset.file) : undefined;
    if (objectUrl) player.src = objectUrl;
    else player.removeAttribute('src');
    player.load();
    render();
  }

  for (const event of ['play', 'pause', 'ended']) player.addEventListener(event, render);
  player.addEventListener('error', () => {
    status.textContent = 'No se pudo reproducir la pista. Prueba con un archivo MP3, WAV u OGG.';
  });
  choose.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    changing = true;
    status.textContent = '';
    render();
    try {
      const asset = await addMedia(file);
      library.set(asset.id, asset);
      setTrack(asset.id);
      save();
    } catch {
      status.textContent = 'No se pudo guardar la pista.';
    } finally {
      changing = false;
      render();
    }
  });
  playback.addEventListener('click', async () => {
    if (!player.paused) return player.pause();
    changing = true;
    status.textContent = '';
    render();
    try {
      const { audio, mix } = await getAudio();
      if (!gain) {
        gain = audio.createGain();
        gain.gain.value = Number(volume.value) / 100;
        audio.createMediaElementSource(player).connect(gain);
        gain.connect(mix);
        gain.connect(audio.destination);
      }
      await player.play();
    } catch {
      status.textContent = 'No se pudo iniciar la música.';
    } finally {
      changing = false;
      render();
    }
  });
  volume.addEventListener('input', () => {
    if (gain) gain.gain.value = Number(volume.value) / 100;
    save();
  });
  loop.addEventListener('change', () => {
    player.loop = loop.checked;
    save();
  });
  player.loop = loop.checked;

  return {
    serialize: () => ({ assetId, volume: Number(volume.value), loop: loop.checked }),
    restore(value) {
      if (!value) return;
      if (Number.isFinite(value.volume)) volume.value = value.volume;
      loop.checked = value.loop !== false;
      player.loop = loop.checked;
      setTrack(value.assetId);
    }
  };
}
