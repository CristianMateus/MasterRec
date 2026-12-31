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
  "Simulador local": "Local simulator", "Kick · chat no disponible": "Kick · chat unavailable",
  "TikTok · monedas verificadas": "TikTok · verified coins", "TikTok · monedas no disponibles": "TikTok · coins unavailable",
  "TikFinity · esperando": "TikFinity · waiting", "TikTok · esperando likes exactos": "TikTok · waiting for exact likes"
};
function translate(value, el) {
  const text = aliases[value] ?? value;
  const id = ids.get(text);
  if (id) return t(id);
  if (el.id === "sequence-source") {
    const match = /^(.*?)( · On screen: .*?)?( · Complete| · Next: \d+)$/.exec(text);
    if (match) {
      const [, src, winner = "", next] = match;
      return language === "en" ? (sources[src] || src.replace("Pago no disponible", "Payment unavailable")) + winner + next
        : src.replace("esperando likes exactos", "esperando Me gusta exactos") + winner.replace("On screen:", "En pantalla:") + next.replace("Complete", "Completada").replace("Next:", "Meta:");
    }
  }
  if (language === "en") return text;
  if (el.id === "scene-group-count") return text.replace("widgets selected", "widgets seleccionados");
  const action = /^(Add|Remove|Edit) (.+)$/.exec(text);
  if (action) return ({Add:"Añadir", Remove:"Quitar", Edit:"Editar"})[action[1]] + " " + translate(action[2], el);
  if (text.startsWith("✓ ")) return "✓ " + translate(text.slice(2), el);
  if (el.matches("[data-mode]")) return t("reaction." + el.parentElement.querySelector("[data-reaction]").dataset.reaction) + " · " + t("catalog." + el.dataset.mode);
  if (el.matches(".live-status") && text.startsWith("Playing ")) {
    const kind = el.ownerDocument.querySelector(".is-playing")?.dataset.reaction;
    return "En curso · " + t("reaction." + kind) + (text.endsWith("(continuous)") ? " (en bucle)" : "");
  }
  if (el.id === "preset-status") return text.replace(/^Saved /, "Guardado ").replace(/^Applied /, "Aplicado ");
  if (el.id === "scene-owner") return text.replace(/^Editing scene/, "Editando escena");
  return text.replace(/^Phase (\d+)( form)?$/, (_, n, form) => (form ? "Forma de la fase " : "Fase ") + n)
    .replace(/^Automatic · /, "Automático · ").replace(/^Reset /, "Reiniciar ")
    .replace(/\blikes\b/g, "Me gusta").replace(/\bcoins\b/g, "monedas").replace(/\bmessages\b/g, "mensajes")
    .replace(" · Active", " · Activa").replace("exact Me gusta", "Me gusta exactos")
    .replace("TikTok direct", "TikTok directo").replace("(estimate)", "(estimación)")
    .replace(/^Retry in /, "Reintento en ").replace("Could not start the camera.", "No se pudo iniciar la cámara.")
    .replace("Could not load the face tracker.", "No se pudo cargar el seguimiento facial.")
    .replace(/^Added (\d+) backgrounds?\./, "Fondos añadidos: $1.").replace("Could not open ", "No se pudieron abrir ");
}

// Retain the source for each text node, including labels containing form controls.
// Never replace controls or write through to input values or the production canvas.
function localize(node, attr) {
  const el = attr ? node : node.parentElement;
  if (!el || el.closest("textarea,script,style,template,#favorites,#reaction-list,#portraits,#character,#active-form,#accessory-owner,#widget-wheel-status,#sequence,#preset option:not([value='']),#background-choice option:not([value='']),[data-language] option,.signals")) return;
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
