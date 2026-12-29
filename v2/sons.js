// SPDX-License-Identifier: GPL-3.0-only
// La liste des sons, version 2.1. À gauche les synthés, chacun son signe ; à droite, sur un fond teinté, les presets de celui qui est choisi,
// sous la forme du son en cours (wave.js). ../sound.js garde la logique : ce qui se charge, ce qui est choisi, où en est le défilement.
import { buildWave } from "./wave.js";
const f = (d) => `<path fill="currentColor" stroke="none" fill-rule="evenodd" d="${d}"/>`, l = (d, w = 4) => `<path d="${d}" stroke-width="${w}"/>`, dot = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`, box = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`;
// par numéro de moteur : ce qu'il est, pas une décoration
const SIGN = {
  0: l("M4 37L17 11V37L30 11V37L43 11"),                                                                       // la dent de scie
  12: l("M10 14V34M24 14V34M38 14V34M10 34H38", 3) + f([10, 24, 38].map((x) => box(x - 5, 7, 10, 12) + box(x - 5, 29, 10, 12)).join("")),    // six opérateurs
  2: l("M4 24C5 5 11 5 13 13S19 43 27 43S40 36 44 24") + l("M4 24H44", 1.5),                                   // le sinus tordu
  3: l("M3 26H9V15H16V8H24V20H30V34H37V40H45"),                                                                // l'onde en marches
  4: f([[4, 5], [10, 13], [16, 19], [22, 12], [28, 15], [34, 7], [40, 3]].map(([x, h]) => box(x, 24 - h, 4, 2 * h)).join("")),
  5: f("M3 24C10 13 17 8 24 13C31 8 38 13 45 24C37 37 30 41 24 41S11 37 3 24zM10 24C17 21 31 21 38 24C31 31 17 31 10 24z"),    // la bouche
  6: l([[24, 16], [15, 31], [33, 31]].map(([x, y]) => dot(x, y, 11)).join(""), 3.5),                          // trois oscillateurs
  7: f(Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, p = (r, d) => `${(24 + r * Math.cos(a + d)).toFixed(1)} ${(24 + r * Math.sin(a + d)).toFixed(1)}`; return `${i ? "L" : "M"}${p(15, -.2)}L${p(21, -.13)}L${p(21, .13)}L${p(15, .2)}`; }).join("") + "z" + dot(24, 24, 7)),    // la roue phonique
  8: f([[9, 14, 4], [21, 8, 2.5], [31, 15, 5.5], [42, 9, 2], [16, 26, 5], [28, 30, 3], [40, 27, 4], [8, 37, 2.5], [22, 41, 3.5], [35, 40, 2.5]].map((a) => dot(...a)).join("")),    // les grains
  9: l("M5 8V40M43 8V40") + l("M5 24C15 6 33 6 43 24C33 42 15 42 5 24M5 24H43", 2.5),                        // la corde qui vibre
  11: f(["1011010", "0110101", "1101001", "0010111", "1100110", "0111001", "1010101"].flatMap((r, y) => [...r].map((v, x) => v === "1" ? box(3 + x * 6, 3 + y * 6, 6, 6) : "")).join("")),    // la neige
  13: f("M3 13H12V37H3zM15 7H22V31H15zM25 17H34V41H25zM37 10H45V34H37z"),                                      // la boucle coupée
  10: f("M4 19C4 13 13 10 24 10S44 13 44 19V33C44 39 35 42 24 42S4 39 4 33zM8 19C8 22 15 24.5 24 24.500S40 22 40 19S33 13.5 24 13.500S8 16 8 19z") + l("M20 18L9 3M29 18L41 4", 3),    // le fût
  14: f(dot(24, 24, 21)) + `<path d="M15 15L33 33M33 15L15 33" stroke="var(--gr,#000)" stroke-width="5.5"/>`,    // le même coup, fabriqué
};
const sign = (e) => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="butt" aria-hidden="true">${SIGN[e] ?? l("M4 24C10 4 18 4 24 24S38 44 44 24")}</svg>`;
const ARR = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="${d}"/></svg>`;
export function sonsView({ dev, el, s, i, engs, pres, load, pre, close }) {
  const over = el("div", "over sons", `<div class="syn" role="group" aria-label="Synthés"></div><section class="pre" aria-label="Presets de ${dev.engines[s.eng]}"><div class="hd"><h2></h2><button aria-label="Preset précédent">${ARR("M15 5L8 12L15 19")}</button><button aria-label="Preset suivant">${ARR("M9 5L16 12L9 19")}</button><button aria-label="Fermer">${ARR("M5 5L19 19M19 5L5 19")}</button></div><div class="lst"></div></section>`);
  const [Y, R] = over.children, [H, g] = R.children, [t, dn, up, x] = H.children, l = pres(); let cur = null;
  t.textContent = l[i]?.name ?? "…"; dn.onclick = () => pre(-1); up.onclick = () => pre(1); x.onclick = close;
  // toucher le synthé déjà choisi ne recharge rien : on perdrait ses réglages
  for (const e of engs()) { const q = el("button", "", sign(e) + "<span></span>"); q.lastChild.textContent = dev.engines[e]; q.setAttribute("aria-pressed", e === s.eng); q.onclick = () => { if (e !== dev.sound().eng) load({ eng: e, preset: 0 }); }; Y.append(q); }
  // les numéros du FM-1 : la place dans les sons du synthé, U et l'emplacement pour ceux de l'utilisateur. De haut en bas, tout visible jusqu'à 28
  const cols = l.length < 15 ? 2 : l.length < 22 ? 3 : 4, two = (n) => String(n).padStart(2, "0"); g.style.setProperty("--co", cols); g.style.setProperty("--ro", Math.max(Math.ceil(l.length / cols), 5)); g.classList.toggle("lg", cols === 2);
  l.forEach((w, k) => { const q = el("button", w.slot === undefined ? "" : "my", "<i></i><span></span>"); q.firstChild.textContent = w.slot === undefined ? two(k + 1) : "U" + two(w.slot + 1); q.lastChild.textContent = w.name; q.setAttribute("aria-pressed", k === i); if (k === i) cur = q; q.onclick = () => load(w); g.append(q); });
  return { over, g, cur, ready: () => buildWave(H, dev, el, false) };
}
