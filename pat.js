// SPDX-License-Identifier: GPL-3.0-only
// Les cinq pages de SEQ, sur la piste choisie : les quatre réglages de NOTES (la grille est dans seq.js), FEEL,
// PATTERN et les outils de SEQ tenu, AUTOMATION, SONG et les scènes de ARP tenu.
import { popup } from "./pop.js";
import { chordOf, explain, nameOf } from "./deck.js";
import { roll } from "./home.js";
import { ib, ico } from "./icons.js";
import { degree, E, F, FAM, P, show } from "./skiff.js";
const V2 = !!globalThis.FM1_FACE;          // la version 2 écrit les types d'un pas en toutes lettres
const COND = ["Toujours", "Fill", "Sauf fill", "1:2", "2:2", "1:3", "2:3", "3:3", "1:4", "2:4", "3:4", "4:4"], GATES = [32, 64, 95];
const cl = (v, a, b) => Math.min(b, Math.max(a, v)), RC = { 1: "Rien à faire ici.", 2: "Fait, mais sans son automation.", 3: "Arrête la lecture d'abord.", 4: "La réserve de motifs est pleine.", 5: "Le FM-1 n'a pas pu enregistrer." };
export const mem = { pg: 0, sel: [0, 0], id: null, kind: 1, gum: false, fk: 0, edit: false, cell: [0, 0], store: false, eu: { h: 4, n: 16, r: 0 }, seed: 1 };

// --- les notes d'un motif, une par une, avec leur durée (les liaisons du FM-1 dépliées)
export function notesOf(steps, len) {
  const w = []; let prev = [];
  for (let i = 0; i < len; i++) {
    const s = steps[i], tie = s.time === 1, ns = new Map();
    if (tie) prev.forEach((n) => ns.set(n, true)); else if (s.time === 0) s.notes.forEach((n, k) => ns.set(n, !s.hit && !!((s.more[5] || 0) >> k & 1) && prev.includes(n)));
    w.push({ s, ns, orphan: tie && !prev.length }); prev = [...ns.keys()];
  }
  return w;
}
export const starts = (w, i) => [...w[i].ns].filter(([, t]) => !t).map(([n]) => n);
export const lenAt = (w, i, n) => { let k = 1; while (i + k < w.length && w[i + k].ns.get(n) === true) k++; return k; };
// déplace des notes : f(i, n, durée) -> [pas, note, durée], ou rien pour l'ôter. plus : une note neuve. null : pas la place. vals : les réglages du pas suivent
export function moveNotes(steps, len, from, f, vals, plus) {
  const w = notesOf(steps, len), runs = [], v = new Map();
  for (const i of from) for (const n of starts(w, i)) runs.push([i, n, lenAt(w, i, n)]);
  for (const [i, n, l] of runs) for (let k = 0; k < l; k++) w[i + k].ns.delete(n);
  if (plus) runs.push(plus);
  for (const g of runs) {
    const to = g === plus ? plus : f(...g), i = g[0]; if (!to) continue; const [j, q, m] = to; if (j < 0 || j >= len || q < 1 || q > 127 || w[j].ns.has(q) || w[j].ns.size > 3 || (vals && j !== i && [...w[j].ns.values()].some((t) => !t))) return null;
    w[j].add = (w[j].add || []).concat(q); for (let k = 0; k < m && j + k < len; k++) { const x = w[j + k]; if (k && (x.ns.has(q) || x.ns.size > 3 || x.s.hit)) break; if (x.orphan) x.orphan = false; x.ns.set(q, k > 0); }
    if (vals) v.set(j, i);
  }
  return pack(w, steps, v);
}
// le motif déplié redevient des pas ; v : d'où viennent les réglages d'un pas, s'il en change
function pack(w, steps, v = new Map()) {
  return w.map((x, i) => {
    if (x.orphan) return x.s; const src = v.has(i) ? steps[v.get(i)] : x.s, ks = [...x.ns.keys()], b = { ...src, hit: x.s.hit, acc: x.s.acc, more: [...src.more] }; b.more[5] = 0;
    if (!ks.length) return x.s.time === 2 && !x.s.notes.length ? x.s : x.s.hit ? { ...b, notes: [], time: 0 } : { ...x.s, notes: [], time: 2, flags: 0, more: [100, 1, 0, 0, 32, 0] };
    const p = i ? [...w[i - 1].ns.keys()] : [];
    if (!x.s.hit && ks.every((k) => x.ns.get(k)) && p.length === ks.length) return { ...b, notes: [], time: 1 };
    if (!x.s.hit) b.more[5] = ks.reduce((m, k, j) => m | (x.ns.get(k) ? 1 << j : 0), 0); return { ...b, notes: ks, time: 0 };
  });
}
// Une prise jouée avec CHORD (page Scale). Accords liés : Skiff garde les notes de l'ancien et n'a plus la place du nouveau (quatre par pas) ;
// voix mono : il n'écrit que la fondamentale. On retrouve ici l'accord que jouait chaque touche. lone : une note seule vaut aussi son accord
export function heal(steps, len, p, lone) {
  if (!p[81]) return steps; const w = notesOf(steps, len), ev = [], all = Array.from({ length: 108 }, (_, k) => chordOf(p[81], p[82], p[P.ROOT], p[P.SCALE], k + 12)).map((c) => c.iv.map((i) => c.r + i));
  const fits = (l) => all.filter((c) => l.every((n) => c.includes(n))), full = (i) => w[i].ns.size > 3;
  for (let i = 0; i < len; i++) {
    const s = starts(w, i); if (!s.length) continue; const n = Math.max(...s.map((x) => lenAt(w, i, x))), l = ev.at(-1);
    // le reste d'un accord qui n'avait pas tenu dans le pas d'avant
    if (l && l.i === i - 1 && l.full && fits(l.s)[0]?.length > l.s.length && fits([...l.s, ...s]).length) { l.s.push(...s); l.n = Math.max(l.n, n + 1); l.late = true; } else ev.push({ i, s, n, full: full(i) && s.length < w[i].ns.size });
  }
  const o = w.map((x) => ({ s: x.s, ns: new Map(), orphan: x.orphan }));
  ev.forEach((e, k) => {
    const lo = Math.min(...e.s), hi = Math.max(...e.s), near = (c) => c.filter((n) => w[e.i].ns.has(n)).length + (e.full && !e.late ? c.at(-1) === hi : c[0] === lo) * 8;
    const c = lone || e.full || e.s.length > 1 || w[e.i].ns.size > 1 ? fits(e.s).sort((a, b) => near(b) - near(a))[0] : null, end = Math.min(e.i + e.n, ev[k + 1]?.i ?? len);
    for (let j = e.i; j < end; j++) (c || e.s).forEach((n) => o[j].ns.set(n, j > e.i));
  });
  return pack(o, steps);
}
// --- Un motif d'accords écrit par l'arpégiateur de la piste, calculé comme Skiff le joue (seq.c arp_list, arp_pick, arp_step).
// a : { mode, rate, oct, gate, swing, prob, hold, order } tels que réglés sur la page ARP. seed : le tirage de RND et WALK
// Un pas ne tient qu'un départ : plus rapide que le motif, celui-ci passe à une vitesse plus fine, s'il tient dans 64 pas (sinon cut)
// ce que joue le pas k (0, 1, 2…) d'un arpège : h, l'accord dans l'ordre joué ; last, la dernière touche ; r : un entier au hasard
export function arpList(h, last, a) {
  const up = (l, o) => l.map((x) => Math.min(127, x + 12 * o)), list = a.mode === 6 ? [last] : Array.from({ length: a.oct }, (_, o) => up(h, o)).flat(); if (a.mode === 8) list.push(Math.min(127, list[0] + 12 * a.oct));
  const L = list.length, cyc = L > 1 ? 2 * L - 2 : 1; let walk = 0;
  const at = (k, r) => {
    const m = k % cyc, z = k % L, out = (y) => y & 1 ? L - 1 - (y >> 1) : y >> 1; if (a.mode === 14) return [...new Set(up(h.slice(0, 4), k % a.oct))];
    if (!k) walk = 0; else if (L > 1) walk = !walk ? 1 : walk === L - 1 ? walk - 1 : r & 1 ? walk + 1 : walk - 1;
    return [list[{ 2: L - 1 - z, 3: m < L ? m : cyc - m, 4: r % L, 7: m < L ? L - 1 - m : m - (L - 1), 9: out(z), 10: out(L - 1 - z), 11: L < 2 ? 0 : m & 1 ? L - 1 : m >> 1, 12: L < 2 ? 0 : m & 1 ? 1 + (m >> 1) : 0, 13: walk }[a.mode] ?? z]];
  };
  return { list, at, turn: a.mode === 14 ? a.oct : [3, 7, 11, 12].includes(a.mode) ? cyc : L };
}
export const D48 = [48, 24, 12, 6, 16, 8, 96, 192, 384, 768];
export function arpeggio(steps, len, div, a, seed = 1) {
  let run = 0; const u = D48[div], all = len * u, w = notesOf(steps, len), at = []; for (let i = 0; i < len; i++) if (starts(w, i).length) at.push(i);
  let rate = D48[a.rate], to = div, cut = false; if (rate < u) { const c = D48.map((q, i) => [q, i]).filter(([q]) => q <= rate && all % q === 0 && all / q <= 64).sort((x, y) => y[0] - x[0])[0]; if (c) to = c[1]; else { rate = u; cut = true; } }
  const q = D48[to], n = all / q, rnd = (k) => Math.floor(((Math.sin(k * 78.233 + seed * 12.9898) * 43758.5453) % 1 + 1) % 1 * 4096), sw = rate < 192 ? rate * a.swing / 250 : 0, hits = [];
  at.forEach((i, c) => {
    const st = starts(w, i), raw = st.length > 1 ? st : [...w[i].ns.keys()], h = a.order ? raw : [...raw].sort((x, y) => x - y), lim = at[c + 1] ?? len; let e = i + 1; while (e < lim && w[e].ns.size) e++;
    const end = (a.hold ? lim : e) * u, s0 = i * u, { list, at: play } = arpList(h, raw.at(-1), a); let g = Math.floor(s0 / rate); if ((s0 - g * rate) * 2 >= rate && (g + 1) * rate < end) g++;
    // un accord trop court pour se dérouler ne donnerait que sa première note : l'arpège reprend alors là où l'accord d'avant l'a laissé
    const room = Math.max(1, Math.ceil(end / rate) - g); if (h.length < 2 || room >= list.length) run = 0; for (let k = 0; k < run; k++) play(k, rnd(k + 1));
    for (let k = 0; !k || g * rate < end; k++, g++) {
      hits.push({ t: Math.max(s0, g * rate - (g & 1 ? sw : 0)) / q, end: end / q, s: steps[i], ns: play(run + k, rnd(i * 97 + k + 1)) });
    }
    run = h.length < 2 || room >= list.length ? 0 : run + room;
  });
  const T = rate * a.gate / 128 / q, h0 = Math.max(1, Math.ceil(T - 1e-6)), rest = (s) => ({ ...s, notes: [], hit: 0, acc: 0, time: 2, flags: 0, vel: 100, more: [100, 1, 0, 0, 32, 0] }), out = Array.from({ length: n }, () => rest(steps[0])); let last = -1;
  for (const x of hits) { x.j = Math.max(last + 1, Math.round(x.t)); last = x.j; }
  hits.forEach((x, k) => {
    if (x.j >= n) return; const lim = Math.min(n, hits[k + 1]?.j ?? n, Math.max(x.j + 1, Math.ceil(x.end)));
    out[x.j] = { ...x.s, notes: x.ns, hit: 0, acc: 0, time: 0, more: [Math.max(1, Math.round(x.s.more[0] * (a.prob + 1) / 128)), 1, 0, x.s.more[3], 32 + cl(Math.round((x.t - x.j) * 64), -32, 31), 0] };
    for (let y = x.j + 1; y < x.j + h0 && y < lim; y++) out[y] = { ...rest(x.s), time: 1 };
  });
  return { steps: out, len: n, div: to, gate: cl(Math.round((T - h0 + 1) * 128), 1, 127), any: at.length, cut };
}
// --- Accords : une note, ou un accord déjà posé, devient l'accord choisi sur sa fondamentale (quatre notes au plus, la limite de Skiff)
export const KINDS = [["DIA3", ""], ["Majeur", "", 0, 4, 7], ["Mineur", "m", 0, 3, 7], ["Note", "", 0], ["7", "7", 0, 4, 7, 10], ["Maj7", "maj7", 0, 4, 7, 11], ["m7", "m7", 0, 3, 7, 10], ["9", "9", 0, 4, 10, 14], ["Sus2", "sus2", 0, 2, 7], ["Sus4", "sus4", 0, 5, 7], ["Dim", "dim", 0, 3, 6], ["Aug", "aug", 0, 4, 8], ["DIA7", ""]], DIA = [0, 12];
// la version 2 écrit les accords comme le FM-1 écrit ses réglages, en capitales ; seul le m de mineur reste petit
if (globalThis.FM1_FACE) { KINDS[1][0] = "MAJ"; KINDS[2][0] = "MIN"; KINDS.forEach((k) => { for (const i of [0, 1]) if (!/^m7$|^m$/.test(k[i])) k[i] = k[i].toUpperCase(); }); }
const rootOf = (ns) => { const s = [...ns].sort((a, b) => a - b), x = explain(s); return x ? s.find((n) => n % 12 === x.r) : s[0]; };
// DIA3 et DIA7, comme sur la page CHORD : un degré sur deux de la gamme de la piste ; en chromatique, Skiff prend majeur
const build = (r, k, p) => { const q = p[P.SCALE] ? p : { [P.ROOT]: p[P.ROOT], [P.SCALE]: 1 }; return (DIA.includes(k) ? [0, 2, 4, 6].slice(0, k ? 4 : 3).map((i) => i ? degree(r, i, q) : r) : KINDS[k].slice(2).map((i) => r + i)).filter((n, i, a) => n < 128 && a.indexOf(n) === i); };
// les notes de départ : [{ i : pas, r : fondamentale, n : durée, ns : notes }]
export function events(steps, len) { const w = notesOf(steps, len), o = []; for (let i = 0; i < len; i++) { const ns = starts(w, i); if (ns.length) o.push({ i, ns, r: rootOf(ns), n: Math.max(...ns.map((n) => lenAt(w, i, n))) }); } return o; }
// chosen : Map(pas -> genre). Un accord garde la durée de sa note, jusqu'au départ suivant au plus s'il n'y a plus de place
export function harmonize(steps, len, chosen, p) {
  const w = notesOf(steps, len), ev = events(steps, len);
  for (const e of ev) if (chosen.has(e.i)) for (const n of e.ns) for (let k = lenAt(w, e.i, n) - 1; k >= 0; k--) w[e.i + k].ns.delete(n);
  for (const e of ev) if (chosen.has(e.i)) {
    const c = build(e.r, chosen.get(e.i), p);
    for (let k = 0; k < e.n; k++) {
      const x = w[e.i + k]; if (k && ([...x.ns.values()].some((t) => !t) || ev.some((o) => o.i === e.i + k && chosen.has(o.i))) && x.ns.size + c.length > 4) break;
      const keep = [...x.ns].filter(([n]) => !c.includes(n)); if (keep.length + c.length > 4) x.ns.clear(); c.forEach((n) => x.ns.set(n, k > 0));
      if (k && ev.some((o) => o.i === e.i + k && chosen.has(o.i))) { c.forEach((n) => x.ns.delete(n)); break; }
    }
  }
  // une tenue dont la note d'avant a disparu n'en est plus une
  w.forEach((x, i) => { for (const [n, t] of [...x.ns]) if (t && !(i && w[i - 1].ns.has(n))) x.ns.delete(n); });
  return pack(w, steps);
}
const same = (a, b) => a === b || (a.time === b.time && a.vel === b.vel && a.flags === b.flags && a.hit === b.hit && a.acc === b.acc && (a.time === 1 || a.notes.join() === b.notes.join()) && a.more.join() === b.more.join());

export function buildPat(dev, tab, { area, foot, head, el, say, drag, fader, pick, times, level, up, col, scales, lanes, name, hits, drum, grid, pause, pagesMap, sync }) {
  const t = dev.sel, len = () => dev.t[t].p[P.SLEN], S = () => dev.steps[t], offs = [], all = () => { for (let i = 0; i < len(); i++) if (!S()[i]) return false; return true; };
  area.innerHTML = foot.innerHTML = head.innerHTML = ""; foot.hidden = true; area.className = "pat p" + tab; area.style.cssText = `--c:${col[t]}`;
  const btn = (to, h, f, cls = "") => { const b = el("button", cls, h); b.onclick = f; to.append(b); return b; };
  // au contact du doigt : Chrome avale parfois le clic qui suit un long glissé. Le clic ne sert qu'au clavier
  const quick = (b) => { const f = b.onclick; b.onpointerdown = f; b.onclick = (ev) => { if (!ev.detail) f(); }; return b; };
  const press = (b, v) => b.setAttribute("aria-pressed", !!v);
  // deux touches pour ce qui efface
  const sure = (b, f) => { const h = b.innerHTML; let tm; b.onclick = () => { if (tm) { clearTimeout(tm); tm = null; b.innerHTML = h; b.classList.remove("ask"); f(); } else { b.textContent = "Sûr ?"; b.classList.add("ask"); tm = setTimeout(() => { tm = null; b.innerHTML = h; b.classList.remove("ask"); }, 2500); } }; return b; };
  // une tuile qu'on tire : snap() au toucher, move(delta -1..1), et ce qu'elle montre
  const tile = (to, label, snap, move, val, wide) => {
    const e = el("div", "t f", `<b>${label}</b><output></output>`); drag(e, snap, (s, dx, dy) => { move(s, wide ? dx : dy * 1.15); }); to.append(e);
    return () => { const [n, x, u] = val(), o = e.lastChild; e.classList.toggle("nil", n === null); e.style.setProperty("--v", n || 0); o.textContent = n === null ? "" : x; o.classList.toggle("w", String(x).length > 5); if (n !== null && u) o.append(el("small", "", u)); };
  };
  const pages = (draw) => { const n = Math.ceil(len() / 16); mem.pg = Math.min(mem.pg, n - 1); if (n > 1) for (let i = 0; i < n; i++) { const b = btn(head, `${i * 16 + 1}`, () => { mem.pg = i; draw(); }); press(b, i === mem.pg); b.setAttribute("aria-label", `Pas ${i * 16 + 1} à ${i * 16 + 16}`); } };
  const xAt = (box, ev) => { const r = box.getBoundingClientRect(); return cl(Math.floor((ev.clientX - r.left) / r.width * 16), 0, 15); };
  let paint = () => {};
  const on = (n, f) => { dev.addEventListener(n, f); offs.push(() => dev.removeEventListener(n, f)); };
  let frame = () => {}, cursor = () => {}, front = () => {}, tag = () => null, raf = 0; const soon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); }; offs.push(() => cancelAnimationFrame(raf));

  if (tab < 2) notes(); else if (tab === 2) motif(); else if (tab === 3) auto(); else song();
  function off() { offs.forEach((f) => f()); }
  return { off, mix: soon, frame: () => frame(), cursor: (c) => cursor(c), front: (i) => front(i), tag: (i) => tag(i) };
  // la case du potard tourné s'allume, comme dans Arp
  function hot(e) { if (!e) return; e.classList.add("hot"); clearTimeout(e.t); e.t = setTimeout(() => e.classList.remove("hot"), 700); }

  // --- NOTES et FEEL, une ligne chacune sous les mêmes quatre colonnes ; le cadre suit SELECT. La grille est dessous (seq.js)
  function notes() {
    const D = drum(t), secs = ["NOTES", "FEEL"].map((n, k) => { const s = el("section", "apg", `<span class="pn">${n}</span>`); s.setAttribute("aria-label", `Page ${n} du FM-1`); s.firstChild.onclick = () => { if (F !== k) grid.front(k); }; return s; }), [box, fbox] = secs; area.className = "pat nk"; area.append(...secs);
    let F = tab, ps = [], shot = null; front = (i) => { F = i; secs.forEach((s, k) => s.classList.toggle("act", k === i)); paint(); };
    const range = () => { const r = []; for (let i = Math.min(...mem.sel); i <= Math.max(...mem.sel) && i < len(); i++) r.push(i); return r; }, lit = () => range().filter((i) => S()[i] && S()[i].time === 0 && (S()[i].notes.length || S()[i].hit)), one = () => S()[lit()[0]];
    const snap = () => { if (!all()) { shot = null; say("Lecture du motif en cours…"); return 0; } shot = { s: S().slice(0, len()), on: lit(), gate: dev.motion[t]?.ev.filter((e) => e.id === P.SGATE) || [] }; return 0; };
    const write = (n) => n.forEach((s, i) => { if (!same(s, S()[i])) dev.putStep(t, i, s); });
    const each = (f) => { if (shot) write(shot.s.map((s, i) => { if (!shot.on.includes(i)) return s; const b = { ...s, more: [...s.more] }; f(b); return b; })); };
    const lenVal = () => { const i = lit()[0]; if (i === undefined || !all()) return 0; const w = notesOf(S().slice(0, len()), len()), n = starts(w, i)[0]; if (n === undefined) return 0; const l = lenAt(w, i, n), g = dev.motion[t]?.ev.find((e) => e.s === i && e.id === P.SGATE); return l > 1 ? l : g && g.v < 127 ? g.v / 127 : dev.t[t].p[P.SGATE] < 127 ? dev.t[t].p[P.SGATE] / 127 : 1; };
    const transpose = (n, d) => { const sc = scales[dev.t[t].p[P.SCALE]] || scales[0], u = Math.sign(d); for (; d; d -= u) do n += u; while (n > 0 && n < 128 && !sc.includes((n - dev.t[t].p[P.ROOT] + 144) % 12)); return n; };
    const none = [null], v1 = (f) => () => { const s = one(); return s ? f(s) : none; };
    if (D) {
      // LANE : la voie choisie, la même que sur le FM-1
      const L = el("div", "t ln", "<b>LANE</b><output></output>"); L.setAttribute("role", "button"); const go = (d) => () => grid.lane((dev.glane + d + 8) % 8), lo = L.lastChild; if (V2) { L.className = "t mv wd"; L.removeAttribute("role"); btn(L, "◀", go(-1)).setAttribute("aria-label", "Lane précédente"); L.append(lo); btn(L, "▶", go(1)).setAttribute("aria-label", "Lane suivante"); } else L.onclick = go(1); box.append(L); ps.push(() => { lo.textContent = lanes[dev.glane]; });
      const H = [el("div", "t tg1", "<b>HIT</b>"), el("div", "t tg1", V2 ? "<b>ACCENT</b>" : "<b>ACC</b>")], tog = (acc) => () => { const r = range(), bit = 1 << dev.glane, v = !r.every((i) => S()[i] && ((acc ? (S()[i].flags & 1 ? hits(S()[i]) : S()[i].acc) : hits(S()[i])) & bit)); if (r.some((i) => !S()[i])) return; for (const i of r) {
        const s = S()[i], h = hits(s), a = s.flags & 1 ? h : s.acc, nh = acc ? h : v ? h | bit : h & ~bit; if (acc && !(h & bit)) continue; const na = (acc ? (v ? a | bit : a & ~bit) : a) & nh, m = s.time === 0 ? [...s.more] : [100, 1, 0, 0, 32, 0];
        dev.putStep(t, i, nh ? { ...s, time: 0, notes: [], hit: nh, acc: na, flags: s.time === 0 ? s.flags & ~1 : 0, vel: s.vel || 100, more: m } : { notes: [], time: 2, flags: 0, vel: 100, hit: 0, acc: 0, more: [100, 1, 0, 0, 32, 0] }); } };
      const h = btn(H[0], "", tog(false)), a = btn(H[1], "", tog(true)); box.append(...H); ps.push(() => { const r = range(), bit = 1 << dev.glane; h.textContent = r.every((i) => S()[i] && hits(S()[i]) & bit) ? "ON" : "OFF"; a.textContent = r.every((i) => S()[i] && (S()[i].flags & 1 ? hits(S()[i]) : S()[i].acc) & bit) ? "ON" : "OFF"; }); ps.push(() => { const r = range(), bit = 1 << dev.glane; press(h, r.every((i) => S()[i] && hits(S()[i]) & bit)); press(a, r.every((i) => S()[i] && (S()[i].flags & 1 ? hits(S()[i]) : S()[i].acc) & bit)); });
    } else {
      const go = (from, f, vals) => { const n = moveNotes(shot.s, len(), from, f, vals); if (n) write(n); return !!n; };
      ps.push(tile(box, "PITCH", snap, (_, d) => { if (shot) { const k = Math.round(d * 14); go(shot.on, (i, n, l) => [i, transpose(n, k), l]); } }, v1((s) => [cl((s.notes[0] - 24) / 84, 0, 1), name(s.notes[0]) + (s.notes.length > 1 ? "+" : "")]), true));
      const M = el("div", "t mv", "<b>START</b>"), mv = (d) => () => { snap(); if (!shot || !shot.on.length) return; const from = d > 0 ? [...shot.on].reverse() : shot.on; if (!go(from, (i, n, l) => [i + d, n, l], true)) return say("La place est prise juste à côté.");
        const m = dev.motion[t]?.ev.filter((e) => shot.on.includes(e.s)) || []; for (const e of m.sort((a, b) => d * (b.s - a.s))) { dev.motionSet(t, e.s, e.id, null); dev.motionSet(t, e.s + d, e.id, e.v, e.k); } mem.sel = mem.sel.map((i) => i + d); const g = Math.max(...mem.sel) >> 4; if (g !== mem.pg) { mem.pg = g; grid?.page(); } else paint(); };
      btn(M, "◀", mv(-1)).setAttribute("aria-label", "Un pas plus tôt"); const at = el("output"); M.append(at); ps.push(() => { at.textContent = lit().length ? lit()[0] + 1 : "--"; }); btn(M, "▶", mv(1)).setAttribute("aria-label", "Un pas plus tard"); box.append(M);
      ps.push(tile(box, "LENGTH", () => { snap(); const v = lenVal(); return v >= 1 ? v + 2 : v * 4 - 1; }, (s, d) => {
        if (!shot) return; const x = cl(Math.round(s + d * 18), 0, 2 + Math.max(1, Math.min(...shot.on.map((i) => len() - i)))), l = Math.max(1, x - 2); go(shot.on, (i, n) => [i, n, l]);
        for (const i of shot.on) dev.motionSet(t, i, P.SGATE, x < 3 ? GATES[x] : dev.t[t].p[P.SGATE] < 127 && l === 1 ? 127 : null, 1).then((rc) => { if (rc === 2) say("Mémoire d'automation pleine."); }, () => {});
      }, v1(() => { const v = lenVal(); return !v ? none : [cl(v / 16, .02, 1), v >= 1 ? v : Math.round(v * 100), v >= 1 ? "pas" : "%"]; }), true));
    }
    ps.push(tile(box, "VELOCITY", snap, (_, d) => each((s) => { s.vel = cl(Math.round((s.vel || 96) + d * 126), 1, 127); }), v1((s) => [(s.vel || 96) / 127, s.vel || 96]), true));
    // FEEL : tirer, ou les flèches pour RATCHET ; « Quand » ouvre les conditions
    const C = el("div", "chc"); fbox.append(C); ps.push(tile(C, "CHANCE", () => { snap(); return one()?.more[0] ?? 100; }, (s, d) => { const v = cl(Math.round(s + d * 100), 1, 100); each((b) => { b.more[0] = v; b.more[3] = 0; }); }, v1((s) => [s.more[3] ? 0 : s.more[0] / 100, s.more[3] ? COND[s.more[3]] : s.more[0], s.more[3] ? "" : "%"]), true));
    btn(C, "▾", () => { const v = el("div", "over"), l = el("div", "t pick", "<b>Condition : quand le pas joue</b>"); v.dataset.k = 0; l.style.setProperty("--n", 8); COND.forEach((n, k) => { const b = btn(l, n, () => { snap(); each((s) => { if (k !== s.more[3]) s.more[0] = 100; s.more[3] = k; }); v.remove(); paint(); }); press(b, (one()?.more[3] || 0) === k); }); if (V2) { l.style.setProperty("--n", 6); v.remove = popup(area.parentNode, l, "var(--k1)"); return; } v.append(l); area.parentNode.append(v); }, "cnd").setAttribute("aria-label", "Condition");
    const X = el("div", "t mv", "<b>RATCHET</b>"), rt = (s) => s.more[2] ? 5 : s.more[1], rn = (n) => n === 5 ? "Flam" : "×" + n, rs = (d) => () => { snap(); const s = one(); if (!s) return; const n = cl(rt(s) + d, 1, 5); each((b) => { b.more[1] = n === 5 ? 1 : n; b.more[2] = +(n === 5); }); };
    btn(X, "◀", rs(-1)).setAttribute("aria-label", "Moins de répétitions"); const xo = el("output"); X.append(xo); btn(X, "▶", rs(1)).setAttribute("aria-label", "Plus de répétitions"); fbox.append(X); ps.push(() => { const s = one(); xo.textContent = s ? rn(rt(s)) : "--"; });
    ps.push(tile(fbox, "NUDGE", () => { snap(); return (one()?.more[4] ?? 32) - 32; }, (s, d) => { let v = cl(Math.round(s + d * 64), -32, 31); if (Math.abs(v) < 2) v = 0; each((b) => { b.more[4] = v + 32; }); }, v1((s) => { const v = s.more[4] - 32; return [(v + 32) / 63, v ? (v > 0 ? "+" : "") + v : "0", v ? "/64" : ""]; }), true));
    const Y = el("div", "t typ", "<b>TYPE</b>"); const TYPES = [["NORMAL", "Le pas joue à sa vélocité."], ["ACCENT", D ? "Tous les coups du pas jouent à fond. Pour une seule lane : ACCENT, dans Notes." : "Le pas joue à fond, quelle que soit sa vélocité."], ["GLISSÉ", D ? "Fait pour les notes tenues : sur une batterie, tu n'entendras sans doute rien." : "La note tient jusqu'à la suivante. En voix MONO ou LEGATO, elle glisse vers elle."], ["LES 2", "Accent et glissé à la fois."]];
    if (V2) {
      const go = (d) => () => { snap(); const s = one(); if (!s) return; const k = cl((s.flags & 3) + d, 0, 3); each((b) => { b.flags = b.flags & ~3 | k; }); }; Y.className = "t mv typ wd"; btn(Y, "◀", go(-1)).setAttribute("aria-label", "Type précédent");
      const o = btn(Y, "", () => open(), "w"); btn(Y, "▶", go(1)).setAttribute("aria-label", "Type suivant"); ps.push(() => { const s = one(), n = s ? TYPES[s.flags & 3][0] : "--"; o.textContent = n; o.setAttribute("aria-label", `Type du pas : ${n}. Voir les choix`); });
      const open = () => { const v = el("div", "over"), l = el("div", "t pick tys", "<b>Type du pas</b>"); v.dataset.k = 3; l.style.setProperty("--n", 2); TYPES.forEach(([n, d], k) => { const b = btn(l, `<b>${n}</b><small>${d}</small>`, () => { snap(); each((s) => { s.flags = s.flags & ~3 | k; }); v.remove(); paint(); }); press(b, one() && (one().flags & 3) === k); }); v.remove = popup(area.parentNode, l, "var(--k4)"); };
    } else for (const [n, bit, a] of D ? [["ACC", 1, "Accent du pas"], ["SLD", 2, "Glissé"]] : [["ACC", 1, "Accent"], ["SLD", 2, "Glissé"]]) { const b = btn(Y, n, () => { snap(); const v = !(one()?.flags & bit); each((s) => { s.flags = v ? s.flags | bit : s.flags & ~bit; }); }); b.setAttribute("aria-label", a); ps.push(() => press(b, one()?.flags & bit)); } fbox.append(Y);
    secs.forEach((q, f) => q.querySelectorAll(":scope > :not(.pn)").forEach((e, k) => { e.dataset.k = k; if (f) e.addEventListener("pointerdown", () => { mem.fk = k; soon(); }, true); }));
    on("knob", ({ detail: { k } }) => { if (k > 3) return; hot(secs[F].querySelector(`[data-k="${k}"]`)); if (F) { mem.fk = k; soon(); } });
    // sur FEEL, la ligne des pas montre ce que le dernier potard a changé
    tag = (i) => { const s = S()[i]; if (!F || !s || s.time !== 0 || !(s.notes.length || s.hit)) return null; const m = s.more; return [m[3] ? COND[m[3]] : m[0] < 100 ? m[0] : null, m[2] ? "Flam" : m[1] > 1 ? "×" + m[1] : null, m[4] === 32 ? null : (m[4] > 32 ? "+" : "") + (m[4] - 32), [null, ...(V2 ? ["ACCENT", "GLISSÉ", "LES 2"] : ["ACC", "SLD", "A+S"])][s.flags & 3]][mem.fk]; };
    cursor = (c) => { if (c >= len() || !dev.onStep()) return; mem.sel = [c, c]; if (c >> 4 !== mem.pg) { mem.pg = c >> 4; grid.page(); } else paint(); };
    paint = () => { grid.marks(); ps.forEach((f) => f()); };
    if (mem.sel.some((i) => i >= len())) mem.sel = [0, 0]; dev.readMotion(t).catch(() => {}); on("step", (e) => { if (e.detail.t === t) soon(); }); on("motion", soon); front(F);
  }

  // --- PATTERN. En haut, toujours ce que règlent les potards ; dessous, le motif en grand et ses outils (ceux de SEQ tenu)
  function motif() {
    const D = drum(t), box = el("section", "apg act"), pic = el("section", "ptp"), T = el("section", "tools"); area.className = "pat pt" + (V2 ? " v2" : ""); if (V2) box.classList.add("four"); area.append(box, pic, T); let n0 = 0, sc = null, sig = "", q = [];      // sc : la voie visée, ou null pour tout le motif
    const busy = () => T.classList.toggle("busy", dev.tooling && !dev.eu), run = async (f) => { if (dev.tooling && !dev.eu) return; if (!dev.panel) return say("Il faut Skiff 2.7 ou plus pour les outils."); try { await f(); } catch { /* câble */ } busy(); };
    on("knob", ({ detail: { k } }) => { if (k < 4) hot(box.children[k]); });
    // le dessin : les huit voies d'une batterie, toujours les mêmes lignes ; les notes d'un synthé à leur hauteur
    pic.innerHTML = `<div class="ptl"></div><button class="shf" aria-label="Décaler d'un pas à gauche">${ico("left")}</button><div class="ptg"><svg preserveAspectRatio="none" aria-hidden="true"></svg><u></u></div><button class="shf" aria-label="Décaler d'un pas à droite">${ico("right")}</button>`;
    const [L, l0, g, r0] = pic.children, [svg, hd] = g.children; l0.onclick = () => run(() => dev.tool(2)); r0.onclick = () => run(() => dev.tool(3)); pic.classList.toggle("dr", D);
    if (D) {
      lanes.forEach((n, l) => btn(L, n, () => aim(sc === l ? null : l)));
      g.onclick = (ev) => { const r = g.getBoundingClientRect(), l = cl(Math.floor((ev.clientY - r.top) / r.height * 8), 0, 7); aim(sc === l ? null : l); };
    }
    const wipeAll = V2 ? btn(pic, ib("bin", "Vider"), () => run(async () => { const l = sc; await dev.tool(l === null ? 0 : 8, l ?? undefined); if (l !== null) dev.glane = l; }), "shf bin") : null, scp = V2 && D ? pic.appendChild(el("div", "scp")) : null;
    const aim = (l) => { if (dev.eu || dev.tooling) return; sc = l; plain(); paint(); };
    // le sens de lecture, sous le dessin
    pick(pic, P.DIR, 4); [...pic.lastChild.querySelectorAll("button")].forEach((b, i) => b.insertAdjacentHTML("afterbegin", ico(["fwd", "back", "ping", "dice"][i])));
    // la longueur : la jauge au pas près (doigt ou potard 1), et dessous les quatre longueurs rondes, en un appui
    let lens = []; const longs = () => { const W = el("div", "lnw"), R = el("div", "lns"); box.append(W); level(W, P.SLEN, []); W.append(R); lens = [16, 32, 48, 64].map((n) => { const b = btn(R, String(n), () => { dev.set(P.SLEN, n); dev.emit("changed", { x: P.SLEN }); }); b.setAttribute("aria-label", `${n} pas`); return [b, n]; }); };
    const knobs = () => { box.innerHTML = ""; lens = []; if (V2) longs(); else level(box, P.SLEN, [16, 32, 48, 64].map((n) => [String(n), n])); const m = up || { times, level }; m.times(box, P.SDIV, ["1/4", "1/8", "8T", "1/16", "16T", "1/32"], 3); m.level(box, P.SSWING); m.level(box, P.SGATE); [...box.children].forEach((e, k) => { e.dataset.k = k; }); };
    const plain = () => {
      T.innerHTML = ""; T.className = "tools" + (D ? " dr" : "") + (sc !== null ? " one" : ""); area.classList.remove("eut"); pic.classList.toggle("aim", sc !== null); [...L.children].forEach((b, l) => press(b, l === sc));
      if (D) { const s = scp || el("div", "scp"); s.innerHTML = ""; press(btn(s, "Tout le kit", () => aim(null)), sc === null); press(btn(s, sc === null ? "Une voix" : lanes[sc], () => sc === null ? aim(dev.glane) : 0), sc !== null); if (!scp) T.append(s); }
      const G = el("div", "tg"), tool = (i, n, k, c = "") => { const b = btn(G, ib(i, n), () => run(async () => { const l = sc ?? undefined; await dev.tool(k, l); if (l !== undefined) dev.glane = l; }), c); b.setAttribute("aria-label", sc === null ? n : `${n} ${lanes[sc]}`); }, eu = (c = "") => btn(G, ib("euclid", "Euclide"), euclid, c); T.append(G);
      if (sc !== null) { tool("fill", "Remplir", 10); tool("dice", "Hasard", 11); tool("rev", "Inverser", 9); eu(V2 ? "" : "w2"); if (!V2) tool("bin", "Vider", 8, "rd"); }
      else { tool("x2", "Doubler", 12); tool("half", "Moitié", 13); tool("rev", "Inverser", 1); tool("vary", "Varier", 5); tool("dice", "Hasard", 4); if (D) { tool("beat", "Rythme", 6); eu("w2"); } else { eu(); btn(G, ib("arp", "Arpège"), arper); btn(G, ib("chord", "Accords"), chorder); } if (!V2) tool("bin", "Vider", 0, "rd"); }
      busy();
    };
    // Arpège : l'arpégiateur de la piste (page ARP) écrit dans le motif. Ses réglages sont les mêmes ici et là-bas ; chaque
    // changement s'entend tout de suite. Rouvert sur un arpège déjà écrit, il repart des accords d'origine
    const TIME = [P.SLEN, P.SDIV, P.SSWING, P.SGATE], put = (l) => l.forEach((v, k) => dev.quiet(t, TIME[k], v)), ARPS = [P.AMODE, P.ARATE, P.AOCT, P.AGATE, P.ASWING, P.APROB, P.AHOLD, P.AORDER];
    let ar = null, ch = null; const arEnd = (ok) => {
      const a = ar; if (!a) return; ar = ch = null; dev.arEnd = null; dev.emit("hist");
      if (ok) keep(a); else { if (a.time) put(a.time); for (let i = 0; i < Math.max(a.n, a.far || 0); i++) if (a.s[i] && !same(a.s[i], S()[i])) dev.putStep(t, i, a.s[i], true); } area.classList.remove("arp"); plain(); paint();
    };
    const keep = (a) => { dev.hist.commit(a.name, t, a); if (a.from) dev.arSrc[t] = { ...a.from, out: a.out }; };
    const arper = () => run(async () => {
      if (dev.eu || ar) return; const b = await dev.before(t); if (dev.sel !== t || !area.isConnected) return; const p = dev.t[t].p, n = len(), raw = b.s.slice(0, n); if (raw.some((s) => !s)) return say("Lecture du motif en cours…");
      const was = dev.arSrc[t], back = was?.out && was.out.len === n && was.out.div === p[P.SDIV] && was.out.steps.every((s, i) => same(s, raw[i])), from = back ? { src: was.src, n: was.n, div: was.div } : { src: heal(raw, n, p, true), n, div: p[P.SDIV] };
      if (!from.src.some((s) => s.time === 0 && s.notes.length)) return say("Le motif est vide : pose d'abord un accord dans Notes.");
      ar = { ...b, n, name: "l'arpège", time: TIME.map((id) => p[id]), from, len: n, div: p[P.SDIV], far: n }; dev.undoT = null; dev.arEnd = arEnd; dev.emit("hist"); area.classList.add("arp"); T.innerHTML = ""; T.className = "tools ar lk";
      const me = ar, names = dev.desc.get(P.AMODE).names, mode = () => p[P.AMODE] || dev.lastArp[t] || 1, shows = []; let told = "", want = false, going = false;
      const go = async () => {
        want = true; if (going) return; going = true;
        while (want && ar === me) {
          want = false; const z = arpeggio(from.src, from.n, from.div, { mode: mode(), rate: p[P.ARATE], oct: p[P.AOCT], gate: p[P.AGATE], swing: p[P.ASWING], prob: p[P.APROB], hold: p[P.AHOLD], order: p[P.AORDER] }, mem.seed);
          for (let i = 0; i < Math.max(z.len, me.far); i++) if (!me.s[i]) { try { if (!S()[i]) await dev.readStep(t, i); } catch { going = false; return; } me.s[i] = { ...S()[i] }; } if (ar !== me) break; if (want) continue;
          const far = Math.max(z.len, me.far), dv = dev.playing && me.div !== z.div; me.far = far; me.out = z; me.len = z.len; me.div = z.div; put([z.len, z.div, 0, z.gate]);
          for (let i = 0; i < far; i++) { const s = i < z.len ? z.steps[i] : me.s[i]; if (!same(s, S()[i])) dev.putStep(t, i, s, true); }
          const m = z.cut ? `En ${show(dev.desc.get(P.ARATE), p[P.ARATE])[0]}, il faudrait plus de 64 pas : écrit à la vitesse du motif.` : dv ? "La vitesse du motif a changé : stop puis lecture pour le recaler sur les autres pistes." : ""; if (m && m !== told) say(m); told = m; shows.forEach((f) => f()); paint();
        } going = false;
      };
      const set = (id, v) => { dev.tset(t, id, v); dev.emit("arpset"); go(); }, sm = (v) => { mem.seed++; if (p[P.AMODE]) return set(P.AMODE, v); dev.lastArp[t] = v; go(); }, row = (k, cls = "") => { const e = el("div", "arr " + cls); e.style.setProperty("--n", k); T.append(e); return e; };
      const M = row(3, "md"), nx = (d) => sm((mode() - 1 + d + 14) % 14 + 1); btn(M, ico("left"), () => nx(-1)).setAttribute("aria-label", "Mode précédent"); const mn = btn(M, "", () => {
        const o = el("div", "mds"); names.forEach((x, k) => { if (k) press(btn(o, x, () => { o.remove(); sm(k); }), k === mode()); }); T.append(o); }); btn(M, ico("right"), () => nx(1)).setAttribute("aria-label", "Mode suivant"); shows.push(() => { mn.innerHTML = `<small>MODE</small>${names[mode()]}`; });
      const ch1 = (e, id, l) => l.forEach(([h, v]) => { const c = btn(e, h, () => set(id, v)); shows.push(() => press(c, p[id] === v)); });
      ch1(row(6), P.ARATE, [["1/4", 0], ["1/8", 1], ["8T", 4], ["1/16", 2], ["16T", 5], ["1/32", 3]]); const O = row(5); ch1(O, P.AOCT, [["1 oct", 1], ["2", 2], ["3", 3], ["4", 4]]); const hb = btn(O, "HOLD", () => set(P.AHOLD, p[P.AHOLD] ? 0 : 1)); shows.push(() => press(hb, p[P.AHOLD]));
      const K = row(3, "kn"); [[P.AGATE, "GATE"], [P.ASWING, "SWING"], [P.APROB, "CHANCE"]].forEach(([id, l]) => { const d = dev.desc.get(id); shows.push(tile(K, l, () => p[id], (s, x) => set(id, cl(Math.round(s + x * (d.max - d.min) * 1.1), d.min, d.max)), () => [(p[id] - d.min) / (d.max - d.min), show(d, p[id])[0]], true)); });
      const A = row(2, "ends"); btn(A, "Valider", () => arEnd(true), "ok"); btn(A, "Abandonner", () => arEnd(false)); ar.live = go; shows.forEach((f) => f()); go();
    });
    on("changed", (e) => { if (ar?.live && ARPS.includes(e.detail?.x)) ar.live(); });
    // Accords : on choisit une note en haut (ou sur le dessin), puis son accord. Rien ne change tant qu'aucun accord n'est touché
    const chorder = () => run(async () => {
      if (dev.eu || ar) return; const b = await dev.before(t); if (dev.sel !== t || !area.isConnected) return; const n = len(), raw = b.s.slice(0, n), p = dev.t[t].p; if (raw.some((s) => !s)) return say("Lecture du motif en cours…"); const src = heal(raw, n, p, false);
      const ev = events(src, n); if (!ev.length) return say("Le motif est vide : pose d'abord une ou deux notes dans Notes.");
      ar = { ...b, n, name: "les accords" }; dev.undoT = null; dev.arEnd = arEnd; dev.emit("hist"); area.classList.add("arp"); T.innerHTML = ""; T.className = "tools ar ch";
      const kind = new Map(), chosen = new Map(); ev.forEach((e) => { const pc = (l) => [...new Set(l.map((x) => x % 12))].sort().join(), k = KINDS.findIndex((_, i) => !DIA.includes(i) && pc(build(e.r, i, p)) === pc(e.ns)); if (k > 0) kind.set(e.i, k); });
      const list = el("div", "evs2"), kinds = el("div", "kds"), A = el("div", "arr ends"); T.append(list, kinds, A);
      const chips = [btn(list, "Toutes", () => pickEv(-1)), ...ev.map((e, j) => btn(list, "", () => pickEv(j)))], ks = []; for (const k of [0, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) ks[k] = btn(kinds, KINDS[k][0], () => set(k), DIA.includes(k) ? "dia" : ""); ks[0].setAttribute("aria-label", "DIA3 : l'accord de la gamme"); ks[12].setAttribute("aria-label", "DIA7 : l'accord de la gamme, à quatre notes"); ks[3].setAttribute("aria-label", "La note seule");
      ch = { ev, sel: ev.length > 1 ? -1 : 0, at(i) { let j = 0; ev.forEach((e, k) => { if (e.i <= i) j = k; }); pickEv(j); } };
      const aimed = () => ch.sel < 0 ? ev : [ev[ch.sel]], show = () => { chips.forEach((c, j) => { press(c, j - 1 === ch.sel); if (j) { const e = ev[j - 1], k = kind.get(e.i); c.innerHTML = `<b>${name(e.r)}</b><i>${k === undefined ? e.ns.length > 1 ? "+" + (e.ns.length - 1) : "" : k === 3 ? "" : (!DIA.includes(k) ? KINDS[k][1] : nameOf(build(e.r, k, p)).replace(/^[A-G]#?/, "")) || (V2 ? "MAJ" : "maj")}</i>`; } }); const l = new Set(aimed().map((e) => kind.get(e.i))); ks.forEach((c, k) => press(c, l.size === 1 && l.has(k))); };
      const pickEv = (j) => { ch.sel = j; show(); chips[j + 1].scrollIntoView({ block: "nearest", inline: "nearest" }); paint(); };
      const set = (k) => { if (!ar) return; aimed().forEach((e) => { kind.set(e.i, k); chosen.set(e.i, k); }); harmonize(src, n, chosen, p).forEach((s, i) => { if (!same(s, S()[i])) dev.putStep(t, i, s, true); }); show(); };
      const ends = () => { const mono = !!dev.t[t].p[P.VOICE]; A.innerHTML = ""; A.style.setProperty("--n", mono ? 3 : 2); btn(A, "Valider", () => arEnd(true), "ok"); btn(A, "Abandonner", () => arEnd(false)); if (mono) btn(A, "Mettre en poly", () => { dev.tset(t, P.VOICE, 0); ends(); }, "po"); };
      if (dev.t[t].p[P.VOICE]) say("Cette piste est en mono : une seule note de l'accord sonnera. Touche « Mettre en poly »."); ends(); show(); paint();
    });
    if (!D) g.onclick = (ev) => { if (!ch) return; const r = g.getBoundingClientRect(); ch.at(cl(Math.floor((ev.clientX - r.left) / r.width * len()), 0, len() - 1)); };
    offs.push(() => { if (ar) { keep(ar); ar = null; dev.arEnd = null; } });
    // Euclide : les potards 1 à 3 règlent alors coups, pas et rotation ; le cercle montre la répartition
    const euclid = () => run(async () => {
      const e = mem.eu, lane = D ? sc ?? dev.glane : undefined; e.n = Math.min(e.n, len()); e.h = Math.min(e.h, e.n); e.r %= e.n; if (!await dev.euOpen(lane, [e.h, e.n, e.r])) return;
    });
    // ses trois réglages prennent la place des quatre autres, tant qu'il est ouvert, d'ici ou du FM-1 (hand : alors c'est lui qui le referme)
    let open = false; const euOn = () => {
      const E = dev.eu; if (!E) { if (open) { open = false; sc = null; knobs(); plain(); paint(); } return; }
      const e = mem.eu; if (E.to) [e.h, e.n, e.r] = E.to; if (D) { sc = E.lane; pic.classList.add("aim"); [...L.children].forEach((b, l) => press(b, l === sc)); }
      if (!open) {
        open = true; area.classList.add("eut"); box.innerHTML = ""; q = []; T.innerHTML = ""; T.className = "tools eu"; T.append(el("div", "circ"));
        const row = (label, get, set, max) => { q.push(tile(box, label, get, (s, d) => { if (dev.eu?.hand) return; set(cl(Math.round(s + d * Math.max(8, max())), 0, max())); e.h = Math.min(e.h, e.n); e.r %= e.n; dev.euSet([e.h, e.n, e.r]); }, () => [get() / Math.max(1, max()), get()], true)); };
        row("COUPS", () => e.h, (v) => { e.h = v; }, () => e.n); row("SUR", () => e.n, (v) => { e.n = Math.max(1, v); }, len); row("ROTATION", () => e.r, (v) => { e.r = v; }, () => e.n - 1);
        const end = (ok) => () => run(() => dev.euClose(ok).then(euOn)), A = el("div", "ends"); if (E.hand) A.innerHTML = "<p>Relâche SEQ : gardé<br>OCT− : abandonné</p>"; else { btn(A, ib("ok", "Valider"), end(true), "ok"); btn(A, "Abandonner", end(false)); } if (!D) {                    // un synthé : le potard 4 monte ou descend les notes, dans la gamme
          const first = () => { for (let i = 0; i < len(); i++) { const s = S()[i]; if (s && s.time === 0 && s.notes.length) return s.notes; } return null; };
          q.push(tile(box, "NOTE", () => dev.eu?.sh || 0, (s, d) => dev.euPitch(Math.round(s + d * 24)), () => { const n = first(); return n ? [cl((n[0] - 24) / 84, 0, 1), name(n[0]) + (n.length > 1 ? "+" : "")] : [null]; }, true)); T.append(A); T.classList.add("ed");
        } else box.append(A);
        [...box.children].forEach((x, k) => { if (k < 3 || !D) x.dataset.k = k; });
      }
      q.forEach((f) => f()); T.firstChild.innerHTML = circle(e) + `<b>${e.h}<i>/${e.n}</i></b>`; soon();
    }; on("eu", euOn);
    offs.push(() => { if (dev.eu && !dev.eu.hand) dev.euClose(true).catch(() => {}); });
    paint = () => {
      lens.forEach(([b, n]) => press(b, n === len()));
      if (ar && ((ar.len ?? ar.n) !== len() || ar.live && ar.div !== dev.t[t].p[P.SDIV])) arEnd(true);      // la longueur a changé : on garde ce qui est écrit
      if (n0 !== len()) { n0 = len(); g.style.setProperty("--n", n0); for (let i = 0; i < n0; i++) if (!S()[i]) dev.readStep(t, i).catch(() => {}); }
      let h = ""; for (let i = 0; i < n0; i += 4) h += `<rect class="${i % 16 ? "q" : "m"}" x="${i}" y="0" width="${Math.min(4, n0 - i)}" height="100"/>`;
      if (D) for (let i = 0; i < n0; i++) { const s = S()[i], m = s && s.time !== 2 ? hits(s) : 0; for (let l = 0; l < 8; l++) if (m >> l & 1) h += `<rect class="n${sc === null || sc === l ? "" : " o"}" x="${i + .08}" y="${l * 12.5 + 1.2}" width=".84" height="10"/>`; }
      else if (ch) for (const e of ch.sel < 0 ? [] : [ch.ev[ch.sel]]) h += `<rect class="pk" x="${e.i}" y="0" width="${e.n}" height="100"/>`;
      if (!D) h += roll(S(), n0, false)[0].replaceAll("<rect", '<rect class="n"');
      if (h !== sig) { sig = h; svg.setAttribute("viewBox", `0 0 ${n0} 100`); svg.innerHTML = h; } const p = dev.head[t]; hd.hidden = p < 0; hd.style.setProperty("--h", p);
    };
    on("step", soon); on("head", soon); on("len", soon); on("changed", (e) => { if (e.detail?.x === P.SLEN) soon(); }); on("tool", busy); knobs(); plain(); paint(); euOn(); if (!dev.tooling) dev.reread().catch(() => {});
  }
  // la répartition d'Euclide, comme la calcule Skiff à l'oreille : coups pleins, silences creux, départ en haut
  function circle(e) {
    const on = (i) => { const k = ((i - e.r) % e.n + e.n) % e.n; return k * e.h % e.n < e.h; }, at = (i) => { const a = i / e.n * 2 * Math.PI - Math.PI / 2; return [50 + 41 * Math.cos(a), 50 + 41 * Math.sin(a)].map((v) => v.toFixed(1)); }, r = Math.min(6, 110 / e.n), hit = Array.from({ length: e.n }, (_, i) => i).filter(on);
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="41" class="rg"/>${hit.length > 1 ? `<polygon points="${hit.map((i) => at(i).join()).join(" ")}"/>` : ""}${Array.from({ length: e.n }, (_, i) => `<circle cx="${at(i)[0]}" cy="${at(i)[1]}" r="${r.toFixed(1)}" class="${on(i) ? "hit" : ""}"/>`).join("")}</svg>`;
  }

  // --- Auto : tous les réglages rangés par famille en haut, le dessin pas par pas dessous
  function auto() {
    const fams = el("div", "fams"), chips = el("div", "prm"), side = el("div", "tl"), box = el("div", "draw"); area.append(fams, chips, side, box); let bars = [];
    const pe = dev.pe, fam = (id) => id >= pe && id < pe + 8 ? "SON" : id >= 1 && id <= 8 ? "ENV" : id >= 9 && id <= 16 ? "LFO" : id >= 97 && id <= 100 ? "ENV 2" : id >= 121 && id <= 125 ? "INSERT" : id >= 33 && id <= 36 ? "FX" : "PISTE";
    const d = (id) => id >= pe && id < pe + 8 ? dev.edesc.get(id - pe) : dev.desc.get(id), ok = (id) => { const x = d(id); return !!x && x.max > x.min && x.label && x.label[0] !== "-"; };
    const label = (id) => id === P.SGATE ? "GATE" : d(id).label, val = (id, v) => show(d(id), v).join(" ").trim();
    // une famille à la fois : ses réglages en grand, et sur chaque onglet le nombre de courbes
    const base = [...Array.from({ length: 8 }, (_, k) => pe + k), 0, 39, P.GLIDE, P.SGATE, 1, 2, 3, 4, 9, 10, 11, 12, 33, 34, 35, 36, 122, 123, 124, 125], M = () => dev.motion[t]?.ev || [], grp = (id) => fam(id) === "ENV 2" ? "ENV" : [P.GLIDE, P.SGATE].includes(id) ? "PISTE" : fam(id);
    const used = () => [...new Set(M().map((e) => e.id))].filter(ok), more = () => used().filter((i) => !base.includes(i)), every = () => [...base.filter(ok), ...more()], FAMS = [["ON", "On"], ["SON", "Son"], ["PISTE", "Piste"], ["ENV", "Env"], ["LFO", "LFO"], ["FX", "FX"], ["INSERT", "Insert"]], mine = (g) => every().filter((i) => g === "ON" ? used().includes(i) : grp(i) === g);      // ON : tout ce qui est automatisé
    if (mem.id === null || !ok(mem.id)) mem.id = base.find(ok); if (mem.fam !== "ON" || !used().length) mem.fam = grp(mem.id);
    const list1 = (l) => l.map(label).join(", "), curves = (g) => mine(g).filter((i) => used().includes(i));
    const wipe = (ids, what) => { shut(); const l = M().filter((e) => ids.includes(e.id)); if (!l.length) return; for (const e of l) dev.motionSet(t, e.s, e.id, null); say(`${what} : ${ids.length > 1 ? "automations effacées, les potards reprennent" : "automation effacée, le potard reprend"} la main${ids.length > 1 ? "" : ` (${val(ids[0], dev.base(t, ids[0]))})`}.`); };
    // la bulle : ce que l'effacement va faire, sous la case touchée
    let pop = null; const shut = () => { pop?.remove(); pop = null; }, ask = (c, title, note, go) => { shut(); pop = el("button", "pop", `${ico("bin")}<span>${title}<small>${note}</small></span>`); const a = area.getBoundingClientRect(), r = c.getBoundingClientRect(); pop.style.left = `${cl(r.left - a.left + r.width / 2 - 110, 0, a.width - 220)}px`; pop.style.top = `${r.bottom - a.top + 5}px`; pop.onclick = go; area.append(pop); };
    // une case ou un onglet : toucher choisit, retoucher propose d'effacer, tirer vers le bas efface
    const grab = (b, { has, chosen, choose, erase, confirm }) => {
      let f = null; b.onpointerdown = (ev) => { if (f) return; b.setPointerCapture(ev.pointerId); f = { id: ev.pointerId, y: ev.clientY, x: ev.clientX, was: chosen(), d: 0, m: 0 }; choose(); };
      b.onpointermove = (ev) => { if (f?.id !== ev.pointerId) return; f.d = ev.clientY - f.y; f.m = Math.max(f.m, Math.hypot(f.d, ev.clientX - f.x)); if (!has()) return; b.style.transform = f.d > 8 ? `translateY(${Math.min(44, f.d)}px)` : ""; b.classList.toggle("del", f.d > 34); };
      b.onpointerup = b.onpointercancel = (ev) => { if (f?.id !== ev.pointerId) return; const g = f; f = null; b.style.transform = ""; b.classList.remove("del"); if (ev.type === "pointercancel" || !has()) return; if (g.d > 34) erase(); else if (g.was && g.m < 10) confirm(); };
      b.onclick = (ev) => { if (!ev.detail) chosen() && has() ? confirm() : choose(); }; return b;
    };
    const F = FAMS.map(([g, n]) => { const b = btn(fams, `<b>${n}</b><em></em>`, null), erase = () => wipe(curves(g), n); return [g, grab(b, { has: () => curves(g).length > 0, chosen: () => mem.fam === g, erase, confirm: () => ask(b, g === "ON" ? "Effacer toutes les courbes" : `Tout effacer dans ${n}`, list1(curves(g)), erase), choose: () => { const l = mine(g); if (!l.length || mem.fam === g) return; shut(); mem.fam = g; if (!l.includes(mem.id)) mem.id = curves(g)[0] ?? l[0]; paint(); } })]; });
    area.addEventListener("pointerdown", (ev) => { if (pop && !ev.target.closest(".pop")) { shut(); if (ev.target.closest(".draw")) ev.stopPropagation(); } }, true); offs.push(shut);
    const cell = (id) => {
      const b = el("button", "", `<svg preserveAspectRatio="none" aria-hidden="true"></svg><b>${label(id)}</b>`), erase = () => wipe([id], label(id)); b.dataset.id = id;
      return grab(b, { has: () => b.classList.contains("has"), chosen: () => mem.id === id, choose: () => { mem.id = id; paint(); }, erase, confirm: () => ask(b, `Effacer ${label(id)}`, `retour au potard : ${val(id, dev.base(t, id))}`, erase) });
    };
    const draw = () => {
      head.innerHTML = ""; const o = quick(btn(head, ib("power", ""), () => { const m = dev.motion[t]; dev.motionOp(t, [1, +!(m?.on)]).catch(() => {}); })); o.dataset.k = "on";
      side.innerHTML = ""; const k = quick(btn(side, "", () => { mem.kind ^= 1; say(mem.kind ? "1 pas : la valeur dure un pas, puis le potard reprend la main." : "Tenu : la valeur reste jusqu'au prochain pas dessiné."); paint(); })); k.dataset.k = "kind"; const g = quick(btn(side, ib("gum", "Gomme"), () => { mem.gum = !mem.gum; if (mem.gum) say(`Gomme : passe le doigt sur les barres de ${label(mem.id)} pour les effacer.`); paint(); })); g.dataset.k = "gum";
      sure(btn(side, ib("bin", "Effacer tout"), null), () => dev.motionClear(t).catch(() => {})).setAttribute("aria-label", "Effacer toutes les automations de la piste"); const np = Math.ceil(len() / 16); mem.pg = Math.min(mem.pg, np - 1); if (np > 1) pagesMap(np, curve);
      box.innerHTML = ""; bars = Array.from({ length: 16 }, (_, x) => { const b = el("div", "bar" + (x >> 2 & 1 ? " alt" : ""), "<output></output><i></i>"); box.append(b); return b; }); paint();
    };
    // la courbe du réglage choisi, sur tout le motif : c'est elle que montre la carte des mesures
    const curve = () => { const x = d(mem.id); return M().filter((e) => e.id === mem.id).map((e) => { const v = (e.v - x.min) / (x.max - x.min) * 92 + 8; return `<rect x="${e.s}" y="${(100 - v).toFixed(0)}" width="1" height="${v.toFixed(0)}"/>`; }).join(""); };
    let list = "", np0 = Math.ceil(len() / 16);
    paint = () => {
      if (np0 !== Math.ceil(len() / 16)) { np0 = Math.ceil(len() / 16); return draw(); }
      if (mem.fam === "ON") { const l = mine("ON"); if (!l.length) mem.fam = grp(mem.id); else if (!l.includes(mem.id)) mem.id = l[0]; }
      F.forEach(([g, b]) => { const l = mine(g), k = l.filter((i) => used().includes(i)).length; press(b, g === mem.fam); b.disabled = !l.length; b.classList.toggle("has", k > 0); b.lastChild.textContent = k || ""; });
      const l = mine(mem.fam), key = mem.fam + l.join(); if (key !== list) { list = key; chips.innerHTML = ""; chips.style.setProperty("--n", l.length > 10 ? Math.ceil(l.length / 2) : Math.max(4, l.length)); chips.append(...l.map(cell)); }
      const n = len(); for (const b of chips.children) {
        const id = +b.dataset.id, ev = M().filter((e) => e.id === id), x = d(id), h = ev.map((e) => { const v = (e.v - x.min) / (x.max - x.min) * 92 + 8; return `<rect x="${e.s}" y="${(100 - v).toFixed(0)}" width="1" height="${v.toFixed(0)}"/>`; }).join(""); press(b, id === mem.id); b.classList.toggle("has", ev.length > 0);
        if (b.h !== n + h) { b.h = n + h; b.firstChild.setAttribute("viewBox", `0 0 ${n} 100`); b.firstChild.innerHTML = h; }
      }
      const q = (k) => area.querySelector(`.tl [data-k=${k}]`) || head.querySelector(`[data-k=${k}]`), on = dev.motion[t]?.on ?? true; q("on").lastChild.textContent = on ? "Active" : "Coupée"; press(q("on"), on); if (q("kind").v !== mem.kind) { q("kind").v = mem.kind; q("kind").innerHTML = mem.kind ? ib("one", "1 pas") : ib("held", "Tenu"); q("kind").setAttribute("aria-label", mem.kind ? "Ce pas seulement" : "Tient jusqu'au suivant"); } press(q("gum"), mem.gum); box.classList.toggle("gum", mem.gum); side.lastChild.disabled = !M().length;
      const x = d(mem.id), own = dev.base(t, mem.id); bars.forEach((b, k) => { const i = mem.pg * 16 + k, e = M().find((e) => e.s === i && e.id === mem.id), v = e ? e.v : own; b.classList.toggle("on", !!e); b.classList.toggle("hold", !!e && !e.k); b.classList.toggle("no", i >= len()); b.classList.toggle("h", dev.head[t] === i); b.style.setProperty("--v", (v - x.min) / (x.max - x.min)); b.firstChild.textContent = e ? show(x, v).join("") : ""; }); sync();
    };
    let f = null; const put = (ev, a) => { const r = box.getBoundingClientRect(), x1 = xAt(box, ev), y = cl(1 - (ev.clientY - r.top) / r.height, 0, 1), x0 = a ? a[0] : x1, y0 = a ? a[1] : y, n = Math.max(1, Math.abs(x1 - x0)), q = d(mem.id);
      for (let k = 0; k <= n; k++) { const x = Math.round(x0 + (x1 - x0) * k / n), i = mem.pg * 16 + x; if (i < len()) dev.motionSet(t, i, mem.id, mem.gum ? null : Math.round(q.min + (y0 + (y - y0) * k / n) * (q.max - q.min)), mem.kind).then((rc) => { if (rc === 2) say("Mémoire d'automation pleine : elle est partagée par les six pistes."); else if (rc === 3) say(RC[3]); }, () => {}); } return [x1, y]; };
    box.onpointerdown = (ev) => { if (f) return; pause(); box.setPointerCapture(ev.pointerId); f = { id: ev.pointerId, l: put(ev) }; }; box.onpointermove = (ev) => { if (f?.id === ev.pointerId) f.l = put(ev, f.l); }; box.onpointerup = box.onpointercancel = () => { f = null; };
    on("motion", soon); on("head", soon); draw(); dev.readMotion(t).catch(() => {});
  }

  // --- SONG : six pistes, seize cases. Jouer : toucher une case la lance. Modifier : toucher la choisit
  function song() {
    foot.hidden = false; const cells = [], ent = () => dev.lists?.tr[mem.cell[0]].ent[mem.cell[1]], rc = (p) => p.then((r) => { if (r) say(r === 1 && !mem.edit ? "Case vide." : RC[r] || "Le FM-1 a refusé."); dev.readPool().then(soon, () => {}); }, () => {});
    const at = () => mem.cell, no = (n) => String(n).padStart(2, "0"); let fp = [], g0 = "";
    for (let k = 0; k < 6; k++) for (let e = 0; e < 16; e++) { const c = el("button", "sc" + (e >> 2 & 1 ? " alt" : "")); c.style.setProperty("--c", col[k]); c.onclick = () => { if (mem.edit) { mem.cell = [k, e]; paint(); } else if (dev.lists?.tr[k].ent[e].p) rc(dev.list(3, k, e)); else say("Case vide. Touche « Modifier » pour la remplir."); }; area.append(c); cells.push([c, k, e]); }
    const m = btn(head, ib("edit", "Modifier"), () => { mem.edit = !mem.edit; feet(); paint(); }), s = btn(head, "", () => rc(dev.list(6, (dev.lists.song + 1) % 3)));
    const feet = () => {
      foot.innerHTML = ""; fp = []; foot.classList.toggle("ed", !!mem.edit);
      if (!mem.edit) {
        const st = btn(foot, "Mémo", () => { mem.store = !mem.store; paint(); }); st.setAttribute("aria-label", "Mémoriser"); st.style.order = 1; fp.push(() => press(st, mem.store));
        for (let i = 0; i < 16; i++) { const b = btn(foot, String(i + 1), () => { const has = dev.scenes >> i & 1; if (mem.store) { if (has && b.dataset.q !== "1") { b.dataset.q = "1"; b.classList.add("ask"); say(`La scène ${i + 1} existe déjà. Touche encore pour la remplacer.`); setTimeout(() => { b.dataset.q = ""; b.classList.remove("ask"); }, 2500); return; } b.dataset.q = ""; b.classList.remove("ask"); mem.store = false; dev.sceneOp(1, i).then(paint, () => {}); } else if (!has) say("Scène vide. « Mémoriser » y garde les cases et les coupures du moment."); else dev.sceneOp(2, i).then((r) => { if (r) say(RC[r] || ""); dev.list().catch(() => {}); }, () => {}); }, "scene"); b.setAttribute("aria-label", `Scène ${i + 1}`); fp.push(() => { b.classList.toggle("has", !!(dev.scenes >> i & 1)); press(b, dev.scene === i); }); }
        const x = btn(foot, "Annuler", () => dev.sceneOp(4).then(() => dev.list()).catch(() => {})); x.style.order = 2; fp.push(() => { x.disabled = !(dev.staged.some(Boolean) || dev.lists?.tr.some((r) => r.next < 16)); });
      } else {
        const step = (d) => () => { const p = ent()?.p || 0, u = [...dev.pool.map((l, i) => l ? i + 1 : 0).filter(Boolean)]; if (!u.length) return say("Aucun motif gardé. Touche « Nouveau »."); const n = d > 0 ? u.find((x) => x > p) ?? u[0] : [...u].reverse().find((x) => x < p) ?? u[u.length - 1]; rc(dev.list(1, ...at(), n)); };
        const l = el("b", "what"); foot.append(l); fp.push(() => { const e = ent(); l.textContent = `T${at()[0] + 1} · ${at()[1] + 1} : ${!e?.p ? "vide" : e.p === 65 ? "silence" : "motif " + no(e.p)}`; });
        btn(foot, "◀ Motif", step(-1)); btn(foot, "Motif ▶", step(1)); btn(foot, "Nouveau", () => rc(dev.list(7, ...at())));
        const has = (b, f = (e) => e.p) => fp.push(() => { b.disabled = !(ent() && f(ent())); }), pat = (e) => e.p && e.p < 65;
        has(btn(foot, "Copie ici", () => rc(dev.list(2, ...at()))), pat); has(btn(foot, "Copie après", () => rc(dev.list(8, ...at()))), pat); btn(foot, "Silence", () => rc(dev.list(1, ...at(), 65)));
        const reps = (d) => () => { const r = ent().r, n = cl((r === 16 ? 0 : r + 1) + d, ent().p && at()[1] < 15 ? 0 : 1, 16); rc(dev.list(5, ...at(), n)); }; btn(foot, "−", reps(-1)).setAttribute("aria-label", "Moins de répétitions"); const r = el("b", "rep"); foot.append(r); btn(foot, "+", reps(1)).setAttribute("aria-label", "Plus de répétitions"); fp.push(() => { const e = ent(); r.textContent = !e ? "" : e.r === 16 ? "Lié" : "×" + (e.r + 1); });
        const sn = btn(foot, "", () => { const e = ent(), k = dev.t[at()[0]]; rc(dev.list(9, ...at(), ...(e.s0 ? [0, 0] : [k.eng + 1, k.preset]))); }); has(sn); fp.push(() => { sn.textContent = ent()?.s0 ? "Ôter le son" : "Garder le son"; });
        has(sure(btn(foot, "Vider", null), () => rc(dev.list(4, ...at()))));
      }
    };
    paint = () => {
      press(m, mem.edit); s.innerHTML = ib("loop", "Song : " + ["non", "oui", "1 fois"][dev.lists?.song || 0]); press(s, dev.lists?.song);
      for (const [c, k, e] of cells) { const r = dev.lists?.tr[k], x = r?.ent[e]; if (!x) continue; c.classList.toggle("has", !!x.p); c.classList.toggle("on", r.cur === e); c.classList.toggle("wait", r.next === e); c.classList.toggle("snd", !!x.s0); c.classList.toggle("sel", mem.edit && at()[0] === k && at()[1] === e); const h = (!x.p ? "" : x.p === 65 ? "—" : no(x.p)) + (x.p && x.r ? `<small>${x.r === 16 ? "lié" : "×" + (x.r + 1)}</small>` : ""); if (c.dataset.h !== h) c.innerHTML = c.dataset.h = h; c.setAttribute("aria-label", `Piste ${k + 1}, case ${e + 1}, ${x.p ? "motif " + x.p : "vide"}`); }
      fp.forEach((f) => f());
    };
    feet(); paint(); on("lists", soon); let live = true; offs.push(() => { live = false; });
    (async () => { await dev.readPool().catch(() => {}); while (live && !dev.gone) { await dev.list().catch(() => {}); await dev.readPerform().catch(() => {}); await new Promise((r) => setTimeout(r, 600)); } })();
  }
}
