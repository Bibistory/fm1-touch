// SPDX-License-Identifier: GPL-3.0-only
// Mix : le dessin à gauche des potards, un par page de GLO, d'après ceux du petit écran du FM-1 (ui_pgraph.c de Skiff).
// Chaque trait a la couleur du potard qui le change ; le son direct est en blanc.
import { G, show } from "./skiff.js";
const K = ["#a97cff", "#ff5fae", "#ffd21f", "#ff7a1a"], INK = "#f6f4ec", DIM = "#a3aaa4", LINE = "#ffffff38", DMODE = G + 27;
const TAP = [24, 12, 6, 3, 8, 4, 48, 96, 192, 384, 18, 9, 36];       // DTIME, en sixièmes de double croche (ui_pgraph.c DLY_6TH)

export function buildViz(dev, { el, pick }) {
  const Z = el("div", "t vz", "<canvas></canvas>"), cv = Z.firstChild, M = el("div", "vm"); let page = 1, raf = 0, x, W, H;
  if (dev.dsc(DMODE)) { M.append(el("b", "", "MODE")); pick(M, DMODE, 3); Z.append(M); }
  const v = (i) => dev.val(G + i), txt = (i) => show(dev.dsc(G + i), v(i)).filter(Boolean).join(" ");
  const text = (s, X, Y, c, al = "left") => { x.fillStyle = c; x.textAlign = al; x.fillText(s, X, Y); }, box = (X, Y, w, h, c) => { x.fillStyle = c; x.fillRect(X, Y, w, h); };
  const line = (p, w, c, dash = []) => { x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.lineWidth = w; x.strokeStyle = c; x.setLineDash(dash); x.stroke(); x.setLineDash([]); };
  // le coup direct, puis un écho tous les TIME : le premier haut comme MIX, chacun plus bas selon FEEDBACK, plus ou moins clair selon COLOR
  const delay = () => {
    const tap = TAP[v(4)] || 12, win = Math.max(96, tap * 4), u = win > 96 ? 96 : 24, n = win / u, L = 14, w = W - 28, base = H - 26, top = 66, h1 = base - top, X = (s) => L + s * w / win, bw = Math.max(3, Math.min(16, X(tap) - L - 4));
    for (let i = 0; i < n; i++) { box(X(i * u), base + 3, 2, 5, DIM); if (n <= 8 || i % 4 === 0) text(String(i + 1), X(i * u), H - 5, DIM); }
    box(L, top, bw, h1, INK); let h = v(7) / 127; const e = []; for (let i = 1; X(i * tap) + bw <= W - 6 && h > .012 && i < 40; i++, h *= v(5) * 230 / 32768) e.push([X(i * tap), base - h * h1]);
    x.globalAlpha = .3 + .7 * v(6) / 127; for (const [a, y] of e) box(a, y, bw, base - y, K[2]); x.globalAlpha = 1;
    if (e.length) { line(e.map(([a, y]) => [a + bw / 2, y]), 3, K[1], [6, 5]); box(e[0][0] - 2, e[0][1] - 3, bw + 4, 6, K[3]); }
    const a = L + bw / 2, b = Math.min(W - 10, X(tap) + bw / 2); line([[a, 60], [a, 54], [b, 54], [b, 60]], 3, K[0]); text(txt(4), b + 7 > W - 40 ? b - 7 : b + 7, 60, K[0], b + 7 > W - 40 ? "right" : "left");
  };
  // les premières réflexions, puis la queue : SIZE sa longueur, DAMP ce qu'il lui enlève en haut, SPRING son ressort
  const reverb = () => {
    const ty = v(24), base = H - 12, top = 44, h = base - top, L = 14, T = L + 38, w = W - T - 12, len = (40 + v(8) * 144 / 127) * (ty === 2 ? 2 : 1), dim = (20 + v(9) * 60 / 127) / 100;
    [84, 60, 72, 46, 52].forEach((e, i) => box(L + i * 7, base - h * e / 84, 4, h * e / 84, INK));
    for (let i = 0; i <= w; i++) { const a = h * (1 - 3 / len) ** (i * 184 / w), f = 1 - .6 * i / w; x.globalAlpha = f * .4; box(T + i, base - a, 1.3, a * dim, K[2]); x.globalAlpha = f; box(T + i, base - a * (1 - dim), 1.3, a * (1 - dim), K[1]); } x.globalAlpha = 1;
    text(txt(24), L, 26, K[0]); if (ty === 1) line(Array.from({ length: W - 86 }, (_, i) => [72 + i, 21 + 6 * Math.sin(i * .36)]), 2.5, K[0]);
  };
  // FLANGER et PHASER : ce qui passe, du grave à l'aigu (ui_pgraph.c pg_cho_resp)
  const resp = (m, i, d, f) => { if (m === 1) { const c = Math.abs(Math.cos(i / 216 * Math.PI * (4 + Math.floor(d * 6 / 127)))); return (c * (127 - f) + c ** 4 * f) / 127 * (127 + f) / 127; } let h = 1; for (const k of [66, 150]) { const a = i - k, w = 10 + d / 8, r = a - (a < 0 ? -2 : 2) * w; h += -.92 * w * w / (w * w + a * a) + f / 256 * w * w / (w * w + r * r); } return Math.max(0, h); };
  const chorus = () => {
    const m = v(25), d = v(11), f = v(26), L = 14, w = W - 28, n = 120, P = (g) => Array.from({ length: n + 1 }, (_, i) => [L + i * w / n, g(i / n)]);
    text(txt(25), L, 26, K[2]);
    if (m) { const base = H - 34, h = (base - 44) / 2, y = (t) => base - resp(m, t * 216, d, f) * h, p = P(y); x.beginPath(); x.moveTo(L, base); p.forEach(([a, b]) => x.lineTo(a, b)); x.lineTo(W - 14, base); x.fillStyle = K[1] + "38"; x.fill(); box(L, base - h, w, 2, LINE); line(p, 4, K[1]); text("grave", L, H - 12, DIM); text("aigu", W - 14, H - 12, DIM, "right"); if (f) text("feedback " + txt(26), W - 14, 26, K[3], "right"); return; }
    const c = H / 2 + 10, A = d / 127 * (H / 2 - 46), cy = 1 + v(10) * 5 / 127, B = A * f / 127; line([[L, c], [W - 14, c]], 3, INK);
    if (f) line(P((t) => c - B * Math.sin(2 * Math.PI * (t * cy - .1875))), 3, K[3], [5, 5]); line(P((t) => c - A * Math.sin(2 * Math.PI * t * cy)), 5, K[1]);
    const e = L + w / cy; line([[L, H - 26], [L, H - 20], [e, H - 20], [e, H - 26]], 3, K[0]); text(txt(10), W - 14, 26, K[0], "right");
  };
  // une mesure : les temps en blanc, les contretemps retardés par SWING, un repère où ils tomberaient tout droit
  const global = () => {
    const sw = v(1), L = 14, c = (W - 28) / 16, bw = Math.max(5, c * .56), base = H - 30, h = base - 84, now = dev.playing && dev.tick !== null ? Math.floor(dev.tick / 6) % 16 : -1;
    text(String(v(0)), L, 44, K[0]); const bx = L + x.measureText(String(v(0))).width + 6; x.font = '600 17px "Barlow Condensed",sans-serif'; text("BPM", bx, 44, DIM); text(`SWING ${50 + Math.floor(sw / 5)}:${50 - Math.floor(sw / 5)}`, W - 14, 44, K[1], "right");
    for (let i = 0; i < 16; i++) { const X = L + i * c, a = i % 4 ? i % 2 ? 40 : 52 : 74, o = i % 2; if (o) box(X, base + 4, bw, 3, DIM); box(X + (o ? sw * .052 * c / 13 : 0), base - h * a / 74, bw, h * a / 74, i === now ? K[3] : o ? K[1] : i % 4 ? K[0] : INK); if (i % 4 === 0) text(String(i / 4 + 1), X, H - 8, DIM); }
  };
  const show1 = () => {
    raf = 0; if (!Z.isConnected) return; const d = devicePixelRatio || 1, r = cv.getBoundingClientRect(), w = Math.floor(r.width), h = Math.floor(r.height); if (w < 40 || h < 40) return; if (w !== W || h !== H) { W = w; H = h; cv.width = w * d; cv.height = h * d; }
    x = cv.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H); x.lineJoin = x.lineCap = "round"; x.font = `600 ${page === 4 ? 40 : 17}px "Barlow Condensed",sans-serif`; [delay, reverb, chorus, global][page - 1]();
  };
  const f = () => { raf ||= requestAnimationFrame(show1); }; new ResizeObserver(f).observe(Z);
  return { el: Z, f, to: (i) => { page = i; Z.dataset.page = i; M.hidden = i !== 1; f(); } };
}
