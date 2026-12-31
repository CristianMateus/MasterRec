import { trackPeak } from './audio-peaks.mjs';
import { confirmAction } from './dialogs.mjs';
import { addMedia } from './project-store.mjs';
import { audioWave } from './audio-wave.mjs';
import { trimButton, trimMedia } from './audio-trim.mjs';

export function createBackgroundMusic({ library, getAudio, save, onPlayback = () => {} }) {
  const input = document.querySelector('#music-file');
  const choose = document.querySelector('#music-choose');
  const track = document.querySelector('#music-track');
  const playback = document.querySelector('#music-play');
  const list = document.querySelector('#music-list');
  const volume = document.querySelector('#music-volume');
  const loop = document.querySelector('#music-loop');
  const shuffle = document.querySelector('#music-shuffle');
  const status = document.querySelector('#music-status');
  const players = new Map();
  function updatePlayback() {
    for (const entry of players.values()) {
      if (entry.playing && entry.scene.music.volume > 0) return onPlayback(true);
    }
    onPlayback(false);
  }
  let active;
  volume.before(audioWave(() => active?.gain));
  let routes = new Map();

  function render() {
    if (!active) return;
    const asset = library.get(active.trackId);
    track.textContent = asset?.name ?? 'Esta escena no tiene pistas activas.';
    playback.textContent = active.player.paused ? 'Reproducir música' : 'Pausar música';
    playback.disabled = !asset || active.importing || active.starting;
    choose.disabled = Boolean(active.importing);
    volume.value = active.scene.music.volume;
    loop.checked = active.scene.music.loop;
    shuffle.checked = active.scene.music.shuffle;
    status.textContent = active.error ?? '';
  }

  function enabledTracks(entry) {
    return entry.scene.music.tracks.filter(track => track.enabled && library.has(track.id));
  }

  function nextTrack(entry, restart = false) {
    const { music } = entry.scene;
    const enabled = enabledTracks(entry);
    if (music.shuffle) {
      if (restart) entry.played.clear();
      let remaining = enabled.filter(track => !entry.played.has(track.id));
      if (!remaining.length && music.loop) {
        entry.played.clear();
        remaining = enabled.length > 1 ? enabled.filter(track => track.id !== entry.trackId) : enabled;
      }
      return remaining[Math.floor(Math.random() * remaining.length)]?.id;
    }
    if (restart || !entry.trackId) return enabled[0]?.id;
    const index = music.tracks.findIndex(track => track.id === entry.trackId);
    return music.tracks.slice(index + 1).find(track => enabled.includes(track))?.id ??
      (music.loop ? enabled[0]?.id : undefined);
  }

  function renderList() {
    if (!active) return;
    const entry = active;
    list.replaceChildren(...entry.scene.music.tracks.map(item => {
      const asset = library.get(item.id);
      const row = document.createElement('li');
      row.className = 'music-item';
      row.dataset.current = String(item.id === entry.trackId);
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = item.enabled;
      checkbox.disabled = !asset;
      const name = document.createElement('span');
      name.textContent = asset?.name ?? 'Archivo no disponible';
      name.title = name.textContent;
      label.append(checkbox, name);
      checkbox.addEventListener('change', () => {
        item.enabled = checkbox.checked;
        playlistChanged(entry);
        save();
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Quitar';
      remove.setAttribute('aria-label', `Quitar ${name.textContent}`);
      remove.addEventListener('click', async () => {
        if (!await confirmAction('¿Quitar «'+name.textContent+'» de la lista de música?')) return;
        entry.scene.music.tracks = entry.scene.music.tracks.filter(track => track !== item);
        playlistChanged(entry);
        renderList();
        save();
      });
      row.append(label, trimButton(asset?.file, item.trim, value => {
        item.trim = value;
        if (entry.track === item) trimMedia(entry.player, value, false, entry.advance);
        save();
      }), remove);
      return row;
    }));
  }

  function setTrack(entry, id, track = entry.scene.music.tracks.find(item => item.id === id)) {
    const { player } = entry;
    entry.revision++;
    entry.starting = false;
    player.pause();
    if (entry.url) URL.revokeObjectURL(entry.url);
    entry.trackId = id;
    entry.track = track;
    entry.finished = false;
    entry.error = '';
    const asset = library.get(id);
    entry.url = asset ? URL.createObjectURL(asset.file) : undefined;
    if (entry.url) player.src = entry.url;
    else player.removeAttribute('src');
    player.load();
    trimMedia(player, track?.trim, false, entry.advance);
    if (entry === active) renderList();
  }

  function playlistChanged(entry) {
    const enabled = enabledTracks(entry);
    if (!enabled.some(track => track.id === entry.trackId)) {
      const wasPlaying = !entry.player.paused || entry.starting;
      setTrack(entry, nextTrack(entry, true));
      if (wasPlaying) void play(entry);
    }
    render();
  }

  function musicFor(scene) {
    let entry = players.get(scene);
    if (entry) return entry;
    scene.music ??= {};
    scene.music.tracks ??= scene.music.assetId ? [{ id: scene.music.assetId, enabled: true }] : [];
    delete scene.music.assetId;
    scene.music.volume ??= 25;
    scene.music.loop ??= true;
    scene.music.shuffle ??= false;
    const player = new Audio();
    entry = { scene, player, revision: 0, destinations: new Set(), played: new Set() };
    players.set(scene, entry);
    for (const event of ['play', 'pause']) player.addEventListener(event, render);
    for (const event of ['playing', 'pause', 'waiting', 'ended', 'emptied', 'error']) {
      player.addEventListener(event, () => {
        entry.playing = event === 'playing';
        updatePlayback();
      });
    }
    entry.advance = () => {
      const id = nextTrack(entry);
      if (id) {
        setTrack(entry, id);
        void play(entry);
      } else {
        entry.finished = true;
        render();
      }
    };
    player.addEventListener('ended', entry.advance);
    player.addEventListener('error', () => {
      entry.error = 'No se pudo reproducir la pista. Prueba con un archivo MP3, WAV u OGG.';
      render();
    });
    setTrack(entry, nextTrack(entry, true));
    return entry;
  }

  function connect(entry) {
    if (!entry.gain) return;
    const outputs = new Set(routes.get(entry.scene));
    if (entry === active) outputs.add(entry.audio.destination);
    for (const output of entry.destinations) if (!outputs.has(output)) entry.gain.disconnect(output);
    for (const output of outputs) if (!entry.destinations.has(output)) entry.gain.connect(output);
    entry.destinations = outputs;
  }

  async function play(entry) {
    if (!entry.url || entry.starting) return;
    const revision = ++entry.revision;
    entry.starting = true;
    entry.error = '';
    render();
    try {
      const { audio } = await getAudio();
      if (entry.revision !== revision || !players.has(entry.scene)) return;
      if (!entry.gain) {
        entry.audio = audio;
        entry.gain = audio.createGain();
        entry.gain.gain.value = entry.scene.music.volume / 100;
        entry.source = audio.createMediaElementSource(entry.player);
        entry.source.connect(entry.gain);
        entry.stopPeak = trackPeak(entry.gain, 'Música · ' + entry.scene.name);
      }
      connect(entry);
      await entry.player.play();
      if (entry.revision === revision) entry.played.add(entry.trackId);
    } catch {
      if (entry.revision === revision) entry.error = 'No se pudo iniciar la música.';
    } finally {
      if (entry.revision === revision) entry.starting = false;
      render();
    }
  }

  function releaseUnused() {
    for (const [scene, entry] of players) {
      if (entry === active || routes.has(scene)) {
        connect(entry);
      } else {
        entry.revision++;
        entry.player.pause();
        entry.source?.disconnect();
        entry.stopPeak?.();
        entry.gain?.disconnect();
        if (entry.url) URL.revokeObjectURL(entry.url);
        entry.player.removeAttribute('src');
        entry.player.load();
        players.delete(scene);
      }
    }
    updatePlayback();
  }

  choose.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const files = [...input.files];
    input.value = '';
    const entry = active;
    if (!files.length || !entry) return;
    entry.importing = true;
    entry.error = '';
    render();
    try {
      let failed = 0;
      for (const file of files) {
        try {
          const asset = await addMedia(file);
          library.set(asset.id, asset);
          entry.scene.music.tracks.push({ id: asset.id, enabled: true });
        } catch { failed++; }
      }
      const current = players.get(entry.scene);
      if (current) {
        playlistChanged(current);
        if (failed) current.error = 'No se pudieron guardar todas las pistas.';
        if (current === active) renderList();
      }
      save();
    } finally {
      entry.importing = false;
      render();
    }
  });
  playback.addEventListener('click', () => {
    if (active.player.paused) {
      if (active.finished) setTrack(active, nextTrack(active, true));
      void play(active);
    }
    else active.player.pause();
  });
  volume.addEventListener('input', () => {
    active.scene.music.volume = Number(volume.value);
    if (active.gain) active.gain.gain.value = active.scene.music.volume / 100;
    updatePlayback();
    save();
  });
  loop.addEventListener('change', () => {
    active.scene.music.loop = loop.checked;
    save();
  });
  shuffle.addEventListener('change', () => {
    active.scene.music.shuffle = shuffle.checked;
    active.played.clear();
    if (!active.player.paused) active.played.add(active.trackId);
    else setTrack(active, nextTrack(active, true));
    render();
    save();
  });

  return {
    take(id, trim) {
      if (!active) return;
      if (id === 'pause') {
        active.revision++;
        active.starting = false;
        active.player.pause();
        render();
      } else if (library.get(id)?.type.startsWith('audio/')) {
        setTrack(active,id,{trim});
        void play(active);
      }
    },
    activate(scene) {
      const continuePlaying = active && !active.player.paused;
      active = musicFor(scene);
      if (continuePlaying && active.player.paused) void play(active);
      render();
      renderList();
    },
    setRoutes(next) {
      routes = next;
      releaseUnused();
    }
  };
}
