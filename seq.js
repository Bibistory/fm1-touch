// SPDX-License-Identifier: GPL-3.0-only
// L'écran Séq : les cinq pages du bouton SEQ, dans l'ordre du FM-1. À gauche, toujours les six pistes.
// Notes : la piste choisie en grille, toutes les voies d'une batterie ou les notes d'un synthé, sous ses quatre réglages.
// Un tap pose ou retire, un glissé déplace une note ; « 6 pistes » montre les pas de tout le monde.
// Un motif long se lit par pages de 16 pas : chaque page montre ses notes, un tap y va, et « Suivre » les tourne en lecture.
import { ib, ico } from "./icons.js";
import { FAM, P, SCALES, icon, LNOTE, laneOf as lane } from "./skiff.js";
import { nameOf } from "./deck.js";
import { roll as mini } from "./home.js";
import { buildPat, mem, moveNotes, notesOf } from "./pat.js";
const LANES = ["KICK", "SNARE", "CLAP", "CL HAT", "OP HAT", "TOM", "RIM", "BELL"];
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const hits = (s) => s.time ? 0 : s.notes.reduce((m, n) => m | 1 << lane(n), s.hit), name = (n) => NAMES[n % 12] + (Math.floor(n / 12) - 1);
const REST = { notes: [], time: 2, flags: 0, vel: 100, hit: 0, acc: 0, more: [100, 1, 0, 0, 32, 0] };
const TABS = FAM.SEQ.pages.map((q) => q.t);
let wipe = false, tab = 0, six = false, zoom = null, top = null, topT = -1, follow = true; const gone = new Map(), lastLane = {};

// i : la page de SEQ sur le FM-1
export const setTab = (i) => { tab = Math.max(0, i); };

export function buildSeq(dev, { spk, col, el, say, launch, drag, fader, pick, times, level, up, mark }) {
  const V2 = !!globalThis.FM1_FACE, root = document.getElementById("seq"), drum = (t) => dev.t[t].eng === 10 || dev.t[t].eng === 14, len = (t) => dev.t[t].p[P.SLEN];
  const on = (s) => !!s && s.time !== 2 && (s.time === 1 || s.notes.length > 0 || s.hit > 0);
  root.innerHTML = ""; const bar = el("div", "bar2"), tb = el("div", "tabs"), head = el("div"), body = el("div", "body"), foot = el("div", "foot"); let grid = el("div", "grid"), pat = null; head.id = "sq"; bar.append(tb, head);
  root.append(bar, body, foot); foot.hidden = true;
  TABS.forEach((n, i) => { const b = el("button", "", n); b.onclick = () => { if (i < 2 && tab < 2 && !six) return front(i); if (i < 2) six = false; tab = i; draw(); }; tb.append(b); });
  let cells = [], rows = [], geo = "", big = false, late = true, born = 0, map = null; six = false; if (dev.cur < len(dev.sel)) { mem.sel = [dev.cur, dev.cur]; mem.pg = dev.cur >> 4; topT = dev.sel; top = null; big = false; born = performance.now(); }        // big : douze lignes hautes, pour le doigt
  // au contact du doigt, sans attendre qu'il se lève ; le clic ne sert qu'au clavier
  const press = (b, f) => { b.onpointerdown = f; b.onclick = (ev) => { if (!ev.detail) f(); }; };
  // les lignes d'un synthé : tous les demi-tons, comme sur le FM-1. La vue s'ouvre pour contenir toutes les notes du motif,
  // et reste où le doigt l'a mise (top : la note du haut ; null : elle suit les notes). « Effacer » ne liste que les notes posées
  const KEYS = Array.from({ length: 116 }, (_, i) => i + 12), BLACK = [1, 3, 6, 8, 10], MAX = 36;
  const usedOf = (t, a = 0, b = len(t)) => [...new Set(notesOf(Array.from({ length: len(t) }, (_, i) => dev.steps[t][i] || REST), len(t)).slice(a, b).flatMap((w) => [...w.ns.keys()]))].sort((x, y) => x - y);
  function noteRows(t) {
    late = false; for (let i = 0; i < len(t); i++) if (!dev.steps[t][i]) late = true;
    const u = usedOf(t), fit = (l) => l.at(-1) - l[0] + 3 <= MAX; let all = KEYS, n, mid;
    if (wipe && u.length) { all = u; n = Math.min(14, u.length); mid = u.length - 1; }
    else {
      const p = usedOf(t, mem.pg * 16, mem.pg * 16 + 16), a = Math.min(...mem.sel), c = usedOf(t, a, a + 1), v = big ? (c.length ? c : p.length ? p : u) : !u.length || fit(u) || !p.length ? u : p, root = 60 + dev.t[t].p[P.ROOT];
      n = big ? V2 ? 7 : 12 : !u.length ? 14 : fit(u) ? Math.max(14, u.at(-1) - u[0] + 3) : MAX; mid = Math.ceil((v.length ? v[0] + v.at(-1) : 2 * root + 11) / 2 + (n - 1) / 2) - 12;
      // trop étalé pour tenir : la fenêtre qui montre le plus de notes, les flèches vont chercher les autres
      if (v.length && v.at(-1) - v[0] >= n) { const cnt = new Map(); (W || []).slice(v === u ? 0 : mem.pg * 16, v === u ? undefined : mem.pg * 16 + 16).forEach((w) => w.ns.forEach((_, k) => cnt.set(k, (cnt.get(k) || 0) + 1))); let best = -1; for (const lo of v) { const q = v.filter((k) => k >= lo && k < lo + n - 1).reduce((m, k) => m + (cnt.get(k) || 1), 0); if (q > best) { best = q; mid = lo + n - 2 - 12; } } }
    }
    const k = top === null ? mid : all.findIndex((x) => x >= top), i = Math.max(n - 1, Math.min(all.length - 1, k < 0 ? all.length - 1 : k)); return { all, i, n, rows: all.slice(i - n + 1, i + 1).reverse() };
  }
  const inKey = (t, n) => { const p = dev.t[t].p, sc = SCALES[p[P.SCALE]] || SCALES[0]; return sc.length > 11 ? !BLACK.includes(n % 12) : sc.includes((n - p[P.ROOT] + 144) % 12); };
  // une note posée hors de vue : la vue s'ouvre, sauf si le doigt l'a placée
  // pendant une prise, elle s'ouvre toujours : ce qu'on joue doit se voir
  let held4 = -1e5; const seek = () => performance.now() - held4 < 6000;      // la vue vient de suivre une note jouée : la laisser là un moment
  const lost = () => {
    if (!rows.length || seek() || top !== null && !dev.armed) return false; const was = top; top = null; const q = noteRows(zoom), v = usedOf(zoom), hid = (a, b) => v.filter((k) => k > a || k < b).length;
    const l = !(q.n === rows.length && q.rows[0] === rows[0].note) && (hid(rows[0].note, rows.at(-1).note) > hid(q.rows[0], q.rows.at(-1)) || was === null && (big || late)); if (!l) top = was; return l;
  };
  // fait glisser la vue de k lignes sans rien reconstruire
  function slide(i) { const { all: l, n } = noteRows(zoom); i = Math.max(n - 1, Math.min(l.length - 1, i)); top = l[i]; if (n !== rows.length) return lay(); rows.forEach((q, y) => { q.note = l[i - y]; keyOf(y); }); all(); marks(); }
  // la touche de gauche : son do, sa couleur, sa ligne dans la gamme
  function keyOf(y) {
    const q = rows[y], e = names[y], n = q.note, c = n % 12 === 0; e.className = "nm key" + (BLACK.includes(n % 12) ? " bk" : "") + (c ? " do" : ""); e.dataset.n = name(n); e.innerHTML = `<i>${c ? name(n) : ""}</i><b></b>`;
    cells[y].forEach((b) => { b.classList.toggle("nk0", !inKey(q.t, n)); b.classList.toggle("do", c); });
  }
  // effacer : une voix (r), une piste ou toutes. Un seul geste dans l'historique, la flèche annuler ramène tout
  async function erase(ts, r) {
    try { for (const t of ts) for (let i = 0; i < len(t); i++) if (!dev.steps[t][i]) await dev.readStep(t, i); } catch { return say("Lecture des pas interrompue : rien n'a été effacé."); }
    let n = 0; for (const t of ts) for (let i = 0; i < len(t); i++) {
      const s = dev.steps[t][i]; if (!on(s)) continue; if (!r) { n++; dev.putStep(t, i, REST); continue; }
      if (s.time || !(r.l !== undefined ? hits(s) >> r.l & 1 : s.notes.includes(r.note))) continue; const b = { ...s, notes: s.notes.filter((k) => r.l !== undefined ? lane(k) !== r.l : k !== r.note), more: [...s.more] };
      if (r.l !== undefined) { b.hit &= ~(1 << r.l); b.acc &= b.hit; } else if (b.more.length > 5) b.more[5] = 0; n++; dev.putStep(t, i, b.notes.length || b.hit ? b : REST);
    }
    const w = r ? `${r.l !== undefined ? LANES[r.l] : name(r.note)}, piste ${r.t + 1}` : ts.length > 1 ? "Toutes les pistes" : `Piste ${ts[0] + 1}`; say(n ? `${w} : effacé. La flèche annuler le ramène.` : `${w} : déjà vide.`);
  }
  function draw() {
    pat?.off(); pat = null; [...tb.children].forEach((b, i) => b.setAttribute("aria-pressed", i === tab)); foot.hidden = true; body.innerHTML = ""; body.className = "body"; root.classList.toggle("song", tab === 4);
    const q = FAM.SEQ.pages[tab]; if ((dev.loc?.page !== q || dev.nav) && !dev.eu?.hand) dev.go("SEQ", q); if (topT !== dev.sel) { topT = dev.sel; top = null; big = false; born = performance.now(); mem.pg = 0; mem.sel = [0, 0]; } map = null;
    const o = { foot, head, el, say, drag, fader, pick, times, level, up, col, scales: SCALES, lanes: LANES, name, hits, drum, pause, pagesMap, sync }; zoom = six ? null : dev.sel;
    if (tab > 1) { dev.stepsOn = null; cells = []; rows = []; zoom = dev.sel; const area = el("div"); body.append(area); pat = buildPat(dev, tab, { area, ...o }); geo = key(); sync(); return mix(); }
    const n = Math.max(1, Math.ceil(Math.max(...(zoom === null ? dev.t.map((_, i) => len(i)) : [len(zoom)])) / 16)); mem.pg = Math.min(mem.pg, n - 1);
    body.className = "body" + (zoom === null ? "" : " roll"); const area = el("div"), nums = el("div", "nums"); if (zoom !== null) body.append(area, nums); body.append(grid);
    dev.watchSteps(zoom === null ? [mem.pg * 16, mem.pg * 16 + 16] : [0, len(zoom)], zoom ?? 0);
    if (zoom !== null) { if (mem.sel.some((i) => i >= len(zoom))) mem.sel = [0, 0]; pat = buildPat(dev, tab, { area, ...o, foot: el("div"), head: el("div"), grid: { page: () => { if (performance.now() - born > 1500) pause(); draw(); }, marks, front, lane: laneTo } }); strip(nums); }
    head.innerHTML = ""; const btn = (h, f, a) => { const b = el("button", "", h); b.onclick = f; if (a !== undefined) b.setAttribute("aria-pressed", a); head.append(b); return b; };
    let hp = null; if (zoom !== null) { const b = btn(ib(dev.hop ? "hop" : "steps", dev.hop ? "Notes" : "Pas"), () => { dev.hop = !dev.hop; say(dev.hop ? "Potard PRESETS : de note en note." : "Potard PRESETS : pas à pas."); draw(); }, dev.hop); b.setAttribute("aria-label", "Potard PRESETS : de note en note"); b.classList.add("hp"); hp = b; }
    if (zoom === null || n < 2) btn(ib("six", "6 pistes"), () => { six = !six; draw(); }, six);
    if (zoom !== null && n > 1) pagesMap(n);
    else if (n > 1) for (let i = 0; i < n; i++) btn(`${i * 16 + 1}`, () => { mem.pg = i; if (zoom !== null) aim(i * 16); draw(); }, i === mem.pg).setAttribute("aria-label", `Pas ${i * 16 + 1} à ${i * 16 + 16}`);
    // Zoom et Effacer agissent sur le clavier : à côté de lui. Sans clavier (6 pistes), Effacer reste en haut
    const T = zoom === null ? head : el("div", "tl"), act = (h, f, a) => { const b = btn(h, f, a); T.append(b); return b; }; if (T !== head) { T.append(hp); body.append(T); }
    if (zoom !== null && !drum(zoom) && !wipe) act(ib("zoom", "Zoom"), () => { big = !big; top = null; draw(); }, big).setAttribute("aria-label", "Grandes lignes, pour toucher les notes");
    if (wipe) { act(`${ico("bin")}<span>Piste ${dev.sel + 1}</span>`, () => erase([dev.sel])).className = "er"; if (zoom === null) act(ib("bin", "Tout"), () => erase([0, 1, 2, 3, 4, 5])).className = "er"; } act(wipe ? ib("ok", "Fini") : ib("gum", "Effacer"), () => { wipe = !wipe; if (wipe && V2 && zoom !== null) say("Passe le doigt sur les notes à effacer."); draw(); }, wipe);
    lay(); geo = key(); mix(); sync();
  }
  // la carte des mesures : le motif entier (ou la courbe d'automation), la page en cours, et « Suivre ». src : le dessin
  function pagesMap(n, src) {
    map = el("div", "map"); map.src = src; map.style.setProperty("--n", n); map.style.setProperty("--c", col[zoom]); map.innerHTML = '<svg preserveAspectRatio="none" aria-hidden="true"></svg><u></u>' + Array.from({ length: n }, (_, i) => `<button aria-label="Pas ${i * 16 + 1} à ${i * 16 + 16}">${i * 16 + 1}</button>`).join(""); head.append(map);
    [...map.querySelectorAll("button")].forEach((b, i) => press(b, () => { pause(); if (tab < 2) aim(i * 16); turn(i); }));
    const f = el("button", "fol", ib("follow", "Suivre")); f.setAttribute("aria-pressed", follow); f.onclick = () => { follow = !follow; heads(); sync(); }; head.append(f); map.sig = "";
  }
  let names = [], bandE = null, ls = 0;      // bandE : le cadre de la voie choisie
  function lay() {
    rows = zoom === null ? dev.t.map((_, t) => ({ t })) : drum(zoom) ? LANES.map((_, l) => ({ t: zoom, l })) : noteRows(zoom).rows.map((note) => ({ t: zoom, note }));
    grid.className = "grid" + (zoom === null ? "" : " zoom"); grid.style.gridTemplateRows = `repeat(${rows.length},minmax(0,1fr))`; grid.innerHTML = ""; cells = []; names = []; tags = "";
    rows.forEach((r, y) => {
      if (zoom !== null) { const e = el("div", "nm", r.l !== undefined ? LANES[r.l] : name(r.note)); e.style.setProperty("--c", col[r.t]); if (wipe) { e.classList.add("er"); e.setAttribute("role", "button"); e.setAttribute("aria-label", `Effacer ${e.textContent}`); e.textContent = "✕ " + e.textContent; e.onpointerdown = (ev) => { ev.stopPropagation(); erase([r.t], r); }; } else if (r.l !== undefined) { e.dataset.l = r.l; e.setAttribute("role", "button"); e.onpointerdown = (ev) => { ev.stopPropagation(); laneTo(r.l); }; } names.push(e); grid.append(e); }
      cells.push(Array.from({ length: 16 }, (_, x) => { const e = el("button", "c" + (x >> 2 & 1 ? " alt" : "")); e.dataset.x = x; e.dataset.y = y; e.style.setProperty("--c", col[r.t]); e.onclick = (ev) => { if (!ev.detail) put(y, x, !lit(y, x)); }; grid.append(e); return e; }));
    });
    const syn = zoom !== null && !drum(zoom), keys = syn && !(wipe && usedOf(zoom).length); grid.classList.toggle("many", syn); grid.classList.toggle("keys", keys); if (keys) rows.forEach((_, y) => keyOf(y)); all(); heads(); marks(); latch();
  }
  // --- les pages : la carte du motif, la page en cours, et la lecture qui les tourne
  const pause = () => { if (dev.playing) { follow = false; sync(); } };
  function sync() {
    if (!map) return; const t = zoom, L = len(t), n = Math.ceil(L / 16), svg = map.src ? map.src() : mini(dev.steps[t], L, drum(t))[0], h = dev.head[t], u = map.children[1]; if (svg !== map.sig) { map.sig = svg; const g = map.firstChild; g.setAttribute("viewBox", `0 0 ${n * 16} 100`); g.innerHTML = svg; }
    u.hidden = h < 0; u.style.left = `${(h + .5) / n / 16 * 100}%`; [...map.querySelectorAll("button")].forEach((b, i) => b.setAttribute("aria-pressed", i === mem.pg)); head.querySelector(".fol")?.setAttribute("aria-pressed", follow);
  }
  function turn(i) { mem.pg = i; if (tab === 3) { pat.mix(); return sync(); } if (roll() && top !== null && !seek() && usedOf(zoom, i * 16, i * 16 + 16).some((n) => n > rows[0].note || n < rows.at(-1).note)) { top = null; lay(); } else if (roll() && lost()) lay(); else all(); tags = ""; latch(); heads(); pat?.mix(); sync(); }
  const started = () => { if (dev.playing) { follow = true; sync(); } };
  // les notes d'un synthé, liaisons dépliées : une note longue se voit sur tous ses pas
  let W = null, rf = 0; const roll = () => zoom !== null && tab < 2 && !drum(zoom), all = () => { W = roll() ? notesOf(Array.from({ length: len(zoom) }, (_, i) => dev.steps[zoom][i] || REST), len(zoom)) : null; rows.forEach((_, y) => { for (let x = 0; x < 16; x++) paint(y, x); }); more(); };
  // ▲ ou ▼ allumé : des notes de cette page sont hors de vue
  // des notes de cette page sont plus haut ou plus bas que la vue : une flèche au bord du clavier, qui ne se touche pas
  function more() { const v = rows.map((q) => q.note), ns = W ? W.slice(mem.pg * 16, mem.pg * 16 + 16).flatMap((w) => [...w.ns.keys()]) : []; grid.classList.toggle("up", ns.some((n) => n > v[0])); grid.classList.toggle("dn", ns.some((n) => n < v.at(-1))); }
  // NOTES ou FEEL : même écran, seul le cadre change de ligne
  function front(i, seen) { tab = i; [...tb.children].forEach((b, k) => b.setAttribute("aria-pressed", k === i)); pat?.front(i); return seen || dev.loc?.page === FAM.SEQ.pages[i] && !dev.nav ? Promise.resolve() : Promise.resolve(dev.go("SEQ", FAM.SEQ.pages[i])).catch(() => {}); }
  // LANE est sur la page NOTES : l'y remettre avant de choisir
  const laneTo = (l) => tab ? front(0).then(() => dev.pickTo("glane", l)) : dev.pickTo("glane", l);
  // les numéros de pas : toucher choisit le pas que règlent les potards, glisser en choisit plusieurs
  let numb = []; function strip(N) {
    numb = Array.from({ length: 16 }, (_, x) => { const e = el("span", "", String(mem.pg * 16 + x + 1)); N.append(e); return e; }); let id = null;
    const at = (ev) => { const b = numb[0].getBoundingClientRect(), e = numb[15].getBoundingClientRect(); return Math.min(len(zoom) - 1, mem.pg * 16 + Math.max(0, Math.min(15, Math.floor((ev.clientX - b.left) / (e.right - b.left) * 16)))); };
    N.onpointerdown = (ev) => { if (id !== null) return; id = ev.pointerId; N.setPointerCapture(id); mem.sel = [at(ev), at(ev)]; pat?.mix(); marks(); }; N.onpointermove = (ev) => { if (ev.pointerId === id) { mem.sel[1] = at(ev); pat?.mix(); marks(); } }; N.onpointerup = N.onpointercancel = (ev) => { if (ev.pointerId === id) { id = null; if (mem.sel[0] === mem.sel[1]) { aim(mem.sel[0]); pat?.mix(); marks(); } else dev.cursorTo(mem.sel[1]); } };
  }
  // un accord posé sur ce pas : son nom prend la place du numéro
  const ch = (i) => { const w = W[i]; return w && [...w.ns.values()].some((k) => !k) ? nameOf(w.ns.keys()) : ""; };
  function marks() {
    if (tab > 1 || zoom === null) return; const a = Math.min(...mem.sel), b = Math.max(...mem.sel), s = (x) => { const i = mem.pg * 16 + x; return i >= a && i <= b; }; numb.forEach((e, x) => { const v = pat?.tag(mem.pg * 16 + x) ?? null; const c = v === null && W && ch(mem.pg * 16 + x) || ""; e.textContent = v ?? (c || mem.pg * 16 + x + 1); e.classList.toggle("ch", !!c); e.classList.toggle("v", v !== null); e.dataset.k = mem.fk; e.classList.toggle("sel", s(x)); e.classList.toggle("h", dev.head[zoom] === mem.pg * 16 + x); }); cells.forEach((l) => l.forEach((e, x) => e.classList.toggle("sc", s(x))));
    if (grid.classList.contains("keys")) { const w = W?.[a]?.ns; rows.forEach((q, y) => { const e = names[y], v = !!w?.has(q.note); e.classList.toggle("lit", v); e.lastChild.textContent = v ? name(q.note) : ""; }); }
    if (drum(zoom)) { clearTimeout(ls); ls = setTimeout(() => dev.laneSync(), 300); if (!bandE?.isConnected) grid.append(bandE = el("div", "band")); bandE.style.setProperty("--y", dev.glane); cells.forEach((l, y) => l.forEach((e) => e.classList.toggle("ln", y === dev.glane))); }
    if (drum(zoom)) grid.querySelectorAll(".nm").forEach((e) => { e.setAttribute("aria-pressed", +e.dataset.l === dev.glane); });
  }
  const key = () => dev.t.map((t, i) => [t.eng, len(i), t.p[P.ROOT], t.p[P.SCALE]]).join();
  const at = (y, x) => dev.steps[rows[y].t][mem.pg * 16 + x];
  function lit(y, x) { const r = rows[y], s = at(y, x); if (r.l !== undefined) return !!s && !!(hits(s) >> r.l & 1); if (r.note !== undefined) return !!W?.[mem.pg * 16 + x]?.ns.has(r.note); return on(s); }
  function paint(y, x) {
    const e = cells[y]?.[x]; if (!e) return; const r = rows[y], s = at(y, x), o = lit(y, x), i = mem.pg * 16 + x; e.classList.toggle("on", o); e.classList.toggle("tie", o && (r.note !== undefined ? W[i].ns.get(r.note) === true : s.time === 1)); if (r.l !== undefined) e.classList.toggle("ac", o && !!((s.flags & 1 ? 255 : s.acc) >> r.l & 1)); e.classList.toggle("no", i >= len(r.t));
    e.textContent = zoom !== null || !o || s.time === 1 ? "" : drum(r.t) ? "•".repeat(Math.min(3, LANES.filter((_, l) => hits(s) >> l & 1).length)) : name(s.notes[0] ?? LNOTE[31 - Math.clz32(s.hit & -s.hit)]) + (s.notes.length > 1 ? "+" : "");
    // mark : de quoi dessiner ce que NOTES et FEEL font à ce coup (v2/relief.js)
    if (mark && zoom !== null) { e.classList.remove("rl"); if (o && !s.time && (r.note === undefined || !W[i].ns.get(r.note))) mark(e, s, { drum: r.l !== undefined, acc: r.l !== undefined ? (s.flags & 1 ? 255 : s.acc) >> r.l & 1 : s.flags & 1, long: r.note !== undefined && x < 15 && W[i + 1]?.ns.get(r.note) === true }); }
    e.setAttribute("aria-pressed", o); e.setAttribute("aria-label", `Piste ${r.t + 1}, ${r.l !== undefined ? LANES[r.l] + ", " : r.note !== undefined ? name(r.note) + ", " : ""}pas ${i + 1}`);
  }
  // un pas rallumé reprend ce qu'il contenait ; neuf, il prend les notes du pas joué juste avant
  function fresh(t, i) {
    const k = t * 64 + i, g = gone.get(k); if (g && g.eng === dev.t[t].eng) return g.s;
    if (drum(t)) return { ...REST, time: 0, hit: 1 << (lastLane[t] || 0) };
    for (let d = 1; d < len(t); d++) { const s = dev.steps[t][(i - d + 64 * len(t)) % len(t)]; if (s && !s.time && s.notes.length) return { ...REST, time: 0, notes: [...s.notes], vel: s.vel }; }
    return { ...REST, time: 0, notes: [48 + dev.t[t].p[P.ROOT]] };
  }
  function put(y, x, v) {
    const r = rows[y], t = r.t, i = mem.pg * 16 + x, s = at(y, x); if (i >= len(t)) return;
    if (!s) { const p0 = pg, z0 = zoom; dev.readStep(t, i).then(() => { if (pg === p0 && zoom === z0 && at(y, x)) put(y, x, v); }, () => {}); return; }      // pas encore lu : lire, puis poser
    if (lit(y, x) === v) return;
    if (r.l === undefined && r.note === undefined) { if (!v) gone.set(t * 64 + i, { eng: dev.t[t].eng, s: { ...s } }); return dev.putStep(t, i, v ? fresh(t, i) : REST); }
    if (r.note !== undefined) { const g = shot(t); if (g) note(g, i, r.note, v ? 1 : 0); return; }
    const b = s.time ? { ...REST, time: 0, vel: s.vel || 100 } : { ...s, notes: [...s.notes], more: [...s.more] };
    if (r.l !== undefined) { lastLane[t] = r.l; if (v) b.hit |= 1 << r.l; else { b.hit &= ~(1 << r.l); b.acc &= b.hit; b.notes = b.notes.filter((n) => lane(n) !== r.l); } }
    dev.putStep(t, i, b.notes.length || b.hit ? b : REST);
  }
  // un doigt = un geste : poser ou retirer, selon la première case. Dans la vue d'ensemble il reste sur sa piste
  const fing = new Map(), find = (ev, y0, near) => {
    const c = cells[y0 ?? 0]; if (!c) return null; const g = grid.getBoundingClientRect(), f = c[0].getBoundingClientRect(), x = Math.floor((ev.clientX - f.left) / (g.right - f.left) * 16), y = y0 ?? Math.floor((ev.clientY - g.top) / g.height * rows.length);
    if (x < 0 || x > 15 || y < 0 || y >= rows.length) return null;
    // lignes fines : le doigt prend la note la plus proche
    const h = g.height / rows.length; if (near && W && h < 11 && !lit(y, x)) for (let k = 1; k * h < 12; k++) { const o = (ev.clientY - g.top) / h - y < .5 ? [-k, k] : [k, -k]; for (const d of o) if (cells[y + d] && lit(y + d, x)) return [y + d, x]; }
    return [y, x];
  };
  const left = () => cells[0][0].getBoundingClientRect().left, pull = (ev) => ({ sc: noteRows(zoom).i, t: zoom, y0: ev.clientY, x: ev.clientX, h: grid.getBoundingClientRect().height / rows.length });
  // --- la grille d'une piste : tout se calcule depuis l'état d'avant le geste
  const shot = (t) => { const l = dev.steps[t].slice(0, len(t)); for (let i = 0; i < len(t); i++) if (!l[i]) { say("Lecture du motif en cours…"); return null; } return l; };
  const write = (t, l) => l.forEach((s, i) => { if (s !== dev.steps[t][i] && JSON.stringify([s.notes, s.time, s.flags, s.vel, s.hit, s.acc, s.more]) !== JSON.stringify([dev.steps[t][i].notes, dev.steps[t][i].time, dev.steps[t][i].flags, dev.steps[t][i].vel, dev.steps[t][i].hit, dev.steps[t][i].acc, dev.steps[t][i].more])) dev.putStep(t, i, s); });
  const begin = (W, i, n) => { while (i > 0 && W[i].ns.get(n) === true) i--; return i; }, stay = (i, n, l) => [i, n, l];
  // pose une note de m pas, ou l'ôte (m = 0). Une piste mono n'en garde qu'une par pas
  function note(g, i, n, m) {
    const t = zoom, w = notesOf(g, g.length), mono = !!dev.t[t].p[P.VOICE]; let l;
    if (!m) { const i0 = begin(w, i, n); l = moveNotes(g, g.length, [i0], (a, k, d) => k === n ? null : stay(a, k, d)); }
    else {
      if (mono) { for (let k = 1; k < m; k++) if (i + k >= g.length || [...w[i + k].ns.values()].some((x) => !x)) { m = k; break; } const from = [...new Set([...w[i].ns.keys()].map((k) => begin(w, i, k)))]; g = moveNotes(g, g.length, from, (a, k, d) => a === i ? null : [a, k, Math.min(d, i - a)]); }
      else if (w[i].ns.size > 3) { say("Quatre notes au plus sur un pas."); return false; }
      l = moveNotes(g, g.length, [], stay, false, [i, n, m]);
    }
    if (l) write(t, l); return !!l;
  }
  // déplace la note (ou le coup) prise au doigt. Rend le pas d'arrivée, ou -1 si la place est prise
  function shift(f, y, x) {
    const t = zoom, r = rows[y], g = f.g, len = g.length; let j = mem.pg * 16 + x - f.off; j = Math.max(0, Math.min(len - 1, j));
    if (r.l !== undefined) {
      const a = g[f.i], b = g[j], bit = 1 << f.l, to = 1 << r.l, acc = (a.flags & 1 ? 255 : a.acc) & bit; if (j === f.i && r.l === f.l) { write(t, g); return j; } if (hits(b) & to) return -1;
      const out = g.slice(), cut = { ...a, hit: a.hit & ~bit, acc: a.acc & ~bit, notes: a.notes.filter((n) => lane(n) !== f.l), more: [...a.more] }; out[f.i] = cut.hit || cut.notes.length ? cut : REST;
      const c = j === f.i ? cut : b, base = j !== f.i && !on(b) ? { ...a, notes: [], hit: 0, acc: 0, more: [...a.more] } : { ...c, notes: c.time ? [] : [...c.notes], hit: c.time ? 0 : c.hit, acc: c.time ? 0 : c.acc, more: [...c.more] };
      out[j] = { ...base, time: 0, hit: base.hit | to, acc: acc ? base.acc | to : base.acc & ~to }; write(t, out); return j;
    }
    const w = f.w, alone = [...w[f.i].ns.values()].filter((k) => !k).length === 1, free = j === f.i || ![...w[j].ns.values()].some((k) => !k); if (j === f.i && r.note === f.n) { write(t, g); f.vals = false; return j; }
    if (dev.t[t].p[P.VOICE] && !free) return -1; const vals = alone && free && j !== f.i, l = moveNotes(g, len, [f.i], (a, k, d) => k === f.n ? [j, r.note, Math.min(d, len - j)] : stay(a, k, d), vals); if (!l) return -1; f.vals = vals; write(t, l); return j;
  }
  // le pas choisi, le même sur les deux écrans : toucher la suite d'une note tenue choisit son début
  const aim = (i) => { i = dev.cursorTo(i); mem.sel = [i, i]; };
  const choose = (i) => { mem.sel = [i, i]; pat?.mix(); marks(); };
  // got : la note choisie. Toucher une note la choisit ; la retoucher l'enlève. ghost : où tomberait celle qu'on pose
  let got = null, gh = null; const ghost = (f) => { gh?.classList.remove("gh"); gh = f ? cells[f.p[0]]?.[f.p[1]] : null; gh?.classList.add("gh"); };
  grid.onpointerdown = (ev) => {
    if (roll() && !fing.size && ev.clientX < left()) { grid.setPointerCapture(ev.pointerId); fing.set(ev.pointerId, pull(ev)); return; }      // le clavier de gauche : tirer fait défiler
    const p = find(ev, undefined, true); if (!p) return; grid.setPointerCapture(ev.pointerId); const [y, x] = p, r = rows[y], i = mem.pg * 16 + x; if (i >= len(r.t)) return say(`Cette piste s'arrête au pas ${len(r.t)}.`); const o = lit(y, x);
    if (zoom === null) { fing.set(ev.pointerId, { v: !o, y, l: p }); return put(y, x, !o); }
    if (fing.size) return; pause(); if (wipe && V2) { fing.set(ev.pointerId, { gum: true, t: zoom, l: p }); return put(y, x, false); } const g = shot(zoom); if (!g) return; const f = { g, t: zoom, p, x: ev.clientX, y0: ev.clientY, i, j: i, off: 0, o }; fing.set(ev.pointerId, f); if (r.l !== undefined && r.l !== dev.glane && !tab) dev.pickTo("glane", r.l);
    if (o) { f.l = r.l; f.n = r.note; if (W) { f.w = W; f.i = begin(W, i, r.note); f.off = i - f.i; } f.j = f.i; } else if (r.l !== undefined) put(y, x, true); else { f.n = r.note; f.wait = true; ghost(f); } choose(f.i);      // synthé : la note se pose quand le doigt se lève
  };
  grid.onpointermove = (ev) => {
    const f = fing.get(ev.pointerId); if (!f) return;
    if (zoom === null) { const p = find(ev, f.y); if (!p || p[1] === f.l[1]) return; const x = f.l[1], n = Math.abs(p[1] - x); for (let k = 1; k <= n; k++) put(f.y, Math.round(x + (p[1] - x) * k / n), f.v); f.l = p; return; }
    if (f.gum) { const p = find(ev); if (!p || f.t !== zoom || p[0] === f.l[0] && p[1] === f.l[1]) return; const [y, x] = f.l, n = Math.max(Math.abs(p[0] - y), Math.abs(p[1] - x)); for (let k = 1; k <= n; k++) put(Math.round(y + (p[0] - y) * k / n), Math.round(x + (p[1] - x) * k / n), false); f.l = p; return; }
    if (f.sc !== undefined) { if (f.t === zoom) { const k = f.sc + Math.round((ev.clientY - f.y0) / f.h); if (k !== f.k) { f.k = k; slide(k); } } return; }
    if (f.wait && f.t === zoom && Math.abs(ev.clientX - f.x) < cells[0][0].offsetWidth * .7) { const q = find(ev); if (q && rows[q[0]].note !== f.n) { f.n = rows[q[0]].note; f.p = [q[0], f.p[1]]; ghost(f); } return; }      // pas encore posée : elle suit le doigt en hauteur
    if (f.t !== zoom || f.bad || !f.mv && Math.hypot(ev.clientX - f.x, ev.clientY - f.y0) < 8) return; f.mv = true; if (f.wait) { f.wait = false; ghost(null); got = { i: f.i, n: f.n }; f.bad = !note(f.g, f.i, f.n, 1); if (f.bad) return; } const p = find(ev); if (!p || p[0] === f.p[0] && p[1] === f.p[1]) return; const [y0, x0] = f.p; f.p = p; f.far = true;
    if (f.o) { const j = shift(f, ...p); if (j >= 0) { f.j = j; choose(j); } }                              // une note allumée se déplace
    else if (rows[p[0]].l !== undefined) { const n = Math.max(Math.abs(p[1] - x0), 1); for (let k = 1; k <= n; k++) put(Math.round(y0 + (p[0] - y0) * k / n), Math.round(x0 + (p[1] - x0) * k / n), true); }     // batterie : une traînée de coups
    else note(f.g, f.i, f.n, Math.max(1, mem.pg * 16 + p[1] - f.i + 1));                                      // synthé : tirer allonge la note
  };
  grid.onpointerup = grid.onpointercancel = (ev) => {
    const f = fing.get(ev.pointerId); fing.delete(ev.pointerId); if (!f || f.gum || zoom === null || f.t !== zoom || f.sc !== undefined) return; ghost(null); if (f.wait && ev.type === "pointerup") { note(f.g, f.i, f.n, 1); got = { i: f.i, n: f.n }; }
    if (f.o && !f.far && ev.type === "pointerup") { if (f.l !== undefined) put(f.p[0], f.p[1], false); else if (got?.i === f.i && got.n === f.n) { note(f.g, f.i, f.n, 0); got = null; } else got = { i: f.i, n: f.n }; } else if (f.o && f.far) got = null;
    // seule sur son pas, la note emporte l'automation du pas
    if (f.vals && f.j !== f.i) for (const e of (dev.motion[zoom]?.ev || []).filter((e) => e.s === f.i)) { dev.motionSet(zoom, e.s, e.id, null); dev.motionSet(zoom, f.j, e.id, e.v, e.k); }
    aim(f.j); pat?.mix(); marks();
  };
  let old = [];
  const heads = () => { if (tab > 1 && !map) return; if (map) { const h = dev.head[zoom]; if (follow && dev.playing && h >= 0 && h >> 4 !== mem.pg && !fing.size) return turn(h >> 4); sync(); } if (tab > 1) return; old.forEach((e) => e.classList.remove("h")); old = []; rows.forEach((r, y) => { const x = dev.head[r.t] - mem.pg * 16; if (x >= 0 && x < 16) { cells[y][x].classList.add("h"); old.push(cells[y][x]); } }); marks(); };
  const mix = () => { if (key() !== geo) { if (tab < 2) return draw(); geo = key(); } pat?.mix(); latch(); spk(); launch(); };
  // l'arpège tenu par HOLD joue sans rien écrire dans le motif : le dire là où l'on cherche ses notes, et pouvoir l'arrêter
  const held = (t) => dev.t[t].p[P.AMODE] > 0 && dev.t[t].p[P.AHOLD] > 0; let tags = "";
  function latch() {
    if (tab > 1) return; const vis = [...new Set(rows.map((r) => r.t))].filter(held), txt = vis.map((t) => { const n = len(t); let e = true; for (let i = 0; i < n && e; i++) if (on(dev.steps[t][i])) e = false; return [t, e]; }), k = JSON.stringify([txt, zoom, mem.pg]);
    if (k === tags && (!txt.length || grid.querySelector(".arpn"))) return; tags = k; grid.querySelectorAll(".arpn").forEach((e) => e.remove()); head.querySelector(".hold")?.remove();
    txt.forEach(([t, empty]) => { if (!empty) return; const y = rows.findIndex((r) => r.t === t), e = el("div", "arpn", "Arpège en HOLD : il joue sans écrire de pas"); e.style.gridArea = zoom === null ? `${y + 1} / 1 / ${y + 2} / 17` : "1 / 2 / -1 / 18"; if (zoom !== null) { e.style.alignSelf = "center"; e.style.height = "34px"; } grid.append(e); });
    const all = dev.t.map((_, t) => t).filter(held); if (!all.length) return;
    const b = el("button", "hold", ib("off", "HOLD")); b.setAttribute("aria-label", "Couper HOLD"); b.onclick = () => { all.forEach((t) => dev.tset(t, P.AHOLD, 0)); tags = ""; latch(); }; head.append(b);
  }
  const st = ({ detail: { t, i } }) => { if (tab > 1) return; if (roll()) { if (t === zoom) rf ||= requestAnimationFrame(() => { rf = 0; if (roll()) { if (!fing.size && lost()) lay(); else all(); marks(); latch(); sync(); } }); return; } if (i >> 4 !== mem.pg) return; rows.forEach((r, y) => { if (r.t === t) paint(y, i & 15); }); latch(); };
  dev.addEventListener("step", st); dev.addEventListener("head", heads); const gl = () => { pat?.mix(); marks(); }; dev.addEventListener("glane", gl); dev.addEventListener("play", started); draw();
  // chaque note qui sonne : le nom de sa voie (ou sa touche du clavier) réagit sur place, la boucle comme les doigts. Rien sur la grille.
  // finger : une touche du FM-1 vient d'être enfoncée (elle peut s'annoncer juste après sa note) ; elle seule déplace la vue d'un synthé
  const finger = () => performance.now() - (dev.ktime || -1e4) < 250;
  function ring(t, n) {
    if (t !== zoom || tab > 1 || wipe || dev.mute[t] || !rows.length) return; const kit = drum(t), y = kit ? lane(n) : rows.findIndex((r) => r.note === n), loop = dev.playing && !finger();
    if (kit) return glow(y, t, true, loop); if (!loop) { if (!goTo(t, n)) glow(y, t, false); return; }
    glow(y, t, false, true); if (y < 0) setTimeout(() => { if (finger() && t === zoom && tab < 2 && !wipe && grid.isConnected) goTo(t, n); }, 100);
  }
  function glow(y, t, kit, loop) {
    const e = names[y]; if (!e) return; e.an?.cancel(); const o = { duration: loop ? 220 : 380, easing: "ease-out" };
    e.an = kit ? e.animate([{ color: "#fff", transform: "scale(1.18)" }, { color: "#fff", offset: .4 }, { transform: "none" }], o) : e.animate([{ background: col[t] }, { background: col[t], offset: .4 }, {}], { ...o, pseudoElement: "::before" });
  }
  // jouée hors de vue, elle vient au milieu : la vue glisse jusqu'à elle. Un arpège ou une note du motif ne la font pas bouger
  let to = null, gf = 0;
  function goTo(t, n) {
    if (fing.size || !rows.length || rows[0].note === undefined) return false; const { all: l, n: c, i: at } = noteRows(t), i0 = to ?? at, k = l.indexOf(n); if (k < 0 || k <= i0 && k > i0 - c) return to !== null;
    if (dev.t[t].p[P.AMODE] && !finger()) return false; const h = dev.head[t], L = len(t); if (dev.playing && h >= 0 && [h, (h + 1) % L, (h + L - 1) % L].some((i) => dev.steps[t][i]?.time !== 2 && dev.steps[t][i]?.notes.includes(n))) return false;
    // un accord qui tient dans la vue : son milieu
    const ns = dev.rung[t].ns, lo = Math.min(...ns), hi = Math.max(...ns), m = ns.length > 1 && hi - lo < c - 1 ? k + Math.round((lo + hi) / 2) - n : k;
    cancelAnimationFrame(gf); to = Math.max(c - 1, Math.min(l.length - 1, m + (c >> 1))); held4 = performance.now(); const t0 = performance.now(), ms = matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 240; let cur = at;
    const f = (now) => { if (zoom !== t || tab > 1 || fing.size || !grid.isConnected) { to = null; return; } const u = ms ? Math.min(1, Math.max(0, now - t0) / ms) : 1, v = Math.round(at + (to - at) * (1 - (1 - u) ** 3)); if (v !== cur) slide(cur = v); if (u < 1) gf = requestAnimationFrame(f); else { to = null; glow(rows.findIndex((r) => r.note === n), t, false); } }; gf = requestAnimationFrame(f); return true;
  }
  return { ring, off() { pat?.off(); clearTimeout(ls); dev.removeEventListener("step", st); dev.removeEventListener("head", heads); dev.removeEventListener("glane", gl); dev.removeEventListener("play", started); cancelAnimationFrame(rf); cancelAnimationFrame(gf); }, mix, track(i) { if (six && tab < 2) { six = false; if (dev.sel === i) draw(); } }, cursor: (c) => pat?.cursor(c), show(i) { const o = tab; if (o < 2 && i < 2 && i >= 0 && !six) { if (i !== o) front(i, true); return; } setTab(i); if (o !== tab) draw(); } };
}
