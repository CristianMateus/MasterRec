import { addMedia } from './project-store.mjs';

const $ = selector => document.querySelector(selector);
const client = crypto.randomUUID();
const permitted = /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|F(?:[1-9]|1[01]|1[3-9]|2[0-4]))$/;

export function createSoundboard({ request, getAudio, library, save }) {
  const playing = new Map();
  const buffers = new Map();
  const status = $('#sound-status');
  const arm = $('#sound-arm');
  const headphones = $('#sound-monitor');
  let slots = [];
  let monitor = true;
  let monitorGain;
  let conflicts = [];
  let timer;
  let polling = false;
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

  async function play(slot, privatePreview = false) {
    if (!privatePreview && slot.loop && playing.has(slot.id)) {
      stopSound(slot.id);
      return render();
    }
    const { audio, mix } = await getAudio();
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
  }

  async function action(callback) {
    try { await callback(); }
    catch (error) { status.textContent = error.message; }
  }

  function sync() {
    registration = registration.then(async () => {
      const bindings = timer ? slots.filter(slot => slot.binding).map(slot => ({ id: slot.id, ...slot.binding })) : [];
      const result = await request('hotkeys', 'POST', { client, bindings });
      conflicts = result.conflicts;
      after = 0;
      status.textContent = !timer ? '' : !bindings.length ? 'Asigna un atajo a un sonido.' :
        conflicts.length ? 'Uno o más atajos están ocupados.' : 'Atajos globales activos.';
      render();
    }).catch(error => { status.textContent = error.message; });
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
        if (timer) sync();
        render();
        save();
      });
      return row;
    }));
    arm.setAttribute('aria-pressed', Boolean(timer));
    arm.textContent = timer ? 'Desactivar atajos' : 'Activar atajos globales';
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
      if (slots.some(slot => slot !== bindingSlot && slot.binding?.key === event.code && slot.binding.modifiers === modifiers)) {
        status.textContent = 'Ese atajo ya está asignado a otro sonido.';
        return;
      }
      bindingSlot.binding = { key: event.code, modifiers };
    }
    bindingSlot = null;
    status.textContent = '';
    if (timer) sync();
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

  arm.addEventListener('click', () => void action(async () => {
    if (timer) { clearInterval(timer); timer = null; }
    else {
      await getAudio();
      timer = setInterval(async () => {
        if (polling || !slots.some(slot => slot.binding)) return;
        polling = true;
        try {
          const result = await request(`hotkeys?client=${client}&after=${after}`);
          if (!timer) return;
          for (const event of result.events) {
            after = Math.max(after, event.sequence);
            const slot = slots.find(item => item.id === event.id);
            if (slot) await action(() => play(slot));
          }
        } catch (error) { status.textContent = error.message; }
        finally { polling = false; }
      }, 140);
    }
    render();
    sync();
  }));

  $('#sound-stop').addEventListener('click', () => {
    for (const id of playing.keys()) stopSound(id);
    preview?.stop();
    preview = null;
    render();
  });
  headphones.addEventListener('click', () => {
    monitor = !monitor;
    if (monitorGain) monitorGain.gain.value = Number(monitor);
    headphones.setAttribute('aria-pressed', monitor);
    save();
  });
  return {
    serialize: () => ({ slots, monitor }),
    restore: stored => {
      slots = Array.isArray(stored) ? stored : stored?.slots ?? [];
      monitor = stored?.monitor ?? true;
      headphones.setAttribute('aria-pressed', monitor);
      render();
    }
  };
}
