// Read rendered rows only when the operator has paired this LIVE.
function currentRoom() {
  const path = location.pathname.replace(/\/$/, '');
  if (/^\/@[^/]+\/live$/.test(path)) return path;
}

let session, sessionRoom, seen, queue, probe;
const rowsSelector = '[data-e2e="chat-message"], [data-e2e="social-message"], [data-e2e="follow-message"], [data-e2e="join-message"], [data-e2e="member-message"]';
let dirty = true, scannedAt = 0, idle;
// Observe only while paired. Never read text or force layout in the observer.
const changes = new MutationObserver(records => {
  if (dirty) return;
  for (const record of records) {
    const element = record.target.nodeType === 1 ? record.target : record.target.parentElement;
    if (element?.closest(rowsSelector) || [...record.addedNodes,...record.removedNodes].some(node =>
      node.nodeType === 1 && (node.matches(rowsSelector) || node.querySelector(rowsSelector)))) {
      dirty = true;
      break;
    }
  }
});
// Only ask the worker to match this tab. DOM observation starts after authorization.
function announceLive() {
  if (!idle && chrome.runtime?.id && currentRoom())
    chrome.runtime.sendMessage({resumeLive:true}).catch(()=>{});
}
window.addEventListener('pageshow',announceLive);
document.addEventListener('visibilitychange',announceLive);
// Recheck the local service when Broadcast starts after the LIVE page.
setInterval(announceLive,8000);

// Keep rounded labels separate from exact totals used for goals.
const chosen = new Map();
let cancelPick;
function counter(metric, selectors) {
  const values = new Set();
  if (chosen.has(metric) && !chosen.get(metric).isConnected) chosen.delete(metric);
  const nodes = chosen.has(metric) ? [chosen.get(metric)] : document.querySelectorAll(selectors);
  for (const node of nodes) {
    if (!node.getClientRects().length || node.closest('[aria-hidden="true"],[data-e2e="chat-message"]') ||
        getComputedStyle(node).visibility !== 'visible') continue;
    const label = node.innerText?.trim().replace(/\s+(?:viewers?|watching|espectadores?|likes?|me gusta)$/i, '');
    if (/^(?:\d{1,9}|\d{1,3}([,.\s])\d{3}(?:\1\d{3})?)$/.test(label)) {
      values.add(String(Number(label.replace(/\D/g,''))));
    } else {
      const rounded = /^(\d{1,3}(?:[.,]\d{1,2})?)\s*(k|m|mil)$/i.exec(label);
      if (rounded) {
        const scale = rounded[2].toLowerCase() === 'm' ? 1e6 : 1e3;
        values.add('~' + Math.round(Number(rounded[1].replace(',','.')) * scale));
      }
    }
  }
  if (values.size !== 1) return {};
  const value = [...values][0];
  return value.startsWith('~') ? { estimate:Number(value.slice(1)) } : { exact:Number(value) };
}
function pick(metric, room) {
  cancelPick?.();
  const banner = document.createElement('div');
  const name = metric === 'likes' ? 'likes' : 'espectadores';
  banner.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#103e36;color:white;padding:16px;border-radius:12px;z-index:2147483647;pointer-events:none;font:16px system-ui';
  banner.textContent = 'MasterRec · Haz clic en la cifra de ' + name + ' · Esc para cancelar';
  document.body.append(banner);
  const controller = new AbortController();
  const options = {capture:true, signal:controller.signal};
  const timer = setTimeout(()=>cancel(),20000);
  function cancel() {
    controller.abort();
    clearTimeout(timer);
    banner.remove();
    cancelPick = undefined;
  }
  cancelPick = cancel;
  window.addEventListener('keydown', e => { if (e.key === 'Escape') cancel(); },options);
  window.addEventListener('click', e => {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (currentRoom() !== room) return cancel();
    const previous = chosen.get(metric);
    chosen.set(metric,e.target);
    const value = counter(metric);
    if (value.exact === undefined && value.estimate === undefined) {
      if (previous) chosen.set(metric,previous);
      else chosen.delete(metric);
      banner.textContent = 'Selecciona la cifra visible del contador · Esc para cancelar';
      return;
    }
    cancel();
    banner.textContent = 'MasterRec · ' + name + ' vinculados · ' + (value.exact ?? ('≈' + value.estimate + ' · estimación'));
    document.body.append(banner);
    setTimeout(()=>banner.remove(),1800);
  },options);
}
chrome.runtime.onMessage.addListener((request, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  const room = currentRoom();
  if (request === 'live-ready') {
    if (room) return reply(room);
    return;
  }
  if (request?.pick && session && room && room === sessionRoom) {
    if (request.pick === 'reset') { cancelPick?.(); chosen.clear(); }
    else if (['viewers','likes'].includes(request.pick)) pick(request.pick, room);
    else return;
    return reply(true);
  }
  if (!request?.readLive || Date.now() > request.expires) return;
  if (!room || request.room !== room) return reply({wrongRoom:true});
  const first = session !== request.readLive || sessionRoom !== room;
  if (first) {
    cancelPick?.();
    chosen.clear();
    session = request.readLive;
    sessionRoom = room;
    seen = new Map();
    queue = [];
    probe = undefined;
  }
  const startProbe = request.chatProbe === true && !probe;
  if (startProbe) probe = { raw: new Map(), rows: 0, rejected: 0, candidates: 0, added: 0, containerChanges: 0 };
  if (request.chatProbe !== true) probe = undefined;
  if (!idle) changes.observe(document.body, {childList:true, characterData:true, subtree:true});
  clearTimeout(idle);
  idle = setTimeout(() => {
    changes.disconnect();
    dirty = true;
    idle = undefined;
    // Wake a suspended extension worker once. Only its session storage can restore a link.
    announceLive();
  }, 3000);
  const now = performance.now();
  if (first || startProbe || dirty || now - scannedAt >= 1000) {
    scannedAt = now;
    dirty = false;
    scan(first);
  }
  const viewers = counter('viewers','[data-e2e="live-viewer-count"],[data-e2e="live-room-viewer-count"],[data-e2e="viewer-count"],[data-e2e="live-viewers"],[data-e2e="live-room-audience"]');
  const likes = counter('likes','[data-e2e="live-like-count"],[data-e2e="live-room-like-count"],[data-e2e="live-likes-count"]');
  reply({background:document.hidden, events:queue.splice(0,12), stats: {
    viewers:viewers.exact, viewersEstimate:viewers.estimate, likes:likes.exact, likesEstimate:likes.estimate
  }, ...(probe && { chatProbe: {
    rows:probe.rows, rejected:probe.rejected, candidates:probe.candidates,
    added:probe.added, containerChanges:probe.containerChanges
  } })});
});
announceLive();
function scan(first) {
  const rows = document.querySelectorAll(rowsSelector);
  const visible = new Map();
  const raw = probe && new Map();
  let rejected = 0;
  for (const row of rows) {
    if (raw && row.dataset.e2e === 'chat-message') {
      const value = row.textContent.trim().slice(0, 320);
      if (value) raw.set(value, (raw.get(value) ?? 0) + 1);
    }
    if (!row.getClientRects().length || row.closest('[aria-hidden="true"]')) {
      if (probe) rejected++;
      continue;
    }
    const author = row.querySelector('[data-e2e="message-owner-name"], [data-e2e="user-name"], [data-e2e="chat-message-user-name"], [class*="UserName"], [class*="Nickname"]');
    const name = author?.innerText.trim().slice(0,48);
    if (!name) continue;
    const body = row.querySelector('[data-e2e="message-text"], [data-e2e="chat-message-text"], [data-e2e="chat-message-content"], [class*="CommentText"]');
    let content = body?.innerText;
    if (!content || body.contains(author)) {
      const line = row.innerText;
      const start = line.indexOf(author.innerText);
      if (start < 0) continue;
      content = line.slice(start + author.innerText.length);
    }
    const message = content.replace(/^[\s:：]+/,'').trim().slice(0,250);
    const kind = row.dataset.e2e;
    const follow = kind === 'follow-message' || (kind === 'social-message' &&
      /^(?:(?:just )?followed (?:the (?:host|creator)|you)|(?:ahora )?sigue al (?:anfitrión|creador)|(?:empezó|ha empezado) a seguir(?:te| al (?:anfitrión|creador))|(?:ahora )?te sigue)[.!]?$/i.test(message));
    const join = kind === 'join-message' || (['social-message','member-message'].includes(kind) &&
      /^(?:se (?:ha unido|unió)|entró|ha entrado|joined)(?: (?:al|the) (?:live|directo|chat))?[.!]?$/i.test(message));
    if (!follow && !join && (!message || kind !== 'chat-message')) continue;
    const signature = JSON.stringify([name,message,follow,join]);
    // TikTok can rebuild an entire list with new DOM nodes in a single poll.
    const count = (visible.get(signature) ?? 0) + 1;
    visible.set(signature, count);
    if (!first && count > (seen.get(signature) ?? 0)) queue.push({name,message,follow,join});
  }
  if (probe) {
    // The diagnostic uses DOM text independently of layout and sends only counters.
    const container = document.querySelector('[data-e2e="live-chat-container"],[data-e2e="public-screen-live-chat-slot"]')
      ?.textContent.slice(-8000);
    if (probe.container !== undefined && container !== probe.container) probe.containerChanges++;
    probe.container = container;
    probe.rows = rows.length;
    probe.rejected = rejected;
    probe.candidates = visible.size;
    if (probe.sampled) {
      for (const [value, count] of raw) probe.added += Math.max(0, count - (probe.raw.get(value) ?? 0));
    }
    probe.raw = raw;
    probe.sampled = true;
  }
  if (visible.size) seen = visible;
  if (queue.length > 64) queue.splice(0,queue.length-64);
}
