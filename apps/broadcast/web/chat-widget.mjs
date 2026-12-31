import { chatGate } from './chat-policy.mjs';
const $ = selector => document.querySelector(selector);

// Platform silhouettes from Simple Icons (CC0) at https://simpleicons.org.
const icons = {
  kick: ['#53fc18', new Path2D('M1.333 0h8v5.333H12V2.667h2.667V0h8v8H20v2.667h-2.667v2.666H20V16h2.667v8h-8v-2.667H12v-2.666H9.333V24h-8Z')],
  youtube: ['#ff4848', new Path2D('M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z')],
  twitch: ['#bf94ff', new Path2D('M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z')],
  tiktok: ['#f5f5f7', new Path2D('M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z')],
  facebook: ['#63a8ff', new Path2D('M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z')],
  instagram: ['#ff80b7', new Path2D('M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077')],
  rumble: ['#95d83b', new Path2D('M14.4528 13.5458c.8064-.6542.9297-1.8381.2756-2.6445a1.8802 1.8802 0 0 0-.2756-.2756 21.2127 21.2127 0 0 0-4.3121-2.776c-1.066-.51-2.256.2-2.4261 1.414a23.5226 23.5226 0 0 0-.14 5.5021c.116 1.23 1.292 1.964 2.372 1.492a19.6285 19.6285 0 0 0 4.5062-2.704v-.008zm6.9322-5.4002c2.0335 2.228 2.0396 5.637.014 7.8723A26.1487 26.1487 0 0 1 8.2946 23.846c-2.6848.6713-5.4168-.914-6.1662-3.5781-1.524-5.2002-1.3-11.0803.17-16.3045.772-2.744 3.3521-4.4661 6.0102-3.832 4.9242 1.174 9.5443 4.196 13.0764 8.0121v.002z')],
  discord: ['#9ba7ff', new Path2D('M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z')],
  x: ['#f5f5f7', new Path2D('M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z')]
};
const relay = 'wss://io.socialstream.ninja';
const sessionPattern = /^[A-Za-z0-9_-]{4,100}$/;
const examples = [
  { type: 'kick', name: 'Mateo', message: '¡Saludos desde Kick!' },
  { type: 'youtube', name: 'Valeria', message: 'Se ve genial desde YouTube.' },
  { type: 'twitch', name: 'Cris', message: 'Aquí estamos desde Twitch.' }
];
const aliases = { youtubeshorts: 'youtube', youtubeapi: 'youtube', twitchapi: 'twitch', kickapi: 'kick', tiktoklive: 'tiktok', twitter: 'x' };
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export const platformIcon = type => Object.hasOwn(icons, type) ? icons[type] : ['#b9d0cb', null];

function cleanText(value, limit, markup = false, multiline = false) {
  if (typeof value !== 'string') return '';
  const text = markup ? value.slice(0, 8000).replace(/<[^>]*>/g, '').replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, code) => {
    if (!code.startsWith('#')) return Object.hasOwn(entities, code) ? entities[code] : whole;
    const point = code[1]?.toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
  }) : value.slice(0, 8000);
  const clean = line => line.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim();
  return (multiline ? text.split(/\r?\n/).map(clean).filter(Boolean).join('\n') : clean(text)).slice(0, limit);
}

function getSession(value) {
  if (sessionPattern.test(value)) return value;
  const link = URL.parse(value);
  if (link?.origin !== 'https://socialstream.ninja' || link.pathname !== '/dock.html') {
    throw new Error('Pega el enlace del Dock de Social Stream Ninja o su ID de sesión.');
  }
  if (link.searchParams.has('localserver')) throw new Error('Copia el enlace del Dock que usa el servidor alojado de Social Stream Ninja.');
  const session = link.searchParams.get('session');
  if (!session || !sessionPattern.test(session)) throw new Error('El enlace no incluye un ID de sesión válido.');
  return session;
}

function readMessage(data) {
  if (typeof data !== 'string' || data.length > 64_000) return null;
  try {
    let item = JSON.parse(data);
    // Relay payloads can wrap the original chat object as JSON text.
    for (let depth=0; depth<4; depth++) {
      if (typeof item==='string') item=JSON.parse(item);
      else if (item?.overlayNinja!=null) item=item.overlayNinja;
      else if (item?.action==='content') item=item.value;
      else break;
    }
    const incoming = typeof item?.type === 'string' ? item.type.toLowerCase() : '';
    if (!/^[a-z0-9_-]{1,32}$/.test(incoming) || item.hasDonation) return null;
    const type = Object.hasOwn(aliases, incoming) ? aliases[incoming] : incoming;
    const name = cleanText(item.chatname, 48);
    if (!name) return null;
    const id = typeof item.id === 'string' || typeof item.id === 'number' ? `${type}:${String(item.id).slice(0, 120)}` : null;
    const photo = typeof item.chatimg === 'string' && item.chatimg.length <= 4096 ? item.chatimg : '';
    if (item.event) {
      if (!['kick', 'tiktok'].includes(type) || !['new_follower', 'followed', 'follow'].includes(item.event)) return null;
      const photo = typeof item.chatimg === 'string' && item.chatimg.length <= 56_000 ? item.chatimg : '';
      return { type, name, id, photo, follower: true };
    }
    const message = cleanText(item.chatmessage, 250, item.textonly !== true, true);
    if (!message) return null;
    const account = item.userid ?? item.userId ?? item.meta?.userId ?? item.username;
    const voter = typeof account === 'number' ? String(account) : cleanText(account, 120);
    return { type, name, message, id, voter, photo, time: Date.now() };
  } catch { return null; }
}

export function fitText(context, text, max) {
  if (context.measureText(text).width <= max) return text;
  const chars = Array.from(graphemes.segment(text), part => part.segment);
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (context.measureText(chars.slice(0, mid).join('') + '…').width <= max) lo = mid;
    else hi = mid - 1;
  }
  return chars.slice(0, lo).join('') + '…';
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function messageLines(context, message, width) {
  const lines = [];
  for (const paragraph of message.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? line + ' ' + word : word;
      if (context.measureText(candidate).width <= width) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = word;
      if (context.measureText(word).width <= width) continue;
      line = '';
      for (const {segment} of graphemes.segment(word)) {
        if (line && context.measureText(line + segment).width > width) {
          lines.push(line);
          line = '';
        }
        line += segment;
      }
    }
    lines.push(line);
  }
  return lines;
}

export function paintRows(context, width, height, messages) {
  const size = Math.min(38, Math.max(13, Math.round(width / 22)));
  const padding = size * .32;
  const gap = Math.ceil(size * .12);
  const badge = size * 1.2;
  const badgeX = width - padding - badge;
  const maxText = badgeX - padding * 2;
  const bodyFont = `500 ${size}px "Segoe UI", sans-serif`;
  const step = size * 1.15;
  const base = Math.ceil(size * 2.24);
  if (maxText < size) return;
  let bottom = height;
  for (const item of messages.slice().reverse()) {
    if (bottom < base) break;
    context.font = bodyFont;
    const lines = messageLines(context, item.message, maxText);
    const capacity = 1 + Math.floor((bottom - base) / step);
    if (lines.length > capacity) {
      if (bottom < height) break;
      lines.length = capacity;
      lines[capacity - 1] = fitText(context, lines.at(-1) + '…', maxText);
    }
    const row = base + Math.ceil((lines.length - 1) * step);
    const top = bottom - row;
    bottom = top - gap;
    const [color, icon] = platformIcon(item.type);
    const iconSize = size * .73;
    context.beginPath();
    context.roundRect(0, top, width, row, size * .43);
    context.fillStyle = '#111917eb';
    context.fill();
    context.textAlign = 'start';
    context.textBaseline = 'middle';
    context.font = `700 ${Math.round(size * .78)}px "Segoe UI", sans-serif`;
    context.fillStyle = color;
    context.fillText(fitText(context, item.name, maxText), padding, top + base * .26);
    context.font = bodyFont;
    context.fillStyle = '#f5faf8';
    lines.forEach((line, index) => context.fillText(line, padding, top + base * .70 + index * step));

    const badgeY = top + (row - badge) / 2;
    context.beginPath();
    context.roundRect(badgeX, badgeY, badge, badge, size * .32);
    context.fillStyle = '#0009';
    context.fill();
    context.fillStyle = color;
    if (icon) {
      context.save();
      context.translate(badgeX + (badge - iconSize) / 2, badgeY + (badge - iconSize) / 2);
      context.scale(iconSize / 24, iconSize / 24);
      context.fill(icon);
      context.restore();
    } else {
      context.font = `700 ${Math.round(size * .53)}px "Segoe UI", sans-serif`;
      context.textAlign = 'center';
      context.fillText(item.type.slice(0, 2).toUpperCase(), badgeX + badge / 2, badgeY + badge / 2);
    }
  }
}

export function createChatWidget({ request, changed, messagesChanged, messageReceived, messageRejected, followerReceived, joinReceived, sessionChanged, skipTikTok }) {
  const dialog = $('#chat-dialog');
  const form = $('#chat-form');
  const input = $('#chat-session');
  const apply = $('#chat-apply');
  const demoButton = $('#chat-demo');
  const status = $('#chat-status');
  const notices = [status, $('#chat-source-status')];
  let encrypted;
  let session;
  let socket;
  let retry;
  let connectionDeadline;
  let delay = 1000;
  let messages = [];
  const gate = chatGate();
  let revision = 0;
  let demo = false;
  const cache = new Map();
  let version = 0;

  function report(text) {
    for (const field of notices) if (field.textContent !== text) field.textContent = text;
  }

  function disconnect() {
    clearTimeout(retry);
    clearTimeout(connectionDeadline);
    const previous = socket;
    socket = undefined;
    previous?.close();
  }

  function connect() {
    report('Conectando con Social Stream Ninja…');
    const client = new WebSocket(`${relay}/join/${session}/4`);
    let received=false, kick=false;
    socket = client;
    connectionDeadline = setTimeout(() => client.close(), 12000);
    client.addEventListener('open', () => {
      if (socket !== client) return;
      clearTimeout(connectionDeadline);
      delay = 1000;
      report('Servidor conectado · aún sin datos del chat. Comprueba el envío al servidor API en Social Stream Ninja.');
    });
    client.addEventListener('message', event => {
      if (socket !== client) return;
      const decoded = readMessage(event.data);
      if (decoded) decoded.origin = 'Social Stream Ninja';
      if (decoded?.type === 'tiktok' && skipTikTok(decoded)) {
        messageRejected?.(decoded, 'otro origen de TikTok activo');
        return;
      }
      const item = receive(decoded);
      if (!item) {
        if (!received) report('Llegan datos del servidor, pero aún no se ha reconocido ningún mensaje de chat.');
        return;
      }
      if (item.follower) {
        if (!received) report('Llegan avisos de seguidores · esperando mensajes de chat.');
        return;
      }
      received=true;
      if (item.type==='kick') kick=true;
      report(kick ? 'Chat conectado · se recibieron mensajes de Kick.' :
        'Llegan mensajes de otras fuentes · aún sin mensajes de Kick.');
    });
    client.addEventListener('close', () => {
      if (socket !== client) return;
      clearTimeout(connectionDeadline);
      report('Se perdió la conexión con Social Stream Ninja. Reconectando…');
      retry = setTimeout(connect, delay);
      delay = Math.min(15000, delay * 2);
    });
  }

  function setSession(value, restoring = false) {
    disconnect();
    session = value;
    gate.reset();
    messages = [];
    if (!restoring) sessionChanged();
    messagesChanged(messages);
    cache.clear();
    delay = 1000;
    if (session) connect();
    else report('Sin sesión conectada.');
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const current = ++version;
    apply.disabled = true;
    try {
      const value = getSession(input.value.trim());
      const result = await request('chat/protect', 'POST', { value });
      if (current !== version) return;
      encrypted = result.value;
      input.value = '';
      setSession(value);
      changed();
    } catch (error) {
      if (current === version) report(error.message || 'No se pudo guardar la sesión.');
    } finally {
      if (current === version) apply.disabled = false;
    }
  });
  $('#chat-disconnect').addEventListener('click', () => {
    version++;
    apply.disabled = false;
    encrypted = undefined;
    input.value = '';
    demo = false;
    demoButton.setAttribute('aria-pressed', 'false');
    setSession();
    changed();
  });
  demoButton.addEventListener('click', () => {
    demo = !demo;
    demoButton.setAttribute('aria-pressed', demo);
    cache.clear();
  });
  dialog.addEventListener('close', () => { input.value = ''; });
  report('Sin sesión conectada.');

  let pendingList, rehearsal;
  function receive(item) {
    if (!item) return;
    if (item.follower) {
      if (followerReceived(item) === false) return;
    } else {
      if (!gate.accept(item)) {
        messageRejected?.(item, 'mensaje duplicado');
        return;
      }
      messages.push(item);
      if (messages.length > 30) messages.shift();
      // Speech and votes are immediate. Reconcile the operator list once per burst.
      pendingList ??= setTimeout(() => {
        pendingList = undefined;
        messagesChanged(messages);
      }, 50);
      revision++;
      messageReceived(item);
    }
    return item;
  }
  return {
    rehearse(items) {
      rehearsal = items;
      revision++;
      if (!items) cache.clear();
    },
    live({name, message, follow, join, id, photo, room, senderId}, origin = 'extensión') {
      if (join && !follow) {
        const item = {type:'tiktok',name:cleanText(name,48),join:true};
        if (!item.name) return;
        joinReceived?.(item);
        return item;
      }
      const item = readMessage(JSON.stringify({type:'tiktok',chatname:name,chatmessage:message,id,chatimg:photo,
        textonly:true,event:follow ? 'follow' : undefined}));
      if (item) item.origin = origin;
      if (item?.follower && room) item.followKey = JSON.stringify([room, senderId || item.name]);
      if (item && !item.follower && senderId) item.senderId = senderId;
      return receive(item);
    },
    kick({name,message}) {
      const item = readMessage(JSON.stringify({type:'kick',chatname:name,chatmessage:message,textonly:true}));
      if (item) item.origin = 'extensión';
      return receive(item);
    },
    open() { if (!dialog.open) dialog.showModal(); },
    serialize: () => encrypted,
    async restore(value) {
      if (!value) return;
      const previous = version;
      encrypted = value;
      try {
        const result = await request('chat/unprotect', 'POST', { value });
        if (previous === version) setSession(getSession(result.value), true);
      } catch {
        if (previous === version) report('No se pudo recuperar la sesión guardada. Pega el enlace de nuevo.');
      }
    },
    draw(context, x, y, w, h, { preview, twitchOnly }, compact = false) {
      if (!(w >= 48 && h >= 20)) return;
      const now = Date.now();
      const source = rehearsal ?? (preview && demo ? examples : messages);
      if (!source.length) return;
      const width = Math.min(1920, Math.round(w));
      const height = Math.min(1920, Math.round(h));
      const key = `${width}:${height}:${preview && demo}:${twitchOnly}:${compact}`;
      let entry = cache.get(key);
      if (!entry) {
        entry = { image: new OffscreenCanvas(width, height) };
        if (cache.size >= 8) cache.delete(cache.keys().next().value);
        cache.set(key, entry);
      }
      if (now >= (entry.expires ?? 0) || (entry.revision !== revision && now >= entry.refresh)) {
        const recent = source.filter(item => (!item.time || now - item.time < 45000) && (!twitchOnly || item.type === 'twitch')).slice(compact ? -3 : -5);
        entry.refresh = now + 100;
        entry.expires = recent[0]?.time ? recent[0].time + 45000 : Infinity;
        entry.revision = revision;
        entry.count = recent.length;
        if (!entry.count) return;
        const ctx = entry.image.getContext('2d');
        ctx.clearRect(0, 0, width, height);
        paintRows(ctx, width, height, recent);
      }
      if (entry.count) context.drawImage(entry.image, x, y, w, h);
    }
  };
}
