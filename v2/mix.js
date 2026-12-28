// SPDX-License-Identifier: GPL-3.0-only
// Version 2, Mix. Les six pistes restent des lignes, en face de leur bouton : volume, pan, reverb, filtre, solo. Les couleurs des potards
// sont sur la ligne qu'ils tiennent. Puis delay, reverb, chorus et tempo : le dessin à gauche, les quatre potards à droite.
import { FAM, G, P, show } from "../skiff.js";
import { buildViz } from "../viz.js";
import { bar, cl, drag, el, keys, plane } from "./kit.js";
const insOld = new Map();
// Filtre d'une piste, comme sur une table de DJ : au milieu rien, à gauche on coupe les aigus, à droite les graves. C'est l'INSERT de Skiff
// en FILTR (forme 0 passe-bas, 127 passe-haut). Un autre effet dans l'INSERT ne se remplace qu'au second geste, et revient au milieu
function filter(dev, i, c, say) {
  const g = plane("Filtre", { hz: true, zero: .5 }), e = g.e; let ask = 0, hold = null, base = 0, word = ""; const snd = () => dev.t[i].eng + ":" + dev.t[i].preset, was = () => { const q = insOld.get(i); return q?.k === snd() ? q.n : null; };
  const at = () => { const [ty, a, , s] = dev.insOf(i); return !ty ? 0 : ty !== 9 || s > 42 && s < 85 ? null : s < 64 ? a - 127 : a; };
  const sh = () => { const v = hold ?? at(), ty = dev.insOf(i)[0], x = v === null ? 0 : v; e.classList.toggle("oth", v === null); word = v === null ? (ty === 9 ? "BP" : dev.dsc(P.ITYPE).names[ty]) : !x ? "Off" : (x < 0 ? "LP " : "HP ") + Math.round(Math.abs(x) / 1.27); g.set((x + 127) / 254, word); };
  const go = (v) => {
    if (hold === null) return; v = Math.round(cl(v, -115, 115)); if (Math.abs(v) < 8) v = 0; const n = dev.insOf(i); if (hold === v) return;
    if (n[0] !== 9 && !v) { hold = 0; return sh(); } hold = v; dev.insSet(i, [9, v < 0 ? 127 + v : v || (n[3] < 64 ? 127 : 0), n[0] === 9 ? n[2] : 40, v < 0 ? 0 : v > 0 ? 127 : n[3] < 64 ? 0 : 127, 127]); sh();
  };
  const end = () => { if (hold === 0 && dev.insOf(i)[0] === 9) { dev.insSet(i, was() || [0]); insOld.delete(i); } hold = null; if (i === dev.sel) dev.readInsert().catch(() => {}); sh(); };
  const open = () => {
    const v = at(), n = dev.insOf(i); if (v !== null) { if (!n[0]) insOld.delete(i); hold = v; return v; } hold = null;
    if (performance.now() - ask > 5000) { ask = performance.now(); say(`L'INSERT de la piste ${i + 1} fait ${word}. Glisse encore pour mettre le filtre à la place.`); return null; }
    ask = 0; insOld.set(i, { n, k: snd() }); hold = 0; return 0;
  };
  drag(e, () => base, (s, dx) => { if (s !== null) go(s + dx * 270); }, { down: () => { base = open(); }, up: (m, x) => { if (base === null) return; if (!m && !x && base) go(0); end(); } });      // un tap remet au milieu
  keys(e, (x, y) => { const v = open(); if (v !== null) { go(v + (x + y) * 8); end(); } }); e.setAttribute("aria-label", `Filtre de la piste ${i + 1}`); c.append(e); return () => { if (hold === null) sh(); };
}
const flash = (e) => { if (!e) return; e.classList.add("on"); clearTimeout(e.t); e.t = setTimeout(() => e.classList.remove("on"), 600); };

// at : la page de GLO affichée. Rend { mix, knob, head }
export function buildMix(R, { dev, kit, paint, COL, say, at, go, quant }) {
  const pgs = FAM.GLO.pages, B = el("div", "tabs"); R.innerHTML = ""; R.append(B); pgs.forEach((q, i) => { const b = el("button", "", `<span>${q.t}</span>`); b.setAttribute("aria-pressed", i === at); b.onclick = () => go(i); B.append(b); });
  if (!at) {
    const M = el("div", "desk"), pt = []; R.append(M); B.append(quant);
    const rows = dev.t.map((t, i) => {
      const c = el("div", "strip"); c.style.setProperty("--c", COL[i]); M.append(c);
      const one = (id, name, zero, f) => { const d = dev.dsc(id), n = d.max - d.min, g = bar(name, { zero, get: () => (dev.t[i].p[id] - d.min) / n, set: (v) => { const q = Math.round(d.min + cl(v) * n); dev.tset(i, id, f ? f(q) : q); }, text: () => { const v = dev.t[i].p[id]; return id === P.PAN && !v ? ["C"] : show(d, v); } }); g.e.setAttribute("aria-label", `${name} de la piste ${i + 1}`); c.append(g.e); pt.push(g.sh); };
      one(P.LEVEL, "Volume", 0); one(P.PAN, "Pan", .5, (v) => Math.abs(v) < 5 ? 0 : v); one(P.REV, "Reverb", 0); pt.push(filter(dev, i, c, say));
      const s = el("button", "so", "S"); s.setAttribute("aria-label", `Solo de la piste ${i + 1}`); s.onclick = () => dev.solo(i).catch(() => {}); c.append(s); c.addEventListener("pointerdown", () => { if (i !== dev.sel) dev.select(i).catch(() => {}); }, true);
      pt.push(() => { c.classList.toggle("off", dev.mute[i]); c.classList.toggle("sel", i === dev.sel); s.setAttribute("aria-pressed", dev.solos.has(i)); }); return c;
    });
    const mix = () => pt.forEach((f) => f()); mix(); return { mix, knob: (k) => flash(k < 3 ? rows[dev.sel].children[k] : null), head: () => {} };
  }
  const D = el("div", "stage"), A = el("section", "side"), Z = el("section", "four"); D.append(A, Z); R.append(D); Z.setAttribute("aria-label", `Page ${pgs[at].t} du FM-1`);
  pgs[at].ids.forEach((x, k) => {
    if (kit.dead(x)) Z.append(el("div", "nil")); else if (x === G + 4) kit.times(Z, x, ["1/4", "1/8D", "1/8", "8T", "1/16", "16T"], 3); else if (x === G) kit.level(Z, x, [90, 120, 140].map((n) => [String(n), n])); else if (kit.cont(x)) kit.level(Z, x); else kit.pick(Z, x, 1); Z.lastChild.dataset.k = k;
  });
  const vz = buildViz(dev, { el, pick: (p, x, n) => kit.pick(p, x, n, undefined, "all") }); A.append(vz.el, el("p", "", at === 4 ? "Tempo et swing du morceau" : "Commun aux six pistes")); paint().forEach((f, x) => paint().set(x, () => { f(); vz.f(); })); vz.to(at);
  return { mix: () => paint().forEach((f) => f()), knob: (k) => flash(Z.children[k]), head: vz.f };
}
