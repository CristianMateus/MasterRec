import { randomUUID } from 'node:crypto';

// Focus and metadata links have separate capabilities. Neither gets the studio token.
export function createTabFocus() {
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
  function studio({ action, id, music = false, tiktok = false, kick = false }) {
    expire();
    if (action === 'pair' && entries.size < 128) {
      const code = randomUUID(), id = randomUUID();
      if ([music,tiktok,kick].filter(Boolean).length>1) return {};
      entries.set(id, { code, music: music === true, tiktok: tiktok === true, kick: kick === true, until: Date.now() + 90000 });
      return { id, code };
    }
    const entry = entries.get(id);
    if (action === 'release') remove(id);
    if (!entry?.key || action === 'release') return { ready: false };
    if (['focus','song','chat','kick-chat'].includes(action)) {
      if (entry.music !== (action === 'song') || entry.tiktok !== (action === 'chat') ||
          entry.kick !== (action === 'kick-chat')) return { ready: false };
      entry.finish?.(false);
      return new Promise(resolve => {
        const serial = entry.serial = randomUUID();
        const timeout = setTimeout(() => finish(false), 2000);
        function finish(ok, payload, stats) {
          if (entry.serial !== serial) return;
          clearTimeout(timeout);
          delete entry.serial;
          delete entry.finish;
          if (entry.tiktok || entry.kick) resolve({ ready: true, ok, events: payload ?? [], ...(stats && { stats }) });
          else resolve(entry.music ? { ready: true, ok, song: payload ?? null } : { ready: true, ok });
        }
        entry.finish = finish;
        entry.wake?.();
      });
    }
    return { ready: true };
  }
  function extension({ action, code, keys, key, serial, ok, music, song, tiktok, kick, events, stats }, origin, res) {
    expire();
    if (action === 'claim' && typeof code === 'string') {
      const entry = [...entries.values()].find(item => item.code === code);
      if (!entry || entry.music !== (music === true) || entry.tiktok !== (tiktok === true) || entry.kick !== (kick === true)) return {};
      delete entry.code;
      entry.key = randomUUID();
      entry.origin = origin;
      entry.until = Date.now() + 45000;
      return { key: entry.key };
    }
    const owned = [...entries.values()].filter(item => item.origin === origin && item.key);
    if (action === 'ack') {
      const entry = owned.find(item => item.key === key && item.serial === serial);
      if (entry?.tiktok || entry?.kick) {
        const counters = {};
        for (const field of ['viewers','likes']) {
          const n = stats?.[field];
          if (Number.isSafeInteger(n) && n >= 0 && n < 1e9) counters[field] = n;
        }
        const clean = (str, n) => typeof str === 'string' ? str.slice(0,n) : '';
        entry.finish?.(ok === true, ok === true && Array.isArray(events) ? events.slice(0,12).map(e => ({
          name: clean(e?.name,48), message: clean(e?.message,250), follow: entry.tiktok && e?.follow === true
        })) : [], entry.tiktok && ok === true && stats ? counters : undefined);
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
        const remaining = active.filter(item => [...entries.values()].includes(item));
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
