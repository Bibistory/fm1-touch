// SPDX-License-Identifier: GPL-3.0-only
// L'écran Séq. À gauche, toujours les six pistes : toucher le nom ouvre la piste, toucher « Joue » la coupe ou la relance.
// À droite : les pas de toutes les pistes, ou les notes de la piste ouverte. Le doigt pose et retire, en glissant aussi.
import { FAM, P, icon } from "./skiff.js";
import { buildPat } from "./pat.js";
const LANES = ["KICK", "SNARE", "CLAP", "CL HAT", "OP HAT", "TOM", "RIM", "BELL"], LNOTE = [36, 38, 39, 42, 46, 45, 37, 56];
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const SCALES = [[0, 2, 4, 5, 7, 9, 11], [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 9, 10], [0, 2, 4, 5, 7, 9, 10], [0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 2, 3, 5, 7, 8, 11],
  [0, 1, 3, 5, 7, 8, 10], [0, 2, 4, 6, 7, 9, 11], [0, 1, 3, 5, 6, 8, 10], [0, 2, 3, 5, 7, 9, 11], [0, 3, 5, 6, 7, 10], [0, 2, 4, 6, 8, 10], [0, 1, 3, 4, 6, 7, 9, 10], [0, 2, 3, 5, 6, 8, 9, 11]];
const lane = (n) => { const i = LNOTE.indexOf(n); return i >= 0 ? i : n === 35 ? 0 : n === 40 ? 1 : n === 44 ? 3 : [41, 43, 47, 48, 50].includes(n) ? 5 : 7; };
const hits = (s) => s.time ? 0 : s.notes.reduce((m, n) => m | 1 << lane(n), s.hit), name = (n) => NAMES[n % 12] + (Math.floor(n / 12) - 1);
const REST = { notes: [], time: 2, flags: 0, vel: 100, hit: 0, acc: 0, more: [100, 1, 0, 0, 32, 0] };
const TABS = ["Pas", "Notes", "Motif", "Auto", "Morceau"];
let wipe = false, tab = 0, pg = 0, zoom = null, top = null; const gone = new Map(), lastLane = {};

// i : la page de SEQ sur le FM-1. NOTES et FEEL sont les deux lignes de Notes
export const setTab = (i) => { tab = Math.max(1, i); };

export function buildSeq(dev, { col, el, say, launch, drag, fader, pick, times, level }) {
  const root = document.getElementById("seq"), drum = (t) => dev.t[t].eng === 10 || dev.t[t].eng === 14, len = (t) => dev.t[t].p[P.SLEN];
  const on = (s) => !!s && s.time !== 2 && (s.time === 1 || s.notes.length > 0 || s.hit > 0);
  root.innerHTML = ""; const bar = el("div", "bar2"), tb = el("div", "tabs"), head = el("div"), side = el("div", "side"), body = el("div", "body"), foot = el("div", "foot"); let grid = el("div", "grid"), pat = null; head.id = "sq"; const rc = el("div", "rc"), met = el("button", "", '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.500 3h7l4 18h-15zM6 15h12M12 15l6-10"/></svg>'), rec = el("button", "rec"); met.setAttribute("aria-label", "Métronome"); rc.append(met, rec); bar.append(tb, head, rc);
  // métronome : à chaque temps tant que ça joue. REC : la piste choisie ; à l'arrêt, le décompte de Skiff d'abord
  met.onclick = () => dev.setClick(!dev.click).catch(() => {});
  rec.onclick = () => dev.rec().then((on) => { if (on) say(dev.counting ? `Piste ${dev.sel + 1} : ${4 * dev.cin} temps de décompte, puis joue sur le FM-1.` : `La piste ${dev.sel + 1} enregistre ce que tu joues.`); }, () => {});
  let ct = 0, c0 = 0; const recs = () => {
    met.setAttribute("aria-pressed", dev.click === 2); const on = dev.armed >> dev.sel & 1; rec.setAttribute("aria-pressed", !!on); rec.setAttribute("aria-label", `Enregistrer la piste ${dev.sel + 1}`); clearInterval(ct);
    const w = () => { rec.textContent = dev.counting ? String(Math.max(1, Math.ceil(4 * dev.cin - (performance.now() - c0) * dev.g[0] / 60000))) : `● REC ${dev.sel + 1}`; }; if (dev.counting) { if (!c0) c0 = performance.now(); ct = setInterval(w, 60); } else c0 = 0; w(); };
  dev.addEventListener("rec", recs); root.append(bar, side, body, foot); foot.hidden = true;
  TABS.forEach((n, i) => { const b = el("button", "", n); b.onclick = () => { tab = i; if (i && i < 4 && zoom !== null && zoom !== dev.sel) return dev.select(zoom).catch(() => {}); draw(); }; tb.append(b); });
  let cells = [], rows = [], geo = "";
  // au contact du doigt, sans attendre qu'il se lève ; le clic ne sert qu'au clavier
  const press = (b, f) => { b.onpointerdown = f; b.onclick = (ev) => { if (!ev.detail) f(); }; };
  const labs = dev.t.map((t, i) => {
    const r = el("div", "lab"); r.style.setProperty("--c", col[i]); const b = el("button", "", `${icon(t.eng)}<b>${i + 1}</b>`), m = el("button", "mu"); b.setAttribute("aria-label", `Piste ${i + 1}, ${dev.engines[t.eng]}`);
    press(b, () => { if (tab) { if (tab < 4 && dev.sel !== i) dev.select(i).catch(() => {}); return; } zoom = zoom === i ? null : i; top = null; if (zoom !== null && dev.sel !== i) dev.select(i).catch(() => {}); draw(); });
    press(m, () => wipe && !tab ? erase([i]) : dev.toggle(i).catch(() => {})); r.append(b, m); side.append(r); return [r, b, m];
  });
  // les lignes d'une piste mélodique : sa gamme, plus les notes déjà posées hors gamme
  function noteRows(t) {
    const p = dev.t[t].p, sc = SCALES[p[P.SCALE]] || SCALES[0], used = new Set(dev.steps[t].slice(0, len(t)).flatMap((s) => s && !s.time ? s.notes : [])), all = [];
    for (let n = 12; n < 120; n++) if (used.has(n) || sc.includes((n - p[P.ROOT] + 144) % 12)) all.push(n);
    if (top === null || !all.includes(top)) { const u = [...used].sort((a, b) => a - b), mid = top ?? (u.length ? u[u.length >> 1] : 60 + p[P.ROOT]); const i = all.findIndex((n) => n >= mid); top = all[Math.max(0, Math.min(all.length - 1, i + (top === null ? 4 : 0)))]; }
    const i = Math.max(7, all.indexOf(top)); return { all, i, rows: all.slice(i - 7, i + 1).reverse() };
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
    pat?.off(); pat = null; [...tb.children].forEach((b, i) => b.setAttribute("aria-pressed", i === tab)); rc.hidden = tab > 2; foot.hidden = true; body.innerHTML = ""; root.classList.toggle("song", tab === 4);
    if (tab) {
      dev.stepsOn = null; cells = []; rows = []; if (tab < 4) zoom = dev.sel; if (tab > 1 || !dev.onStep()) dev.go("SEQ", FAM.SEQ.pages[tab > 1 ? tab : 0]); const area = el("div"); body.append(area);
      pat = buildPat(dev, tab, { area, foot, head, el, say, drag, fader, pick, times, level, col, scales: SCALES, lanes: LANES, name, hits, drum }); geo = key(); return mix();
    }
    if (dev.onStep()) dev.go(null, null);                       // Pas : le clavier du FM-1 rejoue la piste au lieu d'écrire dans le motif
    body.append(grid);
    const n = Math.max(1, Math.ceil(Math.max(...(zoom === null ? dev.t.map((_, i) => len(i)) : [len(zoom)])) / 16)); pg = Math.min(pg, n - 1); dev.watchSteps([pg * 16, pg * 16 + 16], zoom ?? 0);
    head.innerHTML = ""; const btn = (h, f, a) => { const b = el("button", "", h); b.onclick = f; if (a !== undefined) b.setAttribute("aria-pressed", a); head.append(b); return b; };
    if (zoom !== null) btn("Toutes", () => { zoom = null; draw(); });
    if (n > 1) for (let i = 0; i < n; i++) btn(`${i * 16 + 1}`, () => { pg = i; draw(); }, i === pg).setAttribute("aria-label", `Pas ${i * 16 + 1} à ${i * 16 + 16}`);
    if (zoom !== null && !drum(zoom)) for (const [h, d, a] of [["▲", 1, "Notes plus aiguës"], ["▼", -1, "Notes plus graves"]]) btn(h, () => { const { all, i } = noteRows(zoom); top = all[Math.max(7, Math.min(all.length - 1, i + d * 4))]; draw(); }).setAttribute("aria-label", a);
    if (wipe) btn("Tout effacer", () => erase([0, 1, 2, 3, 4, 5])).className = "er"; btn(wipe ? "Fini" : "Effacer", () => { wipe = !wipe; draw(); }, wipe);
    rows = zoom === null ? dev.t.map((_, t) => ({ t })) : drum(zoom) ? LANES.map((_, l) => ({ t: zoom, l })) : noteRows(zoom).rows.map((note) => ({ t: zoom, note }));
    grid.className = "grid" + (zoom === null ? "" : " zoom"); grid.style.gridTemplateRows = `repeat(${rows.length},minmax(0,1fr))`; grid.innerHTML = ""; cells = [];
    rows.forEach((r, y) => {
      if (zoom !== null) { const e = el("div", "nm", r.l !== undefined ? LANES[r.l] : name(r.note)); e.style.setProperty("--c", col[r.t]); if (wipe) { e.classList.add("er"); e.setAttribute("role", "button"); e.setAttribute("aria-label", `Effacer ${e.textContent}`); e.textContent = "✕ " + e.textContent; e.onpointerdown = (ev) => { ev.stopPropagation(); erase([r.t], r); }; } grid.append(e); }
      cells.push(Array.from({ length: 16 }, (_, x) => { const e = el("button", "c" + (x >> 2 & 1 ? " alt" : "")); e.dataset.x = x; e.dataset.y = y; e.style.setProperty("--c", col[r.t]); e.onclick = (ev) => { if (!ev.detail) put(y, x, !lit(y, x)); }; grid.append(e); return e; }));
    });
    geo = key(); rows.forEach((_, y) => { for (let x = 0; x < 16; x++) paint(y, x); }); heads(); mix();
  }
  const key = () => dev.t.map((t, i) => [t.eng, len(i), t.p[P.ROOT], t.p[P.SCALE]]).join();
  const at = (y, x) => dev.steps[rows[y].t][pg * 16 + x];
  function lit(y, x) { const r = rows[y], s = at(y, x); if (r.l !== undefined) return !!s && !!(hits(s) >> r.l & 1); if (r.note !== undefined) return !!s && !s.time && s.notes.includes(r.note); return on(s); }
  function paint(y, x) {
    const e = cells[y]?.[x]; if (!e) return; const r = rows[y], s = at(y, x), o = lit(y, x), i = pg * 16 + x; e.classList.toggle("on", o); e.classList.toggle("tie", o && s.time === 1); e.classList.toggle("no", i >= len(r.t));
    e.textContent = zoom !== null || !o || s.time === 1 ? "" : drum(r.t) ? "•".repeat(Math.min(3, LANES.filter((_, l) => hits(s) >> l & 1).length)) : name(s.notes[0] ?? LNOTE[31 - Math.clz32(s.hit & -s.hit)]) + (s.notes.length > 1 ? "+" : "");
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
    const r = rows[y], t = r.t, i = pg * 16 + x, s = at(y, x); if (i >= len(t)) return;
    if (!s) { const p0 = pg, z0 = zoom; dev.readStep(t, i).then(() => { if (pg === p0 && zoom === z0 && at(y, x)) put(y, x, v); }, () => {}); return; }      // pas encore lu : lire, puis poser
    if (lit(y, x) === v) return;
    if (r.l === undefined && r.note === undefined) { if (!v) gone.set(t * 64 + i, { eng: dev.t[t].eng, s: { ...s } }); return dev.putStep(t, i, v ? fresh(t, i) : REST); }
    const b = s.time ? { ...REST, time: 0, vel: s.vel || 100 } : { ...s, notes: [...s.notes], more: [...s.more] };
    if (r.l !== undefined) { lastLane[t] = r.l; if (v) b.hit |= 1 << r.l; else { b.hit &= ~(1 << r.l); b.acc &= b.hit; b.notes = b.notes.filter((n) => lane(n) !== r.l); } }
    else if (v) { if (dev.t[t].p[P.VOICE]) b.notes = [r.note]; else if (b.notes.length > 3) return say("Quatre notes au plus sur un pas."); else b.notes.push(r.note); if (b.more.length > 5) b.more[5] = 0; }
    else { b.notes = b.notes.filter((n) => n !== r.note); if (b.more.length > 5) b.more[5] = 0; }
    dev.putStep(t, i, b.notes.length || b.hit ? b : REST);
  }
  // un doigt = un geste : poser ou retirer, selon la première case. Dans la vue d'ensemble il reste sur sa piste
  const fing = new Map(), find = (ev, y0) => {
    const c = cells[y0 ?? 0]; if (!c) return null; const g = grid.getBoundingClientRect(), f = c[0].getBoundingClientRect(), x = Math.floor((ev.clientX - f.left) / (g.right - f.left) * 16), y = y0 ?? Math.floor((ev.clientY - g.top) / g.height * rows.length);
    return x < 0 || x > 15 || y < 0 || y >= rows.length ? null : [y, x];
  };
  grid.onpointerdown = (ev) => { const p = find(ev); if (!p) return; grid.setPointerCapture(ev.pointerId); if (pg * 16 + p[1] >= len(rows[p[0]].t)) return say(`Cette piste s'arrête au pas ${len(rows[p[0]].t)}.`); const v = !lit(...p); fing.set(ev.pointerId, { v, y: zoom === null ? p[0] : null, l: p }); put(...p, v); };
  grid.onpointermove = (ev) => { const f = fing.get(ev.pointerId); if (!f) return; const p = find(ev, f.y ?? undefined); if (!p || (p[0] === f.l[0] && p[1] === f.l[1])) return; const [y, x] = f.l, n = Math.abs(p[1] - x) || 1; for (let k = 1; k <= n; k++) put(Math.round(y + (p[0] - y) * k / n), Math.round(x + (p[1] - x) * k / n), f.v); f.l = p; };
  grid.onpointerup = grid.onpointercancel = (ev) => fing.delete(ev.pointerId);
  let old = [];
  const heads = () => { old.forEach((e) => e.classList.remove("h")); old = []; rows.forEach((r, y) => { const x = dev.head[r.t] - pg * 16; if (x >= 0 && x < 16) { cells[y][x].classList.add("h"); old.push(cells[y][x]); } }); };
  const mix = () => { if (key() !== geo) { if (!tab) return draw(); if (tab === 1 && [dev.sel].some((t) => key().split(",")[t * 4 + 1] !== geo.split(",")[t * 4 + 1])) return draw(); geo = key(); } pat?.mix(); latch(); recs(); labs.forEach(([r, b, m], i) => { b.setAttribute("aria-pressed", tab < 4 && zoom === i); r.classList.toggle("off", dev.mute[i]); r.classList.toggle("wait", !!dev.staged[i]); const er = wipe && !tab; m.classList.toggle("er", er); if (er) { m.textContent = "Effacer"; m.setAttribute("aria-label", `Effacer la piste ${i + 1}`); return; } m.textContent = dev.staged[i] ? "…" : dev.mute[i] ? "Muet" : "Joue"; m.setAttribute("aria-label", `Piste ${i + 1}, ${dev.mute[i] ? "muette" : "joue"}`); }); launch(); };
  // l'arpège tenu par HOLD joue sans rien écrire dans le motif : le dire là où l'on cherche ses notes, et pouvoir l'arrêter
  const held = (t) => dev.t[t].p[P.AMODE] > 0 && dev.t[t].p[P.AHOLD] > 0; let tags = "";
  function latch() {
    if (tab) return; const vis = [...new Set(rows.map((r) => r.t))].filter(held), txt = vis.map((t) => { const n = len(t); let e = true; for (let i = 0; i < n && e; i++) if (on(dev.steps[t][i])) e = false; return [t, e]; }), k = JSON.stringify([txt, zoom, pg]);
    if (k === tags && (!txt.length || grid.querySelector(".arpn"))) return; tags = k; grid.querySelectorAll(".arpn").forEach((e) => e.remove()); head.querySelector(".hold")?.remove();
    txt.forEach(([t, empty]) => { if (!empty) return; const y = rows.findIndex((r) => r.t === t), e = el("div", "arpn", "Arpège en HOLD : il joue sans écrire de pas"); e.style.gridArea = zoom === null ? `${y + 1} / 1 / ${y + 2} / 17` : "4 / 2 / 5 / 18"; grid.append(e); });
    const all = dev.t.map((_, t) => t).filter(held); if (!all.length) return;
    const b = el("button", "hold", "Couper HOLD"); b.onclick = () => { all.forEach((t) => dev.tset(t, P.AHOLD, 0)); tags = ""; latch(); }; head.append(b);
  }
  const st = ({ detail: { t, i } }) => { if (tab || i >> 4 !== pg) return; rows.forEach((r, y) => { if (r.t === t) paint(y, i & 15); }); latch(); };
  dev.addEventListener("step", st); dev.addEventListener("head", heads); draw();
  return { off() { pat?.off(); dev.removeEventListener("step", st); dev.removeEventListener("rec", recs); clearInterval(ct); dev.removeEventListener("head", heads); }, mix, cursor: (c) => pat?.cursor(c), show(i) { const o = tab; setTab(i); if (o === tab && tab === 1) pat?.frame(); else if (o !== tab) draw(); } };
}
