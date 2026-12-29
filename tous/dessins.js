// SPDX-License-Identifier: GPL-3.0-only
// Le dessin de chaque type de réglage (d'après v2/kit.js), et ceux des groupes reconnus. Aucune onde inventée : que des formes tirées des valeurs.
import { el, makeKit } from "../v2/kit.js";
import { F } from "../skiff.js";
import { BEATS } from "../deck.js";
export const K = ["#a97cff", "#ff5fae", "#ffd21f", "#ff7a1a"], INK = "#f6f4ec", DIM = "#949a94";

const REP = { [F.BIPCT]: [["", -32], ["0", 0], ["", 32]], [F.SEMI]: [["−12", -12], ["−7", -7], ["0", 0], ["+7", 7], ["+12", 12]], [F.PCT]: undefined };
const NOTE = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
// un réglage dans sa colonne. scene : où s'ouvre une longue liste
export function carte(kit, m, p, x, scene) {
  const d = m.dsc(x); if (!d || d.max <= d.min) { const e = el("div", "nil"); p.append(e); return e; } const n = d.max - d.min + 1;
  if (d.fmt === 13 && n > 16) return pas(kit, m, p, x, d);
  if (d.fmt === F.NOTE && n === 12) return kit.long(p, x, 4, scene, { names: NOTE });
  if (d.fmt === F.ENUM) return n > 6 ? kit.long(p, x, n > 24 ? 6 : 5, scene) : kit.pick(p, x, 1);
  if (d.fmt === F.INT && n <= 8 && !d.txt && !d.split) return kit.pick(p, x, 1); if (d.fmt === F.INT && n <= 32 && !d.txt) return kit.long(p, x, 5, scene);
  const marks = d.fmt === F.SEMI ? REP[F.SEMI].filter(([, v]) => v >= d.min && v <= d.max) : d.dec ? [["", 0]] : d.min < 0 && d.max > 0 ? d.fmt === F.BIPCT ? REP[F.BIPCT] : [["0", 0]] : d.fmt === F.PCT && !d.txt ? undefined : [];
  return kit.level(p, x, marks);
}
// la longueur d'un motif : une case par pas, on touche le dernier
function pas(kit, m, p, x, d) {
  const e = el("div", "pas", `<b>${d.label}</b><output></output><div></div>`), g = e.lastChild, bs = Array.from({ length: d.max }, (_, i) => { const b = el("i"); g.append(b); return b; }); e.setAttribute("role", "slider"); e.setAttribute("aria-label", d.label); e.tabIndex = 0;
  const at = (ev) => { const r = g.getBoundingClientRect(), li = Math.ceil(d.max / 8), c = Math.max(0, Math.min(7, Math.floor((ev.clientX - r.left) / r.width * 8))), l = Math.max(0, Math.min(li - 1, Math.floor((ev.clientY - r.top) / r.height * li))); m.set(x, l * 8 + c + 1); };
  g.onpointerdown = (ev) => { g.setPointerCapture(ev.pointerId); at(ev); }; g.onpointermove = (ev) => { if (g.hasPointerCapture(ev.pointerId)) at(ev); }; e.onkeydown = (ev) => { const k = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[ev.key]; if (k) m.set(x, m.val(x) + k); };
  const f = () => { const v = m.val(x); e.children[1].textContent = v; e.setAttribute("aria-valuenow", v); bs.forEach((b, i) => b.classList.toggle("on", i < v)); }; kit.table.set(x, f); f(); p.append(e); return e;
}
// en petit, couché : pour ce qui est à côté des quatre colonnes
export function ligne(kit, m, p, x) { const d = m.dsc(x); if (!d || d.max <= d.min) return null; return d.fmt === F.ENUM && d.max - d.min === 1 ? kit.pick(p, x, 2) : kit.level(p, x, []); }
export function trousse(m, hz) { const t = new Map(), k = makeKit(m, () => t, hz); k.table = t; return k; }

// --- les groupes
const toile = (A, dessine) => {
  const cv = el("canvas", "dess"); A.append(cv); const x = cv.getContext("2d"); let raf = 0;
  const f = () => { raf ||= requestAnimationFrame(() => { raf = 0; const r = cv.getBoundingClientRect(), q = devicePixelRatio || 1; if (r.width < 20 || r.height < 20) return; cv.width = r.width * q; cv.height = r.height * q; x.setTransform(q, 0, 0, q, 0, 0); x.lineJoin = x.lineCap = "round"; dessine(x, r.width, r.height); }); };
  new ResizeObserver(f).observe(cv); return f;
};
const forme = (x, c, f) => { x.beginPath(); f(); x.fillStyle = c; x.fill(); }, trait = (x, c, w, l) => { x.beginPath(); l.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.strokeStyle = c; x.lineWidth = w; x.stroke(); };
const sait = (m, l) => !l.some((i) => m.dsc(i)?.inconnu);
const part = (m, x) => { const d = m.dsc(x); return d ? (m.val(x) - d.min) / (d.max - d.min) : 0; }, choix = (m, x) => { const d = m.dsc(x); return d?.names[m.val(x) - d.min] ?? ""; };

export const DESSINS = {
  env: (A, m, ids) => toile(A, (x, W, H) => {
    if (!sait(m, ids)) return; const [a, d, s] = ids.map((i) => part(m, i)), r = ids[3] === null || ids[3] === undefined ? d : part(m, ids[3]), b = H - 1, top = 4, y = b - s * (b - top), X1 = 4 + a * W * .26, X2 = X1 + 4 + d * W * .26, X3 = W * .74, X4 = X3 + 4 + r * (W * .26 - 4), fin = Math.max(X2, X3), c = (x0, y0, x1, y1) => x.quadraticCurveTo(x0 + (x1 - x0) * .25, y1, x1, y1);
    forme(x, K[0], () => { x.moveTo(0, b); x.lineTo(X1, top); x.lineTo(X1, b); }); forme(x, K[1], () => { x.moveTo(X1, b); x.lineTo(X1, top); c(X1, top, X2, y); x.lineTo(X2, b); }); forme(x, K[2], () => x.rect(X2, y, fin - X2, b - y)); forme(x, ids[3] === null ? DIM : K[3], () => { x.moveTo(fin, b); x.lineTo(fin, y); c(fin, y, Math.max(X4, fin + 4), b); });
  }),
  // du grave à l'aigu : ce qui passe
  filtre: (A, m, ids, cote) => {
    const dc = (t) => ids.find((i) => m.dsc(i) && t.test(m.dsc(i).label)), cu = dc(/^cut/i), re = dc(/^(res|emph)/i), ty = cote.find((i) => /^type$/i.test(m.dsc(i)?.label || ""));
    return toile(A, (x, W, H) => {
      const kc = K[ids.indexOf(cu)], kr = K[ids.indexOf(re)], c = part(m, cu), q = 1 + part(m, re) * 7, t = ty === undefined ? "LP" : choix(m, ty), y0 = 6, y1 = H - 20, h = y1 - y0, cx = 4 + c * (W - 8), p = [];
      for (let i = 0; i <= 120; i++) { const u = 2 ** ((i / 120 - c) * 14), de = Math.hypot(1 - u * u, u / q) || 1e-3, n = /HP/.test(t) ? u * u : /BP/.test(t) ? u / q : 1; p.push([i / 120 * W, Math.max(y0, Math.min(y1, y1 - Math.log2(1 + n / de) * h * .42))]); }
      forme(x, kc + "40", () => { x.moveTo(0, y1); p.forEach(([a, b]) => x.lineTo(a, b)); x.lineTo(W, y1); }); trait(x, kc, 2, [[cx, y0], [cx, y1]]); trait(x, kr, 4, p); x.fillStyle = DIM; x.font = '500 14px "Mona Sans",sans-serif'; x.textAlign = "left"; x.fillText("grave", 0, H - 4); x.textAlign = "right"; x.fillText("aigu", W, H - 4);
    });
  },
  // deux tours, dans la vraie forme ; hasard : des paliers
  lfo: (A, m, ids) => {
    const w = ids.find((i) => m.dsc(i)?.names.length > 3), L = [[/^SIN/, (p) => Math.sin(p * 2 * Math.PI)], [/^TRI/, (p) => 1 - Math.abs((p + .25) % 1 * 4 - 2)], [/^SAW/, (p) => p % 1 * 2 - 1], [/^RAMP/, (p) => 1 - p % 1 * 2], [/^SQ/, (p) => p % 1 < .5 ? 1 : -1], [/./, (p) => { const s = Math.sin((Math.floor(p * 4) + 1) * 78.233) * 43758.5; return (s - Math.floor(s)) * 2 - 1; }]];
    return toile(A, (x, W, H) => { if (!sait(m, [w])) return; const f = L.find(([r]) => r.test(choix(m, w)))?.[1] || L[0][1], c = H / 2, p = Array.from({ length: 241 }, (_, i) => [i / 240 * W, c - f(i / 120.0001) * (H / 2 - 8)]); trait(x, "#ffffff30", 1, [[0, c], [W, c]]); trait(x, K[ids.indexOf(w)], 4, p); });
  },
  // le coup, puis ses répétitions
  echo: (A, m, ids) => toile(A, (x, W, H) => {
    const [t, f, c, mx] = ids, n = choix(m, t), b = BEATS[n] || { "8T": 1 / 3, "16T": 1 / 6, "1/8D": .75, "1/16D": .375, "1/4D": 1.5 }[n] || .5, win = Math.max(4, b * 4), base = H - 6, h = base - 6, bw = Math.max(4, Math.min(16, b / win * W - 3)); x.fillStyle = INK; x.fillRect(0, base - h, bw, h);
    let a = part(m, mx) * h; for (let i = 1; i * b < win && a > 2 && i < 40; i++, a *= part(m, f) * .95) { x.globalAlpha = .35 + .65 * part(m, c); x.fillStyle = K[2]; x.fillRect(i * b / win * W, base - a, bw, a); x.globalAlpha = 1; x.fillStyle = K[1]; x.fillRect(i * b / win * W, base - a, bw, 4); } x.fillStyle = K[0]; x.fillRect(0, base + 2, b / win * W, 4);
  }),
};
