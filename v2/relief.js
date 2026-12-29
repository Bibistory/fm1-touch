// SPDX-License-Identifier: GPL-3.0-only
// « Relief » : dans la grille de Séq, la forme de chaque coup dit ce que NOTES et FEEL lui font.
// Pour l'enlever : retirer `mark: relief` de v2/app.js ; ce fichier et relief.css ne servent qu'à lui.
//   taille : vélocité (batterie) ; orange : accent ; décalé : NUDGE, à l'échelle, un trait reste sur la grille ;
//   coupé en 2, 3 ou 4 : RATCHET ; un petit avant le gros : Flam ; part remplie : CHANCE ; creux : condition ; trait blanc dessous : glissé
export function relief(e, s, { drum, acc, long }) {
  const [ch, ra, flam, cond, nu] = [s.more[0] ?? 100, s.more[1] || 1, s.more[2], s.more[3], (s.more[4] ?? 32) - 32], slide = s.flags & 2;
  if (!drum && !acc && !slide && ch > 99 && ra < 2 && !flam && !cond && !nu) return;      // une note de synthé sans rien : sa gélule d'origine
  const n = flam ? 2 : ra, r = document.createElement("i"); r.className = "rv" + (drum ? " dr" : "") + (acc ? " ac" : "") + (cond ? " cd" : ch < 100 ? " ch" : "") + (flam ? " fl" : "") + (slide ? " sl" : "") + (long ? " lg" : "");
  for (const [k, v] of [["--n", n], ["--nu", nu / 64], ["--p", ch / 100], ["--vel", acc ? 1 : (s.vel || 96) / 127]]) r.style.setProperty(k, v);
  r.innerHTML = "<b></b>".repeat(n); e.append(r); e.classList.add("rl"); if (nu) { const o = document.createElement("u"); o.className = "ro"; e.append(o); }
}
