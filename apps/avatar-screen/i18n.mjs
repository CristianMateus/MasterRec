import es from "./es.mjs";
import en from "./en.mjs";

const dictionaries = { es, en };
const preference = "avatar-studio-language";
let language = "es";
const panels = new Set();
const ids = new Map(Object.entries(en).map(([key, value]) => [value, key]));
const original = new WeakMap();
const attributes = ["aria-label", "title", "placeholder"];

export function t(key, values = {}) {
  return (dictionaries[language][key] ?? en[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? "");
}

const aliases = {
  "Saludar": "Wave", "Negar": "Shake head", "Asentir": "Nod", "Celebration": "Celebrate",
  "Ninguna": "None", "↔ Izq. / der.": "↔ Left / right",
  "Izquierda / derecha · Flip horizontal": "Flip horizontal", "Arriba / abajo · Flip vertical": "Flip vertical"
};
const sources = {
  "Simulador local": "local", "Kick · chat no disponible": "noKick",
  "TikTok · monedas verificadas": "coins", "TikTok · monedas no disponibles": "noCoins",
  "TikFinity · esperando": "waiting", "TikTok · esperando likes exactos": "noTikTok"
};
function translate(value, el) {
  const text = aliases[value] ?? value;
  const id = ids.get(text);
  if (id) return t(id);
  const label = key => t("studio." + key);
  if (el.id === "sequence-source") {
    const match = /^(.*?)( · On screen: .*?)?( · Complete| · Next: \d+)$/.exec(text);
    if (match) {
      const [, src, winner = "", next] = match;
      const name = sources[src] ? label(sources[src]) : src.replace("Pago no disponible", label("noPayment"));
      return name + winner.replace("On screen:", label("winner") + ":") +
        next.replace("Complete", label("complete")).replace("Next:", label("next") + ":");
    }
  }
  if (el.id === "scene-group-count") return t("studio.group", { count: parseInt(text, 10) });
  const action = /^(Add|Remove|Edit) (.+)$/.exec(text);
  if (action) return label(action[1].toLowerCase()) + " " + translate(action[2], el);
  if (text.startsWith("✓ ")) return "✓ " + translate(text.slice(2), el);
  if (el.matches("[data-mode]") && text.includes(": ")) {
    const kind = el.parentElement.querySelector("[data-reaction]").dataset.reaction;
    return t("reaction." + kind) + " · " + t("catalog." + el.dataset.mode);
  }
  if (el.matches(".live-status") && text.startsWith("Playing ")) {
    const kind = el.ownerDocument.querySelector(".is-playing")?.dataset.reaction;
    if (!kind) return t("Ready");
    return t("studio.playing", { name: t("reaction." + kind) }) +
      (text.endsWith("(continuous)") ? " (" + label("loop") + ")" : "");
  }
  if (el.id === "preset-status") return text.replace(/^Saved /, label("saved") + " ").replace(/^Applied /, label("applied") + " ");
  if (el.id === "scene-owner") return text.replace(/^Editing scene/, label("editing"));
  return text.replace(/^Phase (\d+)( form)?$/, (_, n, form) => t(form ? "studio.form" : "studio.phase", { n }))
    .replace(/^Automatic · /, label("automatic") + " · ").replace(/^Reset /, label("reset") + " ")
    .replace("exact likes", label("exact")).replace(/\b(likes|coins|messages)\b/g, unit => t("unit." + unit))
    .replace(" · Active", " · " + label("active")).replace("TikTok direct", label("direct"))
    .replace("(estimate)", "(" + label("estimate") + ")")
    .replace(/^Retry in ([\d.]+) s$/, (_, n) => t("studio.retry", { n }))
    .replace("Could not start the camera.", label("cameraError")).replace("Could not load the face tracker.", label("faceError"))
    .replace(/^Added (\d+) backgrounds?\./, (_, n) => t("studio.added", { n }))
    .replace(/Could not open (\d+)\./, (_, n) => t("studio.failed", { n }));
}

// Retain the source for each text node, including labels containing form controls.
// Never replace controls or write through to input values or the production canvas.
function localize(node, attr) {
  const el = attr ? node : node.parentElement;
  if (!attr && el?.matches("textarea")) return;
  if (!el || el.closest("script,style,template,#favorites,#reaction-list,#portraits,#character,#active-form,#accessory-owner,#widget-wheel-status,#sequence,#preset option:not([value='']),#background-choice option:not([value='']),[data-language] option,.signals")) return;
  const current = attr ? el.getAttribute(attr) : node.data;
  if (!current?.trim()) return;
  const cache = original.get(node) || {};
  const source = cache[attr]?.result === current ? cache[attr].source : current;
  const result = source.replace(/\S[\s\S]*\S|\S/, value => translate(value, el));
  cache[attr] = { source, result };
  original.set(node, cache);
  if (current === result) return;
  if (attr) el.setAttribute(attr, result);
  else node.data = result;
}
function visit(root) {
  if (root.nodeType === 3) return localize(root);
  if (root.nodeType !== 1) return;
  for (const attr of attributes) if (root.hasAttribute(attr)) localize(root, attr);
  for (const child of root.childNodes) visit(child);
}
function refresh(doc) {
  doc.documentElement.lang = language;
  for (const select of doc.querySelectorAll("select[data-language]")) select.value = language;
  visit(doc.body);
}
export function translatePanel(doc) {
  refresh(doc);
  panels.add(doc);
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === "attributes") localize(record.target, record.attributeName);
      else if (record.type === "characterData") localize(record.target);
      else for (const node of record.addedNodes) visit(node);
    }
  });
  observer.observe(doc.body, { subtree:true, childList:true, characterData:true, attributeFilter:attributes });
  if (doc !== document) doc.defaultView.addEventListener("pagehide", () => {
    observer.disconnect();
    panels.delete(doc);
  }, { once:true });
}
export function setupLanguage() {
  try {
    const stored = localStorage.getItem(preference);
    if (Object.hasOwn(dictionaries, stored)) language = stored;
  } catch {}
  translatePanel(document);
  for (const select of document.querySelectorAll("select[data-language]")) select.onchange = () => {
    if (!Object.hasOwn(dictionaries, select.value)) return;
    language = select.value;
    try { localStorage.setItem(preference, language); } catch {}
    for (const doc of panels) refresh(doc);
    document.dispatchEvent(new Event("languagechange"));
  };
  document.dispatchEvent(new Event("languagechange"));
}
