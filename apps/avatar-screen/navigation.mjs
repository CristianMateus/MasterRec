import { neutral } from "./motion.mjs";
import { renderAvatarWindow } from "./scene.mjs";
import { t } from "./i18n.mjs";

export function setupNavigation() {
  const el = id => document.getElementById(id);
  const desk = document.querySelector(".desk");
  const views = document.querySelectorAll("button[data-view]");
  const categories = document.querySelectorAll("button[data-category]");
  for (const nav of document.querySelectorAll(".console nav")) {
    nav.addEventListener("keydown", event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const buttons = [...nav.querySelectorAll("button")];
      const current = buttons.indexOf(event.target);
      if (current < 0) return;
      const next = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: buttons.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      const button = buttons[(next + buttons.length) % buttons.length];
      button.click();
      button.focus();
    });
  }
  function dismissProperties() {
    if (el("widget-editor").open) el("widget-editor-close").click();
  }
  function select(view) {
    if (view !== "customize") dismissProperties();
    for (const button of views) {
      const active = button.dataset.view === view;
      button.setAttribute("aria-pressed", active);
      el(button.dataset.view + "-panel").hidden = !active;
    }
    desk.scrollTop = 0;
  }
  function customize(category) {
    if (category !== "widgets") dismissProperties();
    for (const button of categories) button.setAttribute("aria-pressed", button.dataset.category === category);
    for (const section of desk.querySelectorAll("[data-tools]")) {
      section.id ||= "tools-" + section.dataset.tools;
      section.hidden = section.dataset.tools !== category;
      desk.querySelector('[data-category="' + section.dataset.tools + '"]').setAttribute("aria-controls", section.id);
    }
    el("edit-accessories").setAttribute("aria-expanded", category === "accessories");
    desk.querySelector(".layer-panel").hidden = category === "transformations";
    desk.scrollTop = 0;
    if (category === "character") drawChoices();
  }
  for (const button of views) button.onclick = () => {
    select(button.dataset.view);
    if (button.dataset.view === "customize") drawChoices();
  };
  for (const button of categories) button.onclick = () => customize(button.dataset.category);
  el("edit-accessories").onclick = () => { customize("accessories"); el("piece").focus(); };
  el("close-accessories").onclick = () => { customize("character"); el("edit-accessories").focus(); };

  const character = el("character");
  function drawChoices() {
    if (el("customize-panel").hidden) return;
    const group = el("portraits");
    if (!group.childElementCount) for (const option of character.options) {
      const button = document.createElement("button");
      const image = document.createElement("canvas");
      image.width = 240;
      image.height = 135;
      image.setAttribute("aria-hidden", "true");
      renderAvatarWindow(image.getContext("2d"), neutral, [], option.value);
      button.value = option.value;
      button.append(image, option.text);
      button.onclick = () => {
        character.value = button.value;
        character.dispatchEvent(new Event("change", { bubbles: true }));
      };
      group.append(button);
    }
    for (const button of group.children) button.setAttribute("aria-pressed", button.value === character.value);
  }
  character.addEventListener("change", drawChoices);
  const fold = text => text.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
  function filterWidgets() {
    const query = fold(el("widget-search").value);
    let count = 0;
    for (const card of el("widget-board").children) {
      card.hidden = (el("widget-active").checked && !card.classList.contains("is-visible")) ||
        !fold(card.querySelector("span").textContent).includes(query);
      if (!card.hidden) count++;
    }
    el("widget-empty").hidden = count !== 0;
  }
  el("widget-search").addEventListener("input", filterWidgets);
  el("widget-active").addEventListener("change", filterWidgets);
  document.addEventListener("languagechange", filterWidgets);
  new MutationObserver(filterWidgets).observe(el("widget-board"), { attributes: true, attributeFilter: ["class"], subtree: true });
  select("live");
  customize("character");

  const tracking = el("tracking"), link = el("broadcast-link-status");
  const quality = el("capture-quality");
  function signals() {
    const message = tracking.dataset.message || "";
    const camera = /active/.test(message) ? "active" : /Holding|compatibility/.test(message) ? "recovering"
      : /Looking|Waiting|Loading/.test(message) ? "waiting" : /Demo/.test(message) ? "demo"
      : /off/.test(message) ? "off" : "error";
    for (const [name, state, detail] of [["camera", camera, tracking], ["link", link.dataset.state || "checking", link]]) {
      const badge = el(name + "-signal");
      badge.dataset.state = state;
      badge.textContent = t(name + "." + state);
      badge.title = detail.textContent;
    }
    el("profile-signal").textContent = quality.selectedOptions[0]?.text || "";
  }
  const observer = new MutationObserver(signals);
  for (const node of [tracking, link]) observer.observe(node, { childList: true, subtree: true, characterData: true });
  quality.addEventListener("change", signals);
  document.addEventListener("languagechange", signals);
  signals();
}
