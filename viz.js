// SPDX-License-Identifier: GPL-3.0-only
// Mix, FX et Scale : le dessin à gauche des potards, un par page de GLO, de FX ou de SCL, d'après ceux du petit écran du FM-1 (ui_pgraph.c de Skiff).
// Chaque trait a la couleur du potard qui le change ; le son direct est en blanc.
import { BEATS, SCALE, SL_PAT, chordName, chordOf, explain, nameOf } from "./deck.js";
import { COL, G, P, isDrum, laneOf, show } from "./skiff.js";
import { CUTOFF_HZ } from "./tables.js";
// la version 2 (v2/) a sa police et son fond
const V2 = !!globalThis.FM1_FACE, FACE = globalThis.FM1_FACE || '"Barlow Condensed"', WIDE = globalThis.FM1_FACE ? "semi-condensed " : "", GROUND = globalThis.FM1_GROUND || "#1c1c1c";
const K = ["#a97cff", "#ff5fae", "#ffd21f", "#ff7a1a"], INK = "#f6f4ec", DIM = "#a3aaa4", LINE = "#ffffff38", DMODE = G + 27;
const TAP = [24, 12, 6, 3, 8, 4, 48, 96, 192, 384, 18, 9, 36];       // DTIME, en sixièmes de double croche (ui_pgraph.c DLY_6TH)

// une voix à pleine échelle vaut 1. Les formes de DRIVE et d'INSERT (fx.c ins_shape) : SOFT HARD FOLD FUZZ CRUSH
const cl = (v, a, b) => Math.min(b, Math.max(a, v)), clip = (ty, y, st) => ty === 1 ? Math.tanh(y) : ty === 2 ? cl(y, -.732, .732) : ty === 3 ? 1.5 * (.5 - Math.abs(((y + .5) % 2 + 2) % 2 - 1)) : ty === 4 ? y > 0 ? Math.min(y, .61) : Math.tanh(y) / 2 : ty === 5 ? Math.round(y / st) * st : y;
// deux périodes d'un sinus de 88 échantillons à travers f, tenu hold échantillons, puis le passe-bas à deux pôles k (ui_pgraph.c pg_drive_wave)
const through = (f, hold, k) => { const o = []; let h = 0, a = 0, b = 0; for (let i = 0; i < 264; i++) { if (i % hold === 0) h = f(.75 * Math.sin(i / 44 * Math.PI)); a += (h - a) * k; b += (a - b) * k; if (i >= 88) o.push(b); } return o; };
const lpk = (v) => { const g = Math.tan(Math.PI * Math.min(CUTOFF_HZ[v & 127], 20000) / 44100); return Math.min(1, 2 * g / (1 + g)); }, HOLD = [64, 48, 40, 32, 24, 20, 16, 12, 10, 8, 6, 5, 4, 3, 2, 1], TICKS = [24, 12, 6, 3, 8, 4, 48, 96, 192, 384];

const KEY = [];                             // par piste, la dernière touche dont l'accord est connu
const NN = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], BK = [1, 3, 6, 8, 10], OFFC = "#3a3f3b";
// kind : "fx" ou "scl", les pages de FX ou de Scale, dont les potards règlent la piste choisie ; rien : celles de GLO
export function buildViz(dev, { el, pick }, kind) {
  const fx = kind === "fx";
  const Z = el("div", "t vz", "<canvas></canvas>"), cv = Z.firstChild, M = el("div", "vm"); let page = 1, raf = 0, x, W, H;
  if (dev.dsc(DMODE)) { M.append(el("b", "", "MODE")); pick(M, DMODE, 3); Z.append(M); }
  const v = (i) => dev.val(G + i), txt = (i) => show(dev.dsc(G + i), v(i)).filter(Boolean).join(" ");
  const text = (s, X, Y, c, al = "left") => { x.fillStyle = c; x.textAlign = al; x.fillText(s, X, Y); }, box = (X, Y, w, h, c) => { x.fillStyle = c; x.fillRect(X, Y, w, h); };
  const line = (p, w, c, dash = []) => { x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.lineWidth = w; x.strokeStyle = c; x.setLineDash(dash); x.stroke(); x.setLineDash([]); };
  const MG = V2 ? 0 : 14;                    // version 2 : les dessins vont d'un bord à l'autre du bloc
  // le coup direct, puis un écho tous les TIME : le premier haut comme MIX, chacun plus bas selon FEEDBACK, plus ou moins clair selon COLOR
  const delay = ([kt, kf, kc, km], am) => {
    const tap = TAP[v(4)] || 12, win = Math.max(96, tap * 4), u = win > 96 ? 96 : 24, n = win / u, L = MG, w = W - 2 * MG, base = H - 26, top = 66, h1 = base - top, X = (s) => L + s * w / win, bw = Math.max(3, Math.min(16, X(tap) - L - 4));
    for (let i = 0; i < n; i++) { box(X(i * u), base + 3, 2, 5, DIM); if (n <= 8 || i % 4 === 0) text(String(i + 1), X(i * u), H - 5, DIM); }
    box(L, top, bw, h1, INK); let h = am; const e = []; for (let i = 1; X(i * tap) + bw <= W - (V2 ? 0 : 6) && h > .012 && i < 40; i++, h *= v(5) * 230 / 32768) e.push([X(i * tap), base - h * h1]);
    x.globalAlpha = .3 + .7 * v(6) / 127; for (const [a, y] of e) box(a, y, bw, base - y, kc); x.globalAlpha = 1;
    if (e.length) { line(e.map(([a, y]) => [a + bw / 2, y]), 3, kf, [6, 5]); box(e[0][0] - 2, e[0][1] - 3, bw + 4, 6, km); }
    const a = L + bw / 2, b = Math.min(W - 10, X(tap) + bw / 2); line([[a, 60], [a, 54], [b, 54], [b, 60]], 3, kt); text(txt(4), b + 7 > W - 40 ? b - 7 : b + 7, 60, kt, b + 7 > W - 40 ? "right" : "left");
  };
  // version 2, page Mix de FX : un coup, et ce que chaque potard lui ajoute, dans sa couleur
  const chain = () => {
    const [d, c, e, r] = [P.DIST, P.CHOR, P.DLY, P.REV].map((i) => Math.sqrt(pv(i) / 127)), tap = TAP[v(4)] || 12, win = Math.max(96, tap * 4), L = MG, w = W - 2 * MG, base = H - (V2 ? 1 : 8), h = base - MG, bw = 15, X = (s) => L + s * w / win;
    x.fillStyle = K[3]; x.globalAlpha = .6; for (let i = 0; i <= w && r; i++) { const a = r * h * .8 * Math.exp(-i / w * (4.5 - v(8) * 3 / 127)); x.fillRect(L + i, base - a, 1.3, a); } x.globalAlpha = 1;
    if (e) for (let i = 1, a = e * h * .85; X(i * tap) + bw <= W - (V2 ? 0 : 6) && a > 2 && i < 40; i++, a *= v(5) * 230 / 32768) box(X(i * tap), base - a, bw, a, K[2]);
    if (c) box(L + bw + 3, base - h * .9 * c, bw * .6, h * .9 * c, K[1]); box(L, base - h, bw, h, INK); if (d) box(L, base - h, bw, h * d, K[0]); box(L, base, w, 1, LINE);
  };
  // les premières réflexions, puis la queue : SIZE sa longueur, DAMP ce qu'il lui enlève en haut, SPRING son ressort
  const reverb = ([kt, ks, kd], am) => {
    const ty = v(24), base = H - (V2 ? 1 : 12), top = 44, h = base - top, L = MG, T = L + 38, w = W - T - (V2 ? 0 : 12), len = (40 + v(8) * 144 / 127) * (ty === 2 ? 2 : 1), dim = (20 + v(9) * 60 / 127) / 100;
    [84, 60, 72, 46, 52].forEach((e, i) => box(L + i * 7, base - h * e / 84, 4, h * e / 84, INK));
    for (let i = 0; i <= w; i++) { const a = am * h * (1 - 3 / len) ** (i * 184 / w), f = 1 - .6 * i / w; x.globalAlpha = f * .4; box(T + i, base - a, 1.3, a * dim, kd); x.globalAlpha = f; box(T + i, base - a * (1 - dim), 1.3, a * (1 - dim), ks); } x.globalAlpha = 1;
    text(txt(24), L, 26, kt); if (ty === 1) line(Array.from({ length: W - 86 }, (_, i) => [72 + i, 21 + 6 * Math.sin(i * .36)]), 2.5, kt);
  };
  // FLANGER et PHASER : ce qui passe, du grave à l'aigu (ui_pgraph.c pg_cho_resp)
  const resp = (m, i, d, f) => { if (m === 1) { const c = Math.abs(Math.cos(i / 216 * Math.PI * (4 + Math.floor(d * 6 / 127)))); return (c * (127 - f) + c ** 4 * f) / 127 * (127 + f) / 127; } let h = 1; for (const k of [66, 150]) { const a = i - k, w = 10 + d / 8, r = a - (a < 0 ? -2 : 2) * w; h += -.92 * w * w / (w * w + a * a) + f / 256 * w * w / (w * w + r * r); } return Math.max(0, h); };
  const chorus = () => {
    const m = v(25), d = v(11), f = v(26), L = MG, w = W - 2 * MG, n = 120, P = (g) => Array.from({ length: n + 1 }, (_, i) => [L + i * w / n, g(i / n)]);
    text(txt(25), L, 26, K[2]);
    if (m) { const base = H - 34, h = (base - 44) / 2, y = (t) => base - resp(m, t * 216, d, f) * h, p = P(y); x.beginPath(); x.moveTo(L, base); p.forEach(([a, b]) => x.lineTo(a, b)); x.lineTo(W - MG, base); x.fillStyle = K[1] + "38"; x.fill(); box(L, base - h, w, 2, LINE); line(p, 4, K[1]); text("grave", L, H - 12, DIM); text("aigu", W - MG, H - 12, DIM, "right"); if (f) text("feedback " + txt(26), W - MG, 26, K[3], "right"); return; }
    const c = H / 2 + 10, A = d / 127 * (H / 2 - 46), cy = 1 + v(10) * 5 / 127, B = A * f / 127; line([[L, c], [W - MG, c]], 3, INK);
    if (f) line(P((t) => c - B * Math.sin(2 * Math.PI * (t * cy - .1875))), 3, K[3], [5, 5]); line(P((t) => c - A * Math.sin(2 * Math.PI * t * cy)), 5, K[1]);
    const e = L + w / cy; line([[L, H - 26], [L, H - 20], [e, H - 20], [e, H - 26]], 3, K[0]); text(txt(10), W - MG, 26, K[0], "right");
  };
  // une mesure : les temps en blanc, les contretemps retardés par SWING, un repère où ils tomberaient tout droit
  const global = () => {
    const sw = v(1), L = MG, c = (W - 2 * MG) / 16, bw = Math.max(5, c * .56), base = H - 30, h = base - 84, now = dev.playing && dev.tick !== null ? Math.floor(dev.tick / 6) % 16 : -1;
    text(String(v(0)), L, 44, K[0]); const bx = L + x.measureText(String(v(0))).width + 6; x.font = `600 ${WIDE}17px ${FACE},sans-serif`; text("BPM", bx, 44, DIM); text(`SWING ${50 + Math.floor(sw / 5)}:${50 - Math.floor(sw / 5)}`, W - MG, 44, K[1], "right");
    for (let i = 0; i < 16; i++) { const X = L + i * c, a = i % 4 ? i % 2 ? 40 : 52 : 74, o = i % 2; if (o) box(X, base + 4, bw, 3, DIM); box(X + (o ? sw * .052 * c / 13 : 0), base - h * a / 74, bw, h * a / 74, i === now ? K[3] : o ? K[1] : i % 4 ? K[0] : INK); if (i % 4 === 0) text(String(i / 4 + 1), X, H - 8, DIM); }
  };
  // --- FX. pv : un réglage de la piste ; beat : où en est la lecture, en temps
  const pv = (i) => dev.val(i), pt = (i) => show(dev.dsc(i), pv(i)).filter(Boolean).join(" "), beat = () => dev.playing && dev.tick !== null ? Math.max(0, dev.tick) / 24 : null;
  // en haut la courbe (ce qui entre, ce qui sort), dessous l'onde : l'original en gris, ce qu'on entend en couleur
  const curve = (f, w, name, on, ca, cb) => {
    text(name, MG, 24, on ? cb : DIM); const s = Math.min(W - 60, H * .5 - 30), X = (W - s) / 2, Y = 34, y = (o) => Y + s / 2 - cl(o, -1.05, 1.05) * s / 2; box(X, Y + s / 2, s, 1, LINE); box(X + s / 2, Y, 1, s, LINE); line([[X, Y + s], [X + s, Y]], 2, LINE);
    line(Array.from({ length: 121 }, (_, i) => [X + i * s / 120, y(on ? f(i / 60 - 1) : i / 60 - 1)]), 4, on ? ca : DIM);
    const c = (Y + s + H) / 2 + 2, a = (H - Y - s) / 2 - 10, P = (g) => Array.from({ length: 177 }, (_, i) => [MG + i * (W - 2 * MG) / 176, c - cl(g(i), -1.1, 1.1) * a]); box(MG, c, W - 2 * MG, 1, LINE); line(P((i) => .75 * Math.sin(i / 44 * Math.PI)), 2, on ? "#ffffff66" : INK); if (on) line(P((i) => w[Math.min(i, 175)]), 4, ca);
  };
  const drive = () => {
    const d = pv(P.DIST), ty = [1, 2, 3, 5, 4][pv(95)], cr = ty === 5, st = 2 ** Math.floor(d / 11) / 32768, mk = cr ? (32000 - d * 20) / 32768 : (30000 - d * 120) / 32768, g = 1 + d * d / 2048;
    const f = (x) => mk * (cr ? clip(5, x, st) : ty === 1 ? Math.tanh(x * g + .073) - Math.tanh(.073) : clip(ty, x * g)); curve(f, through(f, cr ? 1 << (d >> 5) : 1, cl((cr ? 32700 - d * 40 : 32000 - d * 95) + pv(96) * 150, 2000, 32700) / 32768), pt(95), d, K[0], K[1]);
    if (d) text(cr ? `${16 - Math.floor(d / 11)} bits` : pt(P.DIST), W - MG, 24, K[0], "right"); else text("coupé", W - MG, 24, DIM, "right");
  };
  const insert = () => {
    const ty = pv(P.ITYPE), a = pv(P.IA), b = pv(P.IB), c = pv(P.IC), m = pv(P.IMIX) / 127; if (ty < 6) {
      const lv = ty && ty < 5 ? 10 ** ((parseFloat(show(dev.dsc(P.IC), c)[0]) || (c ? 0 : -99)) / 20) : 1, st = 2 ** (15 - (a >> 3)) / 32768, f = (x) => x + ((ty === 5 ? clip(5, x, st) : clip(ty, x * (1 + a * a * 3 / 4096)) * lv) - x) * m;
      curve(f, through(f, ty === 5 ? HOLD[b >> 3] : 1, ty ? lpk(ty === 5 ? c : b) : 1), ty ? pt(P.ITYPE) : "INSERT", ty && m, K[1], K[0]); if (!ty) text("coupé", W - MG, 24, DIM, "right"); else if (m < 1) text("mix " + pt(P.IMIX), W - MG, 24, DIM, "right"); return;
    }
    text(pt(P.ITYPE), MG, 24, K[0]); const L = MG, w = W - 2 * MG, y0 = 42, y1 = H - 30, h = y1 - y0;
    if (ty === 9) {                          // du grave à l'aigu : ce qui passe ; la coupure en trait
      const q = 1 + b / 127 * 7, sh = c / 127, lp = cl(1 - 2 * sh, 0, 1), hp = cl(2 * sh - 1, 0, 1), bp = 1 - Math.abs(2 * sh - 1), cx = L + a / 127 * w, p = [];
      for (let i = 0; i <= 120; i++) { const u = 2 ** ((i / 1.2 - a / 1.27) / 9), de = Math.hypot(1 - u * u, u / q) || 1e-3; p.push([L + i * w / 120, cl(y1 - Math.log2(1 + (lp + hp * u * u + bp * u / q) / de) * h * .42, y0, y1)]); }
      x.beginPath(); x.moveTo(L, y1); p.forEach(([i, j]) => x.lineTo(i, j)); x.lineTo(L + w, y1); x.fillStyle = K[1] + "38"; x.fill(); line([[cx, y0], [cx, y1]], 2, K[1], [5, 5]); line(p, 4, K[2]); text(pt(P.IA), W - MG, 24, K[1], "right"); text("grave", L, H - 10, DIM); text("aigu", W - MG, H - 10, DIM, "right"); return;
    }
    // PHASR et FLANG : les creux qui se promènent ; CHOR : la copie qui dérive autour du son direct. Le point : où en est le balayage
    const hz = parseFloat(show(dev.dsc(P.IA), a)[0]) || .5, ph = performance.now() / 1000 * Math.min(hz, 3) % 1, tr = (u) => { const s = 1 - Math.abs((u % 1) * 2 - 1) * 2; return ty === 7 ? (s + 1) ** 2 / 2 - 1 : ty === 8 ? Math.sin(u * 2 * Math.PI) : s; }, lo = y1 - h * .26, A = h * .2 * b / 127, T = Math.min(y1 - h * .56, lo - A - 12), now = tr(ph) * b / 127;
    if (ty === 8) { const c0 = (y0 + T) / 2, z = (T - y0) / 2 - 4, S = (o) => Array.from({ length: 101 }, (_, i) => [L + i * w / 100, c0 - z * Math.sin((i / 100 * 2 + o) * 2 * Math.PI)]); line(S(0), 3, INK); line(S(.1 + now * .12), 4, K[2]); }
    else { const p = Array.from({ length: 121 }, (_, i) => [L + i * w / 120, cl(T - resp(ty === 7 ? 1 : 2, i / 120 * 216 - (ty === 7 ? 0 : now * 40), ty === 7 ? 40 + (now + 1) * 35 : b, c) * (T - y0) / 1.9, y0, T)]); x.beginPath(); x.moveTo(L, T); p.forEach(([i, j]) => x.lineTo(i, j)); x.lineTo(L + w, T); x.fillStyle = K[2] + "38"; x.fill(); line(p, 4, K[2]); }
    line(Array.from({ length: 101 }, (_, i) => [L + i * w / 100, lo - tr(i / 50) * A]), 3, K[1]); x.beginPath(); x.arc(Math.max(7, L + ph * w / 2), lo - now * h * .2, 7, 0, 7); x.fillStyle = INK; x.fill(); text(pt(P.IA), W - MG, 24, K[1], "right"); if (c) text("retour " + pt(P.IC), L, H - 10, K[3]);
  };
  // en haut les 16 temps du motif, dessous le son qu'il découpe ; STUT rejoue le dernier morceau ouvert
  const slicer = () => {
    const mo = pv(P.SLCR), pat = SL_PAT[pv(P.SLPAT) - 1] || 0, dep = pv(P.SLDEPTH) / 127, r = pt(P.SLRATE), st = BEATS[r] || (r === "32T" ? 1 / 12 : .5), b = beat(), now = mo && b !== null ? Math.floor(b / st + 1e-6) % 16 : -1, L = MG, c = (W - 2 * MG + (V2 ? 3 : 0)) / 16, y1 = V2 ? H - 9 : H * .42, h = y1 - 38;
    text(mo ? pt(P.SLCR) : "coupé", L, 24, mo ? K[0] : DIM); text(r, W - MG, 24, mo ? K[2] : DIM, "right"); let src = 0;
    const mid = (y1 + 14 + H - 8) / 2, a = (H - 8 - y1 - 14) / 2, wav = (k, u) => Math.exp(-2.2 * ((k % 4 + u) / 4)) * (.75 + .25 * Math.sin(k * 2.1)) * (.35 + .65 * Math.abs(Math.sin((k + u) * 9)));
    for (let k = 0; k < 16; k++) {
      const on = pat >> k & 1, X = L + k * c; if (on) src = k; const cc = !mo ? DIM : k === now ? INK : K[1], v0 = mo === 2 ? 1 : 1 - dep; x.globalAlpha = on ? 1 : .35; if (on || mo !== 2) box(X, y1 - (on ? h : Math.max(3, h * v0)), c - 3, on ? h : Math.max(3, h * v0), cc); else { x.globalAlpha = .3 + .5 * dep; for (let y = y1 - h; y < y1; y += 5) box(X, y, c - 3, 2, K[3]); } x.globalAlpha = 1;
      if (k === now) box(X, y1 + 4, c - 3, 4, K[3]); if (V2) continue;      // l'app ne reçoit pas le son : pas d'onde inventée
      for (let i = 0; i < c - 1; i += 2) { const u = i / c, live = wav(k, u), o = !mo || on ? live : mo === 1 ? live * (1 - dep) : live * (1 - dep) + wav(src, u) * dep; if (mo && !on) box(X + i, mid - live * a, 1.2, live * a * 2, "#ffffff22"); box(X + i, mid - Math.max(.01, o) * a, 1.2, Math.max(.02, o * 2) * a, !mo ? DIM : on ? INK : K[3]); }
    }
  };
  // le volume de la piste sur quatre temps : il plonge à chaque coup de la piste BY (sur une batterie, son KICK)
  const duck = () => {
    const by = pv(92), t = by - 1, on = by && t !== dev.sel, L = MG, w = W - 2 * MG, y0 = 44, y1 = H - 48, h = y1 - y0, X = (q) => L + q / 4 * w; text(on ? `sous ${pt(92)}` : by ? "sa propre piste" : "coupé", L, 26, on ? K[0] : DIM); if (on) text(pt(94), W - MG, 26, K[2], "right");
    const hit = []; if (on) { const s = dev.steps[t], n = dev.t[t].p[P.SLEN], per = TICKS[dev.t[t].p[P.SDIV]] / 24, dr = isDrum(dev.t[t].eng); for (let i = 0; i < Math.max(1, 4 / per) && i < 64; i++) { const e = s[i % n]; if (e && e.time === 0 && (dr ? e.hit & 1 || e.notes.some((k) => laneOf(k) === 0) : e.notes.length)) hit.push(i * per); } if (load !== t + ":" + n) { load = t + ":" + n; (async () => { for (let i = 0; i < n && Z.isConnected; i++) if (!s[i]) await dev.readStep(t, i).catch(() => {}); f(); })(); } }
    const rt = show(dev.dsc(94), pv(94)), rel = parseFloat(rt[0]) / (rt[1] === "s" ? 1 : 1000) * v(0) / 60 || .01, am = pv(93) / 127, dip = (q) => { if (!hit.length) return 0; let j = hit.length; while (j && hit[j - 1] > q) j--; const d = j ? q - hit[j - 1] : q + 4 - hit.at(-1); return d < rel ? am * (1 - d / rel) : 0; };
    const p = Array.from({ length: w + 1 }, (_, i) => [L + i, y0 + dip(i / w * 4) * h]); x.beginPath(); x.moveTo(L, y1); p.forEach(([i, j]) => x.lineTo(i, j)); x.lineTo(L + w, y1); x.fillStyle = (on ? K[1] : DIM) + "38"; x.fill(); line(p, 4, on ? K[1] : DIM);
    for (let i = 0; i < 4; i++) { box(X(i), y1 + 4, 2, 6, DIM); text(String(i + 1), X(i), H - 8, DIM); } for (const q of hit) box(X(q), y1 + 4, 5, 14, K[0]); if (on && !hit.length) text(`aucun coup sur ${pt(92)}`, W / 2, y0 + h / 2, DIM, "center"); const b = beat(); if (on && b !== null) box(X(b % 4), y0, 3, h, INK);
  };
  // --- Scale. Un clavier de lo à lo + n : hue(note) sa couleur, ou rien ; named : le nom sur les touches allumées
  const piano = (lo, n, X, Y, w, h, hue, named) => {
    const wh = [], bl = []; for (let i = lo; i < lo + n; i++) (BK.includes(i % 12) ? bl : wh).push(i); const c = w / wh.length, now = performance.now(), lit = (k) => { const s = dev.rung[dev.sel]; return now - s.at < 260 && s.ns.some((q) => n > 12 ? q === k : q % 12 === k % 12); };
    x.textAlign = "center"; for (const k of wh) { const i = wh.indexOf(k), q = hue(k); box(X + i * c, Y, c - 3, h, lit(k) ? INK : q || OFFC); if (named && q) text(NN[k % 12], X + (i + .5) * c - 1.5, Y + h - 9, "#0b0d0c", "center"); }
    for (const k of bl) { const i = wh.filter((q) => q < k).length, q = hue(k), bw = c * .72; box(X + i * c - bw / 2 - 4, Y, bw + 5, h * .6 + 3, GROUND); box(X + i * c - bw / 2 - 1.5, Y, bw, h * .6, lit(k) ? INK : q || "#0c0c0c"); if (named && q) text(NN[k % 12], X + i * c - 1.5, Y + h * .6 - 8, "#0b0d0c", "center"); }
  };
  const big = (s, c, Y = 32) => { x.font = `700 ${WIDE}27px ${FACE},sans-serif`; text(s, 14, Y, c); x.font = `600 ${WIDE}17px ${FACE},sans-serif`; };
  const inScale = (k) => SCALE[pv(26)] >> ((k - pv(25)) % 12 + 12) % 12 & 1;
  // la gamme sur une octave, puis l'accord que donne chacune de ses notes
  const scale = () => {
    const ro = pv(25), sc = pv(26), tr = pv(28), h = V2 ? Math.max(44, Math.min(120, H * .4, H - 136)) : Math.min(120, H * .4); big(sc ? `${NN[ro]} ${pt(26)}` : "Chromatique", INK); piano(0, 12, 14, 46, W - 26, h, (k) => k % 12 === ro ? K[0] : inScale(k) ? K[1] : null, true);
    const y0 = 46 + h + 28, d = [...Array(12).keys()].map((i) => (i + ro) % 12).filter(inScale); if (sc) { const seven = d.length === 7; text(seven ? "Ses accords" : "Ses notes", 14, y0, DIM); const co = 4, c = (W - 28) / co, rh = Math.min(30, (H - y0 - 14 - (tr ? 22 : 0)) / 2);
      d.forEach((k, i) => { const X = 14 + i % co * c, Y = y0 + 10 + Math.floor(i / co) * rh, a = seven ? chordOf(1, 0, ro, sc, 60 + ro + (k - ro + 12) % 12) : null; if (Y + rh > H) return; box(X, Y, c - 4, rh - 4, i ? OFFC : K[0]); text(a ? chordName(a.r, a.m).replace(/dim/i, "°") : NN[k], X + (c - 4) / 2, Y + rh / 2 + 4, i ? INK : "#0b0d0c", "center"); }); }
    else text("toutes les notes", 14, y0, DIM); if (tr) text(`transposé de ${pt(28)}`, 14, H - 9, K[3]);
  };
  // l'accord : le dernier joué, sinon celui de la tonique. Son clavier, puis ses notes dans le temps (STRUM)
  const chord = () => {
    const mo = pv(81), one = pv(P.VOICE) && !pv(P.AMODE), h = Math.min(84, H * .28); if (!mo) { big("Accords coupés", DIM); piano(60, 24, 14, 46, W - 26, h, (k) => inScale(k) ? "#6b706c" : null); text("une touche, une note", 14, 46 + h + 26, DIM); return; }
    const c = chordOf(mo, pv(82), pv(25), pv(26), 60 + pv(25)), s = dev.rung[dev.sel], got = s.ns.length > 1 && !pv(P.AMODE) ? explain(s.ns) : null, ns = got ? [...s.ns].sort((a, b) => a - b) : c.iv.map((i) => c.r + i), ro = (got ? got.r : c.r) % 12, lo = Math.floor(ns[0] / 12) * 12, n = ns.at(-1) - lo < 24 ? 24 : 36;
    big(got ? nameOf(ns) : chordName(c.r, c.m), INK); text(got ? "joué" : "sur la tonique", W - 14, 30, DIM, "right"); piano(lo, n, 14, 46, W - 26, h, (k) => !ns.includes(k) ? null : k % 12 === ro ? K[0] : K[1]);
    const y0 = 46 + h + 12, ms = pv(138), dir = pv(139), rh = Math.min(26, (H - y0 - 24) / ns.length), X0 = 48, w = W - X0 - 14, pts = [];
    ns.forEach((k, i) => { const o = dir === 1 ? ns.length - 1 - i : i, at = ns.length > 1 ? ms * o / (ns.length - 1) : 0, Y = y0 + (ns.length - 1 - i) * rh, X = X0 + at / 130 * w; text(NN[k % 12] + (Math.floor(k / 12) - 1), 14, Y + rh / 2 + 5, DIM); x.globalAlpha = one && i ? .2 : 1; box(X, Y + 2, W - 14 - X, rh - 5, k % 12 === ro ? K[0] : K[1]); x.globalAlpha = 1; pts[o] = [X, Y + rh / 2]; });
    if (ms && !one) line(pts, 3, K[2]); text(one ? "voix mono : une seule note" : ms ? `${dir === 2 ? "une fois sur deux, à l'envers" : dir ? "de haut en bas" : "de bas en haut"} · ${ms} ms` : "tout ensemble", 14, H - 8, one ? K[3] : ms ? K[2] : DIM);
  };
  // --- version 2 : Gamme et Accord ont le même clavier, au même endroit. La gamme en sombre, l'accord en vif, sa fondamentale en violet
  // l'accord en cours : la dernière touche jouée, refaite avec les réglages d'à présent ; rien de joué, celui de la tonique
  const cur = () => {
    const a = [pv(81), pv(82), pv(25), pv(26)], t = dev.sel, s = dev.rung[t], sig = a.join(); if (!a[0]) return null;
    if (s.ns.length > 1 && !pv(P.AMODE) && s.at !== KEY[t]?.at) {
      const u = [...s.ns].sort((p, q) => p - q), k = u.join(); let r = u[0] - 13, c; do c = chordOf(...a, ++r); while (r < u.at(-1) + 12 && c.iv.map((i) => c.r + i).join() !== k);
      const e = c.iv.map((i) => c.r + i).join() === k ? null : explain(u); if (e) KEY[t] = { at: s.at, sig, key: u.find((n) => n % 12 === e.r), own: { r: e.r, ns: u, name: nameOf(u) } }; else if (r < u.at(-1) + 12) KEY[t] = { at: s.at, sig, key: c.r };
    }
    const m = KEY[t]; if (m?.own && m.sig === sig) return { ...m.own, hit: true }; const c = chordOf(...a, m ? m.key : 60 + a[2]); return { r: c.r % 12, ns: c.iv.map((i) => c.r + i), name: chordName(c.r, c.m), hit: !!m };
  };
  const board = (c) => {
    const lo = c ? Math.floor(c.ns[0] / 12) * 12 : 60, n = c && c.ns.at(-1) - lo >= 24 ? 36 : 24, Y = 44, h = Math.max(44, Math.min(92, H * .32)), wh = [], bl = []; for (let i = lo; i < lo + n; i++) (BK.includes(i % 12) ? bl : wh).push(i);
    const w = W / wh.length, s = dev.rung[dev.sel], lit = (k) => performance.now() - s.at < 260 && s.ns.includes(k), key = (k, X, wd, hh, off) => {
      const on = c?.ns.includes(k), r = k % 12 === (c ? c.r : pv(25)), sc = inScale(k), q = lit(k) ? INK : on || !c && sc ? r ? K[0] : K[1] : sc ? "#74365a" : off; box(X, Y, wd, hh, q);
      if (on || sc) { x.font = `600 ${WIDE}${Math.min(13, w * .72)}px ${FACE},sans-serif`; text(NN[k % 12], X + wd / 2, Y + hh - 7, on || !c || lit(k) ? "#0b0d0c" : INK, "center"); }
    };
    wh.forEach((k, i) => key(k, i * w, w - 2, h, OFFC)); for (const k of bl) { const X = wh.filter((q) => q < k).length * w - 1, b = w * .82; box(X - b / 2 - 2, Y, b + 4, h * .58 + 2, GROUND); key(k, X - b / 2, b, h * .58, "#1b1d1b"); }
    x.font = `600 ${WIDE}15px ${FACE},sans-serif`; return Y + h;
  };
  // en tête : des marches pour la gamme, trois notes empilées pour l'accord
  const title = (l) => {
    let z = 27, w; do { x.font = `700 ${WIDE}${z}px ${FACE},sans-serif`; w = l.reduce((a, [, s]) => a + x.measureText(s).width + 26, 0) + 20 * (l.length - 1); } while (w > W && --z > 15);
    let X = 0; for (const [ic, s, c] of l) { x.textAlign = "left"; for (let i = 0; i < 3; i++) ic ? box(X, 14 + i * 6.5, 17, 4, c) : box(X + i * 6.5, 25 - i * 5.5, 4, 6 + i * 5.5, c); x.font = `700 ${WIDE}${z}px ${FACE},sans-serif`; text(s, X + 26, 31, c); X += x.measureText(s).width + 46; }
  };
  const scale2 = () => {
    const ro = pv(25), sc = pv(26), tr = pv(28), c = cur(), dia = pv(81) === 1 || pv(81) === 2; title([[0, sc ? `${NN[ro]} ${pt(26)}` : "Chromatique", INK], ...c ? [[1, c.name, c.hit ? K[0] : DIM]] : []]);
    const y = board(c) + 8, d = [...Array(12).keys()].map((i) => (i + ro) % 12).filter(inScale); if (sc) {
      const seven = d.length === 7, w = (W + 2) / 4, h = Math.min(38, (H - y - (tr ? 24 : 0)) / 2); if (h > 15) d.forEach((k, i) => {
        const X = i % 4 * w, Y = y + Math.floor(i / 4) * h, a = seven ? chordOf(pv(81) === 2 ? 2 : 1, 0, ro, sc, 60 + ro + (k - ro + 12) % 12) : null, on = c ? dia && seven && c.r === k : !i, s = a ? chordName(a.r, a.m).replace(/dim/i, "°") : NN[k];
        box(X, Y, w - 2, h - 2, on ? K[0] : "#1d201e"); let z = 16; do x.font = `600 ${WIDE}${z}px ${FACE},sans-serif`; while (x.measureText(s).width > w - 8 && --z > 9); text(s, X + w / 2 - 1, Y + h / 2 + z * .33, on ? "#0b0d0c" : INK, "center");
      });
    }
    x.font = `600 ${WIDE}15px ${FACE},sans-serif`; if (tr) text(`transposé de ${pt(28)}`, 0, H - 6, K[3]);
  };
  const chord2 = () => {
    const c = cur(), one = pv(P.VOICE) && !pv(P.AMODE); title([c ? [1, c.name, c.hit ? K[0] : DIM] : [1, "OFF", DIM]]); const y0 = board(c) + 8; if (!c) return;
    const { ns, r } = c, ms = pv(138), dir = pv(139), rh = Math.min(28, (H - y0 - 22) / ns.length), X0 = 34, w = W - X0, pts = [];
    ns.forEach((k, i) => { const o = dir === 1 ? ns.length - 1 - i : i, at = ns.length > 1 ? ms * o / (ns.length - 1) : 0, Y = y0 + (ns.length - 1 - i) * rh, X = X0 + at / 130 * w; text(NN[k % 12] + (Math.floor(k / 12) - 1), 0, Y + rh / 2 + 5, DIM); x.globalAlpha = one && i ? .2 : 1; box(X, Y + 1, W - X, rh - 3, k % 12 === r ? K[0] : K[1]); x.globalAlpha = 1; pts[o] = [X, Y + rh / 2]; });
    if (ms && !one) line(pts, 3, K[2]); text(one ? "voix mono : une seule note" : ms ? `${dir === 2 ? "une fois sur deux, à l'envers" : dir ? "de haut en bas" : "de bas en haut"}, ${ms} ms` : "tout ensemble", 0, H - 5, one ? K[3] : ms ? K[2] : DIM);
  };
  // l'accord de la piste suivie : son dernier pas joué (à l'arrêt, le premier)
  const follow = () => {
    const t = pv(135) - 1, h = Math.min(110, H * .38), off = (a, b) => { big(a, DIM); piano(48, 24, 14, 46, W - 26, h, () => null); text(b, 14, 46 + h + 28, DIM); }; if (t < 0) return off("Aucune", "FOLLOW : la piste à suivre"); if (t === dev.sel) return off(pt(135), "c'est cette piste"); if (isDrum(dev.t[t].eng)) return off(pt(135), "une batterie : pas d'accord");
    const s = dev.steps[t], n = dev.t[t].p[P.SLEN], on = (i) => s[i] && s[i].time === 0 && s[i].notes.length; if (load !== t + ":" + n) { load = t + ":" + n; (async () => { for (let i = 0; i < n && Z.isConnected; i++) if (!s[i]) await dev.readStep(t, i).catch(() => {}); f(); })(); }
    let i = Math.max(0, dev.head[t]), k = 0; while (k < n && !on(i)) { i = dev.head[t] < 0 ? (i + 1) % n : (i - 1 + n) % n; k++; } if (k === n) return off(pt(135), "son motif est vide");
    const ns = [...s[i].notes].sort((a, b) => a - b), e = explain(ns), lo = Math.floor(ns[0] / 12) * 12, by = pv(136) === 2 || !pv(137) ? (e ? e.r : ns[0]) % 12 : -1, ref = by >= 0 ? null : /LOW/i.test(pt(137)) ? ns[0] : /HIGH/i.test(pt(137)) ? ns.at(-1) : s[i].notes.at(-1);
    big(e ? nameOf(ns) : ns.map((q) => NN[q % 12]).join(" "), INK); text(pt(135), W - 14, 30, COL[t], "right"); piano(lo, ns.at(-1) - lo < 24 ? 24 : 36, 14, 46, W - 26, h, (q) => !ns.includes(q) ? null : q === ref || q % 12 === by ? K[2] : COL[t]);
    text(ns.map((q) => NN[q % 12] + (Math.floor(q / 12) - 1)).join(" · "), 14, 46 + h + 28, INK); text(pt(136), 14, 46 + h + 54, K[1]); if (pv(136) !== 2) text(`selon ${pt(137)}`, W - 14, 46 + h + 54, K[2], "right");
  };
  let load = ""; const live = () => kind === "scl" ? performance.now() - dev.rung[dev.sel].at < 300 : fx && (page === 5 && pv(P.ITYPE) > 5 && pv(P.ITYPE) < 9 || dev.playing && (page === 6 || page === 7));
  const PG = kind === "scl" ? [V2 ? scale2 : scale, V2 ? chord2 : chord, follow] : fx ? [V2 ? chain : () => delay([K[1], K[2], K[3], K[0]], v(7) ? Math.sqrt(pv(P.DLY) / 127) : 0), () => delay([K[1], K[2], K[3], K[0]], v(7) ? Math.sqrt(pv(P.DLY) / 127) : 0), () => reverb([K[1], K[2], K[3]], Math.sqrt(pv(P.REV) / 127)), drive, insert, slicer, duck, chorus] : [() => delay(K, v(7) / 127), () => reverb(K, 1), chorus, global];
  const show1 = () => {
    raf = 0; if (!Z.isConnected) return; const d = devicePixelRatio || 1, r = cv.getBoundingClientRect(), w = Math.floor(r.width), h = Math.floor(r.height); if (w < 40 || h < 40) return; if (w !== W || h !== H) { W = w; H = h; cv.width = w * d; cv.height = h * d; }
    x = cv.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H); x.lineJoin = x.lineCap = "round"; x.font = `600 ${WIDE}${!kind && page === 4 ? 40 : 17}px ${FACE},sans-serif`; PG[page - 1](); if (live()) raf = requestAnimationFrame(show1);
  };
  const f = () => { raf ||= requestAnimationFrame(show1); }; new ResizeObserver(f).observe(Z);
  return { el: Z, f, to: (i) => { page = i; Z.dataset.page = i; M.hidden = kind === "scl" || V2 && fx && i === 1 || i !== 1 && !(fx && i === 2); f(); } };
}
