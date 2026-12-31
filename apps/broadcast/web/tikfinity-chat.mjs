import { normalizeTikTokComment } from './tiktok-comment.mjs';

// TikFinity Desktop exposes a receive-only bridge on this computer.
const endpoint = 'ws://localhost:21213/';

export function readTikfinityChat(raw) {
  if (typeof raw !== 'string' || raw.length > 65536) return;
  let packet;
  try { packet = JSON.parse(raw); } catch { return; }
  if (packet?.event === 'chat') return normalizeTikTokComment(packet.data, 'tikfinity');
}

export function createTikfinityChat(status, receive) {
  let socket, retry, deadline;
  let delay = 1000;
  let count = 0;
  let enabled = false;
  status.hidden = true;

  function disconnect() {
    clearTimeout(retry);
    clearTimeout(deadline);
    const previous = socket;
    socket = undefined;
    previous?.close();
  }

  function reconnect() {
    disconnect();
    if (!enabled) return;
    status.textContent = 'TikFinity sin conexión · verifica que TikFinity Desktop esté abierto. Reintentando…';
    retry = setTimeout(connect, delay);
    delay = Math.min(15000, delay * 2);
  }

  function connect() {
    status.textContent = 'Conectando con TikFinity Desktop…';
    try { socket = new WebSocket(endpoint); }
    catch { reconnect(); return; }
    const client = socket;
    deadline = setTimeout(reconnect, 6000);
    client.onopen = () => {
      if (socket !== client) return;
      clearTimeout(deadline);
      delay = 1000;
      status.textContent = 'TikFinity conectado · esperando comentarios del LIVE.';
    };
    client.onmessage = ({data}) => {
      if (socket !== client) return;
      const item = readTikfinityChat(data);
      if (item && receive(item)) status.textContent = 'TikFinity conectado · ' + ++count + ' comentarios recibidos.';
    };
    client.onclose = () => { if (socket === client) reconnect(); };
  }

  function enable(value) {
    enabled = value;
    disconnect();
    delay = 1000;
    count = 0;
    status.hidden = !enabled;
    if (enabled) connect();
  }
  window.addEventListener('pagehide', disconnect);
  window.addEventListener('pageshow', event => {
    if (event.persisted && enabled && !socket) connect();
  });
  return { enable };
}
