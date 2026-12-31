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
  let liveEntry, kickEntry, kickSession;
  function avatarKick() {
    if (kickEntry?.key && entries.get(kickEntry.id) === kickEntry &&
        Date.now() - kickEntry.counterTime <= 5000) {
      return { session: kickSession.id, total: kickSession.total };
    }
  }
  function avatarLikes() {
    if (!liveEntry?.key || entries.get(liveEntry.id) !== liveEntry ||
        Date.now() - liveEntry.counterTime > 5000) return {};
    return { session: liveEntry.binding?.id ?? liveEntry.id, ...liveEntry.likes };
  }
  const expire = () => {
    for (const [id, entry] of entries) if (entry.until < Date.now()) remove(id);
  };
  function remove(id) {
    const entry = entries.get(id);
    entries.delete(id);
    entry?.job?.finish();
    entry?.finish?.(false);
    entry?.wake?.();
  }
  function studio({ action, id, control, music = false, tiktok = false, kick = false, binding }) {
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
    if (action === 'music-request') {
      if (!entry.music || entry.job) return {error:'busy'};
      const query = typeof control?.query === 'string' && control.query.trim().slice(0,120);
      const choice = typeof control?.choice === 'string' && /^[a-f0-9-]{36}$/.test(control.choice) && control.choice;
      if (!query && !choice) return {error:'invalid'};
      return new Promise(resolve => {
        const command = {token:randomUUID(), expires:Date.now()+14000, ...(choice ? {choice,next:control.next === true} : {query})};
        const timer = setTimeout(finish, 15000);
        function finish(result) {
          clearTimeout(timer);
          delete entry.job;
          resolve(result ?? {error:'timeout'});
        }
        entry.job = {command, finish};
        entry.wake?.();
      });
    }
    if (action === 'music-control') {
      if (!entry.music || !entry.player || entry.player.id !== control?.id ||
          entry.player.until <= Date.now()) return {ok:false};
      const {volume, muted, transport, track} = control;
      if (entry.queued?.transport || entry.musicControl?.transport) return {ok:false};
      const command = {id:control.id, expires:Date.now()+1800};
      if (Number.isInteger(volume) && volume >= 0 && volume <= 100) command.volume = volume;
      else if (typeof muted === 'boolean') command.muted = muted;
      else if (track && track === entry.player.track && !entry.queued &&
          (transport === 'skip' ? entry.player.canSkip :
            transport === 'pause' ? !entry.player.paused : transport === 'resume' && entry.player.paused)) {
        Object.assign(command,{transport,track,token:randomUUID()});
      }
      else return {ok:false};
      entry.queued = command;
      entry.startRead?.();
      return {ok:true};
    }
    if (['focus','song','chat','kick-chat'].includes(action)) {
      if (entry.music !== (action === 'song') || entry.tiktok !== (action === 'chat') ||
          entry.kick !== (action === 'kick-chat')) return { ready: false };
      entry.finish?.(false);
      const chat = entry.tiktok || entry.kick;
      const delay = entry.queued ? 0 : Math.max(0, (entry.nextRead ?? 0) - performance.now());
      return new Promise(resolve => {
        let start, timeout;
        function poll() {
          clearTimeout(start);
          delete entry.startRead;
          clearTimeout(timeout);
          entry.musicControl = entry.queued ?? entry.musicControl;
          delete entry.queued;
          entry.serial = randomUUID();
          timeout = setTimeout(() => finish(false), 2000);
          entry.wake?.();
        }
        function finish(ok, payload, stats, background, revoked) {
          if (entry.finish !== finish) return;
          clearTimeout(start);
          clearTimeout(timeout);
          delete entry.serial;
          delete entry.startRead;
          delete entry.musicControl;
          delete entry.refreshMusic;
          delete entry.finish;
          if (revoked) return resolve({ready:false,ok:false,revoked:true});
          if (chat) {
            entry.nextRead = performance.now() + (ok ? (payload?.length >= 12 ? 25 : 160) : 750);
            resolve({ ready: true, ok, events: payload ?? [], ...(entry.binding && {binding:entry.binding}), ...(stats && { stats }), ...(background && {background:true}) });
          } else if (entry.music) {
            entry.nextRead = performance.now() + 2000;
            const player = ok && payload?.player;
            entry.player = player ? {...player, until:Date.now()+5000} : null;
            if (!player || entry.queued?.id !== player.id) delete entry.queued;
            resolve({ ready: true, ok, song: payload?.song ?? null, ...(player && {player}), ...(entry.binding && {binding:entry.binding}) });
          } else resolve({ ready: true, ok });
        }
        entry.finish = finish;
        if (entry.music) entry.refreshMusic = poll;
        if (delay) {
          if (entry.music) entry.startRead = poll;
          start = setTimeout(poll, delay);
        }
        else poll();
      });
    }
    return { ready: true };
  }
  function extension({ action, code, keys, key, serial, ok, music, song, player, musicResult, tiktok, kick, events, stats, background, wrongRoom, publicKey, room, bindingId, signature }, origin, res) {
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
    if (action === 'music-result') {
      const reader = owned.find(item => item.music && item.key === key);
      const job = reader?.job;
      if (!job || job.command.token !== serial || job.command.expires < Date.now()) return {};
      const clean = value => typeof value === 'string' ? value.trim().slice(0,120) : '';
      if (job.command.choice && musicResult?.added === true) {
        reader.nextRead = 0;
        reader.refreshMusic?.();
        job.finish({added:true, ...(musicResult.started === true && {started:true})});
      } else if (job.command.query && Array.isArray(musicResult?.matches)) {
        const matches = musicResult.matches.slice(0,12).map(row => ({
          title:clean(row?.title), artist:clean(row?.artist), detail:clean(row?.detail), choice:clean(row?.choice)
        })).filter(row => row.title && /^[a-f0-9-]{36}$/.test(row.choice));
        job.finish({matches});
      } else job.finish({error:clean(musicResult?.error) || 'unsupported'});
      return {};
    }
    if (action === 'closed') {
      const entry = owned.find(item=>item.key===key && (item.tiktok || item.kick || item.music));
      if (entry?.binding) {
        entry.job?.finish();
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
        for (const field of ['viewers','likes','viewersEstimate','likesEstimate']) {
          const n = stats?.[field];
          if (Number.isSafeInteger(n) && n >= 0 && n < 1e9) counters[field] = n;
        }
        if (entry.kick && entry.finish) {
          kickEntry = entry;
          entry.counterTime = ok === true ? Date.now() : -Infinity;
          const binding = entry.binding?.id ?? entry.id;
          if (kickSession?.binding !== binding) kickSession = { binding, id: randomUUID(), total: 0 };
          if (ok === true && Array.isArray(events)) {
            kickSession.total += events.slice(0,12).filter(e =>
              typeof e?.message === 'string' && e.message.trim()).length;
          }
        }
        if (entry.tiktok) {
          liveEntry = entry;
          entry.counterTime = ok === true ? Date.now() : -Infinity;
          entry.likes = { total: counters.likes, estimate: counters.likesEstimate };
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
        const valid = typeof player?.id === 'string' && /^[a-f0-9-]{36}$/.test(player.id) &&
          Number.isInteger(player.volume) && player.volume >= 0 && player.volume <= 100 &&
          typeof player.muted === 'boolean';
        entry.finish?.(ok === true, {
          player: valid ? {id:player.id, volume:player.volume, muted:player.muted,
            ...(typeof player.track === 'string' && /^[a-f0-9-]{36}$/.test(player.track) &&
              typeof player.paused === 'boolean' && {track:player.track,paused:player.paused,canSkip:player.canSkip === true})
          } : null,
          song: ok === true && title ? { title, artist: clean(song.artist),
            ...(upcoming.length ? { upcoming } : {}) } : null });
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
          requests: remaining.flatMap(item => {
            if (!item.job || item.job.sent) return [];
            item.job.sent = true;
            return [{key:item.key, musicJob:item.job.command}];
          }).concat(remaining.filter(item => item.serial).map(({ key, serial, musicControl }) =>
            ({ key, serial, ...(musicControl && {musicControl}) }))) });
      }
      res.once('close', wake);
      for (const item of active) {
        item.until = Date.now() + 45000;
        item.wake = wake;
      }
      if (active.some(item => item.serial || (item.job && !item.job.sent))) wake();
    });
  }
  return { studio, extension, avatarLikes, avatarKick };
}
