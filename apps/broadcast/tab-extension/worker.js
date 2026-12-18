// Store only the link, tab ID and mode. Song metadata is never persisted.
const links = new Map();
let pending;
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
  pending?.abort();
  pending = new AbortController();
  const ports = new Set([...links.values()].map(item => item.port));
  for (const port of ports) void listen(port, pending.signal);
}
async function listen(port, signal) {
  let retryUntil = 0;
  while (!signal.aborted) {
    const keys = [...links].filter(([, item]) => item.port === port).map(([key]) => key);
    if (!keys.length) return;
    try {
      const { active, requests } = await send(port, { action: 'wait', keys }, signal);
      if (signal.aborted) return;
      retryUntil = 0;
      for (const key of keys) if (!active.includes(key)) links.delete(key);
      // Extension API activity also keeps the worker alive between long polls.
      await chrome.storage.session.set({ links: [...links] });
      for (const { key, serial } of requests ?? []) {
        const item = links.get(key);
        if (!item || signal.aborted) continue;
        if (item.tiktok) {
          const data = await chrome.tabs.sendMessage(item.tabId, { readLive: key }, { frameId: 0 }).catch(() => null);
          await send(port, { action: 'ack', key, serial, ok: !!data, events: data?.events }, signal);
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
      if (Date.now() < retryUntil && keys.some(key => links.get(key)?.music)) {
        await new Promise(resolve => setTimeout(resolve, 2200));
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
  const match = /^MR-(MUSIC-|LIVE-)?(\d{1,5})-([a-f0-9-]{36})$/.exec(code);
  if (sender.id !== chrome.runtime.id || !Number.isInteger(tabId)) return;
  if (!match || !+match[2] || +match[2] > 65535) {
    respond('invalid');
    return;
  }
  const port = +match[2];
  const music = match[1] === 'MUSIC-', tiktok = match[1] === 'LIVE-';
  ready.then(async () => {
    if (music && !await waitForReader(tabId)) return respond('reader');
    if (tiktok && !await chrome.tabs.sendMessage(tabId, 'live-ready', { frameId: 0 }).catch(() => false)) return respond('live');
    const { key } = await send(port, { action: 'claim', code: match[3], music, tiktok }, AbortSignal.timeout(6000));
    if (!key) return respond('expired');
    links.set(key, { port, tabId, music, tiktok });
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
