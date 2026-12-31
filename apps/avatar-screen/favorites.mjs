import { t } from "./i18n.mjs";

const key = "avatar-studio-favorites";
const limit = 6;

export function readFavorites(storage, kinds) {
  let saved;
  try { saved = JSON.parse(storage?.getItem(key)); } catch {}
  const defaults = ["wave", "celebrate", "angry", "zoom", "gaming", "nod"];
  return [...new Set(Array.isArray(saved) ? saved : defaults)].filter(id => kinds.includes(id)).slice(0, limit);
}

export function setupFavorites({ storage, kinds, playReaction, stopReaction }) {
  const grid = document.getElementById("favorites");
  const dialog = document.getElementById("reaction-catalog");
  const list = document.getElementById("reaction-list");
  const stop = document.getElementById("stop-effect");
  const favorites = readFavorites(storage, kinds);
  let current;
  stop.onclick = stopReaction;
  document.getElementById("more-reactions").onclick = () => dialog.showModal();

  function button(text, title, action) {
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = text;
    control.title = title;
    control.setAttribute("aria-label", title);
    control.onclick = action;
    return control;
  }
  function refresh(reaction) {
    current = reaction;
    stop.disabled = !reaction || !!reaction.atBase;
    for (const item of grid.querySelectorAll("[data-favorite]")) {
      item.classList.toggle("is-playing", item.dataset.favorite === reaction?.kind);
    }
  }
  function render() {
    grid.replaceChildren();
    if (!favorites.length) grid.textContent = t("catalog.empty");
    for (const kind of favorites) {
      const label = t("reaction." + kind);
      const item = button(label, label, () => playReaction(kind, false));
      item.dataset.favorite = kind;
      grid.append(item);
    }
    list.replaceChildren();
    for (const kind of kinds) {
      const row = document.createElement("div");
      const label = t("reaction." + kind);
      const launch = continuous => {
        playReaction(kind, continuous);
        dialog.close();
      };
      const index = favorites.indexOf(kind);
      const full = index < 0 && favorites.length >= limit;
      const hint = full ? "full" : index < 0 ? "add" : "remove";
      const star = button(index < 0 ? "☆" : "★", t("catalog." + hint) + " · " + label, () => {
        if (index >= 0) favorites.splice(index, 1);
        else if (favorites.length < limit) favorites.push(kind);
        try { storage?.setItem(key, JSON.stringify(favorites)); } catch {}
        render();
        list.querySelector('[data-star="' + kind + '"]').focus();
      });
      star.dataset.star = kind;
      star.disabled = full;
      star.setAttribute("aria-pressed", String(index >= 0));
      row.append(button(label, label + " · " + t("catalog.temporary"), () => launch(false)),
        star, button("∞", label + " · " + t("catalog.continuous"), () => launch(true)));
      list.append(row);
    }
    refresh(current);
  }
  document.addEventListener("languagechange", render);
  render();
  return refresh;
}
