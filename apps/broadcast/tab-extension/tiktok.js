// Read rendered rows only when the operator has paired this LIVE.
const room = location.pathname.replace(/\/$/, '');
let session, seen, queue;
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
  if (!idle && chrome.runtime?.id && location.pathname.replace(/\/$/,'')===room)
    chrome.runtime.sendMessage({resumeLive:true}).catch(()=>{});
}
window.addEventListener('pageshow',announceLive);
document.addEventListener('visibilitychange',announceLive);
// Recheck the local service when Broadcast starts after the LIVE page.
setInterval(announceLive,8000);

// Ignore rounded labels (1.2K), hidden copies and conflicting counters.
const chosen = new Map();
let cancelPick;
function counter(metric, selectors) {
  const values = new Set();
  const nodes = chosen.has(metric) ? [chosen.get(metric)] : document.querySelectorAll(selectors);
  for (const node of nodes) {
    if (!node.getClientRects().length || node.closest('[aria-hidden="true"],[data-e2e="chat-message"]') ||
        getComputedStyle(node).visibility !== 'visible') continue;
    const match = node.innerText?.trim().match(/^(\d{1,9}|\d{1,3}(?:[,.\s]\d{3}){1,2})(?:\s+(?:viewers?|watching|espectadores?|likes?|me gusta))?$/i);
    if (match) values.add(Number(match[1].replace(/\D/g,'')));
  }
  if (values.size === 1) return [...values][0];
}
function pick(metric) {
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
    if (location.pathname.replace(/\/$/, '') !== room) return cancel();
    const previous = chosen.get(metric);
    chosen.set(metric,e.target);
    const value = counter(metric);
    if (value === undefined) {
      if (previous) chosen.set(metric,previous);
      else chosen.delete(metric);
      banner.textContent = 'Selecciona un número sin abreviaturas · Esc para cancelar';
      return;
    }
    cancel();
    banner.textContent = 'MasterRec · ' + name + ' vinculados · ' + value;
    document.body.append(banner);
    setTimeout(()=>banner.remove(),1800);
  },options);
}
chrome.runtime.onMessage.addListener((request, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !/^\/@[^/]+\/live$/.test(room)) return;
  if (location.pathname.replace(/\/$/, '') !== room) {
    if (request?.readLive) return reply({wrongRoom:true});
    return;
  }
  if (request === 'live-ready') return reply(room);
  if (request?.pick && session) {
    if (request.pick === 'reset') { cancelPick?.(); chosen.clear(); }
    else if (['viewers','likes'].includes(request.pick)) pick(request.pick);
    else return;
    return reply(true);
  }
  if (!request?.readLive || Date.now() > request.expires) return;
  if (request.room !== room) return reply({wrongRoom:true});
  const first = session !== request.readLive;
  if (first) {
    cancelPick?.();
    chosen.clear();
    session = request.readLive;
    seen = new Map();
    queue = [];
  }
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
  if (first || dirty || now - scannedAt >= 1000) {
    scannedAt = now;
    dirty = false;
    scan(first);
  }
  reply({background:document.hidden, events:queue.splice(0,12), stats: {
    viewers: counter('viewers','[data-e2e="live-viewer-count"],[data-e2e="live-room-viewer-count"],[data-e2e="viewer-count"],[data-e2e="live-viewers"],[data-e2e="live-room-audience"]'),
    likes: counter('likes','[data-e2e="live-like-count"],[data-e2e="live-room-like-count"],[data-e2e="live-likes-count"]')
  }});
});
announceLive();
function scan(first) {
  const rows = document.querySelectorAll(rowsSelector);
  const visible = new Map();
  for (const row of rows) {
    if (!row.getClientRects().length || row.closest('[aria-hidden="true"]')) continue;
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
      /^(followed (?:the (?:host|creator)|you)|sigue al (?:anfitrión|creador)|(?:empezó|ha empezado) a seguir(?:te| al anfitrión)|te sigue)[.!]?$/i.test(message));
    const join = kind === 'join-message' || (['social-message','member-message'].includes(kind) &&
      /^(?:se (?:ha unido|unió)|entró|ha entrado|joined)(?: (?:al|the) (?:live|directo|chat))?[.!]?$/i.test(message));
    if (!follow && !join && (!message || kind !== 'chat-message')) continue;
    const signature = JSON.stringify([name,message,follow,join]);
    // TikTok can rebuild an entire list with new DOM nodes in a single poll.
    const count = (visible.get(signature) ?? 0) + 1;
    visible.set(signature, count);
    if (!first && count > (seen.get(signature) ?? 0)) queue.push({name,message,follow,join});
  }
  if (visible.size) seen = visible;
  if (queue.length > 64) queue.splice(0,queue.length-64);
}
