import { createPublicKey, randomUUID, verify } from 'node:crypto';

// The studio persists only the extension's public identity, never the code or session key.
function liveIdentity(binding, {music, kick, tiktok}) {
  const validRoom = music ? binding?.room === 'music.youtube.com' :
    kick ? /^kick:[a-z0-9_-]{1,80}$/.test(binding?.room) :
    tiktok && /^\/@[^/\s?#]{1,80}\/live$/.test(binding?.room);
  if (!binding || !/^chrome-extension:\/\/[a-p]{32}$/.test(binding.origin) ||
      !validRoom || !/^[a-f0-9-]{36}$/.test(binding.id) ||
      typeof binding.publicKey !== 'string' || binding.publicKey.length > 128) return;
  try {
    const verifier = createPublicKey({key:Buffer.from(binding.publicKey,'base64'),format:'der',type:'spki'});
    if (verifier.asymmetricKeyDetails?.namedCurve !== 'prime256v1') return;
    return {verifier, binding:{origin:binding.origin, room:binding.room, id:binding.id, publicKey:binding.publicKey}};
  } catch { return; }
}

// Focus and metadata links have separate capabilities. Neither gets the studio token.
export function createTabFocus(openExternal) {
  const entries = new Map();
  const expire = () => {
    for (const [id, entry] of entries) if (entry.until < Date.now()) remove(id);
  };
  function remove(id) {
    const entry = entries.get(id);
    entries.delete(id);
    entry?.finish?.(false);
    entry?.wake?.();
  }
  function studio({ action, id, music = false, tiktok = false, kick = false, binding }) {
    expire();
    if (action === 'restore') {
      if ([music,kick,tiktok].filter(Boolean).length !== 1 || entries.size >= 128) return {};
      const identity = liveIdentity(binding,{music,kick,tiktok});
      if (!identity) return {};
      for (const previous of entries.values()) {
        if (previous.binding?.id === binding.id && previous.origin === binding.origin) remove(previous.id);
      }
      const id = randomUUID();
      entries.set(id,{id, ...identity, tiktok, kick, music, origin:binding.origin, until:Date.now()+45000});
      return {id};
    }
    if (action === 'pair' && entries.size < 128) {
      const code = randomUUID(), id = randomUUID();
      if ([music,tiktok,kick].filter(Boolean).length>1) return {};
      entries.set(id, { id, code, music: music === true, tiktok: tiktok === true, kick: kick === true, until: Date.now() + 90000 });
      return { id, code };
    }
    const entry = entries.get(id);
    if (action === 'address' || action === 'open') {
      if (!entry?.binding || entry.music !== music || entry.kick !== kick || entry.tiktok !== tiktok) return {};
      const {room} = entry.binding;
      // The launcher only accepts canonical destinations from the paired reader.
      const url = music ? 'https://music.youtube.com/' :
        kick ? 'https://kick.com/popout/' + room.slice(5) + '/chat' :
        /^\/@[a-z0-9._-]{1,80}\/live$/i.test(room) ? 'https://www.tiktok.com' + room : null;
      if (!url) return {};
      if (action === 'address') return {url};
      if (entry.key || entry.openUntil > Date.now()) return {pending:true};
      entry.openUntil = Date.now()+10000;
      if (!openExternal) return {url};
      return openExternal(url).then(()=>({opened:true}),()=>{
        delete entry.openUntil;
        return {};
      });
    }
    if (action === 'release') remove(id);
    if (entry?.binding && !entry.key && action === (entry.music ? 'song' : entry.kick ? 'kick-chat' : 'chat')) {
      entry.until = Date.now()+45000;
      return {ready:false,waiting:true,binding:entry.binding};
    }
    if (!entry?.key || action === 'release') return { ready: false };
    if (['focus','song','chat','kick-chat'].includes(action)) {
      if (entry.music !== (action === 'song') || entry.tiktok !== (action === 'chat') ||
          entry.kick !== (action === 'kick-chat')) return { ready: false };
      entry.finish?.(false);
      return new Promise(resolve => {
        const serial = entry.serial = randomUUID();
        const timeout = setTimeout(() => finish(false), 2000);
        function finish(ok, payload, stats, background, revoked) {
          if (entry.serial !== serial) return;
          clearTimeout(timeout);
          delete entry.serial;
          delete entry.finish;
          if (revoked) return resolve({ready:false,ok:false,revoked:true});
          if (entry.tiktok || entry.kick) resolve({ ready: true, ok, events: payload ?? [], ...(entry.binding && {binding:entry.binding}), ...(stats && { stats }), ...(background && {background:true}) });
          else resolve(entry.music ? { ready: true, ok, song: payload ?? null, ...(entry.binding && {binding:entry.binding}) } : { ready: true, ok });
        }
        entry.finish = finish;
        entry.wake?.();
      });
    }
    return { ready: true };
  }
  function extension({ action, code, keys, key, serial, ok, music, song, tiktok, kick, events, stats, background, wrongRoom, publicKey, room, bindingId, signature }, origin, res) {
    expire();
    if (action === 'claim' && typeof code === 'string') {
      const entry = [...entries.values()].find(item => item.code === code);
      if (!entry || entry.music !== (music === true) || entry.tiktok !== (tiktok === true) || entry.kick !== (kick === true)) return {};
      if (publicKey !== undefined) {
        const identity = liveIdentity({id:randomUUID(),origin,room,publicKey},entry);
        if (!identity) return {};
        Object.assign(entry,identity);
      }
      delete entry.code;
      entry.key = randomUUID();
      entry.origin = origin;
      entry.until = Date.now() + 45000;
      return { key: entry.key, ...(entry.binding && {bindingId:entry.binding.id}) };
    }
    if (action === 'challenge' || action === 'resume') {
      const entry = [...entries.values()].find(item=>item.binding && item.origin===origin &&
        item.binding.id===bindingId && (action==='challenge' || item.binding.room===room));
      if (!entry) return {};
      if (action === 'challenge') {
        entry.challenge = randomUUID();
        entry.deadline = Date.now()+10000;
        return {challenge:entry.challenge,publicKey:entry.binding.publicKey};
      }
      if (!entry.challenge || Date.now()>entry.deadline || typeof signature!=='string' || signature.length>100) return {};
      const challenge = entry.challenge;
      delete entry.challenge;
      if (!verify('sha256',Buffer.from(challenge),{key:entry.verifier,dsaEncoding:'ieee-p1363'},Buffer.from(signature,'base64'))) return {};
      entry.finish?.(false);
      entry.key = randomUUID();
      entry.wake?.();
      entry.until = Date.now()+45000;
      return {key:entry.key};
    }
    const owned = [...entries.values()].filter(item => item.origin === origin && item.key);
    if (action === 'closed') {
      const entry = owned.find(item=>item.key===key && (item.tiktok || item.kick || item.music));
      if (entry?.binding) {
        delete entry.openUntil;
        delete entry.key;
        entry.finish?.(false);
        entry.wake?.();
      } else if (entry) remove(entry.id);
      return {};
    }
    if (action === 'ack') {
      const entry = owned.find(item => item.key === key && item.serial === serial);
      if (entry?.tiktok || entry?.kick) {
        if (wrongRoom === true) {
          entry.finish?.(false,undefined,undefined,false,true);
          remove(entry.id);
          return {};
        }
        const counters = {};
        for (const field of ['viewers','likes']) {
          const n = stats?.[field];
          if (Number.isSafeInteger(n) && n >= 0 && n < 1e9) counters[field] = n;
        }
        const clean = (str, n) => typeof str === 'string' ? str.slice(0,n) : '';
        entry.finish?.(ok === true, ok === true && Array.isArray(events) ? events.slice(0,12).map(e => ({
          name: clean(e?.name,48), message: clean(e?.message,250), follow: entry.tiktok && e?.follow === true,
          ...(entry.tiktok && e?.join === true && e?.follow !== true && {join:true})
        })) : [], entry.tiktok && ok === true && stats ? counters : undefined, entry.tiktok && background === true);
      } else if (entry?.music) {
        const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0,120) : '';
        const title = clean(song?.title);
        const upcoming = Array.isArray(song?.upcoming) ? song.upcoming.slice(0,10)
          .map(row => ({ title: clean(row?.title), artist: clean(row?.artist) })).filter(row => row.title) : [];
        entry.finish?.(ok === true, ok === true && title ? { title, artist: clean(song.artist),
          ...(upcoming.length ? { upcoming } : {}) } : null);
      } else entry?.finish?.(ok === true);
      return {};
    }
    if (action !== 'wait' || !Array.isArray(keys)) return {};
    const active = owned.filter(item => keys.includes(item.key));
    if (!active.length) return { active: [] };
    return new Promise(resolve => {
      const timer = setTimeout(wake, 10000);
      function wake() {
        clearTimeout(timer);
        res.off('close', wake);
        for (const item of active) if (item.wake === wake) delete item.wake;
        const remaining = active.filter(item => entries.get(item.id)===item && keys.includes(item.key));
        resolve({ active: remaining.map(item => item.key),
          requests: remaining.filter(item => item.serial).map(({ key, serial }) => ({ key, serial })) });
      }
      res.once('close', wake);
      for (const item of active) {
        item.until = Date.now() + 45000;
        item.wake = wake;
      }
      if (active.some(item => item.serial)) wake();
    });
  }
  return { studio, extension };
}
