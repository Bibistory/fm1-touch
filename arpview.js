// SPDX-License-Identifier: GPL-3.0-only
// L'arpège dessiné : ses 16 premiers pas, comme sur le FM-1 (ui_pgraph.c graph_arp). Skiff n'envoie pas les touches tenues,
// mais chaque note qu'il joue sort en MIDI (NOTES OUT ALL) : l'accord se retrouve à partir d'elles.
import { arpList } from "./pat.js";
const N = 16, perms = (l) => l.length < 2 ? [l] : l.flatMap((x, i) => perms([...l.slice(0, i), ...l.slice(i + 1)]).map((r) => [x, ...r]));
// les notes qui, montées sur les octaves, donnent toutes celles entendues
const fold = (ns, oct) => { const b = []; for (const n of [...new Set(ns)].sort((x, y) => x - y)) if (!b.some((x) => n - x > 0 && (n - x) % 12 === 0 && (n - x) / 12 < oct)) b.push(n); return b; };
// g : les pas entendus, du plus ancien au plus récent. Sûr dès qu'un tour et deux notes se suivent comme le mode le veut ; sinon, les dernières notes
export function chordFrom(g, a) {
  const eq = (x, y) => x.length === y.length && x.every((n) => y.includes(n)); if (!g.length) return null;
  if (a.mode === 14) { const s = g.slice(-a.oct - 1), lo = s.reduce((m, x) => Math.min(...x) < Math.min(...m) ? x : m); return { ns: [...lo].sort((x, y) => x - y), sure: g.length > a.oct }; }
  if (a.mode === 6) return { ns: [...g.at(-1)], sure: true };
  const last = g.map((x) => x[0]), oct = a.oct, cut = (ns) => fold(ns, a.mode === 8 ? oct + 1 : oct);
  if (![4, 13].includes(a.mode)) for (let s = 3; s <= last.length; s++) {
    const t = last.slice(-s), b = cut(t); if (b.length > 8) break; const l0 = arpList(b, b.at(-1), a); if (s < l0.turn + 2) continue;
    for (const h of a.order && b.length < 6 ? perms(b) : [b]) { const { at, turn } = arpList(h, h.at(-1), a); for (let r = 0; r < turn; r++) if (t.every((n, i) => eq([n], at(r + i, 0)))) return { ns: h, sure: true }; }
  }
  const b = cut(last), w = arpList(b, b.at(-1), a).turn * ([4, 13].includes(a.mode) ? 6 : 2) + 2; return { ns: cut(last.slice(-w)), sure: false };
}
// h : { g, known }. L'accord sûr reste tant que les notes entendues peuvent en venir (un autre mode, une octave de plus)
function chordOf(h, a) {
  const c = chordFrom(h.g, a); if (c?.sure) h.known = c.ns;
  else if (h.known && c) { const l = arpList(h.known, h.known.at(-1), a).list; if (!h.g.flat().every((n) => l.includes(n))) h.known = null; }
  return h.known ? { ns: h.known } : c;
}
export function arpView(el, get) {       // get() : { a, t, heard, name, label, tag }
  el.classList.add("arv"); el.innerHTML = '<b></b><small></small><div class="arg"></div><p></p>'; const [T, S, G] = el.children, foot = el.lastChild; let cells = [], rows = new Map(), at = -1, key = "";
  const draw = () => {
    const { a, heard, name, label, tag } = get(), c = chordOf(heard, { ...a, mode: a.mode || 1 }), ns = c?.ns || [60, 64, 67], m = { ...a, mode: a.mode || 1 }, k = JSON.stringify([m, ns, label, !!c, a.mode]); if (k === key) return; key = k; at = -1;
    const { list, at: play } = arpList(ns, ns.at(-1), m), R = [...new Set(m.mode === 14 ? Array.from({ length: a.oct }, (_, i) => play(i, 0)).flat() : list)].sort((x, y) => y - x), H = 100 / Math.max(R.length, 3), pad = (100 - H * R.length) / 2, all = R.length <= 9;
    T.textContent = label; S.textContent = c ? tag(ns) : "exemple"; foot.textContent = c ? ns.map(name).join(" · ") : "Joue des notes : elles s'affichent ici"; el.classList.toggle("ex", !c); el.classList.toggle("no", !a.mode); G.innerHTML = ""; rows = new Map(); cells = [];
    R.forEach((n, y) => { const r = document.createElement("i"); r.className = "rw"; r.style.cssText = `top:${pad + y * H}%;height:${H}%`; r.textContent = all || ns.includes(n) && n === Math.min(...ns) || (n - Math.min(...ns)) % 12 === 0 ? name(n) : ""; G.append(r); rows.set(n, r); });
    for (let i = 0; i < N; i++) { const r = Math.floor(((Math.sin((i + 1) * 78.233) * 43758.5453) % 1 + 1) % 1 * 4096), skip = (i * 40503 >> 3 & 127) > a.prob;
      play(i, r).forEach((n) => { const e = document.createElement("u"), y = R.indexOf(n); e.style.cssText = `--x:${(i + (i & 1 ? -a.swing / 250 : 0)) / N};--w:${Math.max(.18, a.gate / 128) / N};top:${pad + y * H}%;height:${H}%`; if (i % 4 === 0) e.classList.add("bt"); if (skip) e.classList.add("sk"); G.append(e); cells.push([i, n, e]); }); }
  };
  const flash = (n) => { const f = cells.filter((c) => c[1] === n); if (!f.length) return; const c = f.find(([i]) => i > at) || f[0]; at = c[0]; for (const e of [c[2], rows.get(n)]) { e.classList.remove("hit"); void e.offsetWidth; e.classList.add("hit"); } };
  return { draw, flash };
}
