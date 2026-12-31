import { createTikfinityChat } from './tikfinity-chat.mjs';
import { channelName, normalizeTikTokComment } from './tiktok-comment.mjs';

function savedChannels(channel) {
  const key = 'masterrec-tiktok-channels';
  const list = document.querySelector('#live-saved');
  const save = document.querySelector('#live-save');
  const forget = document.querySelector('#live-forget');
  const note = document.querySelector('#live-saved-status');
  let names = [];
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(stored)) names = [...new Set(stored.map(channelName).filter(Boolean))];
  } catch { /* A temporary session can still connect. */ }

  function render() {
    document.querySelector('#live-saved-row').hidden = !names.length;
    list.replaceChildren(...names.map(name => new Option('@' + name, name)));
    channel.value = names.length ? '@' + names[0] : '';
    note.textContent = names.length ? 'Habitual en este navegador · @' + names[0] : 'Solo en este navegador.';
  }
  function update(next) {
    try {
      if (next.length) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
    } catch {
      note.textContent = 'No se pudo actualizar la lista. Revisa el almacenamiento del navegador.';
      list.value = names[0] ?? '';
      return;
    }
    names = next;
    render();
  }
  function remember(name) {
    if (!name) {
      note.textContent = states.invalid;
      channel.focus();
      return;
    }
    update([name, ...names.filter(item => item !== name)]);
  }
  save.onclick = () => remember(channelName(channel.value));
  list.onchange = () => remember(list.value);
  forget.onclick = () => update(names.filter(name => name !== list.value));
  render();
  return locked => { list.disabled = save.disabled = forget.disabled = locked; };
}

const states = {
  connecting: 'Conectando…',
  connected: 'Conectado · esperando comentarios.',
  offline: 'Canal fuera de línea. Comprueba el usuario y vuelve a conectar.',
  ended: 'El LIVE terminó.',
  changed: 'Nueva sala detectada. Vuelve a conectar para cambiar de LIVE.',
  invalid: 'Revisa el @usuario o el enlace del LIVE.',
  unavailable: 'Falta el conector directo. Revisa la instalación de Broadcast con Node 24.',
  limit: 'Límite de conexiones alcanzado. Inténtalo más tarde.',
  provider: 'El servicio de firma no pudo conectar. Inténtalo más tarde.',
  network: 'No se pudo mantener la conexión. Revisa la red y el canal.',
  busy: 'Otra ventana de Broadcast ya está leyendo un LIVE.'
};

export function createTikTokChat({ token, receive, receiveGift, visitor, visitorState, gesture, bubble, coinJar, report, askVoice, stopVoice, preview }) {
  const source = document.querySelector('#live-source');
  const channel = document.querySelector('#live-channel');
  const lockSaved = savedChannels(channel);
  const button = document.querySelector('#live-direct-connect');
  const status = document.querySelector('#live-direct-status');
  const counters = document.querySelector('#live-direct-counts');
  let likes, follows = 0, timer;
  function updateCounts() {
    counters.hidden = false;
    const text = 'Likes · ' + (likes ?? '—') + '   |   Nuevos seguidores · ' + follows;
    if (counters.textContent !== text) counters.textContent = text;
    if (likes !== undefined) report({ likes });
  }
  function pauseCounts() {
    clearInterval(timer);
    timer = undefined;
    likes = undefined;
    counters.hidden = true;
    report({});
  }
  const tikfinity = createTikfinityChat(document.querySelector('#live-tikfinity-status'), receive);
  let active;

  function disconnect() {
    coinJar?.connection('offline');
    pauseCounts();
    follows = 0;
    const previous = active;
    active = undefined;
    previous?.abort();
    if (previous) visitorState?.('disconnected');
    channel.disabled = false;
    lockSaved(false);
    button.textContent = 'Conectar';
    status.textContent = '';
    stopVoice();
  }
  function selectSource(event) {
    if (event) disconnect();
    tikfinity.enable(source.value === 'tikfinity');
    document.querySelector('#live-direct').hidden = source.value !== 'direct';
    document.querySelector('#live-extension').hidden = source.value === 'direct';
  }
  selectSource();
  source.onchange = selectSource;
  window.addEventListener('pagehide', () => { if (active) disconnect(); });

  async function connect() {
    if (active) return disconnect();
    if (!channel.reportValidity()) return;
    const handle = channelName(channel.value);
    if (!handle) {
      status.textContent = states.invalid;
      return;
    }
    channel.value = '@' + handle;
    const session = active = new AbortController();
    let asked = false;
    channel.disabled = true;
    lockSaved(true);
    button.textContent = 'Desconectar';
    status.textContent = states.connecting;
    coinJar?.connection('connecting');
    let count = 0;
    let name = handle;
    let end = states.network;
    try {
      const response = await fetch('/api/tiktok/chat', {
        method: 'POST', signal: session.signal,
        headers: { 'x-masterrec-token': token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: handle })
      });
      if (response.status === 409) end = states.busy;
      if (response.status === 400) end = states.invalid;
      if (!response.ok) return;
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let pending = '';
      while (active === session) {
        const { done, value } = await reader.read();
        if (done || active !== session) break;
        const lines = (pending + value).split('\n');
        pending = lines.pop();
        for (const line of lines) {
          const packet = JSON.parse(line);
          if (packet.visitor) visitor?.(packet.visitor);
          if (packet.gesture) gesture?.(packet.gesture);
          if (Number.isSafeInteger(packet.likes)) {
            likes = packet.likes;
            // Repeat stable samples for goals with a hold time, without polling TikTok.
            if (!timer) {
              updateCounts();
              timer = setInterval(updateCounts, 750);
            }
          } else if (packet.follow) {
            if (receive(packet.follow)) {
              follows++;
              updateCounts();
            }
          } else if (Number.isSafeInteger(packet.catalog)) {
            coinJar?.connection('catalog', packet.catalog);
          } else if (packet.credit) {
            coinJar?.receive(packet.credit);
          } else if (packet.gift) {
            receiveGift(packet.gift);
          } else if (packet.comment) {
            if (!receive(packet.comment)) continue;
            if (packet.visitor) bubble?.(packet.visitor, packet.comment.message);
            const time = new Date(packet.receivedAt).toLocaleTimeString();
            status.textContent = '@' + name + ' · ' + ++count + ' comentarios · último ' + time;
          } else if (packet.state) {
            if (packet.name) name = packet.name;
            if (packet.state === 'retry') {
              visitorState?.('retry');
              pauseCounts();
              coinJar?.connection('retry');
            }
            if (packet.state === 'connected') {
              visitorState?.('connected', packet.room);
              if (packet.room) coinJar?.enterRoom(packet.room);
              coinJar?.connection('loading');
              updateCounts();
              if (!asked) {
                asked = true;
                askVoice();
              }
            }
            const label = packet.state === 'retry' ? 'Reconectando en ' + packet.seconds + ' s…' : states[packet.state];
            status.textContent = '@' + name + ' · ' + label;
            if (!['connecting', 'connected', 'retry'].includes(packet.state)) end = status.textContent;
          }
        }
      }
    } catch {
      end = states.network;
    } finally {
      if (active === session) {
        disconnect();
        status.textContent = end;
      }
    }
  }
  button.onclick = connect;
  channel.onkeydown = event => {
    if (event.key === 'Enter') { event.preventDefault(); void connect(); }
  };
  document.querySelector('#live-comment-test').onclick = () => {
    const sample = normalizeTikTokComment({ user: { nickname: 'Nora' }, content: 'Hola, esta es una prueba del chat de TikTok.' }, 'test');
    preview(sample.message);
  };
  return {
    get activeDirect() { return !!active; },
    get external() { return source.value !== 'extension'; },
    get direct() { return source.value === 'direct'; }
  };
}
