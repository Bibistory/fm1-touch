// SPDX-License-Identifier: GPL-3.0-only
// Main, comme le HOME du FM-1 : les six pistes d'un coup d'oeil (dessin seul, rien ne s'y édite), avec volume, muet et solo
// au bout de chaque ligne ; dessous, les quatre réglages de la piste choisie, face aux potards 1 à 4.
import { P, isKit, show } from "./skiff.js";

// les pas d'une piste : hauteur des notes, ou voies d'une batterie, sur toute la longueur du motif
function roll(steps, len, kit) {
  const ev = [], ys = new Set(); let last = null;
  for (let s = 0; s < len; s++) {
    const q = steps[s]; if (!q || q.time === 2) { last = null; continue; } if (q.time === 1) { last?.forEach((e) => { e.n++; }); continue; }
    const l = kit ? [...[...Array(8).keys()].filter((k) => q.hit >> k & 1), ...q.notes.map((y) => y + 8)] : q.notes; last = l.map((y) => ({ s, y, n: 1 })); l.forEach((y) => ys.add(y)); ev.push(...last);
  }
  if (!ev.length) return ["", 0];
  // une batterie : une ligne par voie jouée ; des notes : une ligne par demi-ton, jamais plus de 14 crans de haut
  const o = [...ys].sort((a, b) => a - b), n = kit ? o.length : Math.max(6, o.at(-1) - o[0] + 1), h = Math.max(100 / n, kit ? 0 : 17), at = (y) => kit ? 100 - (o.indexOf(y) + 1) * 100 / n : (100 - h) * (1 - (o.length > 1 ? (y - o[0]) / (o.at(-1) - o[0]) : .5));
  return [ev.map((e) => `<rect x="${e.s + .08}" y="${(at(e.y) + (kit ? 6 / n : 0)).toFixed(1)}" width="${Math.min(e.n, len - e.s) - .16}" height="${(h - (kit ? 12 / n : 0)).toFixed(1)}"/>`).join(""), ev.length];
}

export function buildHome(p, { dev, el, COL, drag, keys, level, pick, paint, cont, dead, say }) {
  const H = el("div", "ov"), on = (n, f) => { dev.addEventListener(n, f); offs.push(() => dev.removeEventListener(n, f)); }, offs = []; p.append(H);
  const rows = dev.t.map((_, i) => {
    const r = el("div", "or", '<button class="rl"><svg preserveAspectRatio="none" aria-hidden="true"></svg><i></i><span></span></button><div class="t ol"><output></output></div><button>Muet</button><button>Solo</button><button class="rs">Reset</button>'), [b, v, m, s, z] = r.children;
    r.style.setProperty("--c", COL[i]); b.setAttribute("aria-label", `Choisir la piste ${i + 1}`); v.setAttribute("aria-label", `Volume de la piste ${i + 1}`); m.setAttribute("aria-label", `Muet, piste ${i + 1}`); s.setAttribute("aria-label", `Solo, piste ${i + 1}`);
    b.onclick = () => { if (dev.sel !== i) dev.select(i).catch(() => {}); }; m.onclick = () => dev.toggle(i).catch(() => {}); s.onclick = () => dev.solo(i).catch(() => {});
    // Reset : recharge le preset de la piste choisie, tel qu'enregistré. Sur une autre ligne, le premier appui la choisit seulement
    z.setAttribute("aria-label", `Remettre le preset d'origine, piste ${i + 1}`); z.onclick = () => { if (dev.sel !== i) return dev.select(i).catch(() => {}); if (!dev.lrun) dev.pickSound(dev.sound()).then((m) => say(m || "Preset remis comme à l'origine. Annuler ramène tes réglages."), () => {}); };
    drag(v, () => dev.t[i].p[0], (a, dx) => { dev.level(i, a + dx * 127); mix(); }); keys(v, (x, y) => { dev.level(i, dev.t[i].p[0] + x + y); mix(); }); H.append(r); return { r, b, v, m, s, sig: "" };
  });
  const len = (i) => Math.max(1, dev.t[i].p[P.SLEN]);
  const draw = (i) => {
    const o = rows[i], n = len(i), k = isKit(dev.t[i].eng), [svg, cnt] = roll(dev.steps[i], n, k), hold = !cnt && dev.t[i].p[P.AMODE] > 0 && dev.t[i].p[P.AHOLD] > 0, sig = n + svg + hold; if (sig === o.sig) return; o.sig = sig;
    const g = o.b.firstChild; g.setAttribute("viewBox", `0 0 ${n} 100`); g.innerHTML = svg; o.b.style.setProperty("--n", n); o.b.lastChild.textContent = hold ? "arpège tenu" : "";
  };
  const head = () => rows.forEach((o, i) => { const h = dev.head[i]; o.b.children[1].hidden = h < 0; o.b.style.setProperty("--h", h); });
  const mix = () => rows.forEach((o, i) => {
    const l = dev.t[i].p[0], solo = dev.solos.has(i); o.v.style.setProperty("--v", l / 127); o.v.firstChild.textContent = show(dev.dsc(P.LEVEL), l).join(" ").trim();
    o.r.classList.toggle("off", dev.mute[i]); o.r.classList.toggle("sel", i === dev.sel); o.m.classList.toggle("wait", !!dev.staged[i]); o.m.setAttribute("aria-pressed", dev.mute[i] && !dev.solos.size); o.s.setAttribute("aria-pressed", solo); draw(i);
  });
  let rq = 0; const soon = () => { rq ||= requestAnimationFrame(() => { rq = 0; rows.forEach((_, i) => draw(i)); }); };
  on("step", soon); on("head", head);

  const Z = el("section", "apg act kn4"); Z.setAttribute("aria-label", "Potards 1 à 4 du FM-1"); p.append(Z);
  dev.eng.home.forEach((x, k) => {
    const d = dev.dsc(x); if (dead(x)) Z.append(el("div", "t nil")); else if (!cont(x) && d.names.length > 1 && d.names.length <= 4) pick(Z, x, d.names.length); else level(Z, x, []);
    const e = Z.lastChild; e.dataset.k = k; e.querySelector("b")?.insertAdjacentHTML("afterbegin", `<i>${k + 1}</i>`);
  });
  mix(); head(); dev.watchSteps(null, dev.sel);
  return { mix, off: () => { offs.forEach((f) => f()); cancelAnimationFrame(rq); dev.stepsOn = null; } };
}
