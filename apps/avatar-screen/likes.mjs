import { advance, loadSequences } from "./transformations.mjs";

export const likesId = "celestial-likes";
export const forms = ["Celestial", "Super Saiyajin", "Super Saiyajin 2", "Super Saiyajin Dios", "Super Saiyajin 4", "Azul",
  "Kaiyoken x5", "Kaiyoken x10", "SS3", "SS Ego", "Ultra Instinct"];
export const defaults = [100, 500, 1000, 2500, 5000].map((goal, i) => ({
  goal, aura: true, particles: true, lightning: [1, 3, 4].includes(i)
}));

export function validSettings(rows) {
  return Array.isArray(rows) && rows.length === defaults.length && rows.every((row, i) =>
    Number.isSafeInteger(row?.goal) && row.goal > (rows[i - 1]?.goal ?? 0) &&
    ["aura", "particles", "lightning"].every(key => typeof row[key] === "boolean"));
}

export function likesSequence(rows) {
  return { id: likesId, name: "Celestial", event: "likes",
    phases: rows.map((row, i) => ({ ...row, form: forms[i + 1] })) };
}

export function studioSequences(storage) {
  let legacy;
  try { legacy = JSON.parse(storage.getItem("avatar-studio-power-v1")); } catch {}
  const fallback = likesSequence(validSettings(legacy) ? legacy : defaults);
  return loadSequences(storage, fallback);
}

export function asPower({ total, phase, manual, startedAt }) {
  return { likes: total, form: phase, manual, startedAt };
}

// Compatibility for callers using the original likes state.
export function updatePower(state, action, now, settings = defaults) {
  if (action === "transform" && state?.form) return state;
  return asPower(advance(settings, { ...state, total: state?.likes, phase: state?.form }, action, now));
}

function count(value) {
  const n = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

// Retain only a high-water mark and recent message IDs. Never retain the payload.
export function likeFeed() {
  const seen = new Set();
  let highest = 0;
  let baseline = 0;
  return {
    reset() { baseline = highest; },
    read(text) {
      if (typeof text !== "string" || text.length > 131072) return;
      let message;
      try { message = JSON.parse(text); } catch { return; }
      if (message?.event !== "like" || !message.data) return;
      const data = message.data;
      const raw = data.msgId ?? data.common?.msgId ?? message.msgId;
      const id = typeof raw === "string" ? (raw.length <= 128 ? raw.trim() : "") :
        count(raw) ? String(raw) : "";
      const identified = id && id !== "0";
      if (identified && seen.has(id)) return;
      const total = count(data.totalLikeCount ?? data.total);
      const delta = count(data.likeCount ?? data.count);
      if (!total && ((data.totalLikeCount ?? data.total) != null || !identified || !delta)) return;
      if (identified) {
        seen.add(id);
        if (seen.size > 4096) seen.delete(seen.values().next().value);
      }
      const next = total || highest + delta;
      if (next <= highest || !Number.isSafeInteger(next)) return;
      highest = next;
      return highest - baseline;
    }
  };
}

// Exact totals are monotonic per pairing. A lower reading can be an incomplete counter.
export function broadcastLikeFeed() {
  let session, highest = 0, baseline = 0;
  return {
    reset() { baseline = highest; },
    read(sample) {
      if (!/^[a-f0-9-]{36}$/.test(sample?.session)) return;
      const changed = session !== undefined && session !== sample.session;
      if (session !== sample.session) {
        session = sample.session;
        highest = baseline = 0;
      }
      const exact = Number.isSafeInteger(sample.total) && sample.total >= 0 && sample.total < 1e9;
      if (exact) highest = Math.max(highest, sample.total);
      return { changed, exact, total:highest - baseline };
    }
  };
}

// One read-only connection per Studio, independent of capture windows and receivers.
export function tikfinity(onTotal, onStatus) {
  const feed = likeFeed();
  let socket, retry, timeout, batch, pending;
  let delay = 1000;
  function flush() {
    clearTimeout(batch);
    batch = undefined;
    if (pending !== undefined) onTotal(pending);
    pending = undefined;
  }
  function reconnect() {
    clearTimeout(timeout);
    socket = undefined;
    onStatus("Retry in " + delay / 1000 + " s");
    retry = setTimeout(connect, delay);
    delay = Math.min(30000, delay * 2);
  }
  function connect() {
    if (socket) return;
    clearTimeout(retry);
    onStatus("Connecting…");
    try { socket = new WebSocket("ws://localhost:21213/"); }
    catch { reconnect(); return; }
    const client = socket;
    timeout = setTimeout(() => client.close(), 6000);
    client.onopen = () => {
      if (socket !== client) return;
      clearTimeout(timeout);
      delay = 1000;
      onStatus("Connected");
    };
    client.onmessage = ({ data }) => {
      if (socket !== client) return;
      const total = feed.read(data);
      if (total === undefined) return;
      pending = total;
      // Limit control-panel updates to four per second, independently of drawing.
      batch ??= setTimeout(flush, 250);
    };
    client.onclose = () => { if (socket === client) reconnect(); };
  }
  function disconnect() {
    clearTimeout(timeout);
    clearTimeout(retry);
    const client = socket;
    socket = undefined;
    client?.close();
    flush();
    onStatus("Off");
  }
  return { connect, disconnect, reset() {
    pending = undefined;
    clearTimeout(batch);
    batch = undefined;
    feed.reset();
  } };
}
