// SPDX-License-Identifier: GPL-3.0-only
// Engine, à gauche : ce que le FM-1 dessine lui-même sur chaque page (ui_graph.c, ui_pgraph.c, ui_dx.c), dans le trait de l'app.
// OSC et FLT d'ANALOG, les tirettes de WHEEL, le sample, les tranches, les voix, les voies d'une batterie, la feuille d'un son DRUM-X.
import { COL, E, KIT, LANE, P, kitIds, show } from "../skiff.js";
import { material } from "./wave.js";
import { el } from "./kit.js";
const INK = "#f6f4ec", DIM = "#949a94", LOW = "#2b2b2b", K = ["#a97cff", "#ff5fae", "#ffd21f", "#ff7a1a"], clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const LN = ["BD", "SD", "CP", "CH", "OH", "TM", "RS", "CB"], FULL = ["Kick", "Snare", "Clap", "Cl hat", "Op hat", "Tom", "Rim", "Bell"];

// un titre, une note à droite, un dessin dessous. f(x, w, h) le trace ; rend de quoi le retracer
function board(A, f, cls = "") {
  const B = el("div", "wave " + cls, '<canvas aria-hidden="true"></canvas><b></b><small></small>'), [cv, cap, sub] = B.children; let raf = 0; A.append(B);
  const run = () => { raf = 0; const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; if (r.width < 20 || r.height < 10) return; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); const x = cv.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); x.lineJoin = x.lineCap = "round"; x.font = '500 13px "Mona Sans"'; x.textAlign = "center"; f(x, r.width, r.height); };
  const draw = () => { raf ||= requestAnimationFrame(run); }; new ResizeObserver(draw).observe(cv); draw(); return { B, cv, cap, sub, draw };
}
const line = (x, n, w, f, lw, c) => { x.beginPath(); for (let i = 0; i <= n; i++) x.lineTo(i / n * w, f(i / n)); x.lineWidth = lw; x.strokeStyle = c; x.stroke(); };

// --- ANALOG
const OSC = [(f) => f * 2 - 1, (f) => f < .5 ? 1 : -1, (f) => f < .5 ? f * 4 - 1 : 3 - f * 4, (f) => Math.sin(f * 2 * Math.PI), (f) => f < .25 ? 1 : -1];
function osc(A, { dev, tie }) {
  const c = COL[dev.sel], v = (k) => dev.val(E + k), o = board(A, (x, w, h) => {
    const s = OSC[v(0) % 5], m = h / 2, H = m - 6, y = (d) => (q) => m - s((q * 3 * d) % 1) * H, mix = v(2);
    if (mix > 0) line(x, 432, w, y(1 + v(1) / 1000), 1.5, INK); if (mix < 127) line(x, 432, w, y(1), 3.5, c);
    x.fillStyle = K[3]; for (let i = 0; i < Math.floor(v(3) / 3); i++) { const q = Math.imul(i + 1, 2654435761 | 0) >>> 0; x.fillRect(q % 997 / 997 * (w - 3), (q >>> 16) % 499 / 499 * (h - 3), 3, 3); }
  });
  [0, 1, 2, 3].forEach((k) => tie(E + k, () => { o.cap.textContent = dev.dsc(E).names[v(0)] ?? ""; o.sub.textContent = v(2) > 0 ? v(1) ? `+ une 2e, ${v(1)} ct au-dessus` : "+ une 2e, à l'unisson" : ""; o.draw(); }));
}
const flt = (d, r) => d >= 0 ? 620 + (d < 60 ? 380 * r / 127 * (3600 - d * d) / 3600 : 0) : Math.max(0, 620 + 380 * r / 127 + d * 3.2);
function filter(A, { dev, tie }) {
  const c = COL[dev.sel], v = (k) => dev.val(E + k), o = board(A, (x, w, h) => {
    const fc = v(4) * 1000 / 127, b = h - 18, y = (q) => b - flt(fc - q * 1000, v(5)) / 1000 * (b - 4), X = fc / 1000 * w;
    x.beginPath(); x.moveTo(0, b); for (let i = 0; i <= 300; i++) x.lineTo(i / 300 * w, y(i / 300)); x.lineTo(w, b); x.fillStyle = c + "44"; x.fill(); line(x, 300, w, y, 3.5, c);
    x.fillStyle = K[0]; x.fillRect(clamp(X - 1, 0, w - 2), 0, 2, b); x.fillStyle = DIM; x.textAlign = "left"; x.fillText("Grave", 0, h - 3); x.textAlign = "right"; x.fillText("Aigu", w, h - 3);
  });
  o.cap.textContent = "Filtre"; [4, 5].forEach((k) => tie(E + k, () => { o.sub.textContent = show(dev.dsc(E + 4), v(4)).join(" "); o.draw(); }));
}
// --- WHEEL : neuf tirettes (eng_wheel.c DRW_REG, drw_level). Celles que bouge un potard en portent la couleur
const REG = "008000000 008400000 800800000 838000000 888000000 888800000 888600006 888000888 800000888 008080800 008765432 006876540 004432000 008888000 858000000 888888888".split(" "), FEET = ["16", "5⅓", "8", "4", "2⅔", "2", "1⅗", "1⅓", "1"];
function wheelBars(A, { dev, tie, q }) {
  const c = COL[dev.sel], v = (k) => dev.val(E + k), lv = (k) => clamp(+REG[v(0)][k] + v(k < 2 ? 1 : k < 4 ? 2 : 3), 0, 8), hue = (k) => q.n === 15 ? K[k < 2 ? 1 : k < 4 ? 2 : 3] : c, o = board(A, (x, w, h) => {
    const s = w / 9, b = h - 20; for (let k = 0; k < 9; k++) { const l = k === 8 && v(4) ? 0 : lv(k), X = k * s, W = s - 5; x.fillStyle = LOW; x.fillRect(X + W / 2 - 2, 0, 4, b); x.fillStyle = hue(k); x.fillRect(X, 0, W, Math.max(3, l / 8 * b)); x.fillStyle = l ? INK : DIM; x.fillText(FEET[k], X + W / 2, h - 4); if (l && l / 8 * b > 20) { x.fillStyle = "#000"; x.fillText(l, X + W / 2, l / 8 * b - 6); } }
  });
  [0, 1, 2, 3, 4].forEach((k) => tie(E + k, () => { o.cap.textContent = dev.dsc(E).names[v(0)]; o.sub.textContent = v(4) ? "percussion : 1′ muette" : "tirettes"; o.draw(); }));
}
// --- SAMPLE et SLICE : la matière elle-même, calculée par twin.js
const shape = (x, m, w, h, c, a = 0, b = 1) => { const n = m.lo.length, y = h / 2, pk = m.peak, i0 = Math.floor(a * n), i1 = Math.ceil(b * n); x.beginPath(); for (let i = i0; i < i1; i++) x.lineTo((i / n - a) / (b - a) * w, y - m.hi[i] / pk * (y - 2) - .75); for (let i = i1 - 1; i >= i0; i--) x.lineTo((i / n - a) / (b - a) * w, y - m.lo[i] / pk * (y - 2) + .75); x.fillStyle = c; x.fill(); };
const own = (o, m) => { if (m?.peak < .002) { o.sub.textContent = "ton sample reste dans le FM-1"; return true; } return false; };
function sample(A, { dev, tie, on }) {
  const c = COL[dev.sel], v = (k) => dev.val(E + k); let m = null; const o = board(A, (x, w, h) => { x.fillStyle = LOW; x.fillRect(0, h / 2 - .5, w, 1); if (m && m.peak >= .002) shape(x, m, w, h, c); });
  const f = () => { o.cap.textContent = dev.dsc(E).names[v(0)] ?? ""; o.sub.textContent = m ? `${m.sec.toFixed(2).replace(".", ",")} s${v(3) ? ", en boucle" : ""}` : ""; own(o, m); o.draw(); }; tie(E + 3, f);
  const get = () => { material((r) => { m = r; f(); }, dev); }; tie(E, get); on("note", get);
}
// où commencent les tranches (AUTO : ce que Skiff a trouvé dans ses deux boucles)
const AUTO = { BREAK: [0, .0631, .1313, .1894, .2554, .3142, .4376, .5631, .6291, .6893, .8127, .9375], FUNK: [0, .1389, .2621, .5043, .7538], PIANO: [0] };
const cuts = (dev) => { const d = dev.val(E + 1), s = dev.dsc(E).names[dev.val(E)]; return d < 4 ? Array.from({ length: 4 << d }, (_, i) => i / (4 << d)) : AUTO[s] || null; };
export const sliceName = (dev, i) => i >= dev.slN ? "END" : String(i + 1);
function slices(A, { dev, tie, on }) {
  const c = COL[dev.sel]; let m = null, l = null; const o = board(A, (x, w, h) => {
    const b = h - 26, j = dev.slice, at = l || [0], [p, q] = j < at.length ? [at[j], at[j + 1] ?? 1] : [1, 1]; x.fillStyle = LOW; x.fillRect(p * w, 0, (q - p) * w, b); if (m && m.peak >= .002) { shape(x, m, w, b, c + "88"); if (q > p) { x.save(); x.beginPath(); x.rect(p * w, 0, (q - p) * w, b); x.clip(); shape(x, m, w, b, c); x.restore(); } }
    for (const [i, u] of [...at, 1].entries()) { const s = i === j; x.fillStyle = s ? K[0] : "#ffffff55"; x.fillRect(clamp(u * w - (s ? 1.5 : .5), 0, w - (s ? 3 : 1)), 0, s ? 3 : 1, b + (s ? 6 : 0)); } if (l) { x.fillStyle = K[0]; const X = p * w; x.textAlign = X > w - 40 ? "right" : "left"; x.fillText(sliceName(dev, j), X, h - 4); }
  }, "tap");
  const f = () => { l = cuts(dev); if (l) dev.slN = l.length; o.cap.textContent = l ? `${l.length} tranches` : "Tranches"; const [a, b] = l && dev.slice < l.length ? [l[dev.slice], l[dev.slice + 1] ?? 1] : [0, 0]; o.sub.textContent = m && b ? `${((b - a) * m.sec).toFixed(3).replace(".", ",")} s` : ""; if (!own(o, m) && !l) o.sub.textContent = "placées à la main"; o.draw(); };
  const get = () => { material((r) => { m = r; f(); }, dev); }; tie(E, get); tie(E + 1, f); on("slice", f);
  o.B.onclick = (e) => { if (!l) return; const r = o.cv.getBoundingClientRect(), u = (e.clientX - r.left) / r.width; let i = l.length - 1; while (i > 0 && l[i] > u) i--; dev.sliceTo(i); };
}

// --- les voix. Combien par moteur (engine_t.poly) ; UNI s'arrête à huit
const NV = { 5: 4, 8: 3, 9: 3, 12: 6, 13: 8 }, nv = (e) => NV[e] || 16, alloc = Array.from({ length: 6 }, () => ({ v: [], rr: 0, eng: -1 })); let voiceDraw = null;
export function vizNote(dev, { t, n, v }) {
  const a = alloc[t], p = dev?.t[t]?.p; if (!a || !p) return; const N = nv(dev.t[t].eng); if (a.eng !== dev.t[t].eng) { a.eng = dev.t[t].eng; a.v = []; a.rr = 0; }
  if (!v) { for (let i = 0; i < N; i++) if (a.v[i]?.n === n) a.v[i] = { ...a.v[i], n: null }; }
  else if (p[P.VOICE]) a.v[0] = { n, p: n };
  else { let i = a.v.findIndex((q) => q?.n === n); if (i < 0) { const free = [...Array(N).keys()].filter((k) => a.v[k]?.n == null); if (p[43] || p[P.GLIDE]) i = free.sort((x, y) => Math.abs((a.v[x]?.p ?? 1e4) - n) - Math.abs((a.v[y]?.p ?? 1e4) - n))[0] ?? 0; else { i = Array.from({ length: N }, (_, k) => (a.rr + k) % N).find((k) => free.includes(k)) ?? a.rr; a.rr = (i + 1) % N; } } a.v[i] = { n, p: n }; }
  if (t === dev.sel) voiceDraw?.();
}
const SAYS = [["Poly", "une voix par note"], ["Mono", "une voix, chaque note réattaque"], ["Legato", "une voix, sans réattaque"], ["Unisson", "plusieurs voix, une note"]];
function voice(A, { dev, tie }) {
  const c = COL[dev.sel], g = () => dev.val(P.GLIDE), o = board(A, (x, w, h) => {
    const b = h - 24, y0 = b * .82, y1 = b * .14, X = w * .4, G = g() ? w * .03 + g() / 127 * w * .42 : 0, T = clamp(h * .07, 7, 12); x.fillStyle = DIM; x.fillRect(0, y0 - T / 2, X, T); x.lineCap = "butt"; x.beginPath(); x.moveTo(X, y0); x.lineTo(X + G, y1); x.lineWidth = G ? 4 : 2; x.strokeStyle = K[1]; x.stroke(); x.fillStyle = c; x.fillRect(X + G, y1 - T / 2, w - X - G, T);
    x.fillStyle = G ? K[1] : DIM; if (G) x.fillRect(X, b, G, 2); x.fillText(G ? show(dev.dsc(P.GLIDE), g()).join(" ") : "sans glide", X + G / 2, h - 5);
  });
  [P.VOICE, P.GLIDE].forEach((k) => tie(k, () => { [o.cap.textContent, o.sub.textContent] = SAYS[dev.val(P.VOICE) & 3]; o.draw(); }));
}
function voice2(A, { dev, tie }) {
  const c = COL[dev.sel], v = (k) => dev.val(k), t = dev.sel, o = board(A, (x, w, h) => {
    const uni = v(P.VOICE) === 3, N = Math.min(nv(dev.t[t].eng), uni ? 8 : 16), row = Math.min(N, 8), rows = Math.ceil(N / 8), s = (w + 4) / row, low = 34, H = Math.min((h - low - 10) / rows - 4, 44), a = alloc[t].eng === dev.t[t].eng ? alloc[t] : { v: [], rr: 0 }, lit = (i) => uni ? a.v[0]?.n != null : a.v[i]?.n != null, rot = !v(P.VOICE) && !v(43) && !v(P.GLIDE);
    for (let i = 0; i < N; i++) { const X = i % row * s, Y = Math.floor(i / row) * (H + 4) + 1; x.fillStyle = lit(i) ? c : LOW; x.fillRect(X, Y, s - 4, H); if (rot && i === a.rr % N) { x.strokeStyle = INK; x.lineWidth = 2; x.lineJoin = "miter"; x.strokeRect(X + 1, Y + 1, s - 6, H - 2); } x.fillStyle = lit(i) ? "#000" : "#b9beb8"; x.fillText(i + 1, X + (s - 4) / 2, Y + H / 2 + 5); }
    // l'écart des voix d'UNI
    const m = h - low / 2; x.textAlign = "left"; x.fillStyle = uni ? K[1] : DIM; x.fillText(uni ? "Detune" : "Detune : UNI seulement", 0, m + 5); const X = uni ? 58 : 158; for (let i = 0; i < (uni ? N : 1); i++) { let k = 2 * i - (uni ? N - 1 : 0); if (uni && N > 1 && N < 8) k *= 7 / (N - 1); x.fillRect(X, m + k * v(44) / 127 * (low / 2 - 3) / 7 - .75, w - X, 1.5); }
  });
  const f = () => { const m = v(P.VOICE), N = Math.min(nv(dev.t[t].eng), 16), a = alloc[t].eng === dev.t[t].eng ? alloc[t].v : [], n = a.slice(0, N).filter((y) => y?.n != null).length; o.cap.textContent = m === 3 ? `${Math.min(N, 8)} voix pour une note` : m ? "1 note à la fois" : `${n} / ${N} notes`; o.sub.textContent = m || v(43) || v(P.GLIDE) ? "" : "case encadrée : la prochaine"; o.draw(); };
  [P.VOICE, P.GLIDE, 43, 44].forEach((k) => tie(k, f)); voiceDraw = f;
}

// --- les batteries : un curseur par voie ; toucher ou tirer de côté la choisit
function lanes(A, { dev, tie, q }) {
  const c = COL[dev.sel], pan = q.n === 21, p = (a, i) => dev.val(a + i), o = board(A, (x, w, h) => {
    const s = w / 8, b = h - (pan ? 46 : 26); for (let i = 0; i < 8; i++) { const on = i === dev.lane, X = i * s, m = X + s / 2 - 2, W = s - 4, l = p(LANE.lvl, i) / 127; x.fillStyle = LOW; x.fillRect(X, 0, W, b); x.fillStyle = on ? c : c + "77"; x.fillRect(X, b - l * b, W, Math.max(2, l * b));
      if (pan) { const g = p(LANE.pan, i), Y = b + 11; x.fillStyle = LOW; x.fillRect(X, Y - 1, W, 2); x.fillStyle = on ? K[2] : INK; x.fillRect(m + g / 64 * (W / 2 - 3) - 3, Y - 6, 6, 12); }
      if (on) { x.fillStyle = K[0]; x.fillRect(X, h - 21, W, 21); } x.fillStyle = on ? "#000" : DIM; x.fillText(LN[i], m, h - 6); }
  }, "tap");
  const f = () => { o.cap.textContent = FULL[dev.lane]; const g = p(LANE.pan, dev.lane); o.sub.textContent = show(dev.dsc(LANE.lvl + dev.lane), p(LANE.lvl, dev.lane)).join("") + (pan ? `, ${g ? `${g < 0 ? "gauche" : "droite"} ${Math.abs(g)}` : "centre"}` : ""); o.draw(); };
  for (let i = 0; i < 8; i++) { tie(LANE.lvl + i, f); if (pan) tie(LANE.pan + i, f); } o.B.onclick = (e) => { const r = o.cv.getBoundingClientRect(); dev.pickTo("lane", clamp(Math.floor((e.clientX - r.left) / r.width * 8), 0, 7)).catch(() => {}); };
}
// --- DRUM-X, SOUND : les deux couches A et B d'une voie, côte à côte. La bande : ce que tiennent les potards
function sheet(A, { dev, tie, on }) {
  const S = el("div", "dxs"), T = el("div", "dxl"), G = el("div", "dxg"); S.append(T, G); A.append(S); LN.forEach((n, i) => { const b = el("button", "", n); b.setAttribute("aria-label", FULL[i]); b.setAttribute("aria-pressed", dev.lane === i); b.onclick = () => dev.pickTo("lane", i).catch(() => {}); T.append(b); });
  G.innerHTML = '<i></i><i>A</i><i>B</i>' + ["Pitch", "P mod", "Decay", "Noise", "Color"].map((n, i) => `<b data-i="${6 + i} ${11 + i}">${n}</b><u></u><u class="w"></u>`).join("") + '<b data-i="L">Level</b><u></u><s></s><b data-i="1 2 3 4">Mode</b><em></em>';
  const f = () => {
    const k = dev.kit?.[dev.lane]; if (!k) return; const u = G.querySelectorAll("u"), w = kitIds(dev.wins.get(dev.loc?.page) || 0, dev.lane).map((x) => x >= KIT ? String(x - KIT) : "L"), put = (e, v, t) => { e.style.setProperty("--v", v / 127); e.textContent = t ?? v; };
    for (let i = 0; i < 5; i++) { put(u[i * 2], k[6 + i]); put(u[i * 2 + 1], k[11 + i]); } const L = LANE.lvl + dev.lane; put(u[10], dev.val(L), show(dev.dsc(L), dev.val(L)).join("")); const nm = (i) => dev.dsc(KIT + i).names[k[i]].toLowerCase();
    G.querySelector("s").textContent = `Drive ${nm(5)}`; G.querySelector("em").textContent = `${nm(1)}, ${nm(2)}, snap ${nm(3)}, p mod ${nm(4)}`; G.querySelectorAll("b").forEach((b) => b.classList.toggle("on", b.dataset.i.split(" ").some((i) => w.includes(i))));
  };
  on("kit", f); tie(LANE.lvl + dev.lane, f); if (!dev.kit) dev.readKit().catch(() => {});
}

// le dessin de la page q ; rien si c'est l'onde (là où le FM-1 montre son oscilloscope)
export function engViz(A, o) {
  voiceDraw = null; const e = o.dev.t[o.dev.sel].eng, n = o.q.n, ed = n === 15 || n === 16;
  const f = n === 29 ? voice : n === 30 ? voice2 : n === 19 || n === 21 ? lanes : n === 20 ? sheet : n === 22 ? slices : ed && e === 0 ? n === 15 ? osc : filter : ed && e === 7 ? wheelBars : ed && e === 4 ? sample : null;
  if (!f) return false; f(A, o); return true;
}
