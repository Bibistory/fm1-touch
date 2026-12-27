// SPDX-License-Identifier: GPL-3.0-only
// Engine sur une piste FM6 : le bandeau du haut. À gauche le schéma de l'algorithme, puis les six opérateurs à toucher (le
// potard PRESETS), à droite ce que règle la page : enveloppes, niveau au clavier, hauteur, vibrato, ou les 32 algorithmes.
import { E, FM } from "./skiff.js";
import { I, RATIOS, at, chart, feeders, keyLevel, played, sim, wobble } from "./fm6.js";
const K = ["#a97cff", "#ff5fae", "#ffd21f", "#ff7a1a"], INK = "#f6f4ec", DIM = "#a3aaa4", OPC = ["#4c9bff", "#8bdc65", "#35d0e6", "#a9bccb", "#2fbf87", "#c3e8f2"], cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
// du sinus pur (bleu) au plus fort de la FM (rouge)
const heat = (h) => { const a = [40, 96, 232], b = [196, 70, 170], c = [255, 52, 40], [x, y, t] = h < .5 ? [a, b, h * 2] : [b, c, h * 2 - 1]; return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join()})`; };
const secs = (b) => b < 138 ? Math.max(1, Math.round(b / 1.378)) + " ms" : (b / 1378).toFixed(b < 1378 ? 2 : 1).replace(".", ",") + " s";
export const algPic = (a, o) => chart(a, o);

// g : "to" "en" "ke" "al" "pi" "lf", ou null sur les deux pages de macros
export function buildFm(R, { dev, el, drag, paint, g, active, open }) {
  const Z = el("div", "fms" + (g === "al" ? " alg32" : "")), map = el("div", "t algm"), ops = el("div", "ops"), V = el("div", "t cur", g === "al" ? "" : "<canvas></canvas><b></b><small></small>"); Z.append(map, ops, V); R.prepend(Z);
  const p = () => dev.fm[dev.sel], macros = () => dev.t[dev.sel].p.slice(dev.pe, dev.pe + 8), set = (i, v) => dev.set(FM + i, v);
  const bs = [0, 1, 2, 3, 4, 5].map((k) => { const b = el("button", "", `<b>${k + 1}</b><span></span><i></i>`); b.onclick = () => { dev.opTo(k); if (!g) open("Tone"); }; ops.append(b); return b; });
  const al = g === "al" ? Array.from({ length: 32 }, (_, a) => { const b = el("button", "", `<span>${a + 1}</span>${chart(a, { mini: 1 })}`); b.setAttribute("aria-label", `Algorithme ${a + 1}`); b.onclick = () => set(I.AL, a); V.append(b); return b; }) : null;
  const cv = V.querySelector("canvas"), cap = V.querySelector("b"), note = V.querySelector("small"); let S = null, P = null, W = 0, H = 0, x = null, raf = 0, hd = [], wx = () => 0;

  const line = (f, w, c, dash) => { x.beginPath(); for (let i = 0; i <= W; i += 2) i ? x.lineTo(i, f(i)) : x.moveTo(i, f(i)); x.lineWidth = w; x.strokeStyle = c; x.setLineDash(dash || []); x.stroke(); x.setLineDash([]); };
  // l'axe du temps : la note tenue puis relâchée, chacune en log, pour que l'attaque ait de la place
  const axis = () => { const a = Math.round(W * .73), lg = (b) => Math.log2(b + 27.6) - Math.log2(27.6), h = S.held, r = S.n - h; wx = (b) => b <= h ? a * lg(b) / lg(h) : a + (W - a) * lg(b - h) / lg(r); return { a, col: Array.from({ length: W + 1 }, (_, i) => Math.min(S.n, Math.round(i <= a ? 27.6 * 2 ** (i / a * lg(h)) - 27.6 : h + 27.6 * 2 ** ((i - a) / (W - a) * lg(r)) - 27.6))) }; };
  const Y = (v) => 6 + (H - 12) * cl(15 - v, 0, 10) / 10, lvl = (k, b) => S.ln[k][b] / 2 ** 24 + (P.A.car >> k & 1 ? 0 : P.mod);
  // une poignée par étape : à gauche la couleur du potard RATE, à droite celle du potard LEVEL, sur la page que le FM-1 contrôle
  const handles = (k, y, w) => { hd = []; S.end[k].forEach((b, s) => { const X = cl(wx(b), 9, W - 9), yy = cl(y(S.ln[k][b] / 2 ** 24), 9, H - 9), on = s >> 1 === w, q = (s & 1) * 2; hd.push([X, yy, s]); x.beginPath(); x.arc(X, yy, 10, 0, 7); x.fillStyle = "#0c0c0c"; x.fill(); for (const [i, a] of [[0, .5], [1, -.5]]) { x.beginPath(); x.arc(X, yy, 7.5, a * Math.PI, (a + 1) * Math.PI); x.fillStyle = on ? K[q + i] : i ? DIM : "#7a807b"; x.fill(); } }); };
  const envs = () => {
    S = sim(P); const { a, col } = axis(), sel = dev.fop, car = (k) => P.A.car >> k & 1, live = (k) => P.live >> k & 1; x.fillStyle = "#ffffff30"; for (let y = 4; y < H; y += 8) x.fillRect(a, y, 1, 4);
    const order = [0, 1, 2, 3, 4, 5].filter(live).sort((i, j) => (i === sel) - (j === sel) || car(i) - car(j)); let best = 0, bb = 0;
    for (const k of order) {
      if (!car(k)) { if (k === sel) line((i) => Y(lvl(k, col[i])), 7, "#0c0c0c"); x.globalAlpha = k === sel ? 1 : .55; line((i) => Y(lvl(k, col[i])), k === sel ? 4 : 2, k === sel ? INK : OPC[k], k === sel ? null : [5, 4]); x.globalAlpha = 1; continue; }
      const fed = feeders(P.A, k), f = P.A.fb; line((i) => Y(lvl(k, col[i])), k === sel ? 11 : 8, "#0c0c0c"); if (k === sel) line((i) => Y(lvl(k, col[i])), 9, INK);
      for (let i = 0; i < W; i += 2) {
        let h = 0; for (let j = 0; j < 6; j++) if (fed >> j & 1 && live(j)) h = Math.max(h, cl((lvl(j, col[i]) - 5) / 10)); if (P.fb && live(f) && (f === k || fed >> f & 1)) h = Math.max(h, cl((lvl(f, col[i]) - 5) / 10) * P.fb / 7); if (lvl(k, col[i]) > 6 && h > best) { best = h; bb = col[i]; }
        x.beginPath(); x.moveTo(i, Y(lvl(k, col[i]))); x.lineTo(i + 2.5, Y(lvl(k, col[Math.min(W, i + 2)]))); x.lineWidth = 5; x.strokeStyle = heat(Math.sqrt(h)); x.stroke();
      }
    }
    hd = []; if (live(sel) && (g === "en" || g === "to")) handles(sel, (v) => Y(v + (car(sel) ? 0 : P.mod)), g === "en" ? active().win - 1 : -1);
    cap.textContent = !live(sel) && g ? `OP${sel + 1} muet : OUTPUT à 0` : !(P.A.car & P.live) ? "aucune porteuse ne sonne" : best ? `le plus brillant à ${secs(bb)}` : "sinus pur, sans FM"; note.textContent = secs(S.n);
  };
  const keysG = () => {
    const o = at(dev.fop), q = p(), z = H * .24, y = (n) => z + (H - z - 16) * cl(-keyLevel(n, q, o) * .75, -10, 48) / 48, X = (n) => (n - 21) / 87 * W, br = q[o + 8] + 21; x.fillStyle = "#ffffff30"; x.fillRect(0, z, W, 1);
    for (let n = 24; n < 108; n += 12) { x.fillStyle = n / 12 & 1 ? "#2c2c2c" : "#444"; x.fillRect(X(n), H - 7, X(n + 12) - X(n) - 2, 5); } x.fillStyle = K[0]; for (let i = 0; i < H - 8; i += 7) x.fillRect(X(Math.min(108, br)), i, 2, 4);
    for (const [a, b, c] of [[21, Math.min(108, br), K[1]], [Math.min(108, br), 108, K[2]]]) { x.beginPath(); for (let n = a; n <= b; n++) n === a ? x.moveTo(X(n), y(n)) : x.lineTo(X(n), y(n)); x.lineWidth = 4; x.strokeStyle = active().win === 3 ? c : INK; x.stroke(); }
    const d = (n) => { const v = -Math.round(-keyLevel(n, q, o) * .75); return (v > 0 ? "+" : "") + v + " dB"; }; cap.textContent = `OP${dev.fop + 1} au clavier`; note.textContent = `C2 ${d(36)} · C7 ${d(96)}`;
  };
  const range = (m) => [.1, .25, .5, 1, 2, 4, 12, 24, 48].find((r) => r >= m) || 48;
  const mid = () => { x.fillStyle = "#ffffff40"; x.fillRect(0, H / 2, W, 1); };
  const pitch = () => {
    S = sim(P); const { a, col } = axis(), v = S.ln[6].map((q) => q / 2 ** 24 * 12), m = Math.max(...v.map(Math.abs)), r = range(m), y = (s) => H / 2 - s / r * (H / 2 - 9); x.fillStyle = "#ffffff30"; for (let q = 4; q < H; q += 8) x.fillRect(a, q, 1, 4); mid();
    line((i) => y(v[col[i]]), 4, INK); hd = []; handles(6, (q) => y(q * 12), active().win - 1); cap.textContent = m ? `hauteur, ± ${String(r).replace(".", ",")} st` : "la hauteur ne bouge pas"; note.textContent = secs(S.n);
  };
  const lfo = () => {
    const o = wobble(P.q, W + 1), m = Math.max(...o.r.map((q) => Math.abs(q[0]))), r = range(m); mid(); x.beginPath(); o.r.forEach(([, t], i) => i ? x.lineTo(i, 4 + t * (H - 8)) : x.moveTo(i, 4)); x.lineTo(W, 0); x.lineTo(0, 0); x.fillStyle = K[2] + "50"; if (o.amd) x.fill();
    line((i) => H / 2 - (o.r[Math.min(i, o.r.length - 1)][0] / r) * (H / 2 - 8), 4, o.pmd && m ? INK : "#666"); cap.textContent = !(o.pmd && m) && !o.amd ? "VIBRATO et TREMOLO à 0 : ne s'entend pas" : [o.pmd && m ? `vibrato ± ${String(r).replace(".", ",")} st` : "", o.amd ? "trémolo en jaune" : ""].filter(Boolean).join(" · "); note.textContent = "2 s";
  };
  const show = () => {
    raf = 0; const q = p(); if (!q || !Z.isConnected) return; P = played(q, macros()); Z.dataset.op = dev.fop; Z.dataset.alg = P.a + 1; map.innerHTML = `<b>ALGO ${P.a + 1}</b>` + chart(P.a, { sel: g ? dev.fop : -1, on: P.live, fb: P.fb });
    bs.forEach((b, k) => { const o = at(k), c = P.A.car >> k & 1; b.setAttribute("aria-pressed", !!g && k === dev.fop); b.classList.toggle("ca", !!c); b.classList.toggle("z", !(P.live >> k & 1)); b.children[1].textContent = RATIOS[q[o + I.MODE] ? 32 + (q[o + I.FC] & 3) : q[o + I.FC]]; b.style.setProperty("--v", q[o + I.OL] / 99); b.setAttribute("aria-label", `Opérateur ${k + 1}, ${c ? "porteuse" : "modulateur"}`); });
    if (al) return al.forEach((b, a) => b.setAttribute("aria-pressed", a === P.a));
    const r = V.getBoundingClientRect(), d = devicePixelRatio || 1; if (W !== Math.floor(r.width) || H !== Math.floor(r.height)) { W = Math.floor(r.width); H = Math.floor(r.height); cv.width = W * d; cv.height = H * d; } if (W < 9) return; x = cv.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H); x.lineJoin = x.lineCap = "round";
    if (g === "ke") keysG(); else if (g === "pi") pitch(); else if (g === "lf") lfo(); else envs();
  };
  const f = () => { raf ||= requestAnimationFrame(show); };
  // tirer une poignée : à gauche plus vite, à droite plus lent ; en haut, en bas le niveau
  if (g === "en" || g === "pi") { let s = null, b = 0; V.classList.add("grab");
    drag(V, () => s === null ? [0, 0] : [dev.val(FM + b + s), dev.val(FM + b + 4 + s)], (v, dx, dy) => { if (s === null) return; set(b + s, v[0] - dx * 110); set(b + 4 + s, v[1] + dy * 99); }, { down: (ev, r) => { const X = ev.clientX - r.left, yy = ev.clientY - r.top, n = [...hd].sort((i, j) => Math.hypot(i[0] - X, i[1] - yy) - Math.hypot(j[0] - X, j[1] - yy))[0]; s = n ? n[2] : null; b = g === "pi" ? 126 : at(dev.fop); if (s !== null) open((g === "pi" ? "Pitch " : "Env ") + ((s >> 1) + 1), 1); } }); }
  paint.set("fm", f); f(); return f;
}
