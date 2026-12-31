// Only session-scoped capabilities and routing metadata. Never store events or songs.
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
function drop(key) {
  const item = links.get(key);
  links.delete(key);
  if (item?.restoreDiscard && ![...links.values()].some(other => other.restoreDiscard && other.tabId === item.tabId))
    void chrome.tabs.update(item.tabId,{autoDiscardable:true}).catch(()=>{});
}

async function readLive(item,key,chatProbe) {
  // A frozen tab must not block the worker past Broadcast's 2 s request deadline.
  let timer;
  try {
    return await Promise.race([
      chrome.tabs.sendMessage(item.tabId,key ? {readLive:key,room:item.room,expires:Date.now()+1400,chatProbe} : 'live-ready',
        {frameId:0}).catch(()=>null),
      new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1500);})
    ]);
  } finally { clearTimeout(timer); }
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
      for (const key of keys) if (!active.includes(key)) drop(key);
      if (active.length !== keys.length) await chrome.storage.session.set({ links: [...links] });
      else if (!requests?.length) await chrome.storage.session.get('links');
      for (const { key, serial, chatProbe, musicControl, musicJob } of requests ?? []) {
        const item = links.get(key);
        if (!item || signal.aborted) continue;
        if (item.music && musicJob) {
          // Keep polling metadata while the page resolves the search or verifies the insertion.
          void chrome.tabs.sendMessage(item.tabId, {musicJob}, {frameId:0}).then(musicResult => {
            if (!signal.aborted && links.get(key) === item)
              return send(port, {action:'music-result', key, serial:musicJob.token, musicResult}, signal);
          }).catch(() => {});
          continue;
        }
        if (item.tiktok || item.kick) {
          const data = item.kick ? await chrome.tabs.sendMessage(item.tabId,{readKick:key,room:item.room},{frameId:0}).catch(()=>null)
            : await readLive(item,key,chatProbe === true);
          if (signal.aborted || !links.has(key)) continue;
          await send(port, { action: 'ack', key, serial, ok: !!data && !data.wrongRoom, wrongRoom:data?.wrongRoom,
            background:data?.background, events: data?.events, stats: data?.stats,
            ...(item.tiktok && chatProbe === true && {chatProbe:data?.chatProbe}) }, signal);
        } else if (item.music) {
          const data = await chrome.tabs.sendMessage(item.tabId, musicControl ? {musicControl} : 'song', { frameId: 0 }).catch(() => null);
          await send(port, { action: 'ack', key, serial, ok: !!data && !data.loading, song: data?.song, player:data?.player }, signal);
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
      for (const key of keys) drop(key);
      await chrome.storage.session.set({ links: [...links] });
      return;
    }
  }
}
// chrome.storage serializes as JSON. IndexedDB keeps the non-exportable CryptoKey
// scoped to this extension profile, separate from tab IDs and short-lived links.
const liveAlgorithm = {name:'ECDSA',namedCurve:'P-256'};
const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));

function liveCredential(service = 'live', value) {
  return new Promise((resolve,reject)=>{
    const open = indexedDB.open('masterrec-tiktok',1);
    open.onupgradeneeded = ()=>open.result.createObjectStore('links');
    open.onerror = ()=>reject(open.error);
    open.onsuccess = ()=>{
      const db = open.result;
      const tx = db.transaction('links',value===undefined?'readonly':'readwrite');
      const store = tx.objectStore('links');
      const request = value===undefined ? store.get(service) : store.put(value,service);
      tx.oncomplete = ()=>{db.close();resolve(request.result);};
      tx.onabort = ()=>{db.close();reject(tx.error);};
    };
  });
}
async function readerRoom(tabId,service) {
  if (service==='live') return readLive({tabId});
  const result = await chrome.tabs.sendMessage(tabId,service+'-ready',{frameId:0}).catch(()=>null);
  if (service==='music') return result===true ? 'music.youtube.com' : null;
  return typeof result==='string' && /^kick:[a-z0-9_-]{1,80}$/.test(result) ? result : null;
}
async function attachLive(key,port,tabId,room,service) {
  const tab = await chrome.tabs.get(tabId);
  const item = {port,tabId,tiktok:service==='live',kick:service==='kick',music:service==='music',room};
  item.restoreDiscard = [...links.values()].some(other=>other.tabId===tabId && other.restoreDiscard);
  if (tab.autoDiscardable) {
    const changed = await chrome.tabs.update(tabId,{autoDiscardable:false}).catch(()=>null);
    item.restoreDiscard ||= !!changed;
  }
  links.set(key,item);
}

// A page announces itself on load and after a gap in polling. It never gets
// either the saved credential or the signature, only the current session key.
const resuming = new Set();
async function resumeLive(tabId,service) {
  await ready;
  const linked = () => [...links.values()].some(item=>channel(item)===(service==='live'?'chat':service));
  if (resuming.has(service) || linked()) return;
  resuming.add(service);
  try {
    const saved = await liveCredential(service);
    if (!saved) return;
    const room = await readerRoom(tabId,service);
    if (room!==saved.room) return;
    const {port,bindingId,privateKey,publicKey} = saved;
    const offer = await send(port,{action:'challenge',bindingId},AbortSignal.timeout(4000));
    if (offer.publicKey!==publicKey || !/^[a-f0-9-]{36}$/.test(offer.challenge)) return;
    const signature = encode(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},privateKey,
      new TextEncoder().encode(offer.challenge)));
    const {key} = await send(port,{action:'resume',bindingId,room,signature},AbortSignal.timeout(4000));
    if (!key || linked()) return;
    await attachLive(key,port,tabId,room,service);
    await chrome.storage.session.set({links:[...links]});
    restart();
  } finally { resuming.delete(service); }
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
chrome.runtime.onMessage.addListener(({ code, tabId, resumeLive:resume }, sender, respond) => {
  if (resume && sender.id === chrome.runtime.id && sender.tab && sender.frameId===0) {
    if ([true,'kick','music'].includes(resume))
      void resumeLive(sender.tab.id,resume===true?'live':resume).catch(()=>{});
    return;
  }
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
    const service = tiktok ? 'live' : kick ? 'kick' : music ? 'music' : null;
    const room = music ? 'music.youtube.com' : service && await readerRoom(tabId,service);
    if (tiktok && (typeof room !== 'string' || !/^\/@[^/]+\/live$/.test(room))) return respond('live');
    if (kick && !room) return respond('kick');
    const identity = service && await crypto.subtle.generateKey(liveAlgorithm,false,['sign','verify']);
    const publicKey = identity ? encode(await crypto.subtle.exportKey('spki',identity.publicKey)) : undefined;
    const {key,bindingId} = await send(port,{action:'claim',code:match[3],music,tiktok,kick,
      ...(service && {room,publicKey})},AbortSignal.timeout(6000));
    if (!key) return respond('expired');
    if (service) {
      if (bindingId) await liveCredential(service,{port,bindingId,room,publicKey,privateKey:identity.privateKey});
      await attachLive(key,port,tabId,room,service);
    } else links.set(key,{port,tabId,music,tiktok,kick});
    await chrome.storage.session.set({ links: [...links] });
    restart();
    respond(true);
  }).catch(() => respond('offline'));
  return true;
});
function forget(id, focusOnly = false) {
  void ready.then(() => {
    const found = [...links].filter(([, item]) => item.tabId === id && !(focusOnly && (item.music || item.tiktok || item.kick)));
    if (!found.length) return;
    for (const [key,item] of found) {
      if (item.tiktok || item.kick || item.music) void send(item.port,{action:'closed',key},AbortSignal.timeout(2000)).catch(()=>{});
      drop(key);
    }
    void chrome.storage.session.set({ links: [...links] });
    restart();
  });
}
chrome.tabs.onRemoved.addListener(id => forget(id));
chrome.tabs.onUpdated.addListener((id, change) => {
  // Each chat reader also checks the original room before reading any rows.
  if (change.status === 'loading') forget(id, true);
});
