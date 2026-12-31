import { chatSpeech, filteredSpeech } from './chat-policy.mjs';
import { musicCommand } from './song-requests.mjs';

export const chatVoiceLimits = {
  cooldown: { min: 2, max: 30, default: 5 },
  perMinute: { min: 2, max: 20, default: 10 },
  queue: { min: 1, max: 6, default: 3 },
  maxAge: { min: 5, max: 30, default: 12 },
  duplicateWindow: { min: 10, max: 90, default: 30 }
};

export function readChatVoiceLimits(saved) {
  return Object.fromEntries(Object.entries(chatVoiceLimits).map(([key, {min, max, default: fallback}]) => {
    const value = saved?.[key];
    return [key, Number.isInteger(value) && value >= min && value <= max ? value : fallback];
  }));
}

const identity = value => value.normalize('NFKC').replace(/\p{Cf}/gu, '').trim().toLowerCase();
const graphemes = new Intl.Segmenter();

function repeatedCharacters(value) {
  let previous, count = 0;
  for (const { segment } of graphemes.segment(identity(value))) {
    count = segment === previous ? count + 1 : 1;
    if (count >= 6 && !/^\s$/u.test(segment)) return true;
    previous = segment;
  }
  return false;
}

function repeatedWords(words) {
  let previous, run = 0;
  const counts = new Map();
  for (const word of words) {
    run = word === previous ? run + 1 : 1;
    const count = (counts.get(word) ?? 0) + 1;
    if (run >= 4 || (count >= 5 && count / words.length >= 0.7)) return true;
    counts.set(word, count);
    previous = word;
  }
  // Catch a repeated pair or short phrase as well as a single repeated word.
  for (const size of [2, 3]) {
    if (words.length < size * 4 || words.length % size) continue;
    if (words.every((word, index) => word === words[index % size])) return true;
  }
  return false;
}

export function createAutomaticChatSpeech() {
  const recent = [];
  const readings = [];
  return {
    candidate(item, mode, limits, now) {
      if (mode !== 'all' && mode !== 'fixed') return;
      if (musicCommand(item) !== undefined) return;
      const { message } = item;
      // Chat providers already bound the input. Keep moderation authoritative.
      const text = mode === 'all' ? filteredSpeech(message) : chatSpeech(message).phrase;
      if (!text || repeatedCharacters(message)) return;
      const words = identity(text).normalize('NFD').replace(/\p{M}/gu, '')
        .replace(/(\p{L})\1{2,}/gu, '$1').match(/[\p{L}\p{N}]+/gu) ?? [];
      if (repeatedWords(words)) return;
      const fingerprint = words.join(' ');
      const account = identity(String(item.senderId || item.voter || ''));
      const name = identity(item.name).replace(/^@/, '');
      const sameAuthor = entry => entry.type === item.type &&
        (account && entry.account ? account === entry.account : name === entry.name);

      // Keep history across transport reconnects and mode changes in this session.
      while (recent.length && now - recent[0].at >= chatVoiceLimits.duplicateWindow.max * 1000) recent.shift();
      let copies = 0;
      for (const entry of recent) {
        const age = now - entry.at;
        if (age < limits.cooldown * 1000 && sameAuthor(entry)) return;
        if (age >= limits.duplicateWindow * 1000) continue;
        if (item.id && item.type === entry.type && item.id === entry.id) return;
        if (fingerprint !== entry.fingerprint) continue;
        if (sameAuthor(entry) || (words.length >= 4 && ++copies >= 2)) return;
      }
      return { text, entry: { at: now, type: item.type, id: item.id, name, account, fingerprint }, sameAuthor };
    },
    remember(candidate) {
      if (recent.length >= 256) recent.shift();
      recent.push(candidate.entry);
    },
    mayStart(at, limits) {
      return readings.filter(time => at - time < 60_000).length < limits.perMinute;
    },
    started(at) {
      while (readings.length && at - readings[0] >= 60_000) readings.shift();
      readings.push(at);
    }
  };
}
