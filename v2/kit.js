// SPDX-License-Identifier: GPL-3.0-only
// Version 2 : les réglages en aplats. Un potard, une colonne de couleur ; la hauteur est la valeur.
// Le texte est posé deux fois, clair sur le fond et noir sur la couleur, et la couleur découpe le second : il reste lisible partout.
import { E, F, G, show } from "../skiff.js";
export const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const el = (tag, cls, html = "") => { const e = document.createElement(tag); e.className = cls || ""; e.innerHTML = html; return e; };

// un doigt sur e : set(départ, dx, dy) en fractions de la case ; up(bougé, annulé, évènement)
export function drag(e, get, set, opt = {}) {
  let id = null;
  e.addEventListener("pointerdown", (ev) => {
    if (id !== null) return; id = ev.pointerId; e.setPointerCapture(id);
    const r = e.getBoundingClientRect(), x = ev.clientX, y = ev.clientY; let s = get(), ox = x, oy = y, moved = false; opt.down?.(ev, r);
    const mv = (ev) => { if (ev.pointerId !== id) return; if (!moved) { if (Math.hypot(ev.clientX - x, ev.clientY - y) < 6) return; moved = true; ox = ev.clientX; oy = ev.clientY; s = get(); } set(s, (ev.clientX - ox) / r.width, (oy - ev.clientY) / r.height, ev); };
    const up = (ev) => { if (ev.pointerId !== id) return; id = null; e.removeEventListener("pointermove", mv); e.removeEventListener("pointerup", up); e.removeEventListener("pointercancel", up); opt.up?.(moved, ev.type === "pointercancel", ev, r); };
    e.addEventListener("pointermove", mv); e.addEventListener("pointerup", up); e.addEventListener("pointercancel", up);
  });
}
export function keys(e, step) { e.tabIndex = 0; e.addEventListener("keydown", (ev) => { const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0] }[ev.key]; if (d) { ev.preventDefault(); step(...d); } }); }

// l'aplat nu. hz : couché. zero : d'où part la couleur (0, ou le milieu d'un réglage qui va dans les deux sens). marks : [libellé, place]
export function plane(label, { hz, zero = 0, marks = [] } = {}) {
  const face = `<b>${label}</b><output></output>`, e = el("div", "pl" + (hz ? " hz" : ""), `<div class="lo">${face}</div><div class="hi" aria-hidden="true">${face}</div>`);
  for (const [n, at] of marks) { const m = el("i", "mk", n ? `<span>${n}</span>` : ""); m.style.setProperty("--m", at); e.append(m); }
  const o = e.querySelectorAll("output");
  return { e, set(v, txt, unit = "") { e.style.setProperty("--a", Math.min(v, zero)); e.style.setProperty("--b", Math.max(v, zero)); e.style.setProperty("--v", v); for (const q of o) { q.textContent = txt; if (unit) q.append(el("small", "", unit)); q.classList.toggle("w", String(txt).length > 4); } } };
}

// les cases d'une page. hz : couchées, pour les bandes basses. paint() : la table des réglages affichés
export function makeKit(dev, paint, hz = false) {
  const norm = (x) => { const d = dev.dsc(x); return (dev.val(x) - d.min) / (d.max - d.min); };
  const put = (x, n) => { const d = dev.dsc(x); dev.set(x, d.min + cl(n) * (d.max - d.min)); paint().get(x)?.(); };
  const dead = (x) => { const d = x === null ? null : dev.dsc(x); return !d || d.max <= d.min; };
  const cont = (x) => { const d = x === null ? null : dev.dsc(x); return !!d && d.fmt !== F.ENUM && d.max - d.min >= 24; };
  const tell = (x) => paint().get(x)?.();

  // un niveau. Tirer part de la valeur ; toucher va à l'endroit touché, aimanté aux repères
  function level(p, x, marks, name) {
    const d = dev.dsc(x), n = d.max - d.min, zero = d.min < 0 ? -d.min / n : d.fmt === F.ST16 ? (64 - d.min) / n : 0;
    const at = (marks ?? (d.fmt === F.PCT ? [25, 50, 75].map((q) => ["", d.max === 100 ? q : Math.round(q / 100 * 127)]) : [])).map(([t, v]) => [t, (v - d.min) / n, v]);
    const g = plane(name || d.label, { hz, zero, marks: at.filter(([, q]) => q > .02 && q < .98) }), e = g.e, sh = () => { const [a, u] = show(dev.dsc(x), dev.val(x)); g.set(norm(x), a, u); e.setAttribute("aria-valuetext", `${a} ${u}`); };
    e.setAttribute("role", "slider"); e.setAttribute("aria-label", name || d.label); paint().set(x, sh); sh();
    drag(e, () => norm(x), (s, dx, dy) => put(x, s + (hz ? dx : dy * 1.1)), { up: (m, c, ev, r) => {
      if (m || c) return; let v = hz ? (ev.clientX - r.left) / r.width : 1 - (ev.clientY - r.top) / r.height; const k = at.concat([["", 0, d.min], ["", 1, d.max], ["", zero, d.min + zero * n]]).sort((a, b) => Math.abs(a[1] - v) - Math.abs(b[1] - v))[0];
      if (Math.abs(k[1] - v) < .06) { dev.set(x, k[2]); tell(x); } else put(x, v);
    } });
    keys(e, (a, b) => put(x, norm(x) + (a + b) / n)); p.append(e); return e;
  }
  // un choix : tous les mots, l'un en couleur
  function pick(p, x, cols, names, cls = "") {
    const d = dev.dsc(x), n = d.names.length ? d.names : Array.from({ length: d.max - d.min + 1 }, (_, k) => String(d.min + k)), e = el("div", "pick " + cls, `<b>${d.label}</b><div></div>`), box = e.lastChild;
    e.style.setProperty("--n", hz || cls === "all" ? cols : n.length > 8 ? 2 : 1); e.classList.toggle("few", n.length < 3);
    n.forEach((v, k) => { const b = el("button"); b.textContent = names?.[k] ?? v; if (b.textContent.length > 7) b.classList.add("lg"); b.onclick = () => { dev.set(x, d.min + k); tell(x); }; box.append(b); });
    paint().set(x, () => box.querySelectorAll("button").forEach((b, k) => b.setAttribute("aria-pressed", d.min + k === dev.val(x)))); tell(x); p.append(e); return e;
  }
  // les durées utiles ; une autre, venue du potard, s'écrit à côté du nom
  function times(p, x, names, cols) {
    const d = dev.dsc(x), e = el("div", "pick", `<b>${d.label}</b><small></small><div></div>`), box = e.lastChild; e.style.setProperty("--n", hz ? cols : 1);
    const bs = names.map((n) => { const v = d.min + d.names.indexOf(n), b = el("button", "", n); b.onclick = () => { dev.set(x, v); tell(x); }; box.append(b); return [b, v]; });
    paint().set(x, () => { const v = dev.val(x); bs.forEach(([b, w]) => b.setAttribute("aria-pressed", v === w)); e.children[1].textContent = bs.some(([, w]) => w === v) ? "" : d.names[v - d.min]; }); tell(x); p.append(e); return e;
  }
  // une longue liste : le choix en couleur, ses voisins autour. Tirer la fait défiler, toucher le choix ouvre tout
  function wheel(p, label, { n, get, set, name, open }) {
    const e = el("div", "wh", `<b>${label}</b><small></small><div></div>`), box = e.lastChild, R = [-2, -1, 0, 1, 2], bs = R.map((k) => { const b = el("button", k ? Math.abs(k) > 1 ? "far" : "" : "it"); b.onclick = () => { if (skip) return; k ? go(get() + k) : open?.(); }; box.append(b); return b; }); let skip = false;
    const own = () => { const v = get(); R.forEach((k, i) => { const q = v + k, ok = q >= 0 && q < n; bs[i].textContent = ok ? name(q) : ""; bs[i].disabled = !ok; bs[i].classList.toggle("lg", ok && name(q).length > 7); }); e.children[1].textContent = `${v + 1}/${n}`; bs[2].setAttribute("aria-label", `${label} : ${name(v)}${open ? ". Voir la liste" : ""}`); };
    const go = (v) => { set(cl(v, 0, n - 1)); own(); };
    e.addEventListener("click", (ev) => { if (skip) { ev.stopPropagation(); ev.preventDefault(); skip = false; } }, true);
    let f = null; e.addEventListener("pointerdown", (ev) => { skip = false; f = { id: ev.pointerId, y: ev.clientY, v: get(), k: 0 }; });
    e.addEventListener("pointermove", (ev) => { if (f?.id !== ev.pointerId) return; const k = Math.round((f.y - ev.clientY) / 30); if (!skip && Math.abs(ev.clientY - f.y) > 10) { skip = true; e.setPointerCapture(ev.pointerId); } if (skip && k !== f.k) { f.k = k; go(f.v + k); } });
    const end = () => { f = null; if (skip) setTimeout(() => { skip = false; }, 60); }; e.addEventListener("pointerup", end); e.addEventListener("pointercancel", end);
    own(); p.append(e); e.own = own; return e;
  }
  function long(p, x, cols, box, o = {}) {
    const d = dev.dsc(x), name = (k) => String(o.names?.[k] ?? d.names[k] ?? d.min + k);
    const e = wheel(p, o.label || d.label, { n: d.max - d.min + 1, get: () => dev.val(x) - d.min, set: (v) => { dev.set(x, d.min + v); tell(x); }, name, open: () => {
      const base = paint().get(x), v = el("div", "over all"); v.style.setProperty("--c", getComputedStyle(e).getPropertyValue("--c")); const l = pick(v, x, cols, o.names, "all"), ls = paint().get(x); o.dress?.(l); paint().set(x, () => { base(); ls(); });
      l.addEventListener("click", (ev) => { if (!ev.target.closest("button")) return; paint().set(x, base); base(); v.remove(); }); box.append(v);
    } });
    paint().set(x, e.own); return e;
  }
  return { norm, put, dead, cont, level, pick, times, wheel, long };
}
// une valeur quelconque dans un aplat couché : get() 0..1, set(0..1), text() [valeur, unité]
export function bar(label, { zero = 0, get, set, text, tap }) {
  const g = plane(label, { hz: true, zero }), sh = () => g.set(get(), ...text()); drag(g.e, get, (s, dx) => { set(s + dx); sh(); }, { up: (m, c) => { if (!m && !c) { tap?.(); sh(); } } }); keys(g.e, (a, b) => { set(get() + (a + b) / 127); sh(); }); g.e.setAttribute("aria-label", label); sh(); g.sh = sh; return g;
}

// sous les quatre colonnes : ce qui est à la piste, ce qui est à tout le morceau (les réglages globaux du FM-1, de G à E)
export function reach(Z, ids) {
  let last = null; Z.classList.add("own"); ids.forEach((x, k) => {
    if (x === null) { last = null; return; } const song = x >= G && x < E; if (last && last.song === song) { last.e.style.gridColumn = `${last.k + 1}/${k + 2}`; return; }
    const e = el("small", song ? "sg1" : "", song ? "Full song" : "This track"); e.style.gridColumn = `${k + 1}/${k + 2}`; last = { e, k, song }; Z.append(e);
  });
}
