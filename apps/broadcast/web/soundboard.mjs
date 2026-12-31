import { trackPeak } from './audio-peaks.mjs';
import { confirmAction } from './dialogs.mjs';
import { interval, trimButton } from './audio-trim.mjs';
import { addMedia } from './project-store.mjs';
import { audioWave } from './audio-wave.mjs';

const $ = selector => document.querySelector(selector);
function clientId() {
  const key = 'masterrec-broadcast-hotkey-client';
  const id = sessionStorage.getItem(key) ?? crypto.randomUUID();
  sessionStorage.setItem(key, id);
  return id;
}

const client = clientId();
const permitted = /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|F(?:[1-9]|1[01]|1[3-9]|2[0-4]))$/;

export function createSoundboard({ request, getAudio, library, save, avatarControls }) {
  const playing = new Map();
  let previewSignal;
  const buffers = new Map();
  const cuts = new WeakMap();
  const status = $('#sound-status');
  const arm = $('#sound-arm');
  const speaker = $('#sound-monitor');
  speaker.append($('#speaker-icon').content.cloneNode(true));
  let slots = [];
  let recent = [];
  let cues = [];
  let runCue;
  let renderBinding;
  const shortcuts = () => [...slots, ...cues];
  let monitor = true;
  let enabled = true;
  let monitorGain;
  let conflicts = [];
  let timer;
  let polling = false;
  let registered = false;
  let syncing = false;
  let after = 0;
  let bindingSlot;
  let preview;
  let registration = Promise.resolve();
  let retryTimer;
  let revision = 0;

  function label(binding) {
    if (!binding) return 'Asignar atajo';
    return [binding.modifiers & 2 && 'Ctrl', binding.modifiers & 1 && 'Alt', binding.modifiers & 4 && 'Shift',
      binding.key.replace(/^(Key|Digit)/, '').replace('Numpad', 'Num ')].filter(Boolean).join('+');
  }

  const effects = new Map();
  let audition;
  let generation = 0;
  function stopSound(id) {
    effects.get(id)?.();
    effects.delete(id);
    if (audition?.id === id) {
      audition.cancel();
      audition = null;
    }
    const item = playing.get(id);
    if (item) {
      playing.delete(id);
      item.node.stop();
    }
  }

  async function readyAudio() {
    let timer;
    try {
      return await Promise.race([getAudio(), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Haz clic una vez en Broadcast para habilitar el audio.')), 1800);
      })]);
    } finally { clearTimeout(timer); }
  }

  async function play(slot, privatePreview = false) {
    if (!privatePreview && slot.loop && playing.has(slot.id)) {
      stopSound(slot.id);
      render();
      return 'stopped';
    }
    const started = generation;
    const { audio, mix } = await readyAudio();
    if (started !== generation || !slots.includes(slot)) return;
    const file = library.get(slot.asset)?.file;
    if (!file) throw new Error('El archivo de este sonido no está disponible.');
    if (!buffers.has(slot.asset)) {
      const decoded = file.arrayBuffer().then(data => audio.decodeAudioData(data));
      decoded.catch(() => buffers.delete(slot.asset));
      buffers.set(slot.asset, decoded);
    }
    const buffer = await buffers.get(slot.asset);
    if (started !== generation || !slots.includes(slot)) return;
    const node = audio.createBufferSource();
    const gain = audio.createGain();
    if (slot.trim && !cuts.has(slot.trim)) {
      // A bounded buffer also keeps the end correct when loop is toggled mid-play.
      const { start, end } = interval(slot.trim, buffer.duration);
      const first = Math.floor(start * buffer.sampleRate);
      const last = Math.ceil(end * buffer.sampleRate);
      const slice = audio.createBuffer(buffer.numberOfChannels, last - first, buffer.sampleRate);
      for (let c = 0; c < buffer.numberOfChannels; c++) {
        slice.copyToChannel(buffer.getChannelData(c).subarray(first, last), c);
      }
      cuts.set(slot.trim, slice);
    }
    node.buffer = cuts.get(slot.trim) ?? buffer;
    node.loop = slot.loop && !privatePreview;
    gain.gain.value = slot.volume / 100;
    node.connect(gain);
    const stopPeak = privatePreview ? null : trackPeak(gain, slot.name);
    if (privatePreview) {
      gain.connect(audio.destination);
      preview?.stop();
      audition?.cancel();
      audition = null;
      preview = node;
      previewSignal = { id: slot.id, node, gain };
    } else {
      gain.connect(mix);
      if (!monitorGain) {
        monitorGain = audio.createGain();
        monitorGain.gain.value = Number(monitor);
        monitorGain.connect(audio.destination);
      }
      gain.connect(monitorGain);
      stopSound(slot.id);
      playing.set(slot.id, { node, gain });
    }
    node.onended = () => {
      node.disconnect();
      stopPeak?.();
      gain.disconnect();
      if (preview === node) preview = null;
      if (previewSignal?.node === node) previewSignal = null;
      if (playing.get(slot.id)?.node === node) {
        playing.delete(slot.id);
        render();
      }
    };
    node.start();
    if (slot.piece) {
      const cancel = avatarControls.showPiece(slot.piece, slot.seconds, privatePreview);
      if (!cancel) status.textContent = 'Conecta Avatar Capture para ver el accesorio.';
      else if (privatePreview) audition = { id: slot.id, cancel };
      else effects.set(slot.id, cancel);
    }
    if (!privatePreview && slot.reaction) avatarControls.react(slot.reaction);
    if (!privatePreview) render();
    return 'playing';
  }

  async function action(callback) {
    try { await callback(); }
    catch (error) { status.textContent = error.message; }
  }

  async function poll() {
    if (!registered || syncing || polling) return;
    polling = true;
    try {
      const result = await request(`hotkeys?client=${client}&after=${after}`);
      if (!enabled || !registered || syncing) return;
      if (!result.active) {
        registered = false;
        sync();
        return;
      }
      for (const event of result.events) {
        after = Math.max(after, event.sequence);
        const cue = cues.find(item => item.id === event.id);
        if (cue) {
          runCue(cue);
          continue;
        }
        const slot = slots.find(item => item.id === event.id);
        if (!slot) continue;
        await action(async () => {
          const outcome = await play(slot);
          if (outcome === 'stopped') status.textContent = `Atajo ${label(slot.binding)} · Detenido: ${slot.name}.`;
          if (outcome === 'playing') {
            const detail = slot.volume === 0 ? ' El volumen está en cero.' : !monitor ? ' La escucha en el computador está apagada.' : '';
            status.textContent = `Atajo ${label(slot.binding)} · Reproduciendo: ${slot.name}.${detail}`;
          }
        });
      }
    } catch (error) { status.textContent = error.message; }
    finally { polling = false; }
  }

  function sync(attempt = 0) {
    clearTimeout(retryTimer);
    const version = ++revision;
    registration = registration.then(async () => {
      if (version !== revision) return;
      const bindings = enabled ? shortcuts().filter(slot => slot.binding).map(slot => ({ id: slot.id, ...slot.binding })) : [];
      const wasRegistered = registered;
      syncing = true;
      registered = false;
      if (bindings.length) status.textContent = 'Registrando atajos en Windows…';
      render();
      try {
        const result = bindings.length || wasRegistered ? await request('hotkeys', 'POST', { client, bindings }) : { conflicts: [] };
        conflicts = result.conflicts;
        after = 0;
        registered = bindings.length > 0;
        if (registered && !timer) timer = setInterval(poll, 140);
        else if (!registered && timer) { clearInterval(timer); timer = null; }
        status.textContent = !enabled ? 'Atajos globales en pausa.' : !bindings.length ? '' : conflicts.length ?
          `Windows no pudo registrar ${shortcuts().filter(slot => conflicts.includes(slot.id)).map(slot => label(slot.binding)).join(', ')}. Puede estar ocupado por otra app.` :
          'Atajos globales activos.';
      } catch (error) {
        if (version !== revision) return;
        clearInterval(timer);
        timer = null;
        conflicts = [];
        const transient = error.status === 503 || error.name === 'TimeoutError' || error instanceof TypeError;
        if (bindings.length && transient && attempt < 3) {
          status.textContent = error.message + ' Reintentando…';
          retryTimer = setTimeout(() => sync(attempt + 1), 1000 * 2 ** attempt);
        } else {
          status.textContent = error.message + (bindings.length ? ' Pulsa «Activar atajos globales» para reintentar.' : '');
        }
      }
      finally { syncing = false; render(); }
    });
  }

  function render() {
    const template = $('#sound-template');
    $('#sound-slots').replaceChildren(...slots.map(slot => {
      const row = template.content.firstElementChild.cloneNode(true);
      const input = key => row.querySelector(`[data-sound="${key}"]`);
      const piece = input('piece');
      const seconds = input('seconds');
      piece.value = slot.piece || '';
      slot.piece = piece.value || '';
      slot.seconds = Number.isFinite(slot.seconds) ? Math.min(60, Math.max(0.1, slot.seconds)) : 3;
      seconds.value = slot.seconds;
      function updatePiece() {
        seconds.disabled = input('hint').hidden = !piece.value;
        input('preview').textContent = piece.value ? 'Probar en privado' : 'Escuchar en privado';
      }
      piece.onchange = () => { slot.piece = piece.value; updatePiece(); save(); };
      seconds.onchange = () => {
        slot.seconds = Math.max(0.1, Math.min(60, Math.round((seconds.valueAsNumber || 3) * 10) / 10));
        seconds.value = slot.seconds;
        save();
      };
      updatePiece();
      input('name').value = slot.name;
      avatarControls.options(input('reaction'), slot.reaction);
      input('reaction').onchange = event => { slot.reaction = event.target.value; save(); };
      input('name').addEventListener('change', event => { slot.name = event.target.value.trim() || slot.name; save(); });
      input('volume').value = slot.volume;
      input('volume').before(audioWave(() => previewSignal?.id === slot.id ? previewSignal.gain : playing.get(slot.id)?.gain));
      input('volume').addEventListener('input', event => {
        slot.volume = Number(event.target.value);
        const item = playing.get(slot.id);
        if (item) item.gain.gain.value = slot.volume / 100;
        if (previewSignal?.id === slot.id) previewSignal.gain.gain.value = slot.volume / 100;
        save();
      });
      input('loop').checked = slot.loop;
      input('loop').addEventListener('change', event => {
        slot.loop = event.target.checked;
        const item = playing.get(slot.id);
        if (item) item.node.loop = slot.loop;
        save();
      });
      input('key').textContent = bindingSlot === slot ? 'Pulsa el atajo…' : label(slot.binding);
      input('key').setAttribute('aria-invalid', conflicts.includes(slot.id));
      input('key').addEventListener('click', event => {
        void getAudio().catch(() => {});
        bindingSlot = slot;
        event.currentTarget.textContent = 'Pulsa el atajo…';
        status.textContent = 'Mayús con Ctrl o Alt es opcional. Esc cancela y Retroceso borra el atajo.';
      });
      input('play').textContent = playing.has(slot.id) && slot.loop ? 'Detener' : 'Reproducir';
      input('play').addEventListener('click', () => void action(() => play(slot)));
      input('preview').addEventListener('click', () => void action(() => play(slot, true)));
      input('preview').after(trimButton(library.get(slot.asset)?.file, slot.trim, value => {
        slot.trim = value;
        save();
      }, buffers.has(slot.asset) ? () => buffers.get(slot.asset) : undefined));
      input('change').onclick = () => choose(slot);
      input('remove').addEventListener('click', async () => {
        if (!await confirmAction('¿Quitar este sonido y su atajo?') || !slots.includes(slot)) return;
        stopSound(slot.id);
        slots.splice(slots.indexOf(slot), 1);
        if (!slots.some(item => item.asset === slot.asset)) buffers.delete(slot.asset);
        if (bindingSlot === slot) bindingSlot = null;
        sync();
        render();
        save();
      });
      return row;
    }));
    renderBinding?.();
    const assigned = shortcuts().some(slot => slot.binding);
    arm.disabled = !assigned || syncing;
    arm.setAttribute('aria-pressed', enabled && registered && conflicts.length < shortcuts().filter(slot => slot.binding).length);
    arm.textContent = syncing ? 'Actualizando atajos…' : enabled && registered ? 'Desactivar atajos' : 'Activar atajos globales';
  }

  document.addEventListener('keydown', async event => {
    if (!bindingSlot || document.querySelector('.studio-question[open]')) return;
    const modifiers = (event.altKey ? 1 : 0) | (event.ctrlKey ? 2 : 0) | (event.shiftKey ? 4 : 0);
    if (!permitted.test(event.code) && !['Escape', 'Backspace'].includes(event.code)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.code === 'Escape') {
      bindingSlot = null;
      return render();
    }
    if (event.code === 'Backspace') {
      const target=bindingSlot;
      if (target.binding && (!await confirmAction('¿Quitar este atajo global?') || target!==bindingSlot)) return;
      target.binding=null;
    }
    else {
      if (event.metaKey || (!(modifiers & 3) && (modifiers || !/^(F|Numpad)/.test(event.code)))) {
        status.textContent = 'Usa Ctrl o Alt con una tecla, una tecla de función o una tecla del teclado numérico.';
        return;
      }
      if (shortcuts().some(slot => slot !== bindingSlot && slot.binding?.key === event.code && slot.binding.modifiers === modifiers)) {
        status.textContent = 'Ese atajo ya está asignado a otro control.';
        return;
      }
      if (!bindingSlot.binding && shortcuts().filter(slot => slot.binding).length >= 64) {
        status.textContent = 'Límite de 64 atajos globales.';
        return;
      }
      enabled = true;
      bindingSlot.binding = { key: event.code, modifiers };
    }
    bindingSlot = null;
    status.textContent = '';
    sync();
    render();
    save();
  }, true);

  const picker = $('#sound-picker');
  const options = $('#sound-options');
  const history = $('#sound-recent');
  const search = $('#sound-search');
  const feedback = $('#sound-feedback');
  let target;
  let pending;

  function choose(slot) {
    bindingSlot = null;
    target = slot;
    $('#sound-heading').textContent = slot ? 'Cambiar sonido · ' + slot.name : 'Añadir sonido';
    search.value = '';
    listSounds();
    feedback.textContent = '';
    options.disabled = false;
    picker.showModal();
    if (history.querySelector('button')) search.focus();
    else $('#sound-local').focus();
  }

  function listSounds() {
    const normalize = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const query = normalize(search.value.trim());
    const assets = recent.map(id => library.get(id));
    const others = [...library.values()].filter(asset => !recent.includes(asset.id)
      && asset.usage !== 'wheel' && (asset.usage === 'soundboard' || asset.type?.startsWith('audio/')));
    history.replaceChildren();
    for (const [label, items] of [['Recientes', assets], ['Otros audios de la biblioteca', others]]) {
      const heading = document.createElement('strong');
      heading.textContent = label;
      for (const asset of items) {
        if (!asset?.file || asset.id === target?.asset) continue;
        const alias = slots.find(item => item.asset === asset.id)?.name;
        const title = alias && alias !== asset.name.replace(/\.[^.]+$/, '') ? alias + ' · ' + asset.name : asset.name;
        if (!normalize(title).includes(query)) continue;
        if (!heading.parentNode) history.append(heading);
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = title;
        button.onclick = () => void assign(asset);
        history.append(button);
      }
    }
    if (!history.childElementCount) history.textContent = query ? 'Sin coincidencias en la biblioteca.' : 'Sin otros sonidos guardados.';
    history.scrollTop = 0;
  }

  async function assign(asset, file) {
    if (pending || !picker.open) return;
    pending = new AbortController();
    const { signal } = pending;
    options.disabled = true;
    feedback.textContent = 'Preparando sonido…';
    try {
      if (!target && slots.length >= 64) throw new Error('Puedes guardar hasta 64 sonidos.');
      const source = asset?.file ?? file;
      const { audio } = await readyAudio();
      signal.throwIfAborted();
      const buffer = await (buffers.get(asset?.id) ?? audio.decodeAudioData(await source.arrayBuffer()));
      signal.throwIfAborted();
      if (!picker.open) return;
      if (!asset) {
        asset = await addMedia(source, 'soundboard');
        library.set(asset.id, asset);
        signal.throwIfAborted();
        if (!picker.open) return;
      }
      const name = asset.name.replace(/\.[^.]+$/, '').slice(0, 100) || 'Efecto';
      if (target) {
        const index = slots.indexOf(target);
        if (index < 0) throw new Error('El sonido ya no existe.');
        stopSound(target.id);
        const custom = target.name !== library.get(target.asset)?.name.replace(/\.[^.]+$/, '').slice(0, 100);
        slots[index] = { ...target, trim: undefined, asset: asset.id, name: custom ? target.name : name };
        if (!slots.some(item => item.asset === target.asset)) buffers.delete(target.asset);
      } else {
        slots.push({ id: crypto.randomUUID(), name, asset: asset.id, volume: 70, loop: false, binding: null });
      }
      buffers.set(asset.id, Promise.resolve(buffer));
      recent = [asset.id, ...recent.filter(id => id !== asset.id)].slice(0, 32);
      render();
      save();
      picker.close();
      if (!target) $('#sound-slots').scrollLeft = $('#sound-slots').scrollWidth;
    } catch (error) {
      if (signal.aborted) return;
      feedback.textContent = error.name === 'EncodingError' ? 'El archivo no contiene audio compatible.' : error.message;
    } finally {
      if (!signal.aborted) {
        pending.abort();
        pending = null;
        options.disabled = false;
      }
    }
  }

  picker.onclose = () => {
    pending?.abort();
    pending = null;
  };
  $('#sound-close').onclick = () => picker.close();
  $('#add-sound').onclick = () => choose();
  search.oninput = listSounds;
  $('#sound-local').onclick = () => $('#sound-file').click();
  $('#sound-file').onchange = event => {
    const [file] = event.target.files;
    event.target.value = '';
    if (file) void assign(null, file);
  };

  arm.addEventListener('click', () => {
    enabled = !(enabled && registered);
    if (enabled) void getAudio().catch(() => {});
    render();
    sync();
    save();
  });

  $('#sound-stop').addEventListener('click', () => {
    generation++;
    for (const id of new Set([...playing.keys(), ...effects.keys()])) stopSound(id);
    audition?.cancel();
    audition = null;
    preview?.stop();
    preview = null;
    render();
  });
  speaker.addEventListener('click', () => {
    monitor = !monitor;
    if (monitorGain) monitorGain.gain.value = Number(monitor);
    speaker.setAttribute('aria-pressed', monitor);
    save();
  });
  return {
    async playOnce(id) {
      const slot = slots.find(item => item.id === id && !item.loop);
      return !!slot && await play(slot) === 'playing';
    },
    controls(items, run, refresh) {
      cues = items;
      runCue = run;
      renderBinding = refresh;
      if (bindingSlot && !shortcuts().includes(bindingSlot)) bindingSlot = null;
      render();
      sync();
    },
    bind(item) { bindingSlot = item; render(); },
    binding(item) {
      if (bindingSlot === item) return 'Pulsa el atajo…';
      return label(item.binding) + (conflicts.includes(item.id) ? ' · Ocupado' : '');
    },
    serialize: () => ({ slots, monitor, enabled, recent }),
    restore: stored => {
      slots = Array.isArray(stored) ? stored : stored?.slots ?? [];
      recent = [...new Set([...(Array.isArray(stored?.recent) ? stored.recent : []),
        ...slots.map(slot => slot.asset).reverse()])].filter(id => library.has(id)).slice(0, 32);
      monitor = stored?.monitor ?? true;
      enabled = stored?.enabled ?? true;
      speaker.setAttribute('aria-pressed', monitor);
      render();
      // The direction editor calls controls() after both lists have been restored.
    }
  };
}
