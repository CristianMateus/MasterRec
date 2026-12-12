import { addMedia } from './project-store.mjs';

const $ = selector => document.querySelector(selector);
function clientId() {
  const key = 'masterrec-broadcast-hotkey-client';
  const id = sessionStorage.getItem(key) ?? crypto.randomUUID();
  sessionStorage.setItem(key, id);
  return id;
}

const client = clientId();
const permitted = /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|F(?:[1-9]|1[01]|1[3-9]|2[0-4]))$/;

export function createSoundboard({ request, getAudio, library, save }) {
  const playing = new Map();
  const buffers = new Map();
  const status = $('#sound-status');
  const arm = $('#sound-arm');
  const speaker = $('#sound-monitor');
  speaker.append($('#speaker-icon').content.cloneNode(true));
  let slots = [];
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

  function label(binding) {
    if (!binding) return 'Asignar atajo';
    return [binding.modifiers & 2 && 'Ctrl', binding.modifiers & 1 && 'Alt', binding.modifiers & 4 && 'Shift',
      binding.key.replace(/^(Key|Digit)/, '').replace('Numpad', 'Num ')].filter(Boolean).join('+');
  }

  function stopSound(id) {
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
    const { audio, mix } = await readyAudio();
    const file = library.get(slot.asset)?.file;
    if (!file) throw new Error('El archivo de este sonido no está disponible.');
    if (!buffers.has(slot.asset)) {
      const decoded = file.arrayBuffer().then(data => audio.decodeAudioData(data));
      decoded.catch(() => buffers.delete(slot.asset));
      buffers.set(slot.asset, decoded);
    }
    const buffer = await buffers.get(slot.asset);
    if (!slots.includes(slot)) return;
    const node = audio.createBufferSource();
    const gain = audio.createGain();
    node.buffer = buffer;
    node.loop = slot.loop && !privatePreview;
    gain.gain.value = slot.volume / 100;
    node.connect(gain);
    if (privatePreview) {
      gain.connect(audio.destination);
      preview?.stop();
      preview = node;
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
      gain.disconnect();
      if (preview === node) preview = null;
      if (playing.get(slot.id)?.node === node) {
        playing.delete(slot.id);
        render();
      }
    };
    node.start();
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

  function sync() {
    registration = registration.then(async () => {
      const bindings = enabled ? shortcuts().filter(slot => slot.binding).map(slot => ({ id: slot.id, ...slot.binding })) : [];
      const wasRegistered = registered;
      syncing = true;
      registered = false;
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
      } catch (error) { status.textContent = error.message; }
      finally { syncing = false; render(); }
    });
  }

  function render() {
    const template = $('#sound-template');
    $('#sound-slots').replaceChildren(...slots.map(slot => {
      const row = template.content.firstElementChild.cloneNode(true);
      const input = key => row.querySelector(`[data-sound="${key}"]`);
      input('name').value = slot.name;
      input('name').addEventListener('change', event => { slot.name = event.target.value.trim() || slot.name; save(); });
      input('volume').value = slot.volume;
      input('volume').addEventListener('input', event => {
        slot.volume = Number(event.target.value);
        const item = playing.get(slot.id);
        if (item) item.gain.gain.value = slot.volume / 100;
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
      input('remove').addEventListener('click', () => {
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
    arm.disabled = !assigned;
    arm.setAttribute('aria-pressed', enabled && registered && conflicts.length < shortcuts().filter(slot => slot.binding).length);
    arm.textContent = enabled && registered ? 'Desactivar atajos' : 'Activar atajos globales';
  }

  document.addEventListener('keydown', event => {
    if (!bindingSlot) return;
    const modifiers = (event.altKey ? 1 : 0) | (event.ctrlKey ? 2 : 0) | (event.shiftKey ? 4 : 0);
    if (!permitted.test(event.code) && !['Escape', 'Backspace'].includes(event.code)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.code === 'Escape') {
      bindingSlot = null;
      return render();
    }
    if (event.code === 'Backspace') bindingSlot.binding = null;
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

  $('#add-sound').addEventListener('click', () => $('#sound-file').click());
  $('#sound-file').addEventListener('change', event => void action(async () => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    if (slots.length >= 64) throw new Error('Puedes guardar hasta 64 sonidos.');
    const asset = await addMedia(file);
    library.set(asset.id, asset);
    slots.push({ id: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, ''), asset: asset.id, volume: 70, loop: false, binding: null });
    render();
    save();
  }));

  arm.addEventListener('click', () => {
    enabled = !(enabled && registered);
    if (enabled) void getAudio().catch(() => {});
    render();
    sync();
    save();
  });

  $('#sound-stop').addEventListener('click', () => {
    for (const id of playing.keys()) stopSound(id);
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
    serialize: () => ({ slots, monitor, enabled }),
    restore: stored => {
      slots = Array.isArray(stored) ? stored : stored?.slots ?? [];
      monitor = stored?.monitor ?? true;
      enabled = stored?.enabled ?? true;
      speaker.setAttribute('aria-pressed', monitor);
      render();
      // The direction editor calls controls() after both lists have been restored.
    }
  };
}
