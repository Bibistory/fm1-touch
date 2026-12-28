// SPDX-License-Identifier: GPL-3.0-only
// Son > Effets et Accords, comme l'écran Arp : une ligne par page du FM-1, une colonne par potard, le cadre sur la page que
// les potards contrôlent. En haut, toutes les pages dans l'ordre de SELECT, chacune avec son interrupteur. D'après params.c, slicer.c, chord.c, duck.c.
import { E, EDEST, F, FM, G, LDEST, P, ROUTES, freeRoutes, idsOf, pageName, show } from "./skiff.js";
import { algPic, buildFm } from "./fm.js";
import { I, RATIOS } from "./fm6.js";
import { LFO_HZ_X100, TIME_MS_X10 } from "./tables.js";
const DMODE = G + 27, LANES = ["KICK", "SNARE", "CLAP", "CL HAT", "OP HAT", "TOM", "RIM", "BELL"];
const SL_PAT = [0x5555, 0xB6DB, 0x5249, 0xB777, 0x6D6D, 0x0F0F, 0x1111, 0x54A5, 0x5333, 0xA929, 0xAAFF, 0xD501, 0xAAAA, 0xAB6B, 0xBB5D, 0x7597];
// les durées utiles, dans l'ordre du potard (DTIME_ORDER, SLDIV_ORDER) ; les autres restent au potard
const DTIME = ["1/4", "1/8D", "1/8", "8T", "1/16", "16T"], SLDIV = ["1/8", "8T", "1/16", "16T", "1/32", "32T"];
const BEATS = { "1/4": 1, "1/8": .5, "1/16": .25, "1/32": .125, "8T": 1 / 3, "16T": 1 / 6, "1/2": 2, "1/1": 4, "2BAR": 8, "4BAR": 16, "1/8D": .75, "1/16D": .375, "1/4D": 1.5 };
const NOTE = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], KEYB = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
const SCALE = [0xfff, 0xab5, 0x5ad, 0x6ad, 0x6b5, 0x295, 0x4a9, 0x9ad, 0x5ab, 0xad5, 0x56b, 0xaad, 0x4e9, 0x555, 0x6db, 0xb6d];
const SHAPE = [[0, 4, 7], [0, 3, 7], [0, 4, 7, 10], [0, 4, 7, 11], [0, 3, 7, 10], [0, 5, 7], [0, 7, 12]];

// l'accord que joue la touche `key` (chord.c chord_make) : { r, iv : demi-tons au-dessus de r, m : ses sons }
export function chordOf(mode, voic, root, scale, key) {
  if (!mode) return null; let r = key, iv;
  if (mode >= 3) iv = [...SHAPE[mode - 3]];
  else {
    let m = SCALE[scale]; if (m === 0xFFF) m = SCALE[1]; const on = (n) => m >> ((n - root + 120) % 12) & 1; while (!on(r)) r--;
    const deg = [...Array(12).keys()].filter((i) => m >> i & 1), at = deg.indexOf((r - root + 120) % 12), c = deg.length;
    iv = Array.from({ length: mode === 2 ? 4 : 3 }, (_, i) => { const k = at + 2 * i; return deg[k % c] + 12 * Math.floor(k / c) - deg[at]; });
  }
  const m = iv.reduce((a, i) => a | 1 << i % 12, 0);
  if (voic === 1 && iv.length >= 3) iv[1] += 12;
  else if (voic === 2 || voic === 3) for (let j = 1; j < voic; j++) iv.push(iv.shift() + 12);
  else if (voic === 4) { if (iv.length === 4) iv.splice(2, 1); iv.unshift(-12); }
  return { r, m, iv: [...new Set(iv)].sort((a, b) => a - b) };
}
// le nom d'un accord joué : la fondamentale qui explique toutes ses notes, la basse d'abord. Rien si ce n'est pas un accord connu
export function nameOf(notes) {
  const x = explain(notes); return x ? chordName(x.r, x.m) + (x.add && (x.m & 24) ? "add9" : "") : "";
}
export function explain(notes) {
  const u = [...new Set([...notes].sort((a, b) => a - b).map((n) => n % 12))]; if (u.length < 3) return null;
  for (const add of [0, 4]) for (const r of u) { const m = u.reduce((a, n) => a | 1 << (n - r + 12) % 12, 0); if ([145, 137, 73, 273, 1169, 1161, 1097, 2193, 2185, 657, 649, 585, 161, 133, 1185, 1157, 1297, 2321].some((k) => m === (k | add))) return { r, m, add }; }
  return null;
}
export function chordName(r, m) {
  const b = (i) => m >> i & 1, mi = b(3), ma = b(4), b5 = b(6), p5 = b(7), s5 = b(8), d7 = b(9), m7 = b(10), M7 = b(11);
  return NOTE[r % 12] + (mi && !ma && b5 && !p5 ? (d7 ? "dim7" : m7 ? "m7b5" : "dim") : ma && !mi && s5 && !p5 ? (m7 ? "+7" : M7 ? "+M7" : "aug") : ma && !mi ? (m7 ? "7" : M7 ? "maj7" : d7 ? "6" : "")
    : mi ? (m7 ? "m7" : M7 ? "mM7" : d7 ? "m6" : "m") : b(5) ? (m7 ? "7sus4" : "sus4") : b(2) ? (m7 ? "7sus2" : "sus2") : "5");
}

const last = {}, dry = {};                   // ce que l'interrupteur remet, par piste
// par page : ce que coupe son interrupteur, et ce qu'il met si rien n'a encore été réglé
const SW = { Delay: [P.DLY, 64], Reverb: [P.REV, 64], Drive: [P.DIST, 64], Insert: [P.ITYPE, 9], Slicer: [P.SLCR, 1], Duck: [92, 1], Gamme: [27, 1], Accord: [81, 1], Follow: [135, 1] };
const SENDS = [P.DIST, P.CHOR, P.DLY, P.REV], cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const bars = (n, dep = 0) => `<em class="bars">${[...Array(16)].map((_, s) => `<i class="${SL_PAT[n - 1] >> s & 1 ? "on" : ""}" style="height:${SL_PAT[n - 1] >> s & 1 ? 100 : 12 + 88 * (1 - dep)}%"></i>`).join("")}</em>`;
const kbd = (n, on, ro) => `<em class="kb">${[...Array(n)].map((_, i) => `<i class="${KEYB[i % 12] ? "bk" : ""}${on(i) ? " on" : ""}${on(i) && i % 12 === ro % 12 ? " ro" : ""}"></i>`).join("")}</em>`;
const svg = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path/></svg>';

// --- le LFO comme il tourne (voice.c lfo_wave, ui_graph.c lfo_view_at) : phase en tours -> -1..1
const LW = [(p) => Math.sin(p * 2 * Math.PI), (p) => { const x = (p % 1) * 4; return x < 2 ? x - 1 : 3 - x; }, (p) => (p % 1) * 2 - 1, (p) => p % 1 < .5 ? 1 : -1, (p) => { const x = Math.sin((Math.floor(p) + 1) * 78.233) * 43758.5; return (x - Math.floor(x)) * 2 - 1; }];
const wave = (w, n, a = 40) => { let s = ""; for (let i = 0; i <= 60; i++) s += `${i ? "L" : "M"}${(i / .6).toFixed(1)} ${(50 - LW[w](Math.min(i / 60, .9999) * n) * a).toFixed(1)}`; return s; };
const WN = ["Sinus", "Triangle", "Scie", "Carré", "Hasard"], amt = {};

// rend frame(page) : déplace le cadre, ou dit non si la page n'est pas sur les deux lignes affichées
export function buildDeck(root, { dev, el, drag, keys, pad, pick, long, times, level, env, paint, norm, put, cont, dead, say, flat, pages, cur, open }) {
  const set = (x, v) => { dev.set(x, v); paint.get(x)?.(); }, tie = (x, f) => { const o = paint.get(x); paint.set(x, () => { o?.(); f(); }); f(); };
  const txt = (x) => show(dev.dsc(x), dev.val(x)).join(" ").trim(), v = (x) => dev.val(x);
  const fm6 = pages.some((q) => q.fm); let fmPic = () => {}; const D = el("div", "deck"), L = el("div", "dl"), R = el("div", "arps"); D.append(L, R); root.append(D);
  const chord = () => chordOf(v(81), v(82), v(25), v(26), 60 + v(25)), one = () => v(P.VOICE) && !v(P.AMODE);
  const notes = () => { const c = chord(); return c ? new Set((one() ? [0] : c.iv).map((i) => c.r + i - 48)) : new Set(); };
  const marks = (x, d) => SENDS.includes(x) ? [["0", 0], ["25", 32], ["50", 64], ["100", 127]] : x === P.STRUM ? [0, 20, 40, 80].map((n) => [String(n), n]) : d.split || d.fmt === F.INT ? []
    : d.fmt === F.BIPCT ? [["−50", -32], ["0", 0], ["+50", 32]] : d.fmt === F.ST16 ? [["−6", 32], ["0", 64], ["+6", 96]] : d.fmt === F.SEMI ? [["−12", -12], ["0", 0], ["+7", 7], ["+12", 12]] : d.fmt === F.SHAPE ? [["LP", 0], ["BP", 64], ["HP", 127]] : d.fmt === F.PCT ? undefined : [];
  // un dessin dans une case, refait quand un des réglages xs bouge
  const draw = (e, f, ...xs) => { const p = e.querySelector("path"); xs.forEach((x) => tie(x, () => p.setAttribute("d", f()))); };
  const under = (e, note) => { e.insertAdjacentHTML("afterbegin", svg); e.firstChild.classList.add("bg"); if (note) e.append(el("small", "all", "commun aux six pistes")); return e; };

  // LFO : à gauche, l'onde sur deux secondes (un tour s'il est plus lent) avec le point qui la parcourt à sa vraie vitesse,
  // comme sur le FM-1, et dessous ce qu'elle bouge. Sans destination, le LFO ne s'entend pas
  const scope = () => {
    const Z = el("div", "scope", `<div class="t gr">${svg}<i class="dot"></i><b></b><small></small></div><div class="dsts"></div>`), g = Z.firstChild, xs = [9, 10, 11, 12, 117, 118, 119, G, 13, 14, 15, 16]; R.prepend(Z);
    g.querySelector("svg").innerHTML = '<line x1="0" x2="100" y1="57" y2="57"/><path class="all"/><path class="run"/>'; const [A, B] = g.querySelectorAll("path"), dot = g.querySelector(".dot"); let y = () => 0, win = 2, pts = [], t0 = performance.now();
    const f = () => {
      const sy = v(117), T = sy ? BEATS[txt(117)] * 60 / v(G) : 100 / LFO_HZ_X100[v(9)], fade = v(12) ? TIME_MS_X10[v(12)] / 1e4 : 0, w = v(10), n = 300, o = win; win = Math.max(2, T); if (o !== win) t0 = performance.now();
      y = (t) => { let q = LW[w](v(118) ? t / T : v(11) / 128 + t / T); if (v(119)) q = (q + 1) / 2; if (fade && t < fade) q *= t / fade; return 57 - q * 34; };
      pts = Array.from({ length: n + 1 }, (_, i) => `${i ? "L" : "M"}${(i / n * 100).toFixed(2)} ${y(i / n * win).toFixed(1)}`); A.setAttribute("d", pts.join(""));
      const off = !LDEST.some(([, x]) => v(x)) && !freeRoutes(dev.t[dev.sel].p, 1).length; g.querySelector("b").textContent = `${WN[w]} · ${sy ? txt(117) : txt(9)}`; g.querySelector("small").textContent = off ? "relié à rien" : ""; Z.classList.toggle("dim", off); Z.dataset.ms = Math.round(T * 1000);
    };
    const run = (now) => { if (!Z.isConnected) return; const t = (now - t0) / 1000 % win; B.setAttribute("d", pts.slice(0, Math.floor(t / win * 300) + 1).join("")); dot.style.left = t / win * 100 + "%"; dot.style.top = y(t) + "%"; requestAnimationFrame(run); };
    xs.forEach((x) => tie(x, f)); requestAnimationFrame(run);
    for (const [n, x] of LDEST) {
      const d = dev.dsc(x), e = el("div", "t dst", `<b>${n}</b><output></output>`), k = dev.sel + ":" + x; Z.lastChild.append(e); e.setAttribute("role", "button"); e.setAttribute("aria-label", `LFO vers ${n}`);
      tie(x, () => { const a = v(x), z = -d.min / (d.max - d.min), p = norm(x); e.style.setProperty("--a", Math.min(p, z)); e.style.setProperty("--b", Math.max(p, z)); e.classList.toggle("on1", !!a); e.lastChild.textContent = a ? txt(x) : "OFF"; });
      drag(e, () => norm(x), (s, dx) => { const q = Math.round(d.min + cl(s + dx) * (d.max - d.min)); set(x, Math.abs(q) < 2 ? 0 : q); }, { up: (m, c) => { if (m || c) return; const o = v(x); if (o) amt[k] = o; set(x, o ? 0 : amt[k] || 32); } }); keys(e, (a, b) => set(x, v(x) + a + b));
    }
  };
  const shape = (Z, x) => { pick(Z, x, 3, WN); const e = Z.lastChild; e.classList.add("wv"); e.append(el("small", "")); e.querySelectorAll("button").forEach((b, i) => { b.setAttribute("aria-label", WN[i]); b.innerHTML = svg; b.querySelector("path").setAttribute("d", i === 4 ? "M0 60H20V20H40V80H60V35H80V65H100" : wave(i, 1)); }); tie(x, () => { e.lastChild.textContent = WN[v(x)]; }); };
  // ce que l'enveloppe bouge, écrit dans son onglet : « Volume (CUT, PITCH) », ou « Non assignée »
  const goes = (t) => { const p = dev.t[dev.sel].p, two = t === "Env 2", l = [...new Set(two ? freeRoutes(p, 9) : [...EDEST.filter(([, i]) => p[i]).map(([n]) => n), ...freeRoutes(p, 2)])]; return two ? l.join(", ") : "Volume" + (l.length ? ` (${l.join(", ")})` : ""); };
  const LS = ["OFF", "1/1", "1/2", "1/4", "1/8", "1/16"];

  // MOD : le potard 1 choisit une des onze liaisons ; les sept premières sont fixes, seul leur AMOUNT se règle
  const dst = () => dev.dsc(50).names.map((n) => /^E[1-8]$/.test(n) ? dev.dsc(E + +n[1] - 1)?.label || n : n);
  const rt = (r) => { const a = ROUTES[r], p = dev.t[dev.sel].p; return a.length > 1 ? [a[0], a[1], a[2]] : [dev.dsc(a[0]).names[p[a[0]]], dst()[p[a[0] + 1]], a[0] + 2]; };
  const pickK = (Z, k, names, cols, label) => { const e = el("div", "t pick ln8", `<b>${label}</b>`); e.style.setProperty("--n", cols); names.forEach((n, i) => { const b = el("button", "", n); b.setAttribute("aria-pressed", dev[k] === i); b.onclick = () => dev.pickTo(k, i).catch(() => {}); e.append(b); }); Z.append(e); };
  const fixed = (Z, label, val) => Z.append(el("div", "t step fix", `<b>${label}</b><small>fixe</small><div class="now"><output>${val}</output></div>`));
  const routes = () => {
    const Z = el("section", "apg more routes"); R.append(Z);
    ROUTES.forEach((_, r) => { const b = el("button", ""); b.setAttribute("aria-pressed", dev.route === r); b.onclick = () => dev.pickTo("route", r).catch(() => {}); Z.append(b); const x = rt(r)[2], f = () => { const [s, d] = rt(r), on = v(x) && s !== "OFF" && d !== "OFF"; b.innerHTML = `<b>${r + 1}</b>${s === "OFF" && d === "OFF" ? "libre" : `${s} → ${d}`}<em>${on ? txt(x) : "–"}</em>`; b.classList.toggle("dim", !on); }; for (const y of ROUTES[r].length > 1 ? [x] : [x - 2, x - 1, x]) tie(y, f); });
    const b = el("button", "bk", "◀ LFO"); b.onclick = () => open(pages[0]); Z.append(b);
  };
  const HINT = { 20: "le son de chaque voie du kit", 22: "où la boucle est découpée", 23: "le niveau de chaque sample" };

  // FM6 : une case du patch. RATIO et ALGO à flèches, les formes en boutons, le reste en niveaux
  const pics = (o) => o.querySelectorAll("button").forEach((b, i) => { b.classList.add("ap"); b.innerHTML = i ? `<span>${i}</span>${algPic(i - 1, { mini: 1 })}` : "PATCH"; });
  const FW = ["M0 85L50 15L100 85", "M0 15L100 85V15", "M0 85L100 15V85", "M0 85V15H50V85H100V15", "M0 50C18 0 32 0 50 50S82 100 100 50", "M0 60H20V20H40V80H60V35H80V65H100"];
  const fmCard = (Z, x, d) => {
    const i = x - FM; if (i < 126 && i % 21 === I.FC) return long(Z, x, 6, D, { names: RATIOS });
    if (i === I.AL) { long(Z, x, 8, D); const b = Z.lastChild.querySelectorAll("button"); b[1].remove(); return Z.lastChild.classList.add("two2"); }
    if (d.names.length) { pick(Z, x, d.names.length > 2 ? d.names.length : 2); const e = Z.lastChild; e.classList.add("fn"); if (d.names.length === 6) e.querySelectorAll("button").forEach((b, k) => { b.setAttribute("aria-label", d.names[k]); b.innerHTML = svg; b.querySelector("path").setAttribute("d", FW[k]); e.classList.add("wv"); }); return; }
    level(Z, x, d.marks);
  };
  let kit2 = false; const row = (q) => {
    const Z = el("section", "apg"), t = q.t; Z.setAttribute("aria-label", `Page ${t} du FM-1`); R.append(Z); const ids = idsOf(q, dev);
    if (q.unit) { Z.append(el("div", "t unit", `<b>${q.t}</b><p>Page ouverte sur le FM-1 : ${HINT[q.n]}. Ses valeurs se lisent sur son écran, l'app ne les reçoit pas encore.</p>`)); return Z; }
    const it = v(P.ITYPE), pads = flat(t) ? [] : t === "Mix" ? [0, 2] : t === "Delay" || t === "Reverb" ? [2] : t === "Insert" && it ? [it === 9 ? 1 : 2] : [];
    if (q.env && !flat(t)) {
      env(Z, q.ids); const e = Z.lastChild; e.append(...[0, 1, 2, 3].map((k) => { const i = el("i", "q"); i.dataset.k = k; return i; })); return Z;
    }
    for (let k = 0; k < 4; k++) {
      const x = ids[k], d = x === null ? null : dev.dsc(x), n0 = Z.children.length, kit = q.n === 19 || q.n === 21; if (kit2 && k < 2) continue;
      if (q.fm) { if (d) fmCard(Z, x, d); else Z.append(el("div", "t nil")); }
      else if (fm6 && x === E) long(Z, x, 8, D, { names: ["PATCH", ...Array.from({ length: 32 }, (_, i) => String(i + 1))], dress: pics });
      else if (kit && !k) pickK(Z, "lane", LANES, 4, "VOIE"); else if (kit && x !== null) level(Z, x, marks(x, d), ["", "LEVEL", q.n === 19 ? "TUNE" : "PAN", "DECAY"][k]);
      else if (q.n === 4 && !k) { const e = el("div", "t step", `<b>ROUTE</b><small>${dev.route + 1} / 11</small><div class="now"><output>${dev.route + 1}</output></div><button aria-label="Liaison précédente">◀</button><button aria-label="Liaison suivante">▶</button>`), [a, b] = e.querySelectorAll("button"); a.disabled = !dev.route; b.disabled = dev.route > 9; a.onclick = () => dev.pickTo("route", dev.route - 1).catch(() => {}); b.onclick = () => dev.pickTo("route", dev.route + 1).catch(() => {}); e.classList.add("two2"); Z.append(e); }
      else if (q.n === 4 && k < 3 && x === null) fixed(Z, ["", "SOURCE", "DEST"][k], rt(dev.route)[k - 1]);
      else if (q.n === 4 && k < 3) long(Z, x, k === 1 ? 4 : 6, D, { label: ["", "SOURCE", "DEST"][k], names: k === 2 ? dst() : undefined });
      else if (q.n === 4) level(Z, x, undefined, "AMOUNT");
      else if (!d || dead(x)) Z.append(t !== "Drive" && t !== "Duck" ? el("div", "t nil") : el("div", "t gr", "<b>Aperçu</b>" + svg));
      else if (pads.includes(k) && cont(x) && cont(ids[k + 1])) { pad(Z, k, x, ids[k + 1]); Z.lastChild.dataset.k = `${k} ${k + 1}`; k++; continue; }
      else if (x === 10) shape(Z, x); else if (x === 117) times(Z, x, LS, 3); else if (x === 11) level(Z, x, [["0°", 0], ["90°", 32], ["180°", 64], ["270°", 96]]);
      else if (x === G + 4) times(Z, x, DTIME, 3); else if (x === P.SLRATE) times(Z, x, SLDIV, 3);
      else if (x === P.SLPAT) long(Z, x, 4, D, { only: 1, pic: () => bars(v(x), v(P.SLDEPTH) / 127), dress: (o) => o.querySelectorAll("button").forEach((b, i) => { b.classList.add("pt"); b.innerHTML = `<span>${i + 1}</span>${bars(i + 1, 1)}`; }) });
      else if (x === 25) long(Z, x, 4, D, { names: NOTE }); else if (x === P.ITYPE) long(Z, x, 5, D);
      else if (x === 26) long(Z, x, 4, D, { pic: () => kbd(12, (i) => SCALE[v(26)] >> ((i - v(25) + 12) % 12) & 1, v(25)) });
      else if (x === 81) long(Z, x, 5, D, { tag: () => { const c = chord(); return c ? chordName(c.r, c.m) : ""; } });
      else if (x === 82) long(Z, x, 5, D, { pic: () => { const n = notes(), c = chord(), lo = n.size ? Math.floor(Math.min(...n) / 12) * 12 : 0; return kbd(Math.max(...n, 0) - lo < 24 ? 24 : 36, (i) => n.has(i + lo), c ? c.r : 0); }, tag: () => v(81) && one() ? "mono" : null });
      else if (d.fmt === F.ENUM && d.names.length > 8) long(Z, x, 5, D);
      else if (d.fmt === F.ENUM) pick(Z, x, d.names.length > 6 ? 4 : d.names.length === 4 ? 2 : d.names.length === 2 ? 1 : 3); else level(Z, x, marks(x, d));
      if (Z.children.length > n0) Z.lastChild.dataset.k = k;
    }
    const T = Z.children, re = (e, ...ys) => ys.forEach((y) => tie(y, e.own));
    if (t === "Slicer") { re(T[1], P.SLDEPTH); tie(P.SLCR, () => T[1].classList.toggle("out", !v(P.SLCR))); }
    if (t === "Insert" && !it) [...T].slice(1).forEach((e) => e.classList.add("out"));
    if (t === "Duck") draw(T[3], () => { const a = v(92) ? v(93) / 127 : 0, r = 8 + norm(94) * 82; let s = `M0 12L6 12L8 ${12 + a * 78}`; for (let i = 1; i <= 20; i++) s += `L${8 + r * i / 20} ${12 + a * 78 * (1 - i / 20) ** 2}`; return s + "L100 12"; }, 92, 93, 94);
    if (t === "Drive") draw(T[3], () => { const on = v(P.DIST), g = 1 + on / 127 * 4, ty = v(95); let s = ""; for (let i = 0; i <= 80; i++) { const y0 = Math.sin(i / 80 * Math.PI * 2) * g, c = cl(y0, -1, 1), y = !on ? y0 : ty === 0 ? Math.tanh(y0) : ty === 1 ? c : ty === 2 ? 2 / Math.PI * Math.asin(Math.sin(y0 * Math.PI / 2)) : ty === 3 ? Math.round(c * 3) / 3 : y0 > 0 ? Math.tanh(y0 * 2) : Math.tanh(y0) * .55; s += `${i ? "L" : "M"}${i * 1.25} ${50 - y * 42}`; } return s; }, P.DIST, 95);
    const xy = Z.querySelector(".xy");
    // le coup d'origine en blanc, puis ses répétitions sur quatre temps : écart = TIME, hauteur = envoi et FEEDBACK, éclat = COLOR
    if (xy && t === "Delay") {
      const g = under(xy, 1).firstChild; g.classList.add("echo"); const f = () => {
        const b = BEATS[txt(G + 4)] || .5, fb = v(G + 5) / 127, w = Math.min(3.4, b * 24 * .62); let o = [0, 1, 2, 3].map((i) => `<rect class="bt" x="${2 + i * 24.500}" y="0" width=".4" height="100"/>`).join("") + '<rect class="dry" x="2" y="28" width="3.400" height="72"/>';
        for (let i = 1, h = 72 * Math.sqrt(v(P.DLY) / 127); i < 64 && i * b < 4 && h > 1.500; i++, h *= fb) o += `<rect x="${(2 + i * b * 24.500).toFixed(2)}" y="${(100 - h).toFixed(1)}" width="${w}" height="${h.toFixed(1)}" opacity="${(.4 + .6 * norm(G + 6)).toFixed(2)}"/>`;
        g.innerHTML = o; }; [P.DLY, G + 4, G + 5, G + 6].forEach((x) => tie(x, f));
    }
    if (xy && t === "Reverb") { draw(under(xy, 1), () => { const l = 14 + norm(G + 8) * 84; let s = "M0 100V40"; for (let i = 1; i <= 20; i++) s += `L${l * i / 20} ${100 - 60 * (1 - i / 20) ** 2}`; return s + "Z"; }, G + 8); xy.firstChild.classList.add("fill"); }
    if (xy && t === "Insert" && it === 9) draw(under(xy), () => { const c = norm(P.IA) * 100, q2 = 1 + norm(P.IB) * 7, m = v(P.IC) / 127, lp = cl(1 - 2 * m), hp = cl(2 * m - 1), bp = 1 - Math.abs(2 * m - 1); let s = ""; for (let i = 0; i <= 100; i++) { const w = 2 ** ((i - c) / 9), de = Math.hypot(1 - w * w, w / q2) || 1e-3, y = (lp + hp * w * w + bp * w / q2) / de; s += `${i ? "L" : "M"}${i} ${cl(100 - Math.log2(1 + y) * 34, 2, 100)}`; } return s; }, P.IA, P.IB, P.IC);
    if (t === "Gamme") re(T[1], 25); if (t === "Accord") { re(T[0], 82, 25, 26, P.VOICE); re(T[1], 81, 25, 26, P.VOICE); }
    return Z;
  };
  const edit = pages[0].n === 15, mod = cur.n === 4, i0 = Math.min(pages.indexOf(cur) & ~1, edit ? pages.length - 2 : 99), grp = (q) => q.n < 17 ? "ma" : q.g || "vo", win = fm6 ? pages.filter((q) => grp(q) === grp(cur)) : pages.slice(i0, i0 + 2); let at = cur;
  // batterie : la voie et son niveau sont les mêmes sur les deux pages. Un seul bloc à gauche, SELECT ne change que la droite
  if (kit2 = win.length === 2 && win[0].n === 19 && win[1].n === 21) { const Z = el("section", "apg act kl"), x = idsOf(win[0], dev)[1]; R.classList.add("kit2"); R.append(Z); pickK(Z, "lane", LANES, 2, "VOIE"); level(Z, x, marks(x, dev.dsc(x)), "LEVEL"); [...Z.children].forEach((e, k) => { e.dataset.k = k; }); }
  if (win.some((q) => q.n === 19 || q.n === 21)) dev.laneOnce();
  // un même réglage peut être sur les deux lignes (l'envoi du delay) : la deuxième s'ajoute à la première, sans la remplacer
  const rows = win.map((q) => { const old = new Map(paint), Z = row(q); for (const [x, f] of old) { const n = paint.get(x); if (n !== f) paint.set(x, () => { f(); n(); }); } return Z; }), two = pages[0].env || pages[0].t === "LFO"; if (mod) routes(); else if (pages[0].t === "LFO") { D.classList.add("lfo"); scope(); const T = rows[0].children; tie(117, () => T[0].classList.toggle("out", !!v(117))); tie(118, () => T[2].classList.toggle("out", !!v(118))); }      // (RATE et PHASE ne servent plus)
  // dernière page seule : la deuxième ligne montre ce que règle le potard PRESETS, ou les notes jouées
  if (fm6 && win[0].n < 19) { R.classList.add("fm", "r" + win.length); fmPic = buildFm(R, { dev, el, drag, paint, g: win[0].g || null, active: () => at, open: (t, same) => { const q = pages.find((p) => p.t === t); if (!same || q !== at) open(q); } }); }
  else if (win.length < 2 && !mod) {
    const Z = el("section", "apg more"); R.append(Z);
    if (win[0].t === "Duck") {
      if (dev.dsc(DMODE)) { const e = el("div", "t pick sp", "<b>DELAY · MODE</b><small>potard PRESETS</small>"); e.style.setProperty("--n", 3); const bs = ["Mono", "Stéréo", "Ping-pong"].map((n, k) => { const b = el("button", "", n); b.onclick = () => set(DMODE, k); e.append(b); return b; }); Z.append(e); tie(DMODE, () => bs.forEach((b, k) => b.setAttribute("aria-pressed", v(DMODE) === k))); }
      level(Z, P.IMIX, undefined, "INSERT · MIX"); Z.lastChild.classList.add("sp");
    } else { const e = el("div", "t all4", "<b></b><div></div>"); Z.append(e); const f = () => { const c = chord(), n = notes(); e.firstChild.textContent = c ? `ACCORD ${chordName(c.r, c.m)}${one() ? " · voix mono, une note" : ""}` : `GAMME ${NOTE[v(25)]} ${txt(26)}`; e.lastChild.innerHTML = kbd(36, c ? (i) => n.has(i) : (i) => SCALE[v(26)] >> ((i - v(25) + 12) % 12) & 1, c ? c.r : v(25)); }; [25, 26, 81, 82].forEach((x) => tie(x, f)); }
  }
  // --- les pages, dans l'ordre de SELECT
  if (fm6) {                                 // un onglet par écran : deux fenêtres du FM-1 à la fois
    const T = [["ma", "Macros"], ["to", "Tone"], ["en", "Env"], ["ke", "Keys"], ["al", "Algo"], ["pi", "Pitch"], ["lf", "LFO"], ["vo", "Voix"]]; L.style.setProperty("--n", T.length);
    for (const [k, n] of T) { const w = el("div", "dc one"), a = el("button", "nm", `<b>${n}</b>`); a.qs = pages.filter((q) => grp(q) === k); a.onclick = () => { if (!a.qs.includes(at)) open(a.qs[0]); }; w.append(a); L.append(w); }
  } else L.style.setProperty("--n", 7); L.classList.add(fm6 || edit || two ? "tb" : pages.length < 5 ? "w2" : "sw");
  if (!fm6) for (const q of pages) {
    const w = el("div", "dc"), a = el("button", "nm", `<b>${q.n === 21 && pages.some((p) => p.n === 19) ? "Pan" : q.n === 19 ? "Tune · Decay" : edit ? pageName(q, dev.t[dev.sel].eng) : q.t}</b>`), m = el("button", "mu"); a.q = q; a.onclick = () => open(q); w.append(a, m); L.append(w); if (edit || two) {
      m.remove(); w.classList.add("one"); if (!q.env) continue; L.classList.add("evs"); const s = el("small"); a.append(s);
      const f = () => { const g = goes(q.t); s.textContent = g || "Non assignée"; a.classList.toggle("free", !g); a.title = g ? "" : "Se relie à un réglage dans LFO, page Mod"; }; [...EDEST.map(([, i]) => i), ...[49, 52, 55, 58].flatMap((i) => [i, i + 1, i + 2])].forEach((x) => tie(x, f)); continue;
    }
    const t = dev.sel, s = SW[q.t];
    if (s) {
      const [x, def] = s, key = t + ":" + x; m.setAttribute("aria-label", `${q.t} : couper ou remettre`);
      m.onclick = () => { const o = v(x); if (o) last[key] = o; set(x, o ? 0 : last[key] || (def === 1 && t === 0 && (x === 92 || x === 135) ? 2 : def)); };
      tie(x, () => { const o = v(x); m.textContent = o ? txt(x) : "OFF"; w.classList.toggle("off", !o); });
    } else {
      m.setAttribute("aria-label", "Tous les effets : couper ou remettre");
      m.onclick = () => { const o = SENDS.map(v); if (o.some(Boolean)) { dry[t] = o; SENDS.forEach((x) => set(x, 0)); } else if (dry[t]) SENDS.forEach((x, i) => set(x, dry[t][i])); else say("Rien à remettre : monte d'abord un effet."); };
      const f = () => { const n = SENDS.filter((x) => dev.val(x)).length; m.textContent = n ? n + " / 4" : "OFF"; w.classList.toggle("off", !n); }; SENDS.forEach((x) => tie(x, f));
    }
  }
  const frame = (q) => { if (!win.includes(q)) return false; if (q !== at) D.querySelector(".over")?.remove(); at = q; rows.forEach((r, i) => r.classList.toggle("act", win[i] === q)); L.querySelectorAll(".nm").forEach((b) => b.setAttribute("aria-pressed", b.qs ? b.qs.includes(q) : b.q === q)); fmPic(); return true; };
  frame(cur); return frame;
}
