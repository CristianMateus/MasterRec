// Store only the link, tab ID and mode. Song metadata is never persisted.
const links = new Map();
const listeners = new Map();
const channel = item => item.kick ? 'kick' : item.tiktok ? 'chat' : item.music ? 'music' : 'focus';
async function send(port, data, signal) {
  const response = await fetch('http://127.0.0.1:' + port + '/tab-link', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data), redirect: 'error', credentials: 'omit', signal
  });
  if (!response.ok) throw new Error();
  return response.json();
}
async function focus(id) {
  const tab = await chrome.tabs.get(id);
  if (tab.discarded) return false;
  await chrome.tabs.update(id, { active: true });
  const target = await chrome.windows.get(tab.windowId);
  if (target.state === 'minimized') await chrome.windows.update(tab.windowId, { state: 'normal' });
  const result = await chrome.windows.update(tab.windowId, { focused: true });
  return result.focused && (await chrome.tabs.get(id)).active;
}
function restart() {
  // A slow player tab must not consume TikTok's two-second response window.
  const groups = new Map();
  for (const [key, item] of links) {
    const id = item.port + ':' + channel(item);
    if (!groups.has(id)) groups.set(id, {port:item.port, keys:[]});
    groups.get(id).keys.push(key);
  }
  for (const [id, listener] of listeners) {
    if (listener.signature === groups.get(id)?.keys.join()) continue;
    listener.controller.abort();
    listeners.delete(id);
  }
  for (const [id, {port, keys}] of groups) {
    if (listeners.has(id)) continue;
    const controller = new AbortController();
    listeners.set(id, {controller,signature:keys.join()});
    void listen(port, keys, controller.signal).finally(() => {
      if (listeners.get(id)?.controller === controller) listeners.delete(id);
    });
  }
}
async function listen(port, group, signal) {
  let retryUntil = 0;
  while (!signal.aborted) {
    const keys = group.filter(key => links.has(key));
    if (!keys.length) return;
    try {
      const { active, requests } = await send(port, { action: 'wait', keys }, signal);
      if (signal.aborted) return;
      retryUntil = 0;
      for (const key of keys) if (!active.includes(key)) links.delete(key);
      if (active.length !== keys.length) await chrome.storage.session.set({ links: [...links] });
      else if (!requests?.length) await chrome.storage.session.get('links');
      for (const { key, serial } of requests ?? []) {
        const item = links.get(key);
        if (!item || signal.aborted) continue;
        if (item.tiktok || item.kick) {
          const data = await chrome.tabs.sendMessage(item.tabId, item.kick ? {readKick:key} : { readLive: key }, { frameId: 0 }).catch(() => null);
          await send(port, { action: 'ack', key, serial, ok: !!data, events: data?.events, stats: data?.stats }, signal);
        } else if (item.music) {
          const data = await chrome.tabs.sendMessage(item.tabId, 'song', { frameId: 0 }).catch(() => null);
          await send(port, { action: 'ack', key, serial, ok: !!data && !data.loading, song: data?.song }, signal);
        } else {
          const ok = await focus(item.tabId).catch(() => false);
          await send(port, { action: 'ack', key, serial, ok }, signal);
        }
      }
    } catch {
      if (signal.aborted) return;
      // Keep the original tab and key through a transient local transport failure.
      retryUntil ||= Date.now() + 40000;
      if (Date.now() < retryUntil && keys.some(key => links.get(key)?.music || links.get(key)?.tiktok || links.get(key)?.kick)) {
        await new Promise(resolve => setTimeout(resolve, 400));
        continue;
      }
      for (const key of keys) links.delete(key);
      await chrome.storage.session.set({ links: [...links] });
      return;
    }
  }
}
const ready = chrome.storage.session.get('links').then(data => {
  for (const [key, item] of data.links ?? []) links.set(key, item);
  restart();
});
async function waitForReader(tabId) {
  // A tab can still be navigating when the popup opens. Don't consume its code yet.
  for (let attempt = 0; attempt < 25; attempt++) {
    const ready = await chrome.tabs.sendMessage(tabId, 'music-ready', { frameId: 0 }).catch(() => false);
    if (ready === true) return true;
    await new Promise(resolve => setTimeout(resolve, 400));
  }
  return false;
}
chrome.runtime.onMessage.addListener(({ code, tabId }, sender, respond) => {
  const match = /^MR-(MUSIC-|LIVE-|KICK-)?(\d{1,5})-([a-f0-9-]{36})$/.exec(code);
  if (sender.id !== chrome.runtime.id || !Number.isInteger(tabId)) return;
  if (!match || !+match[2] || +match[2] > 65535) {
    respond('invalid');
    return;
  }
  const port = +match[2];
  const music = match[1] === 'MUSIC-', tiktok = match[1] === 'LIVE-', kick = match[1] === 'KICK-';
  ready.then(async () => {
    if (music && !await waitForReader(tabId)) return respond('reader');
    if (tiktok && !await chrome.tabs.sendMessage(tabId, 'live-ready', { frameId: 0 }).catch(() => false)) return respond('live');
    if (kick && !await chrome.tabs.sendMessage(tabId, 'kick-ready', { frameId: 0 }).catch(() => false)) return respond('kick');
    const { key } = await send(port, { action: 'claim', code: match[3], music, tiktok, kick }, AbortSignal.timeout(6000));
    if (!key) return respond('expired');
    links.set(key, { port, tabId, music, tiktok, kick });
    await chrome.storage.session.set({ links: [...links] });
    restart();
    respond(true);
  }).catch(() => respond('offline'));
  return true;
});
function forget(id, focusOnly = false) {
  void ready.then(() => {
    const found = [...links].filter(([, item]) => item.tabId === id && !(focusOnly && item.music));
    if (!found.length) return;
    for (const [key] of found) links.delete(key);
    void chrome.storage.session.set({ links: [...links] });
    restart();
  });
}
chrome.tabs.onRemoved.addListener(id => forget(id));
chrome.tabs.onUpdated.addListener((id, change) => {
  // YouTube Music can navigate between tracks. Only its content script can answer.
  if (change.status === 'loading') forget(id, true);
});
