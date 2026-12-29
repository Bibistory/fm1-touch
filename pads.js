// SPDX-License-Identifier: GPL-3.0-only
// Punch FX : les pavés à deux effets. Chaque axe se choisit ; un doigt posé joue les deux, et tout revient au lâcher.
import { closer } from "./pop.js";
import { FX, P } from "./skiff.js";
import { ib, ico } from "./icons.js";
const KEY = "fm1-paves", TIMES = ["1/4", "1/8D", "1/8", "8T", "1/16", "16T"];
const up = (id, max) => (a, b) => [[id, b(id) + (max - b(id)) * a]];
// m : un des potards de FX tenu (filtre, crush, envoi écho). f : un réglage de chaque piste. g : un réglage commun au morceau. k : la couleur de son potard
const AX = {
  filtre: { n: "Filtre", m: "f", bi: true, k: 1 }, crush: { n: "Crush", m: "c", k: 2 }, echo: { n: "Delay", m: "e", k: 3 },
  fdbk: { n: "Feedback", i: "dub", g: up(5, 120) }, time: { n: "Vitesse", i: "fwd", s: TIMES, g: (a, b, d) => [[4, Math.max(0, d.names.indexOf(TIMES[Math.min(5, Math.floor(a * 6))]))]] },
  reverb: { n: "Reverb", f: FX.reverb.f }, taille: { n: "Taille rev.", i: "send", g: up(8, 127) }, chorus: { n: "Chorus", i: "flang", f: up(P.CHOR, 127) },
  disto: { n: "Disto", f: FX.disto.f }, stutter: { n: "Stutter", s: FX.stutter.steps, f: FX.stutter.f }, gate: { n: "Gate", f: FX.gate.f },
};
const V2 = !!globalThis.FM1_FACE, EDGE = 22;          // version 2 : le rond vient sous le doigt, et reste entier jusqu'au bord
const pic = (k) => AX[k].i || k;
let axes = [["filtre", "crush"], ["filtre", "echo"]];
try { const a = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(a) && a.length === 2 && a.every((p) => p.length === 2 && p.every((k) => AX[k]) && p[0] !== p[1])) axes = a; } catch { /* les deux d'origine */ }

// n pavés dans M. master({ xy, thr }) : ce que veulent les potards de FX. Rend de quoi tout lâcher
export function buildPads(M, n, { dev, el, drag, cl, kept, master }) {
  const pads = [], live = new Map(); let turn = 0;
  // les deux pavés ensemble : sur un même effet, le dernier touché gagne
  const go = () => {
    const w = new Map(); [...pads].sort((a, b) => a.at - b.at).forEach((p) => p.v && axes[p.i].forEach((k, j) => { if (p.v[j] || !w.has(k)) w.set(k, p.v[j]); }));
    for (const [k, o] of Object.entries(AX)) {
      const v = w.get(k) || 0; if (o.m || (live.get(k) || 0) === v) continue; live.set(k, v); const name = "axe-" + k;
      if (o.g) v ? dev.fx(-1, name, v, (a, b) => o.g(a, b, dev.dsc(1004))) : dev.fxOff(-1, name); else for (let t = 0; t < 6; t++) v ? dev.fx(t, name, v, o.f) : dev.fxOff(t, name);
    }
    const f = w.get("filtre") || 0, c = w.get("crush") || 0; master({ xy: w.has("filtre") || w.has("crush") ? [Math.round(f * 100), Math.round(c * 100)] : null, thr: Math.round((w.get("echo") || 0) * 100) });
  };
  const word = (k, v) => { const o = AX[k], x = Math.round(v * 100); return !x ? "Off" : o.bi ? (x < 0 ? "Bas " : "Haut ") + Math.abs(x) : o.s ? o.s[Math.min(o.s.length - 1, Math.floor(v * o.s.length))] : String(x); };
  for (let i = 0; i < n; i++) {
    const e = el("div", "pad"), h = el("div", "ph"), x = el("div", "t xy", '<i class="v"></i><i class="h"></i><i class="p"></i><output></output><output class="y"></output>'), p = { i, v: null, at: 0 }; e.append(h, x); M.append(e); pads.push(p);
    const o = x.querySelectorAll("output"), paint = () => { const v = p.v || [0, 0]; ["--x", "--y"].forEach((c, j) => { const a = AX[axes[i][j]]; x.style.setProperty(c, a.bi ? .5 + v[j] / 2 : v[j]); x.style.setProperty(j ? "--cy" : "--cx", a.k ? `var(--k${a.k})` : "#8d8d86"); o[j].textContent = word(axes[i][j], v[j]); }); x.classList.toggle("on", !!p.v); x.classList.toggle("flip", (AX[axes[i][0]].bi ? .5 + v[0] / 2 : v[0]) < .5); };
    const label = () => { h.innerHTML = ""; axes[i].forEach((k, j) => { const b = el("button", "", `<i>${j ? "↕" : "↔"}</i>${ib(pic(k), AX[k].n)}`); b.setAttribute("aria-label", `Pavé ${i + 1}, ${j ? "de bas en haut" : "de gauche à droite"} : ${AX[k].n}. Changer`); b.onclick = () => choose(j); h.append(b); }); paint(); };
    p.off = () => { if (p.v) { p.v = null; paint(); } };
    if (V2) {
      let id = null; const mv = (ev) => {
        if (ev.pointerId !== id) return; const r = x.getBoundingClientRect(), q = [cl((ev.clientX - r.left - EDGE) / (r.width - 2 * EDGE), 0, 1), cl((r.bottom - ev.clientY - EDGE) / (r.height - 2 * EDGE), 0, 1)];
        p.at = ++turn; p.v = q.map((u, j) => { const v = AX[axes[i][j]].bi ? u * 2 - 1 : u; return Math.abs(v) < (AX[axes[i][j]].bi ? .08 : .04) ? 0 : v; }); paint(); go();
      };
      const end = (ev) => { if (ev.pointerId !== id) return; id = null; if (!kept()) { p.off(); go(); } };
      x.addEventListener("pointerdown", (ev) => { if (id !== null) return; id = ev.pointerId; x.setPointerCapture(id); mv(ev); }); x.addEventListener("pointermove", mv); for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) x.addEventListener(n, end);
    } else drag(x, () => p.v || [0, 0], (s, dx, dy) => { p.at = ++turn; p.v = [dx, dy].map((d, j) => { const b = AX[axes[i][j]].bi, v = cl(s[j] + d * (b ? 2.3 : 1.3), b ? -1 : 0, 1); return Math.abs(v) < .04 ? 0 : v; }); paint(); go(); }, { up: () => { if (!kept()) { p.off(); go(); } } });
    // le choix d'un axe ; reprendre celui d'en face échange les deux
    const choose = (j) => {
      M.querySelector(".axs")?.remove(); const c = el("div", "axs"); for (const k in AX) { const b = el("button", "", ib(pic(k), AX[k].n)); b.setAttribute("aria-pressed", axes[i][j] === k); b.onclick = () => { p.off(); go(); if (axes[i][1 - j] === k) axes[i][1 - j] = axes[i][j]; axes[i][j] = k; try { localStorage.setItem(KEY, JSON.stringify(axes)); } catch { /* mode privé */ } c.remove(); label(); }; c.append(b); }
      const f = globalThis.FM1_FACE ? closer(() => c.remove()) : el("button", "x", "Fermer"); f.onclick = () => c.remove(); c.append(f); M.append(c);
    };
    label();
  }
  return () => { pads.forEach((p) => p.off()); go(); };
}
