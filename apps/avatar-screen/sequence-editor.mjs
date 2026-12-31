import { t } from "./i18n.mjs";
import { forms, defaults } from "./likes.mjs";
import { validSequence } from "./transformations.mjs";

export function sequenceEditor(list, engine, storage, refresh) {
  const el = id => document.getElementById(id);
  const field = key => el("sequence-" + key);
  const picker = el("sequence"), status = el("power-status");
  const platform = field("platform"), event = field("event"), unit = field("unit");
  const current = () => list.find(item => item.id === picker.value);
  let rows;
  function units(value) {
    const options = event.value === "amount" ? ["EUR", "USD", "GBP"] : [event.value];
    unit.replaceChildren(...options.map(name => new Option(name, name)));
    if (options.includes(value)) unit.value = value;
  }
  function events(value) {
    const options = platform.value === "Kick" ? [["messages", "Chat messages"]] :
      [["likes", "Likes"], ["coins", "Gifts"]];
    options.push(["amount", "Payment · unavailable"]);
    event.replaceChildren(...options.map(([id, label]) => new Option(label, id)));
    if (options.some(([id]) => id === value)) event.value = value;
    units();
  }
  platform.onchange = () => events();
  event.onchange = () => units();
  function phases() {
    return rows.map(r => ({ goal: r.goal.valueAsNumber, form: r.form.value,
      aura: r.aura.checked, particles: r.particles.checked, lightning: r.lightning.checked }));
  }
  function draw(items) {
    const container = el("power-rows");
    container.replaceChildren();
    rows = items.map((row, i) => {
      const group = document.createElement("fieldset");
      const legend = document.createElement("legend");
      legend.textContent = "Phase " + (i + 1);
      const form = document.createElement("select");
      form.setAttribute("aria-label", "Phase " + (i + 1) + " form");
      for (const name of forms.slice(1)) form.add(new Option(name, name));
      if (forms.slice(1).includes(row.form)) form.value = row.form;
      group.append(legend, form);
      const inputs = { form };
      for (const [key, title] of Object.entries({ goal: "Goal", aura: "Aura", particles: "Particles", lightning: "Lightning" })) {
        const label = document.createElement("label");
        const input = inputs[key] = document.createElement("input");
        input.id = "form-" + (i + 1) + "-" + key;
        if (key === "goal") {
          Object.assign(input, { type: "number", min: 1, step: 1, value: row.goal || "" });
          label.append(title + " ", input);
        } else {
          input.type = "checkbox";
          input.checked = row[key];
          label.append(input, title);
        }
        group.append(label);
      }
      const actions = document.createElement("div");
      actions.className = "sequence-actions";
      for (const [title, offset] of [["↑", -1], ["↓", 1], ["Remove", 0]]) {
        const button = document.createElement("button");
        button.textContent = title;
        button.setAttribute("aria-label", offset < 0 ? "Move phase up" : offset > 0 ? "Move phase down" : "Remove phase");
        button.disabled = offset ? !items[i + offset] : items.length === 1;
        button.onclick = () => {
          const next = phases(), j = i + offset;
          if (!offset && !confirm(t("power.phase"))) return;
          if (!offset) next.splice(i, 1);
          else {
            [next[i], next[j]] = [next[j], next[i]];
            [next[i].goal, next[j].goal] = [next[j].goal, next[i].goal];
          }
          draw(next);
        };
        actions.append(button);
      }
      group.append(actions);
      container.append(group);
      return inputs;
    });
  }
  el("phase-add").onclick = () => {
    const next = phases();
    next.push({ ...next.at(-1), goal: next.at(-1).goal + 100 });
    draw(next);
  };
  function select(item, keepDraft = false) {
    try { storage?.setItem("avatar-selected-sequence", item.id); } catch {}
    picker.replaceChildren(...list.map(s => new Option((s.enabled ? "" : t("phase.off")) + s.name, s.id)));
    picker.value = item.id;
    field("up").disabled = list[0] === item;
    field("down").disabled = list.at(-1) === item;
    field("delete").disabled = list.length === 1;
    field("enabled").checked = item.enabled;
    if (keepDraft) return;
    field("name").value = item.name;
    field("priority").value = item.priority;
    platform.value = item.platform;
    events(item.event);
    units(item.unit);
    draw(item.phases);
    status.textContent = "";
    const mode = el("power-mode");
    mode.replaceChildren(new Option("Automatic · " + item.unit, "auto"), new Option("Manual · Base", "form:0"),
      ...item.phases.map((p, i) => new Option("Manual · " + p.form, "form:" + (i + 1))),
      new Option("Ninguna", "none"));
  }
  function commit(item, keepDraft = false) {
    engine.put(item, performance.now());
    select(item, keepDraft);
    refresh();
    try {
      engine.save(storage, list.map(s => s.id));
      status.textContent = "Saved.";
    } catch { status.textContent = "Storage unavailable. Applied for this session only."; }
  }
  picker.onchange = () => { select(current()); refresh(); };
  field("enabled").onchange = () => commit(Object.assign(current(), { enabled: field("enabled").checked }), true);
  for (const [key, offset] of [["up", -1], ["down", 1]]) field(key).onclick = () => {
    const item = current(), i = list.indexOf(item);
    list.splice(i, 1);
    list.splice(i + offset, 0, item);
    commit(item, true);
  };
  field("delete").onclick = () => {
    const item = current();
    if (list.length < 2 || !confirm(t("power.delete", { name: item.name }))) return;
    engine.remove(item.id);
    list.splice(list.indexOf(item), 1);
    commit(list[0]);
  };
  for (const key of ["new", "copy"]) field(key).onclick = () => {
    const item = key === "copy" ? { ...structuredClone(current()), name: current().name.slice(0, 41) + " · " + t("phase.copy") } :
      { name: t("Sequence") + (list.length + 1), platform: "TikTok", event: "likes", unit: "likes", priority: 0,
        phases: [1000, 5000, 10000].map((goal, i) => ({ ...defaults[i], goal, form: forms[i + 1] })) };
    item.id = crypto.randomUUID();
    item.enabled = true;
    list.push(item);
    commit(item);
    el("power-settings").open = true;
    field("name").select();
  };
  el("power-save").onclick = () => {
    const next = { ...current(), name: field("name").value.trim(), platform: platform.value,
      event: event.value, unit: unit.value, priority: field("priority").valueAsNumber, phases: phases() };
    if (!validSequence(next) || !Number.isSafeInteger(next.priority)) {
      status.textContent = "Enter a name, integer priority and increasing positive whole goals.";
      return;
    }
    commit(Object.assign(current(), next));
  };
  let saved;
  document.addEventListener("languagechange", () => {
    for (const option of picker.options) {
      const item = list.find(s => s.id === option.value);
      if (item) option.text = (item.enabled ? "" : t("phase.off")) + item.name;
    }
  });
  try { saved = storage?.getItem("avatar-selected-sequence"); } catch {}
  select(list.find(s => s.id === saved) ?? list.find(s => s.enabled) ?? list[0]);
  return current;
}
