export const libraryKey = "avatar-studio-transformations-v1";

const label = value => typeof value === "string" && value.trim().length > 0;
export function validSequence(sequence) {
  const phases = sequence?.phases;
  return label(sequence?.id) && label(sequence.name) && label(sequence.event) &&
    Array.isArray(phases) && phases.length > 0 && phases.every((phase, index) =>
      label(phase?.form) && Number.isSafeInteger(phase.goal) &&
      phase.goal > (phases[index - 1]?.goal ?? 0));
}

export function loadSequences(storage, fallback) {
  let saved;
  try { saved = JSON.parse(storage.getItem(libraryKey)); } catch {}
  const sequences = new Map();
  const rows = saved?.version === 2 ? saved.rows : saved;
  if (Array.isArray(rows)) for (const item of rows) {
    if (validSequence(item)) sequences.set(item.id, item);
  }
  if (!sequences.size || (saved?.version !== 2 && !sequences.has(fallback.id))) sequences.set(fallback.id, fallback);
  return [...sequences.values()];
}

export function initialProgress() {
  return { total: 0, phase: 0, manual: false, startedAt: null };
}

// Only progress lives here. A phase's form is an opaque key for the renderer.
export function advance(phases, state, action, now) {
  if (action === "reset") return initialProgress();
  if (action === "transform" && state.phase) return state;
  const total = action === "rebase" ? 0 :
    Number.isSafeInteger(action) && action > state.total ? action : state.total;
  const selected = action === "transform" ? 1 :
    /^form:\d+$/.test(action) ? Number(action.slice(5)) : null;
  if (selected > phases.length) return state;
  const manual = action !== "auto" && (selected !== null || state.manual);
  const phase = manual ? selected ?? state.phase : phases.filter(row => total >= row.goal).length;
  return { total, manual, phase, startedAt: !phase ? null : phase === state.phase ? state.startedAt : now };
}

export function transformations(definitions) {
  const sequences = new Map();
  const progress = new Map();
  const samples = new Map();
  function put(sequence, now) {
    if (!validSequence(sequence)) throw new TypeError("Invalid transformation sequence");
    const { id, phases } = sequence;

    const old = sequences.get(id);
    if (old && (old.platform !== sequence.platform || old.event !== sequence.event || old.unit !== sequence.unit)) {
      samples.delete(id);
      progress.delete(id);
    }
    sequences.set(id, structuredClone(sequence));
    const state = progress.get(id) ?? initialProgress();
    progress.set(id, advance(phases, state, state.phase > phases.length ? "auto" : "settings", now));
  }
  for (const sequence of definitions) put(sequence, 0);
  function read(id) {
    const { phases } = sequences.get(id);
    const state = progress.get(id);
    const next = phases.find(row => row.goal > state.total);
    return { ...state, current: structuredClone(phases[state.phase - 1]),
      nextGoal: next?.goal ?? null, currentGoal: next?.goal ?? phases.at(-1).goal };
  }
  function dispatch(id, action, now) {
    if (action === "reset" && samples.has(id)) samples.get(id).base = samples.get(id).high;
    progress.set(id, advance(sequences.get(id).phases, progress.get(id), action, now));
    return read(id);
  }
  return {
    put, read, dispatch,
    remove(id) { sequences.delete(id); progress.delete(id); samples.delete(id); },
    receive(platform, event, session, total, now) {
      if (!session || !Number.isSafeInteger(total) || total < 0) return;
      for (const item of sequences.values()) {
        const { id } = item;
        if (item.enabled === false || item.platform !== platform || item.event !== event ||
            item.unit !== event || !["likes", "coins", "messages"].includes(event)) continue;
        let sample = samples.get(id);
        if (sample?.session !== session) {
          if (sample) dispatch(id, "rebase", now);
          sample = { session, high: 0, base: 0 };
          samples.set(id, sample);
        }
        sample.high = Math.max(sample.high, total);
        if (sample.high - sample.base > progress.get(id).total) dispatch(id, sample.high - sample.base, now);
      }
    },
    winner(order) {
      let best;
      for (const item of order) {
        const state = progress.get(item.id);
        if (item.enabled === false || !(state.manual || state.phase)) continue;
        if (!best || (state.manual !== best.manual ? state.manual : item.priority > best.priority)) {
          best = { ...item, manual: state.manual };
        }
      }
      return best?.id;
    },
    input(id, { event, total }, now) {
      if (event !== sequences.get(id).event || !Number.isSafeInteger(total) || total < 0) return;
      return dispatch(id, total, now);
    },
    save(storage, order) {
      const data = order ? { version: 2, rows: order.map(id => sequences.get(id)) } : [...sequences.values()];
      storage.setItem(libraryKey, JSON.stringify(data));
    }
  };
}
