// SPDX-License-Identifier: GPL-3.0-only
// Version 2 : une seule façon d'ouvrir et de fermer une liste. La croix en haut à droite, partout la même ; toucher à côté ferme aussi.
export function closer(f) {
  const b = document.createElement("button"); b.className = "cx"; b.setAttribute("aria-label", "Fermer"); b.onclick = f;
  b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M5 5L19 19M19 5L5 19"/></svg>'; return b;
}
// le panneau ne couvre que le côté des potards, à la hauteur de ce qu'il contient : le dessin à gauche reste visible
export function popup(host, list, color, gone) {
  host.querySelector(":scope>.lay")?.remove(); const v = document.createElement("div"), s = document.createElement("section"), shut = () => { if (v.isConnected) v.remove(); gone?.(); };
  const own = [...list.children].filter((e) => e.localName === "button"); if (own.length) { const g = document.createElement("div"); g.append(...own); g.style.gridTemplateColumns = `repeat(${list.style.getPropertyValue("--n")},minmax(0,1fr))`; list.append(g); }
  v.className = "over all lay"; if (color) v.style.setProperty("--c", color); s.append(list, closer(shut)); v.append(s); v.onclick = (ev) => { if (ev.target === v) shut(); }; host.append(v); return shut;
}
