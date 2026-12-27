// SPDX-License-Identifier: GPL-3.0-only
// Les cinq pages de SEQ, sur la piste choisie : les quatre réglages de NOTES (la grille est dans seq.js), FEEL,
// PATTERN et les outils de SEQ tenu, AUTOMATION, SONG et les scènes de ARP tenu.
import { E, F, FAM, P, TOOLS, show } from "./skiff.js";
const COND = ["Toujours", "Fill", "Sauf fill", "1:2", "2:2", "1:3", "2:3", "3:3", "1:4", "2:4", "3:4", "4:4"], GATES = [32, 64, 95];
const cl = (v, a, b) => Math.min(b, Math.max(a, v)), RC = { 1: "Rien à faire ici.", 2: "Fait, mais sans son automation.", 3: "Arrête la lecture d'abord.", 4: "La réserve de motifs est pleine.", 5: "Le FM-1 n'a pas pu enregistrer." };
export const mem = { pg: 0, sel: [0, 0], id: null, kind: 1, gum: false, fk: 0, edit: false, cell: [0, 0], store: false, eu: { h: 4, n: 16, r: 0 } };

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
  return w.map((x, i) => {
    if (x.orphan) return x.s; const src = v.has(i) ? steps[v.get(i)] : x.s, ks = [...x.ns.keys()], b = { ...src, hit: x.s.hit, acc: x.s.acc, more: [...src.more] }; b.more[5] = 0;
    if (!ks.length) return x.s.time === 2 && !x.s.notes.length ? x.s : x.s.hit ? { ...b, notes: [], time: 0 } : { ...x.s, notes: [], time: 2, flags: 0, more: [100, 1, 0, 0, 32, 0] };
    const p = i ? [...w[i - 1].ns.keys()] : [];
    if (!x.s.hit && ks.every((k) => x.ns.get(k)) && p.length === ks.length) return { ...b, notes: [], time: 1 };
    if (!x.s.hit) b.more[5] = ks.reduce((m, k, j) => m | (x.ns.get(k) ? 1 << j : 0), 0); return { ...b, notes: ks, time: 0 };
  });
}
const same = (a, b) => a === b || (a.time === b.time && a.vel === b.vel && a.flags === b.flags && a.hit === b.hit && a.acc === b.acc && (a.time === 1 || a.notes.join() === b.notes.join()) && a.more.join() === b.more.join());

export function buildPat(dev, tab, { area, foot, head, el, say, drag, fader, pick, times, level, col, scales, lanes, name, hits, drum, grid }) {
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
  let frame = () => {}, cursor = () => {}, raf = 0; const soon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); }; offs.push(() => cancelAnimationFrame(raf));

  if (tab < 2) notes(tab === 1); else if (tab === 2) motif(); else if (tab === 3) auto(); else song();
  function off() { offs.forEach((f) => f()); }
  return { off, mix: soon, frame: () => frame(), cursor: (c) => cursor(c) };

  // --- NOTES : les quatre réglages des pas choisis. FEEL (F) : seize cases, puis ses quatre réglages
  function notes(F) {
    const D = drum(t), strip = el("div", "pick16"), box = el("section", "apg act"); if (F) { area.classList.add("arps"); area.append(strip, el("div", "khead", [1, 2, 3, 4].map((k) => `<span><i>${k}</i>Potard ${k}</span>`).join("")), box); } else { area.className = "pat nk"; area.append(box); }
    box.setAttribute("aria-label", `Page ${F ? "FEEL" : "NOTES"} du FM-1`); let cells = [], ps = [], shot = null;
    const range = () => { const r = []; for (let i = Math.min(...mem.sel); i <= Math.max(...mem.sel) && i < len(); i++) r.push(i); return r; }, lit = () => range().filter((i) => S()[i] && S()[i].time === 0 && (S()[i].notes.length || S()[i].hit)), one = () => S()[lit()[0]];
    const snap = () => { if (!all()) { shot = null; say("Lecture du motif en cours…"); return 0; } shot = { s: S().slice(0, len()), on: lit(), gate: dev.motion[t]?.ev.filter((e) => e.id === P.SGATE) || [] }; return 0; };
    const write = (n) => n.forEach((s, i) => { if (!same(s, S()[i])) dev.putStep(t, i, s); });
    const each = (f) => { if (shot) write(shot.s.map((s, i) => { if (!shot.on.includes(i)) return s; const b = { ...s, more: [...s.more] }; f(b); return b; })); };
    const lenVal = () => { const i = lit()[0]; if (i === undefined || !all()) return 0; const w = notesOf(S().slice(0, len()), len()), n = starts(w, i)[0]; if (n === undefined) return 0; const l = lenAt(w, i, n), g = dev.motion[t]?.ev.find((e) => e.s === i && e.id === P.SGATE); return l > 1 ? l : g && g.v < 127 ? g.v / 127 : dev.t[t].p[P.SGATE] < 127 ? dev.t[t].p[P.SGATE] / 127 : 1; };
    const transpose = (n, d) => { const sc = scales[dev.t[t].p[P.SCALE]] || scales[0], u = Math.sign(d); for (; d; d -= u) do n += u; while (n > 0 && n < 128 && !sc.includes((n - dev.t[t].p[P.ROOT] + 144) % 12)); return n; };
    const none = [null], v1 = (f) => () => { const s = one(); return s ? f(s) : none; };
    if (F) feel(); else if (D) {
      // LANE : la voie choisie, la même que sur le FM-1
      const L = el("div", "t ln", "<b>LANE</b><output></output>"); L.setAttribute("role", "button"); L.onclick = () => dev.pickTo("glane", (dev.glane + 1) % 8); box.append(L); ps.push(() => { L.lastChild.textContent = lanes[dev.glane]; });
      const H = [el("div", "t tg1", "<b>HIT</b>"), el("div", "t tg1", "<b>ACC</b>")], tog = (acc) => () => { const r = range(), bit = 1 << dev.glane, v = !r.every((i) => S()[i] && ((acc ? (S()[i].flags & 1 ? hits(S()[i]) : S()[i].acc) : hits(S()[i])) & bit)); if (r.some((i) => !S()[i])) return; for (const i of r) {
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
    if (!F) ps.push(tile(box, "VELOCITY", snap, (_, d) => each((s) => { s.vel = cl(Math.round((s.vel || 96) + d * 126), 1, 127); }), v1((s) => [(s.vel || 96) / 127, s.vel || 96]), true));
    // les pas choisis, dans l'ordre des potards ; une case montre la valeur du dernier potard tourné
    function feel() {
    const c0 = () => { snap(); return one()?.more[0] ?? 100; };
    const C = el("div", "chc"); box.append(C); ps.push(tile(C, "CHANCE", c0, (s, d) => { const v = cl(Math.round(s + d * 100), 1, 100); each((b) => { b.more[0] = v; b.more[3] = 0; }); }, v1((s) => [s.more[3] ? 0 : s.more[0] / 100, s.more[3] ? "–" : s.more[0], s.more[3] ? "" : "%"])));
    const Cb = btn(C, "", () => { const v = el("div", "over"), l = el("div", "t pick", "<b>Condition : quand le pas joue</b>"); v.dataset.k = 0; l.style.setProperty("--n", 4); COND.forEach((n, k) => { const b = btn(l, n, () => { snap(); each((s) => { if (k !== s.more[3]) s.more[0] = 100; s.more[3] = k; }); v.remove(); paint(); }); press(b, (one()?.more[3] || 0) === k); }); v.append(l); area.append(v); }, "cnd"); ps.push(() => { const k = one()?.more[3] || 0; Cb.textContent = COND[k] + " ▾"; press(Cb, k > 0); });
    const R = el("div", "seg t rat", "<b>RATCHET</b>"); [1, 2, 3, 4, 5].forEach((n) => { const b = btn(R, n === 5 ? "Flam" : "×" + n, () => { snap(); each((s) => { s.more[1] = n === 5 ? 1 : n; s.more[2] = +(n === 5); }); }); ps.push(() => { const s = one(); press(b, s && (s.more[2] ? 5 : s.more[1]) === n); }); }); box.append(R);
    ps.push(tile(box, "NUDGE", () => { snap(); return (one()?.more[4] ?? 32) - 32; }, (s, d) => { let v = cl(Math.round(s + d * 64), -32, 31); if (Math.abs(v) < 2) v = 0; each((b) => { b.more[4] = v + 32; }); }, v1((s) => { const v = s.more[4] - 32; return [(v + 32) / 63, v ? (v > 0 ? "+" : "") + v : "Pile", v ? "/64" : ""]; })));
    const Y = el("div", "t col2", "<b>TYPE</b>"); for (const [n, bit] of D ? [["Accent du pas", 1]] : [["Accent", 1], ["Glissé", 2]]) { const b = btn(Y, n, () => { snap(); const v = !(one()?.flags & bit); each((s) => { s.flags = v ? s.flags | bit : s.flags & ~bit; }); }); ps.push(() => press(b, one()?.flags & bit)); } box.append(Y);
    }
    [...box.children].forEach((e, k) => { e.dataset.k = k; if (!F) e.querySelector("b").insertAdjacentHTML("afterbegin", `<i>${k + 1}</i>`); else e.addEventListener("pointerdown", () => { mem.fk = k; soon(); }, true); });
    if (F) on("knob", (e) => { if (e.detail.k < 4) { mem.fk = e.detail.k; soon(); } });
    const what = (s) => { const m = s.more; return [m[3] ? COND[m[3]] : m[0] + "%", m[2] ? "Flam" : "×" + m[1], m[4] === 32 ? "0" : (m[4] > 32 ? "+" : "") + (m[4] - 32), ["–", "ACC", "SLD", "A+S"][s.flags & 3]][mem.fk]; }, plain = (s) => [s.more[0] === 100 && !s.more[3], s.more[1] === 1 && !s.more[2], s.more[4] === 32, !(s.flags & 3)][mem.fk];
    cursor = (c) => { if (fi !== null || c >= len() || !dev.onStep()) return; mem.sel = [c, c]; if (c >> 4 !== mem.pg) { mem.pg = c >> 4; if (F) draw(); else grid.page(); } else paint(); };
    const draw = () => {
      if (!F) return paint();
      head.innerHTML = ""; head.append(el("span", "hint", "Touche un pas allumé, ou glisse sur plusieurs")); pages(() => { mem.sel = [mem.pg * 16, mem.pg * 16]; draw(); });
      strip.innerHTML = ""; cells = Array.from({ length: 16 }, (_, x) => { const c = el("div", "c" + (x >> 2 & 1 ? " alt" : "")); strip.append(c); return c; }); dev.watchSteps([0, len()], t); paint();
    };
    paint = () => { cells.forEach((c, x) => { const i = mem.pg * 16 + x, s = S()[i], o = !!s && s.time !== 2 && (s.time === 1 || s.notes.length > 0 || s.hit > 0), a = Math.min(...mem.sel), b = Math.max(...mem.sel); c.classList.toggle("on", o); c.classList.toggle("tie", o && s.time === 1); c.classList.toggle("no", i >= len()); c.classList.toggle("sel", i >= a && i <= b); c.classList.toggle("h", dev.head[t] === i); c.classList.toggle("dim", o && s.time === 0 && plain(s)); c.innerHTML = !o ? i + 1 : s.time === 1 ? "" : `<small>${i + 1}</small>${what(s)}`; }); grid?.marks(); ps.forEach((f) => f()); };
    let fi = null; strip.onpointerdown = (ev) => { const i = mem.pg * 16 + xAt(strip, ev); if (i >= len()) return; fi = ev.pointerId; strip.setPointerCapture(fi); mem.sel = [i, i]; paint(); };
    strip.onpointermove = (ev) => { if (ev.pointerId !== fi) return; mem.sel[1] = Math.min(len() - 1, mem.pg * 16 + xAt(strip, ev)); paint(); }; strip.onpointerup = strip.onpointercancel = () => { if (fi !== null) dev.cursorTo(mem.sel[1]); fi = null; };
    if (mem.sel.some((i) => i >= len())) mem.sel = [0, 0]; dev.readMotion(t).catch(() => {}); on("step", (e) => { if (e.detail.t === t) soon(); }); on("motion", soon); on("head", soon); draw();
  }

  // --- PATTERN : longueur, division, swing, gate, sens ; et les outils
  function motif() {
    const D = drum(t), box = el("div", "tiles"), prev = el("div", "prev"), T = el("div", "tools"); area.append(box, prev, T); let marks = [], n0 = 0, u = null;
    fader(box, 0, P.SLEN); times(box, P.SDIV, ["4BAR", "2BAR", "1/1", "1/2", "1/4", "1/8", "8T", "1/16", "16T", "1/32"], 5); fader(box, 2, P.SSWING); fader(box, 3, P.SGATE); pick(box, P.DIR, 2);
    [...box.children].forEach((e, k) => { if (k > 3) return e.style.setProperty("--c", "var(--ink)"); e.dataset.k = k; e.querySelector("b").insertAdjacentHTML("afterbegin", `<i>${k + 1}</i>`); });
    const busy = () => { T.classList.toggle("busy", dev.tooling && !dev.eu); if (u) { const e = dev.hist.past.at(-1); u.disabled = !e?.fw || e.t !== t; } }, run = async (f) => { if (dev.tooling && !dev.eu) return; if (!dev.panel) return say("Il faut Skiff 2.7 ou plus pour les outils."); try { await f(); } catch { /* câble */ } busy(); };
    const lanesRow = () => { if (!D) return; const L = el("div", "lrow"); lanes.forEach((n, l) => { const b = btn(L, n, () => { dev.pickTo("glane", l); [...L.children].forEach((x, k) => press(x, k === l)); }); press(b, l === dev.glane); }); T.append(L); };
    const plain = () => {
      T.innerHTML = ""; T.className = "tools" + (D ? " dr" : ""); const G = el("div", "tg"); lanesRow(); T.append(G);
      for (const [n, k, w] of TOOLS) if (!w || D) btn(G, n, () => run(() => dev.tool(k, w === "lane" ? dev.glane : undefined)), w === "lane" ? "ln" : "");
      btn(G, "Euclide…", euclid); u = btn(G, "Annuler", () => run(() => dev.hist.step(-1)), "un"); busy();
    };
    const euclid = () => run(async () => {
      const e = mem.eu; e.n = Math.min(e.n, len()); e.h = Math.min(e.h, e.n); e.r %= e.n; if (!await dev.euOpen(D ? dev.glane : undefined, [e.h, e.n, e.r])) return;
      u = null; T.innerHTML = ""; T.className = "tools eu"; const q = [], row = (label, get, set, max) => { let s0; q.push(tile(T, label, () => { s0 = get(); return s0; }, (s, d) => { set(cl(Math.round(s + d * Math.max(8, max())), 0, max())); e.h = Math.min(e.h, e.n); e.r %= e.n; dev.euSet([e.h, e.n, e.r]); q.forEach((f) => f()); }, () => [get() / Math.max(1, max()), get()])); };
      row("Coups", () => e.h, (v) => { e.h = v; }, () => e.n); row("Sur", () => e.n, (v) => { e.n = Math.max(1, v); }, len); row("Rotation", () => e.r, (v) => { e.r = v; }, () => e.n - 1);
      const end = (ok) => () => run(async () => { await dev.euClose(ok); plain(); }); btn(T, "Valider", end(true), "ok"); btn(T, "Abandonner", end(false)); q.forEach((f) => f());
    });
    offs.push(() => { if (dev.eu) dev.euClose(true).catch(() => {}); });
    paint = () => { if (n0 !== len()) { n0 = len(); prev.innerHTML = ""; marks = Array.from({ length: n0 }, (_, i) => { const m = el("i", i % 16 === 0 ? "b" : ""); prev.append(m); return m; }); for (let i = 0; i < n0; i++) if (!S()[i]) dev.readStep(t, i).catch(() => {}); }
      const ns = S().slice(0, n0).flatMap((s) => s && s.time === 0 ? s.notes : []), lo = Math.min(...ns), hi = Math.max(...ns);
      marks.forEach((m, i) => { const s = S()[i], o = !!s && s.time !== 2 && (s.time === 1 || s.notes.length || s.hit); m.classList.toggle("on", !!o); m.classList.toggle("h", dev.head[t] === i); m.style.setProperty("--h", !o ? 0 : D ? lanes.filter((_, l) => hits(s) >> l & 1).length / 3 : s.time === 1 ? .15 : hi > lo ? .25 + .75 * (s.notes[0] - lo) / (hi - lo) : .6); }); };
    on("step", soon); on("head", soon); on("tool", busy); on("hist", busy); plain(); paint(); if (!dev.tooling) dev.reread().catch(() => {});
  }

  // --- Auto : dessiner la valeur d'un réglage, pas par pas
  function auto() {
    const chips = el("div", "chips"), box = el("div", "draw"); area.append(chips, box); let bars = [];
    const pe = dev.pe, pre = (id) => id >= pe && id < pe + 8 ? "" : id >= 1 && id <= 8 ? "ENV " : id >= 9 && id <= 16 ? "LFO " : id >= 97 && id <= 100 ? "ENV2 " : id >= 121 && id <= 125 ? "INS " : "";
    const d = (id) => id >= pe && id < pe + 8 ? dev.edesc.get(id - pe) : dev.desc.get(id), ok = (id) => { const x = d(id); return !!x && x.max > x.min && x.label && x.label[0] !== "-"; };
    const label = (id) => id === P.SGATE ? "Longueur" : pre(id) + d(id).label;
    const eng = Array.from({ length: 8 }, (_, k) => pe + k), base = [...eng, 0, 39, 1, 2, 3, 4, 9, 10, 11, 12, 33, 34, 35, 36, P.GLIDE, P.SGATE, 122, 123, 124, 125], M = () => dev.motion[t]?.ev || [];
    const ids = () => { const used = [...new Set(M().map((e) => e.id))]; return [...used.filter((i) => !base.includes(i)), ...base].filter((i, k, a) => ok(i) && a.indexOf(i) === k); };
    if (mem.id === null || !ok(mem.id)) mem.id = ids()[0];
    const draw = () => {
      head.innerHTML = ""; const o = btn(head, "", () => { const m = dev.motion[t]; dev.motionOp(t, [1, +!(m?.on)]).catch(() => {}); }); o.dataset.k = "on";
      const k = quick(btn(head, "", () => { mem.kind ^= 1; paint(); })); k.dataset.k = "kind"; const g = quick(btn(head, "Gomme", () => { mem.gum = !mem.gum; paint(); })); g.dataset.k = "gum";
      sure(btn(head, "Vider ce réglage", null), () => { for (const e of M().filter((e) => e.id === mem.id)) dev.motionSet(t, e.s, e.id, null); }); sure(btn(head, "Tout vider", null), () => dev.motionClear(t).catch(() => {})); pages(draw);
      box.innerHTML = ""; bars = Array.from({ length: 16 }, (_, x) => { const b = el("div", "bar" + (x >> 2 & 1 ? " alt" : ""), "<output></output><i></i>"); box.append(b); return b; }); paint();
    };
    let list = "";
    paint = () => {
      const l = ids(), used = new Set(M().map((e) => e.id)), key = l.join(); if (key !== list) { list = key; chips.innerHTML = ""; for (const id of l) { const b = btn(chips, label(id), () => { mem.id = id; paint(); }); b.dataset.id = id; } }
      for (const b of chips.children) { press(b, +b.dataset.id === mem.id); b.classList.toggle("has", used.has(+b.dataset.id)); }
      const q = (k) => head.querySelector(`[data-k=${k}]`), on = dev.motion[t]?.on ?? true; q("on").textContent = on ? "Active" : "Coupée"; press(q("on"), on); q("kind").textContent = mem.kind ? "Ce pas seulement" : "Tient jusqu'au suivant"; press(q("gum"), mem.gum);
      const x = d(mem.id), own = dev.base(t, mem.id); bars.forEach((b, k) => { const i = mem.pg * 16 + k, e = M().find((e) => e.s === i && e.id === mem.id), v = e ? e.v : own; b.classList.toggle("on", !!e); b.classList.toggle("hold", !!e && !e.k); b.classList.toggle("no", i >= len()); b.classList.toggle("h", dev.head[t] === i); b.style.setProperty("--v", (v - x.min) / (x.max - x.min)); b.firstChild.textContent = e ? show(x, v).join("") : ""; });
    };
    let f = null; const put = (ev, a) => { const r = box.getBoundingClientRect(), x1 = xAt(box, ev), y = cl(1 - (ev.clientY - r.top) / r.height, 0, 1), x0 = a ? a[0] : x1, y0 = a ? a[1] : y, n = Math.max(1, Math.abs(x1 - x0)), q = d(mem.id);
      for (let k = 0; k <= n; k++) { const x = Math.round(x0 + (x1 - x0) * k / n), i = mem.pg * 16 + x; if (i < len()) dev.motionSet(t, i, mem.id, mem.gum ? null : Math.round(q.min + (y0 + (y - y0) * k / n) * (q.max - q.min)), mem.kind).then((rc) => { if (rc === 2) say("Mémoire d'automation pleine : elle est partagée par les six pistes."); else if (rc === 3) say(RC[3]); }, () => {}); } return [x1, y]; };
    box.onpointerdown = (ev) => { if (f) return; box.setPointerCapture(ev.pointerId); f = { id: ev.pointerId, l: put(ev) }; }; box.onpointermove = (ev) => { if (f?.id === ev.pointerId) f.l = put(ev, f.l); }; box.onpointerup = box.onpointercancel = () => { f = null; };
    on("motion", soon); on("head", soon); draw(); dev.readMotion(t).catch(() => {});
  }

  // --- SONG : six pistes, seize cases. Jouer : toucher une case la lance. Modifier : toucher la choisit
  function song() {
    head.append(el("span", "hint", "Une ligne par piste : ses motifs, dans l'ordre")); foot.hidden = false; const cells = [], ent = () => dev.lists?.tr[mem.cell[0]].ent[mem.cell[1]], rc = (p) => p.then((r) => { if (r) say(r === 1 && !mem.edit ? "Case vide." : RC[r] || "Le FM-1 a refusé."); dev.readPool().then(soon, () => {}); }, () => {});
    const at = () => mem.cell, no = (n) => String(n).padStart(2, "0"); let fp = [], g0 = "";
    for (let k = 0; k < 6; k++) for (let e = 0; e < 16; e++) { const c = el("button", "sc" + (e >> 2 & 1 ? " alt" : "")); c.style.setProperty("--c", col[k]); c.onclick = () => { if (mem.edit) { mem.cell = [k, e]; paint(); } else if (dev.lists?.tr[k].ent[e].p) rc(dev.list(3, k, e)); else say("Case vide. Touche « Modifier » pour la remplir."); }; area.append(c); cells.push([c, k, e]); }
    const m = btn(head, "Modifier", () => { mem.edit = !mem.edit; feet(); paint(); }), s = btn(head, "", () => rc(dev.list(6, (dev.lists.song + 1) % 3)));
    const feet = () => {
      foot.innerHTML = ""; fp = [];
      if (!mem.edit) {
        const st = btn(foot, "Mémoriser", () => { mem.store = !mem.store; paint(); }, "wide"); fp.push(() => press(st, mem.store));
        for (let i = 0; i < 16; i++) { const b = btn(foot, String(i + 1), () => { const has = dev.scenes >> i & 1; if (mem.store) { if (has && b.dataset.q !== "1") { b.dataset.q = "1"; b.classList.add("ask"); say(`La scène ${i + 1} existe déjà. Touche encore pour la remplacer.`); setTimeout(() => { b.dataset.q = ""; b.classList.remove("ask"); }, 2500); return; } b.dataset.q = ""; b.classList.remove("ask"); mem.store = false; dev.sceneOp(1, i).then(paint, () => {}); } else if (!has) say("Scène vide. « Mémoriser » y garde les cases et les coupures du moment."); else dev.sceneOp(2, i).then((r) => { if (r) say(RC[r] || ""); dev.list().catch(() => {}); }, () => {}); }, "scene"); b.setAttribute("aria-label", `Scène ${i + 1}`); fp.push(() => { b.classList.toggle("has", !!(dev.scenes >> i & 1)); press(b, dev.scene === i); }); }
        const x = btn(foot, "Annuler", () => dev.sceneOp(4).then(() => dev.list()).catch(() => {}), "wide"); fp.push(() => { x.disabled = !(dev.staged.some(Boolean) || dev.lists?.tr.some((r) => r.next < 16)); });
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
      press(m, mem.edit); s.textContent = "Song : " + ["non", "oui", "une fois"][dev.lists?.song || 0]; press(s, dev.lists?.song);
      for (const [c, k, e] of cells) { const r = dev.lists?.tr[k], x = r?.ent[e]; if (!x) continue; c.classList.toggle("has", !!x.p); c.classList.toggle("on", r.cur === e); c.classList.toggle("wait", r.next === e); c.classList.toggle("snd", !!x.s0); c.classList.toggle("sel", mem.edit && at()[0] === k && at()[1] === e); const h = (!x.p ? "" : x.p === 65 ? "—" : no(x.p)) + (x.p && x.r ? `<small>${x.r === 16 ? "lié" : "×" + (x.r + 1)}</small>` : ""); if (c.dataset.h !== h) c.innerHTML = c.dataset.h = h; c.setAttribute("aria-label", `Piste ${k + 1}, case ${e + 1}, ${x.p ? "motif " + x.p : "vide"}`); }
      fp.forEach((f) => f());
    };
    feet(); paint(); on("lists", soon); let live = true; offs.push(() => { live = false; });
    (async () => { await dev.readPool().catch(() => {}); while (live && !dev.gone) { await dev.list().catch(() => {}); await dev.readPerform().catch(() => {}); await new Promise((r) => setTimeout(r, 600)); } })();
  }
}
