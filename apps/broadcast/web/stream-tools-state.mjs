export function readOptions(text) {
  return text.split(/\r?\n/).map(line => line.trim().slice(0, 70)).filter(Boolean);
}

export function readWheelOptions(text) {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

const pad = value => String(value).padStart(2, '0');
export const formatTime = seconds => pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60);

// Durations travel with their lines when a list is pasted, reordered or duplicated.
export function parseChallenges(text) {
  return readWheelOptions(text).map(line => {
    const match = /\s+\|\s*(\d{1,4}):([0-5]\d)$/.exec(line);
    return match ? { name: line.slice(0, match.index), seconds: Number(match[1]) * 60 + Number(match[2]) } :
      { name: line, seconds: 0 };
  });
}

export function startChallenge(entry, formats, now) {
  return { name: entry.name, description: entry.description ?? '', prize: entry.prize ?? '',
    formats: new Set(formats), duration: entry.seconds * 1000,
    end: entry.seconds ? now + entry.seconds * 1000 : null, paused: null };
}

export function remaining(goal, now) {
  if (!goal.duration) return null;
  return Math.max(0, Math.ceil((goal.paused ?? (goal.end - now)) / 1000));
}

export function togglePause(goal, now) {
  if (!remaining(goal, now)) return;
  if (goal.paused === null) goal.paused = goal.end - now;
  else {
    goal.end = now + goal.paused;
    goal.paused = null;
  }
}

export function expired(goal, now) {
  return goal.end !== null && goal.paused === null && now >= goal.end + 4000;
}

// Large wheels draw a bounded number of proportional ranges. The winner is
// always selected from the full list, never from the displayed groups.
export function wheelSectors(options) {
  const count = options.length;
  const groups = count > 60 ? 16 : count;
  const sectors = [];
  for (let index = 0; index < groups; index++) {
    const first = Math.floor(index * count / groups);
    const end = Math.floor((index + 1) * count / groups);
    sectors.push({ start: first / count, end: end / count,
      text: count <= 16 ? options[first] : groups === count ? String(first + 1) : (first + 1) + '–' + end });
  }
  return sectors;
}

export function wheelOpacity(spin, now) {
  if (!spin || spin.hidden) return 0;
  if (!spin.delay) return 1;
  return Math.min(1, Math.max(0, 1 - (now - spin.end - spin.delay) / 400));
}

export function createPoll(question, options) {
  return { question, options, counts: options.map(() => 0), voters: new Set(), open: true };
}

export function acceptVote(poll, { type, voter, name, message }) {
  if (!poll?.open) return false;
  const match = /^(?:!voto\s+)?([1-6])$/i.exec(message.trim());
  const option = Number(match?.[1]) - 1;
  if (!match || option >= poll.options.length) return false;
  const key = JSON.stringify([type, (voter || name).toLowerCase()]);
  if (poll.voters.has(key)) return false;
  poll.voters.add(key);
  poll.counts[option]++;
  return true;
}

// Each normalized objective gets one turn per round. Duplicate rows may
// carry different timers, so select the specific row only after the objective.
export function wheelPool(options) {
  const pool = new Map();
  options.forEach((name, index) => {
    const key = name.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');
    if (!pool.has(key)) pool.set(key, []);
    pool.get(key).push(index);
  });
  return pool;
}

function randomIndex(count) {
  const range = 2 ** 32;
  const limit = range - range % count;
  const sample = new Uint32Array(1);
  do { crypto.getRandomValues(sample); } while (sample[0] >= limit);
  return sample[0] % count;
}

export function drawTicket(pool, round, pick = randomIndex) {
  if (!pool.size) throw new Error('Faltan opciones para girar.');
  const used = new Set((round.used ?? []).filter(key => pool.has(key)));
  const available = [...pool.keys()].filter(key => !used.has(key));
  if (!available.length) {
    used.clear();
    for (const key of pool.keys()) if (pool.size === 1 || key !== round.last) available.push(key);
  }
  const key = available[pick(available.length)];
  const rows = pool.get(key);
  used.add(key);
  round.last = key;
  round.used = [...used];
  return rows.length === 1 ? rows[0] : rows[pick(rows.length)];
}

const turn = 2 * Math.PI;

export function createSpin(options, now, from = 0, random = Math.random, winner = Math.floor(random() * options.length)) {
  const target = -(winner + 0.5) * turn / options.length;
  const distance = ((target - from) % turn + turn) % turn;
  return { options, winner, from, to: from + 5 * turn + distance, start: now, end: now + 3300 };
}

export function spinAngle(spin, now) {
  const progress = Math.max(0, Math.min(1, (now - spin.start) / (spin.end - spin.start)));
  return spin.from + (spin.to - spin.from) * (1 - (1 - progress) ** 4);
}
