import { neutral } from "./motion.mjs";
import { renderAvatarWindow } from "./scene.mjs";
import { t } from "./i18n.mjs";

export function setupNavigation() {
  const el = id => document.getElementById(id);
  const desk = document.querySelector(".desk");
  const views = document.querySelectorAll("button[data-view]");
  const categories = document.querySelectorAll("button[data-category]");
  function select(view) {
    for (const button of views) {
      const active = button.dataset.view === view;
      button.setAttribute("aria-pressed", active);
      el(button.dataset.view + "-panel").hidden = !active;
    }
    desk.scrollTop = 0;
  }
  function customize(category) {
    for (const button of categories) button.setAttribute("aria-pressed", button.dataset.category === category);
    for (const section of desk.querySelectorAll("[data-tools]")) section.hidden = section.dataset.tools !== category;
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
