export const forms = ["Celestial", "Super Saiyajin", "Super Saiyajin 2", "Super Saiyajin Dios", "Super Saiyajin 4", "Azul"];
export const defaults = [100, 500, 1000, 2500, 5000].map((goal, i) => ({
  goal, aura: true, particles: true, lightning: [1, 3, 4].includes(i)
}));

export function validSettings(rows) {
  return Array.isArray(rows) && rows.length === defaults.length && rows.every((row, i) =>
    Number.isSafeInteger(row?.goal) && row.goal > (rows[i - 1]?.goal ?? 0) &&
    ["aura", "particles", "lightning"].every(key => typeof row[key] === "boolean"));
}

// Totals are cumulative within a session. Replays never restart the animation.
export function updatePower(state, action, now, settings = defaults) {
  if (action === "reset") return { likes: 0, form: 0, manual: false, startedAt: null };
  if (action === "transform" && state.form) return state;
  const likes = Number.isSafeInteger(action) && action > state.likes ? action : state.likes;
  const selected = action === "transform" ? 1 : /^form:[0-5]$/.test(action) ? Number(action.slice(5)) : null;
  const manual = action !== "auto" && (selected !== null || state.manual);
  const form = manual ? selected ?? state.form : settings.filter(row => likes >= row.goal).length;
  return { likes, manual, form, startedAt: form === 0 ? null : form === state.form ? state.startedAt : now };
}
