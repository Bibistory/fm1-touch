// SPDX-License-Identifier: GPL-3.0-only
// Version 2, Home : la partition. Six portées sans cadre, le temps de gauche à droite, une forme par famille de moteur :
// un rond pour un coup de batterie, une gélule pour une note ; creuse en FM, en pointillé pour les grains, en deux filets pour TRIO et WHEEL.
import { buildReset } from "../reset.js";
import { ico } from "../icons.js";
import { P, isKit, show } from "../skiff.js";
import { bar, cl, el } from "./kit.js";
const INK = "#f6f4ec", STYLE = { 12: "ring", 2: "ring", 8: "grain", 11: "grain", 3: "twin", 7: "twin" };

export function events(steps, len, kit) {
  const ev = []; let last = null;
  for (let s = 0; s < len; s++) {
    const q = steps[s]; if (!q || q.time === 2) { last = null; continue; } if (q.time === 1) { last?.forEach((e) => { e.n++; }); continue; }
    last = (kit ? [...[0, 1, 2, 3, 4, 5, 6, 7].filter((k) => q.hit >> k & 1).map((k) => [k, (q.flags & 1 ? 255 : q.acc) >> k & 1]), ...q.notes.map((y) => [y + 8, 0])] : q.notes.map((y) => [y, q.flags & 1])).map(([y, a]) => ({ s, y, a, v: q.vel || 100, n: 1 })); ev.push(...last);
  }
  return ev;
}

export function buildHome(p, { dev, kit, paint, COL, say, notes }) {
  const offs = [], on = (n, f) => { dev.addEventListener(n, f); offs.push(() => dev.removeEventListener(n, f)); }, K4 = el("section", "four k4"), H = el("div", "score"), cv = el("canvas"), S = el("div", "tail"); p.append(K4, H); H.append(cv, S); K4.setAttribute("aria-label", "Potards 1 à 4 du FM-1");
  dev.eng.home.forEach((x, k) => { const d = dev.dsc(x); if (kit.dead(x)) K4.append(el("div", "nil")); else if (!kit.cont(x) && d.names.length > 1 && d.names.length <= 4) kit.pick(K4, x, d.names.length); else kit.level(K4, x, []); K4.lastChild.dataset.k = k; });

  // --- les portées
  const x = cv.getContext("2d"); let W = 0, H1 = 0, raf = 0; const len = (i) => Math.max(1, dev.t[i].p[P.SLEN]), T = COL.map(() => ({ ev: [], ys: [], n: 16 }));
  const read = () => T.forEach((o, i) => { o.n = len(i); o.kit = isKit(dev.t[i].eng); o.ev = events(dev.steps[i], o.n, o.kit); o.ys = [...new Set(o.ev.map((e) => e.y))].sort((a, b) => a - b); });
  const pill = (a, b, w, h) => { x.beginPath(); x.roundRect(a, b, w, h, Math.min(w, h) / 2); };
  const draw = () => {
    raf = 0; const r = cv.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1); if (r.width < 40) return; if (W !== r.width || H1 !== r.height) { W = r.width; H1 = r.height; cv.width = W * d; cv.height = H1 * d; } x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H1); const h = (H1 + 2) / 6;
    T.forEach((o, i) => {
      const y0 = i * h, c = W / o.n, off = dev.mute[i], now = dev.head[i], sel = i === dev.sel; if (sel) { x.fillStyle = COL[i] + "26"; x.fillRect(0, y0, W, h - 2); }
      // la mesure : un trait fin par temps, à peine là
      x.fillStyle = "#ffffff1c"; for (let s = 0; s < o.n; s += 4) x.fillRect(Math.round(s * c), y0 + (s % 16 ? h / 2 - 3 : 6), 1, s % 16 ? 6 : h - 14);
      if (now >= 0) { x.fillStyle = "#ffffff" + (sel ? "26" : "14"); x.fillRect(now * c, y0, c, h - 2); }
      const m = o.ys.length, in1 = h - 18, st = STYLE[dev.t[i].eng], thick = o.kit ? 0 : cl(in1 / Math.max(1, m) * .86, 4, 13); x.globalAlpha = off ? .28 : 1;
      for (const e of o.ev) {
        const X = e.s * c, w = Math.min(e.n, o.n - e.s) * c, hit = !off && now >= e.s && now < e.s + e.n; x.fillStyle = x.strokeStyle = hit ? INK : COL[i];
        if (o.kit) { const k = m > 1 ? o.ys.indexOf(e.y) / (m - 1) : .5, ra = Math.min(c * .42, m > 4 ? 5.5 : m > 2 ? 7 : 9) * (e.a ? 1 : .8) * (hit ? 1.25 : 1), Y = y0 + h - 1 - (9 + k * (h - 20)); x.beginPath(); x.arc(X + c / 2, Y, ra, 0, 7); x.fill(); continue; }
        const k = m > 1 ? o.ys.indexOf(e.y) / (m - 1) : .5, Y = y0 + 8 + (in1 - thick) * (1 - k), g = Math.min(2, c * .12);
        if (st === "ring") { x.lineWidth = 1.8; pill(X + g + 1, Y + .9, Math.max(3, w - 2 * g - 2), thick - 1.8); x.stroke(); if (hit) x.fill(); }
        else if (st === "grain") { const s = Math.max(4.5, thick * .72), n = Math.max(1, Math.floor((w - 2 * g) / s)); for (let j = 0; j < n; j++) { x.beginPath(); x.arc(X + g + (j + .5) * (w - 2 * g) / n, Y + thick / 2, s * .34, 0, 7); x.fill(); } }
        else if (st === "twin") { const s = Math.max(2, thick * .34); pill(X + g, Y, w - 2 * g, s); x.fill(); pill(X + g, Y + thick - s, w - 2 * g, s); x.fill(); }
        else { pill(X + g, Y, Math.max(3, w - 2 * g), thick); x.fill(); }
      } x.globalAlpha = 1;
      if (!o.ev.length) { x.fillStyle = "#8f948f"; x.font = '500 semi-condensed 14px "Mona Sans",sans-serif'; const p1 = dev.t[i].p; x.fillText(p1[P.AMODE] > 0 && p1[P.AHOLD] > 0 ? "arpège tenu" : "vide", 10, y0 + h / 2 + 4); }
    });
  };
  const soon = () => { raf ||= requestAnimationFrame(draw); }, again = () => { read(); soon(); }, row = (ev) => { const r = cv.getBoundingClientRect(); return cl(Math.floor((ev.clientY - r.top) / r.height * 6), 0, 5); };
  // toucher une portée la choisit ; une seconde fois, ses notes s'ouvrent
  let was = -1; cv.onpointerdown = (ev) => { const i = row(ev); was = dev.sel === i ? i : -1; if (was < 0) dev.select(i).catch(() => {}); }; cv.onclick = (ev) => { if (was === row(ev)) notes(); };
  cv.setAttribute("role", "img"); cv.setAttribute("aria-label", "Les motifs des six pistes");

  // --- au bout : volume, solo ; et Reset pour la piste choisie
  const rows = COL.map((c, i) => {
    const r = el("div", "end"), g = bar("", { get: () => dev.t[i].p[0] / 127, set: (n) => dev.level(i, cl(n) * 127), text: () => [show(dev.dsc(P.LEVEL), dev.t[i].p[0])[0]] }), s = el("button", "so", "S"), z = el("button", "rs", ico("back2")); r.style.setProperty("--c", c); g.e.setAttribute("aria-label", `Volume de la piste ${i + 1}`);
    s.setAttribute("aria-label", `Solo de la piste ${i + 1}`); s.onclick = () => dev.solo(i).catch(() => {}); z.setAttribute("aria-label", `Remettre la piste ${i + 1} à zéro`); z.onclick = () => reset(i); r.append(g.e, s, z); S.append(r); return { r, g, s };
  });
  const mix = () => { rows.forEach((o, i) => { o.g.sh(); o.s.setAttribute("aria-pressed", dev.solos.has(i)); o.r.classList.toggle("off", dev.mute[i]); o.r.classList.toggle("sel", i === dev.sel); }); again(); };
  on("step", again); on("head", soon); on("mix", again); const ro = new ResizeObserver(soon); ro.observe(cv);
  const reset = buildReset(p, { dev, el, say, on }); mix(); dev.watchSteps(null, dev.sel);
  return { mix, off: () => { offs.forEach((f) => f()); ro.disconnect(); cancelAnimationFrame(raf); dev.stepsOn = null; } };
}
