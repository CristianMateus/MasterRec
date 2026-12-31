export async function connectAvatar(request) {
  const peer = new RTCPeerConnection({ iceServers: [] });
  const stream = new MediaStream();
  peer.addEventListener('track', ({ track }) => { if (track.kind === 'video') stream.addTrack(track); });
  peer.addTransceiver('video', { direction: 'recvonly' });
  try {
    const channel = peer.createDataChannel('avatar-controls-v1', { maxPacketLifeTime: 500 });
    await peer.setLocalDescription(await peer.createOffer());
    await waitForIce(peer);
    const { port, id } = await request('avatar-link/offer', 'POST', peer.localDescription);
    const start = performance.now();
    for (let answer; !answer;) {
      if (performance.now() - start > 7000) throw new Error('Avatar Studio no respondió a tiempo.');
      ({ answer } = await request(`avatar-link/${port}/${id}`));
      if (answer) await peer.setRemoteDescription(answer);
      else await new Promise(resolve => setTimeout(resolve, 220));
    }
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('No llegó video de Avatar Studio.')), 4500);
      const check = () => {
        if (!stream.getVideoTracks().length || peer.connectionState !== 'connected') return;
        clearTimeout(timer);
        resolve();
      };
      stream.addEventListener('addtrack', check);
      peer.addEventListener('connectionstatechange', check);
      check();
    });
    return { stream, peer, channel };
  } catch (error) {
    peer.close();
    throw error;
  }
}

export function createAvatarControls() {
  const panel = document.querySelector('#avatar-controls');
  const status = panel.querySelector('#avatar-status');
  const center = panel.querySelector('#avatar-center');
  const stop = panel.querySelector('#avatar-stop');
  const labels = new Map([['zoom', 'Zoom'], ['celebrate', 'Celebrar'], ['angry', 'Enojo'],
    ['crash', 'Choque'], ['burst', 'Ráfaga'], ['popcorn', 'Palomitas'], ['gaming', 'Jugar PS5'],
    ['damn', 'DAMN.'], ['laptop', 'Laptop'],
    ['wave', 'Saludar'], ['nod', 'Asentir'], ['shake', 'Negar']]);
  const buttons = new Map();
  const links = new Map();
  let musicPlaying = false;
  let active;
  let hasAvatar = false;
  let pending;
  const base = panel.querySelector('#avatar-base');
  const background = panel.querySelector('#avatar-background');
  background.onchange = () => send(active,'background:' + background.value);
  let backgroundList;
  const character = panel.querySelector('#avatar-character');
  const keep = panel.querySelector('#avatar-keep');
  const owner = panel.querySelector('#avatar-owner');
  const characters = [...document.querySelector('#ep-character').options].filter(option => option.value);
  character.replaceChildren(...characters.map(option => new Option(option.text, option.value)));
  character.onchange = () => send(active, 'character:' + character.value);
  const cats = ['cat', 'cat2'].map((name, i) => {
    const input = panel.querySelector('#avatar-' + name);
    input.onchange = () => send(active, 'cat:' + (i + 1) + ':' + Number(input.checked));
    return input;
  });
  const graphic = panel.querySelector('#avatar-graphic');
  const graphics = { avatar: 'Avatar', cat: 'Gato 1', cat2: 'Gato 2', cheems: 'Cheems',
    christmas: 'Luces', carpet: 'Alfombra', coffee: 'Mesa de café', fireplace: 'Chimenea',
    candle: 'Mesa con vela', television: 'Televisor', retroTV: 'Televisor retro' };
  for (const [key, name] of Object.entries(graphics)) graphic.add(new Option(name, key));
  const axes = ['flipX', 'flipY'];
  function syncGraphics() {
    const state = active?.state;
    panel.querySelector('#avatar-cats').hidden = !cats.every((input, i) => typeof state?.cats?.[i] === 'boolean');
    cats.forEach((input, i) => { input.checked = state?.cats?.[i] === true; });
    const flips = state?.flips?.[graphic.value];
    panel.querySelector('#avatar-flips').hidden = !axes.every(axis => typeof flips?.[axis] === 'boolean');
    for (const axis of axes) panel.querySelector('#avatar-' + axis).checked = flips?.[axis] === true;
  }
  graphic.onchange = syncGraphics;
  for (const axis of axes) {
    const input = panel.querySelector('#avatar-' + axis);
    input.onchange = () => send(active, 'flip:' + graphic.value + ':' + axis + ':' + Number(input.checked));
  }
  const celestial = panel.querySelector('#avatar-celestial');
  const power = panel.querySelector('#avatar-power');
  const mode = power.querySelector('#avatar-mode');
  const sequence = panel.querySelector('#avatar-sequence');
  const enabled = panel.querySelector('#avatar-enabled');
  sequence.onchange = () => send(active, 'sequence:' + sequence.value);
  enabled.onchange = () => send(active, 'enabled:' + Number(enabled.checked));
  function sequenceOptions(select, names) {
    if (select.length === names.length && names.every((name, i) => select.options[i].text === name)) return;
    select.replaceChildren(...names.map((name, i) => new Option(name, String(i))));
  }
  mode.onchange = () => send(active, 'power:' + mode.value);
  for (const button of power.querySelectorAll('[data-power]')) {
    button.onclick = () => send(active, 'power:' + button.dataset.power);
  }
  const accessories = ['wings', 'halo'].map(piece => {
    const toggle = panel.querySelector('#avatar-' + piece);
    toggle.onchange = () => send(active, 'celestial:' + piece + ':' + Number(toggle.checked));
    return { piece, toggle };
  });
  keep.onchange = () => send(active, keep.checked ? 'keep:1' : 'keep:0');
  function options(select, value) {
    select.replaceChildren(new Option('Ninguna', ''), ...Array.from(labels, ([key, name]) => new Option(name, key)));
    select.value = labels.has(value) ? value : '';
  }
  options(base);
  base.onchange = () => send(active, 'base:' + base.value);

  function render() {
    active = [...links.values()].find(link => link.state);
    syncGraphics();
    const state = active?.state;
    if (pending && state) {
      const { id, scene, current, feedback } = pending;
      pending = null;
      if (current() === scene && (!state.characters?.includes(id) || !send(active, 'character:' + id))) {
        feedback('No se pudo cambiar el personaje. Actualiza Avatar Studio.', true);
      }
    }
    panel.dataset.ready = String(!!state);
    status.textContent = !state ? (links.size ? 'Video conectado. Esperando controles compatibles de Avatar Studio.' :
      hasAvatar ? 'Abre Avatar Studio y conecta la fuente directamente.' : 'Añade Avatar Capture en Fuentes para conectar.') :
      state.kind ? labels.get(state.kind) + (state.continuous ? ' · En bucle' : ' · Una vez') :
      'Conectado · Pulsa una reacción o ∞ para repetir.';
    center.disabled = !state?.center;
    character.disabled = !Array.isArray(state?.characters);
    for (const option of character.options) option.disabled = character.disabled || !state.characters.includes(option.value);
    character.value = state?.character || '';
    celestial.hidden = state?.character !== 'bunuelo-celestial' ||
      !accessories.every(({ piece }) => typeof state.celestial?.[piece] === 'boolean');
    if (!celestial.hidden) {
      for (const { piece, toggle } of accessories) toggle.checked = state.celestial[piece];
    }
    const config = state?.transformation;
    const settings = config ?? (!celestial.hidden && state.celestial);
    power.hidden = !settings;
    if (settings) {
      sequence.hidden = enabled.parentElement.hidden = !config;
      if (config) {
        sequenceOptions(sequence, config.choices);
        sequence.value = String(config.index);
        enabled.checked = config.enabled;
      }
      const { likes, goal, transformed, forms, form, manual } = settings;
      const multi = Array.isArray(forms) && forms.length >= 2 && forms.every(name => typeof name === 'string');
      mode.hidden = power.querySelector('[data-power="1000"]').hidden = !multi;
      const source = config ? config.source : state.celestial.extensionLikes === 'exact' ? 'TikTok · MasterRec' :
        state.celestial.extensionLikes === 'waiting' ? 'TikTok · esperando likes exactos' :
        state.celestial.tikfinity ? 'TikFinity' : 'Simulador local';
      power.querySelector('#avatar-form').textContent = (multi ? forms[config?.none ? 0 : form] : 'Super Saiyajin') + ' · ' + source + (config?.winner ? ' · En pantalla · ' + config.winner : '');
      if (multi) {
        const labels = ['Automático · ' + (config?.unit ?? 'likes'), ...forms.map(name => 'Manual · ' + name)];
        if (typeof config?.none === 'boolean') labels.push('Ninguna');
        if (labels.some((name, i) => mode.options[i]?.text !== name) || mode.length !== labels.length)
          mode.replaceChildren(...labels.map((name, i) => new Option(name, i > forms.length ? 'none' : i ? 'form:' + (i - 1) : 'auto')));
        mode.disabled = config?.enabled === false && typeof config.none !== 'boolean';
        for (const option of mode.options) option.disabled = config?.enabled === false && option.value.startsWith('form:');
        mode.value = config?.none ? 'none' : manual ? 'form:' + form : 'auto';
      }
      power.hidden = !Number.isSafeInteger(likes) || !Number.isSafeInteger(goal);
      if (!power.hidden) {
        power.querySelector('#avatar-likes').textContent = likes + ' / ' + goal + ' ' + (config?.unit ?? 'likes') + (transformed ? ' · Activo' : '');
        power.querySelector('[data-power=transform]').disabled = transformed || config?.enabled === false;
      }
    }
    keep.disabled = typeof state?.keepScene !== 'boolean';
    keep.checked = !!state?.keepScene;
    const pinned = characters.find(option => option.value === state?.sceneOwner);
    owner.textContent = keep.checked && pinned ? 'Fondo, encuadre y widgets de ' + pinned.text :
      state && keep.disabled ? 'Actualiza Avatar Studio para mantener la escena.' : '';
    base.disabled = typeof state?.base !== 'string';
    base.value = state?.base || '';
    const entries = Array.isArray(state?.backgrounds) ? state.backgrounds : null;
    const signature = JSON.stringify(entries);
    if (backgroundList !== signature) {
      backgroundList = signature;
      background.replaceChildren(new Option(entries ? 'Fondo de la escena' : 'Sin fondos conectados',''));
      for (const entry of entries ?? []) {
        if (Array.isArray(entry) && entry.every(value => typeof value === 'string')) background.add(new Option(entry[1],entry[0]));
      }
    }
    background.disabled = !entries;
    background.value = state?.background ?? '';
    stop.disabled = !state?.kind || !!state.atBase;
    for (const [command, button] of buttons) {
      const supported = !Array.isArray(state?.kinds) || state.kinds.includes(command.split(':')[1]);
      button.parentElement.hidden = !supported;
      button.disabled = !state || !supported;
      button.setAttribute('aria-pressed', String(command === (state?.continuous ? 'loop:' : 'once:') + state?.kind));
    }
  }

  function send(link, command) {
    if (!link || link.peer.connectionState !== 'connected' || link.channel.readyState !== 'open') return;
    try { link.channel.send(command); return true; }
    catch { link.channel.close(); }
  }
  center.onclick = () => send(active, 'center');
  stop.onclick = () => send(active, 'stop');
  for (const [kind, label] of labels) {
    const group = document.createElement('div');
    for (const mode of ['once', 'loop']) {
      const button = document.createElement('button');
      const command = mode + ':' + kind;
      button.type = 'button';
      button.textContent = mode === 'once' ? label : '∞';
      button.title = label + (mode === 'once' ? ' una vez' : ' en bucle');
      button.setAttribute('aria-label', button.title);
      button.onclick = () => send(active, command);
      buttons.set(command, button);
      group.append(button);
    }
    panel.querySelector('#avatar-effects').append(group);
  }
  render();
  return {
    options,
    anchors(source) { return links.get(source)?.state?.plazaAnchors; },
    setMusic(playing) {
      if (musicPlaying === playing) return;
      musicPlaying = playing;
      for (const link of links.values()) send(link, playing ? 'music:1' : 'music:0');
    },
    showPiece(key, seconds, preview) {
      const link = active;
      const prefix = 'piece:' + crypto.randomUUID().replaceAll('-', '').slice(0, 16);
      if (send(link, [prefix, key, Math.round(seconds * 1000), Number(preview)].join(':'))) {
        return () => send(link, prefix);
      }
    },
    react(kind) {
      return labels.has(kind) && active?.state.kinds?.includes(kind) && send(active, 'once:' + kind);
    },
    take(id, scene, current, feedback) {
      pending = null;
      if (!id) return;
      const task = pending = { id, scene, current, feedback };
      render();
      if (pending) setTimeout(() => {
        if (task !== pending) return;
        pending = null;
        if (current() === scene) feedback('Personaje sin conectar. Comprueba Avatar Studio y la fuente Avatar Capture.', true);
      }, 12000);
    },
    update(present) {
      if (present === hasAvatar) return;
      hasAvatar = present;
      render();
    },
    detach(source) {
      if (links.delete(source)) render();
    },
    attach(source, link) {
      links.set(source, link);
      const { channel, peer } = link;
      function sync() {
        if (links.get(source) !== link) return;
        link.state = null;
        render();
        send(link, 'state');
        send(link, 'backgrounds');
        send(link, musicPlaying ? 'music:1' : 'music:0');
      }
      channel.onopen = channel.onclose = sync;
      peer.addEventListener('connectionstatechange', sync);
      channel.onmessage = ({ data }) => {
        if (links.get(source) !== link || peer.connectionState !== 'connected' ||
            channel.readyState !== 'open' || typeof data !== 'string' || data.length > 16000) return;
        let state;
        try { state = JSON.parse(data); } catch { return; }
        if (typeof state?.center !== 'boolean' || typeof state.continuous !== 'boolean' ||
            (state.kind !== null && !labels.has(state.kind))) return;
        link.state = state;
        render();
      };
      sync();
    }
  };
}

function waitForIce(peer) {
  if (peer.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise(resolve => {
    const ready = () => {
      clearTimeout(timer);
      peer.removeEventListener('icegatheringstatechange', change);
      resolve();
    };
    const change = () => { if (peer.iceGatheringState === 'complete') ready(); };
    const timer = setTimeout(ready, 1800);
    peer.addEventListener('icegatheringstatechange', change);
  });
}
