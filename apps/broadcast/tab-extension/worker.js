// IDs stay inside this browser session. No tab titles, URLs or page access.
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
  while (!signal.aborted) {
    const keys = [...links].filter(([, item]) => item.port === port).map(([key]) => key);
    if (!keys.length) return;
    try {
      const { active, requests } = await send(port, { action: 'wait', keys }, signal);
      if (signal.aborted) return;
      for (const key of keys) if (!active.includes(key)) links.delete(key);
      // Extension API activity also keeps the worker alive between long polls.
      await chrome.storage.session.set({ links: [...links] });
      for (const { key, serial } of requests ?? []) {
        const item = links.get(key);
        if (!item || signal.aborted) continue;
        const ok = await focus(item.tabId).catch(() => false);
        await send(port, { action: 'ack', key, serial, ok }, signal);
      }
    } catch {
      if (!signal.aborted) {
        for (const key of keys) links.delete(key);
        await chrome.storage.session.set({ links: [...links] });
      }
      return;
    }
  }
}
const ready = chrome.storage.session.get('links').then(data => {
  for (const [key, item] of data.links ?? []) links.set(key, item);
  restart();
});
chrome.runtime.onMessage.addListener(({ code, tabId }, sender, respond) => {
  const match = /^MR-(\d{1,5})-([a-f0-9-]{36})$/.exec(code);
  if (!match || sender.id !== chrome.runtime.id || !Number.isInteger(tabId) || +match[1] > 65535) return;
  const port = +match[1];
  ready.then(async () => {
    const { key } = await send(port, { action: 'claim', code: match[2] });
    if (!key) return respond(false);
    links.set(key, { port, tabId });
    await chrome.storage.session.set({ links: [...links] });
    restart();
    respond(true);
  }).catch(() => respond(false));
  return true;
});
function forget(id) {
  void ready.then(() => {
    const found = [...links].filter(([, item]) => item.tabId === id);
    if (!found.length) return;
    for (const [key] of found) links.delete(key);
    void chrome.storage.session.set({ links: [...links] });
    restart();
  });
}
chrome.tabs.onRemoved.addListener(forget);
chrome.tabs.onUpdated.addListener((id, change) => {
  if (change.status === 'loading') forget(id);
});
