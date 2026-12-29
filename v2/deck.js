// SPDX-License-Identifier: GPL-3.0-only
// Version 2, les pages du son : une seule à la fois, celle que les potards tiennent. À gauche ce qu'elle fait, dessiné ; à droite ses
// quatre potards en aplats. Les règles (quelles cases, quels repères) viennent de deck.js, à la racine.
import { BEATS } from "../deck.js";
import { algPic, buildFm } from "../fm.js";
import { I, RATIOS } from "../fm6.js";
import { E, F, FM, G, KIT, LDEST, P, ROUTES, freeRoutes, idsOf, isKit, kitIds, pageName, show } from "../skiff.js";
import { LFO_HZ_X100, TIME_MS_X10 } from "../tables.js";
import { buildViz } from "../viz.js";
import { engViz, sliceName } from "./engviz.js";
import { buildWave, waveSync } from "./wave.js";
import { bar, cl, drag, el, keys, reach } from "./kit.js";
const DMODE = G + 27, LANES = ["Kick", "Snare", "Clap", "Cl hat", "Op hat", "Tom", "Rim", "Bell"], SENDS = [P.DIST, P.CHOR, P.DLY, P.REV];
const DTIME = ["1/4", "1/8D", "1/8", "8T", "1/16", "16T"], SLDIV = ["1/8", "8T", "1/16", "16T", "1/32", "32T"], LS = ["OFF", "1/1", "1/2", "1/4", "1/8", "1/16"];
const NOTE = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], WN = ["Sinus", "Triangle", "Scie", "Carré", "Hasard"], EDEST = [["PITCH", 6], ["CUT", 5], ["SHP", 7]];
// par page : ce que coupe son interrupteur, et ce qu'il met si rien n'a encore été réglé
const SW = { Delay: [P.DLY, 64], Reverb: [P.REV, 64], Chorus: [P.CHOR, 64], Drive: [P.DIST, 64], Insert: [P.ITYPE, 9], Slicer: [P.SLCR, 1], Duck: [92, 1], Gamme: [27, 1], Accord: [81, 1], Follow: [135, 1] };
const last = {}, dry = {}, amt = {}, K = ["#a97cff", "#ff5fae", "#ffd21f", "#ff7a1a"];
const LW = [(p) => Math.sin(p * 2 * Math.PI), (p) => { const x = (p % 1) * 4; return x < 2 ? x - 1 : 3 - x; }, (p) => (p % 1) * 2 - 1, (p) => p % 1 < .5 ? 1 : -1, (p) => { const x = Math.sin((Math.floor(p) + 1) * 78.233) * 43758.5; return (x - Math.floor(x)) * 2 - 1; }];
const svg = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path/></svg>', wave = (w) => { let s = ""; for (let i = 0; i <= 60; i++) s += `${i ? "L" : "M"}${(i / .6).toFixed(1)} ${(50 - LW[w](Math.min(i / 60, .9999)) * 40).toFixed(1)}`; return s; };
const FW = ["M0 85L50 15L100 85", "M0 15L100 85V15", "M0 85L100 15V85", "M0 85V15H50V85H100V15", "M0 50C18 0 32 0 50 50S82 100 100 50", "M0 60H20V20H40V80H60V35H80V65H100"];
const HINT = { 23: "le niveau de chaque sample" };
// Engine, Env, LFO, Scale : les pages vont deux par deux, l'une au-dessus de l'autre. Celle que tient le FM-1 est vive ; l'autre se règle au doigt sans l'ouvrir
const DUO = [[0, 1], [2, 3], [12, 13], [15, 16], [19, 21], [29, 30]], GDUO = [["to", "al"], ["en"], ["ke"], ["pi"], ["lf"]];
function mates(pages, q, w) {
  if (q.n === 20) return (w < 2 ? [0, 1] : [2, 3]).map((i) => ({ q, w: i })); const g = GDUO.find((l) => l.includes(q.g)), n = DUO.find((l) => l.includes(q.n));
  const l = g ? pages.filter((p) => g.includes(p.g)) : n ? pages.filter((p) => n.includes(p.n)) : [q]; return l.map((p) => ({ q: p }));
}

export let vizHead = () => {};
export function buildDeck(root, { dev, kit, paint, say, pages, cur, open }) {
  const { level, pick, times, wheel, long, norm } = kit, set = (x, v) => { dev.set(x, v); paint.get(x)?.(); }, tie = (x, f) => { const o = paint.get(x); paint.set(x, () => { o?.(); f(); }); f(); };
  const txt = (x) => show(dev.dsc(x), dev.val(x)).join(" ").trim(), v = (x) => dev.val(x), t = dev.sel, q = cur, ids = idsOf(q, dev), offs = [];
  const D = el("div", "deck"), L = el("div", "tabs"), R = el("div", "stage"), A = el("section", "side"), win = q.w ? dev.wins.get(q) || 0 : 0, halves = mates(pages, q, win), duo = halves.length > 1, Q = duo ? el("div", "pair") : null, sig = {}; const zs = halves.map((h) => { const z = el("section", "four"); z.setAttribute("aria-label", `Page ${h.q.t} du FM-1`); z.classList.toggle("act", h.q === q && (h.w ?? win) === win); return z; }), Z = zs.find((z) => z.classList.contains("act")) || zs[0];
  D.append(L, R); R.append(A, Q ?? Z); Q?.append(...zs); root.append(D); vizHead = () => {};
  const fm6 = pages.some((p) => p.fm), edit = pages[0].n === 15, scl = pages[0].t === "Gamme", fx = pages[0].t === "Mix"; 
  const marks = (x, d) => SENDS.includes(x) ? [["", 32], ["", 64], ["", 95]] : x === P.STRUM ? [20, 40, 80].map((n) => [String(n), n]) : d.split || d.fmt === F.INT ? []
    : d.fmt === F.BIPCT ? [["", -32], ["0", 0], ["", 32]] : d.fmt === F.ST16 ? [["−6", 32], ["0", 64], ["+6", 96]] : d.fmt === F.SEMI ? [["−12", -12], ["0", 0], ["+7", 7], ["+12", 12]] : d.fmt === F.SHAPE ? [["LP", 0], ["BP", 64], ["HP", 127]] : d.fmt === F.PCT ? undefined : [];
  const shapes = (e, paths, names) => e.querySelectorAll("button").forEach((b, i) => { b.classList.add("wv"); b.setAttribute("aria-label", names[i]); b.innerHTML = svg + `<span>${names[i]}</span>`; b.querySelector("path").setAttribute("d", paths[i]); });
  const list = (Z, label, names, get, choose) => { const e = el("div", "pick", `<b>${label}</b><div></div>`); e.style.setProperty("--n", 1); names.forEach((n, i) => { const b = el("button", "", n); b.setAttribute("aria-pressed", get() === i); b.onclick = () => choose(i); e.lastChild.append(b); }); Z.append(e); return e; };

  // --- MOD : d'où, vers quoi. Les sept premières liaisons sont fixes, seule leur dose se règle
  const dst = () => dev.dsc(50).names.map((n) => /^E[1-8]$/.test(n) ? dev.dsc(E + +n[1] - 1)?.label || n : n);
  const rt = (r) => { const a = ROUTES[r], p = dev.t[t].p; return a.length > 1 ? [a[0], a[1], a[2]] : [dev.dsc(a[0]).names[p[a[0]]], dst()[p[a[0] + 1]], a[0] + 2]; };
  const fixed = (Z, label, val) => Z.append(el("div", "wh fix", `<b>${label}</b><small>fixe</small><div><button class="it" disabled>${val}</button></div>`));

  // --- les quatre cases
  const lanePick = (Z) => { const e = wheel(Z, "Voie", { n: 8, get: () => dev.lane, set: (i) => dev.pickTo("lane", i).catch(() => {}), name: (i) => LANES[i] }); return e; };
  const card = (Z, q, x, k) => {
    const d = x === null ? null : dev.dsc(x), kitPage = q.n === 19 || q.n === 21;
    // SLICES : le potard 1 choisit la tranche ; les trois autres ne servent qu'à retoucher un sample à soi, sur le FM-1
    if (q.n === 22) { if (!k) { const e = wheel(Z, "Slice", { n: dev.slN + 1, get: () => dev.slice, set: (i) => dev.sliceTo(i), name: (i) => sliceName(dev, i) }); sig.slice = e.own; return e; } if (k === 1) Z.append(el("p", "own3", "Pos, Split et Join servent à déplacer les tranches de tes propres samples. Ça se fait sur le FM-1.")); return; }
    if (kitPage && !k && duo) return lanePick(Z);
    if (kitPage && !k) return list(Z, "Voie", LANES, () => dev.lane, (i) => dev.pickTo("lane", i).catch(() => {})); if (kitPage && x !== null) return level(Z, x, marks(x, d), ["", "Level", q.n === 19 ? "Tune" : "Pan", "Decay"][k]);
    if (q.n === 4) {
      if (!k) return wheel(Z, "Liaison", { n: 11, get: () => dev.route, set: (i) => dev.pickTo("route", i).catch(() => {}), name: (i) => String(i + 1) });
      if (k < 3 && x === null) return fixed(Z, ["", "Source", "Dest"][k], rt(dev.route)[k - 1]);
      return k < 3 ? long(Z, x, k === 1 ? 4 : 6, R, { label: ["", "Source", "Dest"][k], names: k === 2 ? dst() : undefined }) : level(Z, x, undefined, "Amount");
    }
    if (!d || d.max <= d.min) return Z.append(el("div", "nil"));
    if (q.fm) {
      const i = x - FM; if (i < 126 && i % 21 === I.FC) return long(Z, x, 8, R, { names: RATIOS }); if (i === I.AL) return long(Z, x, 8, R);
      if (d.names.length) { if (duo && d.names.length > 4) return long(Z, x, 6, R); const e = pick(Z, x, 1); if (duo && d.names.length > 2) e.style.setProperty("--n", 2); if (d.names.length === 6) shapes(e, FW, d.names); return e; } return level(Z, x, d.marks);
    }
    if (fm6 && x === E) return long(Z, x, 8, R, { names: ["PATCH", ...Array.from({ length: 32 }, (_, i) => String(i + 1))], dress: (o) => o.querySelectorAll("button").forEach((b, i) => { b.classList.add("ap"); if (i) b.innerHTML = `<span>${i}</span>${algPic(i - 1, { mini: 1 })}`; }) });
    if (x === 10 && duo) return long(Z, x, 5, R, { names: WN }); if (x === 10) { const e = pick(Z, x, 1, WN); shapes(e, [0, 1, 2, 3].map((w) => wave(w)).concat("M0 60H20V20H40V80H60V35H80V65H100"), WN); return e; }
    // une demi-hauteur : au-delà de quatre mots, la liste défile
    if (duo && !d.names.length && d.fmt === F.ENUM) return level(Z, x, []); if (duo && d.names.length > (scl ? 2 : 4)) return long(Z, x, 5, R); if (duo && d.names.length) { const e = pick(Z, x, 1); e.style.setProperty("--n", d.names.length > 2 ? 2 : 1); return e; }
    if (x === 117) return times(Z, x, LS, 3); if (x === G + 4) return times(Z, x, DTIME, 3); if (x === P.SLRATE) return times(Z, x, SLDIV, 3);
    if (x === 11) return level(Z, x, [["0°", 0], ["90°", 32], ["180°", 64], ["270°", 96]]); if (x === 25) return long(Z, x, 4, R, { names: NOTE });
    if (x === P.ITYPE || x === 26 || x === 81 || x === 82 || x === P.SLPAT) return long(Z, x, 5, R);
    if (d.fmt === F.ENUM) return d.names.length > 8 ? long(Z, x, 5, R) : pick(Z, x, 1); return level(Z, x, marks(x, d), q.n === 20 && x < KIT ? "Level" : undefined);
  };
  if (q.n === 23) { Z.className = "unit"; Z.append(el("p", "", `<b>${q.t}</b>Page ouverte sur le FM-1 : ${HINT[q.n]}. Ses valeurs se lisent sur son écran, l'app ne les reçoit pas encore.`)); }
  // le même réglage peut être sur les deux moitiés : les deux se repeignent
  else halves.forEach((h, i) => { const z = zs[i]; (h.w === undefined ? idsOf(h.q, dev) : kitIds(h.w, dev.lane)).forEach((x, k) => { const n = z.children.length, was = x === null ? null : paint.get(x); card(z, h.q, x, k); if (was) { const f = paint.get(x); if (f !== was) paint.set(x, () => { was(); f(); }); } if (z.children.length > n && z === Z) z.lastChild.dataset.k = k; }); });
  if (q.n > 18 && q.n < 22) dev.laneOnce();
  const T = Z.children; if (q.t === "Insert" && !v(P.ITYPE)) [...T].slice(1).forEach((e) => e.classList.add("out")); if (q.t === "Slicer") tie(P.SLCR, () => [...T].slice(1).forEach((e) => e.classList.toggle("out", !v(P.SLCR))));

  // --- à gauche : le dessin, et l'interrupteur de la page au-dessus
  const head = (on, word, f) => { const b = el("button", "sw", "<span></span><b></b>"); b.setAttribute("role", "switch"); b.onclick = f; A.append(b); return () => { const o = on(), [n, s] = word(o); b.setAttribute("aria-checked", !!o); b.firstChild.textContent = n; b.lastChild.textContent = s ?? ""; }; };
  if (fx || scl) {
    const s = SW[q.t], key = t + ":" + s?.[0]; if (s) { const [x, def] = s; tie(x, head(() => v(x), (o) => q.t === "Gamme" ? ["Quantize"] : [q.t === "Duck" ? "Sidechain" : q.t, !o ? "OFF" : ["Slicer", "Duck", "Follow", "Insert", "Accord"].includes(q.t) ? txt(x) : "ON"], () => { const o = v(x); if (o) last[key] = o; set(x, o ? 0 : last[key] || (def === 1 && t === 0 && (x === 92 || x === 135) ? 2 : def)); })); }
    else { const n = () => SENDS.filter((x) => v(x)).length, f = head(n, (o) => o ? [`${o} effect${o > 1 ? "s" : ""}`, "ON"] : ["Effects", "OFF"], () => { const o = SENDS.map(v); if (o.some(Boolean)) { dry[t] = o; SENDS.forEach((x) => set(x, 0)); } else if (dry[t]) SENDS.forEach((x, i) => set(x, dry[t][i])); else say("Rien à remettre : monte d'abord un effet."); }); SENDS.forEach((x) => tie(x, f)); }
    const vz = buildViz(dev, { el, pick: (p, x, n) => pick(p, x, n, undefined, "all") }, scl ? "scl" : "fx"); A.append(vz.el);
    // le chemin du son dans Skiff (fx.c mix_part) : quatre effets l'un après l'autre, puis trois envois côte à côte
    if (fx && q.t === "Mix") {
      // un fil continu : un effet coupé le laisse passer, son nom dessous. Les envois en marche reçoivent leur copie par le haut, et tout finit au rond, la sortie
      const C = el("div", "chn", '<svg aria-hidden="true"><path/><circle r="6"/></svg><div></div><div></div>'), [pa, dot] = C.firstChild.children; C.setAttribute("aria-label", "Le chemin du son : Drive, Insert, Slicer, Duck, puis Chorus, Delay et Reverb en parallèle, puis la sortie"); C.setAttribute("role", "group"); A.append(C); let raf = 0;
      const bs = [["Drive", "Insert", "Slicer", "Duck"], ["Chorus", "Delay", "Reverb"]].map((l, r) => l.map((n) => { const b = el("button", "", n), c = SENDS.indexOf(SW[n][0]); b.style.setProperty("--c", c < 0 ? "var(--t)" : `var(--k${c + 1})`); b.onclick = () => open(pages.find((p) => p.t === n)); C.children[r + 1].append(b); return b; }));
      const wire = () => {
        raf = 0; const o = C.getBoundingClientRect(), at = (b) => { const r = b.getBoundingClientRect(); return [r.left - o.left, r.right - o.left, r.top - o.top, r.bottom - o.top]; }, X = o.width - 6, [, dr, y0, y1] = at(bs[0][3]), y = y0 + 7, on = bs[1].filter((b) => b.classList.contains("lit")).map(at), F = dr + 7; if (o.width < 50) return;
        let d = `M0 ${y}H${X}`; const mid = (b) => (b[0] + b[1]) / 2; if (on.length) { const [, , t, e] = on[0], h = (y1 + t) / 2; d += `V${e + 5}H${mid(on[0])}M${F} ${y}V${h}H${mid(on[0])}` + on.map((b) => `M${mid(b)} ${h}V${t}M${mid(b)} ${e}V${e + 5}`).join(""); } else d += `V${y1 + 12}`;
        pa.setAttribute("d", d); dot.setAttribute("cx", X); dot.setAttribute("cy", y1 + 12);
      }, draw = () => { raf ||= requestAnimationFrame(wire); };
      bs.flat().forEach((b) => tie(SW[b.textContent][0], () => { const o = !!v(SW[b.textContent][0]); b.classList.toggle("lit", o); b.setAttribute("aria-label", `${b.textContent}, ${o ? "en marche" : "coupé"}`); draw(); })); new ResizeObserver(draw).observe(C);
    }
    if (q.t === "Insert") { const g = bar("MIX", { get: () => v(P.IMIX) / 127, set: (n) => set(P.IMIX, Math.round(cl(n) * 127)), text: () => [Math.round(v(P.IMIX) / 1.27), "%"] }); A.append(g.e); tie(P.IMIX, g.sh); tie(P.ITYPE, () => g.e.classList.toggle("out", !v(P.ITYPE))); }
    // les potards tiennent les réglages communs du chorus ; la dose de la piste, elle, se règle au doigt
    if (q.t === "Chorus") { const g = bar("SEND", { get: () => v(P.CHOR) / 127, set: (n) => set(P.CHOR, Math.round(cl(n) * 127)), text: () => [Math.round(v(P.CHOR) / 1.27), "%"] }); A.append(g.e); tie(P.CHOR, g.sh); }
    // le DIA3 du FM-1, l'accord de la gamme sur chaque note, et son QUANTIZE WHITE : la gamme sur les touches blanches, C joue la tonique
    if (q.t === "Gamme" && !isKit(dev.t[t].eng)) {
      const on = () => (v(81) === 1 || v(81) === 2) && (v(27) === 2 || v(27) === 5), f = head(on, () => ["Chords"], () => {
        if (on()) { set(81, 0); set(27, 0); return; } if (!v(26)) set(26, 1); if (v(P.VOICE) && !v(P.AMODE)) set(P.VOICE, 0); if (v(27) !== 5) set(27, 2); set(81, 1); say("Touches blanches : C joue le premier accord, D le deuxième, etc.");
      }); const d = A.lastChild, r = el("div", "sws"); d.classList.add("dia"); d.setAttribute("aria-label", "Un accord de la gamme par touche blanche"); A.prepend(r); r.append(A.querySelector(".sw:not(.dia)"), d); [26, 27, 81].forEach((x) => tie(x, f));
    }
    if (fx) reach(Z, ids.map((x) => kit.dead(x) ? null : x));
    for (const x of scl ? [P.VOICE, P.AMODE] : [DMODE, G + 7]) if (dev.dsc(x) && !paint.has(x)) paint.set(x, () => {}); paint.forEach((f, x) => paint.set(x, () => { f(); vz.f(); })); vizHead = vz.f; vz.to(pages.indexOf(q) + 1);
  } else if (q.env) envelope(); else if (q.t === "LFO" || q.t === "LFO 2") scope(); else if (q.n === 4) routes();
  else if (edit && engViz(A, { dev, tie, q, on: (n, f) => { const o = sig[n]; sig[n] = () => { o?.(); f(); }; } })) { /* le dessin du FM-1 */ }
  else if (fm6 && q.n < 19) { const g = q.g || null, f = buildFm(A, { dev, el, drag, paint, g, active: () => q, open: (n, same) => { const p = pages.find((y) => y.t === n); if (!same || p !== q) open(p); } }); D.classList.add("fm"); offs.push(f); if (!g) { A.querySelector(".fms").classList.add("top"); } }
  else if (q.n !== 23) buildWave(A, dev, el, false);

  function envelope() {
    // les deux enveloppes, chacune en face de ses potards ; celle que tient le FM-1 est en couleurs
    A.classList.add("envs"); for (const h of halves) env1(h.q);
  }
  function env1(e) {
    const mine = e === q, C = mine ? K : ["#5d605c", "#7a7d78", "#94978f", "#6b6e69"], ids = e.ids, X = el("div", mine ? "act" : ""), goes = el("p", "goes"), cv = el("canvas"); X.append(goes, cv); A.append(X); const x = cv.getContext("2d"); let raf = 0;
    const two = e.t === "Env 2", say1 = () => { const p = dev.t[t].p, l = [...new Set(two ? freeRoutes(p, 9) : ["Volume", ...EDEST.filter(([, i]) => p[i]).map(([n]) => n), ...freeRoutes(p, 2)])]; goes.innerHTML = l.length ? `Bouge <b>${l.join(", ")}</b>` : "Non reliée : voir LFO, MOD"; };
    // un temps par potard, dans sa couleur ; SUSTAIN est la hauteur du palier
    const draw = () => {
      raf = 0; const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1, W = r.width, H = r.height; if (W < 20) return; cv.width = W * d; cv.height = H * d; x.setTransform(d, 0, 0, d, 0, 0);
      const [a, dc, s, rl] = ids.map(norm), b = H - 1, top = 4, y = b - s * (b - top), X1 = 4 + a * W * .26, X2 = X1 + 4 + dc * W * .26, X3 = W * .74, X4 = X3 + 4 + rl * (W * .26 - 4), end = Math.max(X2, X3);
      const part = (c, f) => { x.beginPath(); f(); x.fillStyle = c; x.fill(); }, cv1 = (x0, y0, x1, y1) => { x.quadraticCurveTo(x0 + (x1 - x0) * .25, y1, x1, y1); };
      part(C[0], () => { x.moveTo(0, b); x.lineTo(X1, top); x.lineTo(X1, b); }); part(C[1], () => { x.moveTo(X1, b); x.lineTo(X1, top); cv1(X1, top, X2, y); x.lineTo(X2, b); }); part(C[2], () => { x.rect(X2, y, end - X2, b - y); }); part(C[3], () => { x.moveTo(end, b); x.lineTo(end, y); cv1(end, y, Math.max(X4, end + 4), b); });
    }; const f = () => { raf ||= requestAnimationFrame(draw); }; ids.forEach((i) => tie(i, f)); new ResizeObserver(f).observe(cv);
    [...EDEST.map(([, i]) => i), ...[49, 52, 55, 58].flatMap((i) => [i, i + 1, i + 2])].forEach((i) => tie(i, say1));
  }
  // l'onde sur deux secondes (un tour si elle est plus lente), le point qui la parcourt à sa vraie vitesse, et ce qu'elle bouge
  function scope() {
    const g = el("div", "scope", `${svg}<i class="dot"></i><b></b><small></small>`), B = el("div", "dsts"); A.append(g, B);
    g.querySelector("svg").innerHTML = '<path class="all"/><path class="run"/>'; const [a, b] = g.querySelectorAll("path"), dot = g.querySelector(".dot"); let y = () => 0, win = 2, pts = [], t0 = performance.now();
    const f = () => {
      const sy = v(117), T1 = sy ? BEATS[txt(117)] * 60 / v(G) : 100 / LFO_HZ_X100[v(9)], fade = v(12) ? TIME_MS_X10[v(12)] / 1e4 : 0, w = v(10), o = win; win = Math.max(2, T1); if (o !== win) t0 = performance.now();
      y = (s) => { let p = LW[w](v(118) ? s / T1 : v(11) / 128 + s / T1); if (v(119)) p = (p + 1) / 2; if (fade && s < fade) p *= s / fade; return 56 - p * 34; };
      pts = Array.from({ length: 301 }, (_, i) => `${i ? "L" : "M"}${(i / 3).toFixed(2)} ${y(i / 300 * win).toFixed(1)}`); a.setAttribute("d", pts.join(""));
      const off = !LDEST.some(([, i]) => v(i)) && !freeRoutes(dev.t[t].p, 1).length; g.querySelector("b").textContent = `${WN[w]} ${sy ? txt(117) : txt(9)}`; g.querySelector("small").textContent = off ? "relié à rien" : ""; g.classList.toggle("dim", off);
    };
    const run = (now) => { if (!g.isConnected) return; const s = (now - t0) / 1000 % win; b.setAttribute("d", pts.slice(0, Math.floor(s / win * 300) + 1).join("")); dot.style.left = s / win * 100 + "%"; dot.style.top = y(s) + "%"; requestAnimationFrame(run); };
    [9, 10, 11, 12, 117, 118, 119, G, 13, 14, 15, 16].forEach((i) => tie(i, f)); requestAnimationFrame(run);
    for (const [n, x] of LDEST) {
      const d = dev.dsc(x), k = t + ":" + x, h = bar(n[0] + n.slice(1).toLowerCase(), { zero: -d.min / (d.max - d.min), get: () => norm(x), set: (s) => { const z = Math.round(d.min + cl(s) * (d.max - d.min)); set(x, Math.abs(z) < 2 ? 0 : z); }, text: () => v(x) ? show(d, v(x)) : ["Off"], tap: () => { const o = v(x); if (o) amt[k] = o; set(x, o ? 0 : amt[k] || 32); } }); B.append(h.e); tie(x, h.sh);
    }
    { const T = zs[0].children; tie(117, () => T[0].classList.toggle("out", !!v(117))); tie(118, () => T[2].classList.toggle("out", !!v(118))); }      // RATE et PHASE ne servent plus
  }
  function routes() {
    A.classList.add("routes"); ROUTES.forEach((_, r) => { const b = el("button"); b.setAttribute("aria-pressed", dev.route === r); b.onclick = () => dev.pickTo("route", r).catch(() => {}); A.append(b); const x = rt(r)[2], f = () => { const [s, d] = rt(r), on = v(x) && s !== "OFF" && d !== "OFF"; b.innerHTML = `<span>${s === "OFF" && d === "OFF" ? `${r + 1} libre` : `${s} → ${d}`}</span><b>${on ? txt(x) : ""}</b>`; b.classList.toggle("dim", !on); }; for (const y of ROUTES[r].length > 1 ? [x] : [x - 2, x - 1, x]) tie(y, f); });
  }

  if (edit) for (const x of [...paint.keys()]) tie(x, waveSync);

  // --- les pages, dans l'ordre de SELECT. Le point : cet effet s'entend
  const grp = (p) => p.n < 17 ? "ma" : p.g || "vo", tab = (n, p, f) => { const b = el("button", "", `<span>${n}</span>`); b.setAttribute("aria-pressed", p); b.onclick = f; L.append(b); return b; };
  if (fm6) for (const [k, n] of [["ma", "Macros"], ["to", "Tone"], ["en", "Env"], ["ke", "Keys"], ["al", "Algo"], ["pi", "Pitch"], ["lf", "LFO"], ["vo", "Voix"]]) {
    // deux fenêtres du FM-1 sous le même nom : un second appui passe à l'autre
    const l = pages.filter((p) => grp(p) === k), i = l.indexOf(q), b = tab(n, i >= 0, () => open(l[(i + 1) % l.length])); if (l.length > 1) b.append(el("em", "", l.map((_, j) => `<i class="${j === i ? "on" : ""}"></i>`).join("")));
  } else for (const p of pages) {
    if (p.w) { const o = p === q, b = tab(p.t, o, () => o ? dev.winTo(p, (win + 1) % p.w) : open(p)); b.append(el("em", "", Array.from({ length: p.w }, (_, j) => `<i class="${o && j === win ? "on" : ""}"></i>`).join(""))); continue; }
    const name = p.n === 21 && pages.some((y) => y.n === 19) ? "Pan" : p.n === 19 ? "Tune" : edit ? pageName(p, dev.t[t].eng) : p.t, low = /^[A-Z]{4,}$/.test(name) ? name[0] + name.slice(1).toLowerCase() : name, b = tab(low, p === q, () => open(p)), s = SW[p.t];
    if (s && (fx || scl)) tie(s[0], () => b.classList.toggle("live", !!v(s[0])));
  }
  // une seule page affichée : rester si c'est elle, sinon tout refaire
  return { nokit: q.n === 20 && !dev.kit, kit: () => sig.kit?.(), slice: () => sig.slice?.(), note: () => sig.note?.(), frame: (p) => { if (p !== q || win !== (q.w ? dev.wins.get(q) || 0 : 0)) return false; offs.forEach((f) => f()); return true; } };
}
