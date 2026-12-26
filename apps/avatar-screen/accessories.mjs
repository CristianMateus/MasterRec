const names = {
  wings: "Angel wings", halo: "Halo", glasses: "Sunglasses", hat: "Santa hat",
  beard: "Santa beard", horns: "Horns", bruises: "Bruises",
  orbit: "Orbiting angels", angel: "Little angel", devil: "Little devil"
};
const ranges = {
  x: ["Position X", -320, 320, 0, ""], y: ["Position Y", -400, 400, 0, ""],
  scale: ["Scale", 20, 250, 100, "%"], rotation: ["Rotation", -180, 180, 0, "°"]
};

export function normalizeSet(id, input) {
  const pieces = {};
  for (const key of Object.keys(names)) {
    const raw = input?.[key];
    const defaultsOn = id === "bunuelo-celestial" && (key === "halo" || key === "wings");
    const piece = pieces[key] = {
      visible: typeof raw?.visible === "boolean" ? raw.visible : defaultsOn,
      animated: raw?.animated !== false,
      layer: ["front", "back"].includes(raw?.layer) ? raw.layer : key === "wings" ? "back" : "front"
    };
    for (const [field, [, min, max, base]] of Object.entries(ranges)) {
      const n = raw?.[field];
      piece[field] = Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : base;
    }
  }
  return pieces;
}

export function accessoryEditor(onChange) {
  const el = id => document.getElementById(id);
  const panel = el("accessories");
  const choice = el("piece");
  const preset = el("preset");
  const name = el("preset-name");
  const status = el("preset-status");
  const entries = new Map();
  const sliders = {};
  let owner, entry, slot;
  const current = () => entry.pieces[choice.value];
  const storageKey = () => "avatar-studio-accessories-v1-" + owner;

  function open(visible) {
    panel.hidden = !visible;
    el("edit-accessories").setAttribute("aria-expanded", String(visible));
    if (visible && innerWidth < 1100) panel.scrollIntoView({ block: "nearest" });
  }
  el("edit-accessories").onclick = () => open(panel.hidden);
  el("close-accessories").onclick = () => open(false);
  for (const [key, label] of Object.entries(names)) choice.add(new Option(label, key));
  for (const [field, [label, min, max]] of Object.entries(ranges)) {
    const row = document.createElement("label");
    row.textContent = label;
    const output = document.createElement("output");
    const input = document.createElement("input");
    Object.assign(input, { type: "range", id: "piece-" + field, min, max });
    input.setAttribute("aria-label", label);
    row.append(output, input);
    el("piece-sliders").append(row);
    sliders[field] = { input, output };
    input.oninput = () => {
      current()[field] = input.valueAsNumber;
      output.value = input.value + ranges[field][4];
      onChange(entry.pieces);
    };
    input.onchange = () => save();
  }

  function render() {
    for (const [key, { input, output }] of Object.entries(sliders)) {
      input.value = current()[key];
      output.value = input.value + ranges[key][4];
    }
    for (const option of choice.options) {
      option.text = (entry.pieces[option.value].visible ? "✓ " : "") + names[option.value];
    }
    el("piece-visible").checked = current().visible;
    el("piece-animated").checked = current().animated;
    el("piece-layer").value = current().layer;
    for (const key of ["wings", "halo"]) el("celestial-" + key).checked = entry.pieces[key].visible;
  }

  function save(message = "") {
    status.textContent = message;
    try {
      const profile = entries.get(owner);
      if (slot) profile.forms[slot] = entry.pieces;
      else profile.pieces = entry.pieces;
      localStorage.setItem(storageKey(), JSON.stringify(profile));
    }
    catch { status.textContent = "Storage unavailable. Changes are in memory only."; }
  }
  function commit(message) {
    render();
    save(message);
    onChange(entry.pieces);
  }
  choice.onchange = render;
  for (const key of ["visible", "animated", "layer"]) {
    const input = el("piece-" + key);
    input.onchange = () => {
      current()[key] = key === "layer" ? input.value : input.checked;
      commit();
    };
  }
  for (const key of ["wings", "halo"]) {
    el("celestial-" + key).onchange = event => {
      entry.pieces[key].visible = event.target.checked;
      commit();
    };
  }
  el("piece-reset").onclick = () => {
    entry.pieces[choice.value] = normalizeSet(owner)[choice.value];
    commit();
  };

  function list(selected) {
    preset.replaceChildren(...entry.presets.map(({ name }) => new Option(name, name)));
    if (selected) preset.value = selected;
    if (!entry.presets.length) preset.add(new Option("No presets yet", ""));
    preset.disabled = el("preset-load").disabled = el("preset-delete").disabled = !entry.presets.length;
    name.value = "";
  }
  el("preset-save").onclick = () => {
    const label = name.value.trim();
    if (!label) return name.focus();
    const index = entry.presets.findIndex(p => p.name === label);
    if (index >= 0 && !confirm("Replace preset “" + label + "”?")) return;
    const item = { name: label, pieces: structuredClone(entry.pieces) };
    if (index < 0) entry.presets.push(item);
    else entry.presets[index] = item;
    list(label);
    save("Saved “" + label + "”");
  };
  el("preset-load").onclick = () => {
    entry.pieces = structuredClone(entry.presets[preset.selectedIndex].pieces);
    commit("Applied “" + preset.value + "”");
  };
  el("preset-delete").onclick = () => {
    if (!confirm("Delete preset “" + preset.value + "”?")) return;
    entry.presets.splice(preset.selectedIndex, 1);
    list();
    save("Preset deleted");
  };

  return function selectCharacter(id, label, form = 0) {
    owner = id;
    slot = form;
    if (!entries.has(id)) {
      let raw;
      try {
        raw = JSON.parse(localStorage.getItem(storageKey()));
        if (!raw && id === "bunuelo-celestial") {
          raw = { pieces: {} };
          for (const key of ["halo", "wings"]) {
            raw.pieces[key] = { visible: localStorage.getItem("avatar-studio-celestial-" + key) !== "off" };
          }
        }
      } catch {}
      const presets = Array.isArray(raw?.presets) ? raw.presets : [];
      const forms = {};
      for (let n = 1; n <= 5; n++) {
        if (raw?.forms?.[n]) forms[n] = normalizeSet(id, raw.forms[n]);
      }
      entries.set(id, { forms, pieces: normalizeSet(id, raw?.pieces), presets: presets
        .filter(p => typeof p?.name === "string" && p.name.trim())
        .map(p => ({ name: p.name, pieces: normalizeSet(id, p.pieces) })) });
    }
    const profile = entries.get(id);
    const pieces = slot ? (profile.forms[slot] ??= structuredClone(profile.pieces)) : profile.pieces;
    entry = { pieces, presets: profile.presets };
    el("accessory-owner").textContent = label;
    status.textContent = "";
    list();
    render();
    return entry.pieces;
  };
}
