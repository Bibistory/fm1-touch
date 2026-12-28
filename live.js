// SPDX-License-Identifier: GPL-3.0-only
// Punch FX, onglet Live : le morceau joué partie par partie. Un appui, et la partie entre au début de la mesure suivante.
// Une partie a la forme d'un combo, { n, t : [{ fx, v }] par piste }, mais elle reste en place jusqu'à la suivante.
// Les coupures sont calées par le FM-1 lui-même ; les effets et les voix de batterie partent juste avant la mesure.
import { P, isDrum } from "./skiff.js";
import { ico } from "./icons.js";
import { edit, good, list, none, st } from "./combo.js";
const KEY = "fm1-parties", JOURNAL = "fm1-live", BAR = 96, DOSE = .55, N = 8;
const only = (...l) => 255 & ~l.reduce((a, k) => a | 1 << k, 0);         // les voix coupées quand il ne reste que celles-là
// d'après l'ordre 1 batterie, 2 basse, 5 arpège, 6 accords
const mk = (n, o) => ({ n, t: Array.from({ length: 6 }, (_, i) => o[i] ? { ...none(), ...o[i] } : { fx: ["mute"], v: 0 }) });
const first = () => [mk("Intro", { 5: {} }), mk("Kick", { 0: { v: only(0) }, 5: {} }), mk("Arpège", { 0: { v: only(0, 3) }, 4: { fx: ["filtre"] }, 5: {} }), mk("Basse", { 0: { v: only(0, 3, 4) }, 1: {}, 4: {}, 5: {} }),
  mk("Drop", { 0: {}, 1: {}, 4: {}, 5: {} }), mk("Break", { 4: { fx: ["echo"] }, 5: { fx: ["reverb"] } }), mk("Montée", { 0: { fx: ["haut"], v: 1 }, 4: { fx: ["haut", "reverb"] }, 5: { fx: ["haut"] } }), mk("Fin", { 5: { fx: ["echo", "reverb"] } })];
let all = null; const load = () => { if (all) return; try { const a = JSON.parse(localStorage.getItem(KEY)); if (good(a) && a.length === N && !a.includes(null)) all = a; } catch { /* rien d'enregistré */ } all ??= first(); };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* mode privé */ } };

export class Live {
  at = -1; next = -1; bar = 0; old = new Map(); m0 = null; mw = null; paint = () => {};      // old : ce que chaque réglage touché valait avant (b), et ce qu'on y a mis (w)
  constructor(dev) {
    load(); this.dev = dev; dev.onTick = (n) => this.tick(n); dev.addEventListener("play", () => { if (!dev.playing && this.go) this.fire(); this.paint(); }); dev.addEventListener("mix", () => { if (this.go && dev.tick === null && !dev.staged.some(Boolean)) this.fire(); });
    // câble rebranché en plein morceau : la partie en cours continue, si le FM-1 est resté tel quel
    let o = null; try { o = JSON.parse(localStorage.getItem(JOURNAL)); } catch { /* rien */ }
    if (o?.old && o.m0?.length === 6 && o.mw?.every((m, i) => m === dev.mute[i]) && o.old.every(([t, id, , w]) => dev.t[t]?.p[id] === w)) { for (const [t, id, b, w] of o.old) this.old.set(t + ":" + id, { t, id, b, w }); this.m0 = o.m0; this.mw = o.mw; this.at = o.at < N ? o.at : -1; } else this.log();
  }
  log() { try { this.m0 ? localStorage.setItem(JOURNAL, JSON.stringify({ at: this.at, m0: this.m0, mw: this.mw, old: [...this.old.values()].map((o) => [o.t, o.id, o.b, o.w]) })) : localStorage.removeItem(JOURNAL); } catch { /* mode privé */ } }
  // un effet tenu au doigt passe au-dessus : c'est ce qu'il rendra en lâchant qui change
  put(t, id, v) { const d = this.dev; let h = false; for (const x of d.held.values()) if (x.t === t && x.base.has(id)) { x.base.set(id, v); h = true; } if (h) return; d.t[t].p[id] = v; return d.send(t, id, v); }
  // les réglages d'une partie (null : ceux d'avant). Un potard tourné entre-temps a raison : sa valeur devient celle d'origine
  set(c) {
    const d = this.dev, W = new Map(), true0 = (t, id) => { const o = this.old.get(t + ":" + id), now = d.base(t, id); return o && o.w === now ? o.b : now; };
    c?.t.forEach((x, t) => { if (x.fx.includes("mute")) return; const en = d.t[t].eng; for (const [q, v] of list(x)(DOSE, (q) => true0(t, d.idOf(t, q)), d.engInfo(t))) { const id = d.idOf(t, q); W.set(t + ":" + id, { t, id, b: true0(t, id), w: Math.round(v) }); } });
    const out = []; for (const [k, o] of this.old) if (!W.has(k) && d.base(o.t, o.id) === o.w) out.push([o.t, o.id, o.b]); for (const o of W.values()) if (d.base(o.t, o.id) !== o.w) out.push([o.t, o.id, o.w]);
    this.old = W; const sw = (id) => id === P.ITYPE || id === P.SLCR; out.sort((a, b) => sw(b[1]) - sw(a[1])); return out;
  }
  fire() { const g = this.go; this.go = null; if (!g) return; clearTimeout(this.late); this.at = g.k; this.next = -1; this.bar = 0; const out = this.set(g.k < 0 ? null : all[g.k]); if (g.k < 0) this.m0 = null; this.log(); for (const o of out) this.put(...o); this.dev.emit("mix"); this.paint(); }
  tick(n) { const r = n % BAR; if (this.wait && !r) { const k = this.wait; this.wait = null; k(); } if (this.go && r === BAR - 2 && n >= this.go.from) this.fire(); if (!r && this.at >= 0) this.bar++; if (!(n % 24)) this.paint(); }
  // la partie k, ou -1 : tout comme avant
  async play(k) {
    const d = this.dev; if (d.gone || k < 0 && !this.m0) return; this.next = k; this.go = null; this.paint(); const mine = this.job = {}; d.soloEnd();
    const run = d.playing; this.m0 ??= [...d.mute]; const want = k < 0 ? [...this.m0] : all[k].t.map((x) => x.fx.includes("mute"));
    // trop près de la mesure pour que toutes les pistes l'attrapent ensemble : ce sera la suivante
    if (run && d.tick !== null && BAR - d.tick % BAR < 6) await new Promise((ok) => { this.wait = ok; setTimeout(ok, 400); });
    if (this.job !== mine) return; await (this.q = (this.q || Promise.resolve()).catch(() => {}).then(async () => {
      if (this.job !== mine) return; this.mw = want; const from = d.tick ?? 0; await d.stageMutes(want); if (this.job !== mine) return;
      this.go = { k, from }; if (!d.playing) { this.fire(); if (k >= 0 && !run) await d.transport(1); } else if (d.tick === null && !d.staged.some(Boolean)) this.fire(); this.paint();
    }));
  }
  // tout de suite, avant de sauvegarder ou de changer de morceau
  async end() { this.job = this.go = null; this.next = -1; if (!this.m0) return; const d = this.dev, m = this.m0, w = this.mw, out = this.set(null); this.m0 = null; this.at = -1; if (d.staged.some(Boolean)) await d.sceneOp(4).catch(() => {}); await Promise.all(out.map((o) => this.put(...o))); await Promise.all(m.map((x, i) => { if (x === d.mute[i] || d.mute[i] !== w[i]) return; d.mute[i] = x; return this.put(i, P.MUTE, +x); })); this.log(); d.emit("mix"); this.paint(); }
}

export function buildLive(W, J, { dev, live, el, say, COL, redo }) {
  const G = el("div", "cbs lv"); W.append(G);
  const B = all.map((c, k) => {
    const b = el("button", "cb", "<b></b><span></span><small></small><u></u>"); b.children[0].textContent = c.n; G.append(b);
    b.children[1].innerHTML = c.t.map((x, i) => x.fx.includes("mute") ? '<i class="no"></i>' : `<i style="--c:${COL[i]}">${x.fx[0] ? ico(x.fx[0]) : x.v && isDrum(dev.t[i].eng) ? 8 - [...Array(8).keys()].filter((q) => x.v >> q & 1).length : ico("on")}</i>`).join("");
    b.onclick = () => { if (st.mod) { st.ed = k; st.vox = -1; return redo(); } live.play(k).catch(() => say("Le FM-1 n'a pas répondu. Réessaie.")); }; return b;
  });
  const F = el("button", "lf", "Tout remettre comme avant"); F.onclick = () => live.play(-1).catch(() => {}); G.append(F);
  live.paint = () => {
    const n = dev.tick, left = n === null ? "" : `dans ${4 - Math.floor(n % BAR / 24)}`;
    B.forEach((b, k) => { const on = live.at === k, w = live.next === k; b.classList.toggle("on", on); b.classList.toggle("wait", w); b.setAttribute("aria-pressed", on); b.children[2].textContent = w ? left || "prêt" : on && dev.playing ? `mes. ${Math.max(1, live.bar)}` : ""; b.lastChild.style.width = on && dev.playing && n !== null ? `${(Math.floor(n / 24) % 4 + 1) * 25}%` : "0"; });
    F.disabled = !live.m0; F.classList.toggle("wait", live.next < 0 && !!live.go && live.go.k < 0);
  }; live.paint();
  if (st.ed >= 0) edit(J, all, st.ed, { dev, el, COL, word: "Partie", done: (c, k) => { all[k] = c; save(); if (live.at === k) live.play(k).catch(() => {}); }, redo });
  return () => { live.paint = () => {}; };
}
