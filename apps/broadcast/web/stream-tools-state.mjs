export function readOptions(text) {
  return text.split(/\r?\n/).map(line => line.trim().slice(0, 70)).filter(Boolean);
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

const turn = 2 * Math.PI;

export function createSpin(options, now, from = 0, random = Math.random) {
  const winner = Math.floor(random() * options.length);
  const target = -(winner + 0.5) * turn / options.length;
  const distance = ((target - from) % turn + turn) % turn;
  return { options, winner, from, to: from + 5 * turn + distance, start: now, end: now + 3300 };
}

export function spinAngle(spin, now) {
  const progress = Math.max(0, Math.min(1, (now - spin.start) / (spin.end - spin.start)));
  return spin.from + (spin.to - spin.from) * (1 - (1 - progress) ** 4);
}
