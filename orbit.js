// SPDX-License-Identifier: GPL-3.0-only
// Second appui sur Home : les six pistes en anneaux, vues de haut et de biais. Un tour, c'est le motif de la piste ; ce qui joue passe devant.
// Dessiné d'après les notes du FM-1, pas d'après le son : l'app ne l'entend pas.
import { G, P, isKit, show } from "./skiff.js";
import { nameOf } from "./deck.js";
const TAU = Math.PI * 2, KN = ["--k1", "--k2", "--k3", "--k4"], N = "C C# D D# E F F# G G# A A# B".split(" ");
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
let yaw = 0, tilt = .5;                    // le point de vue, gardé d'une fois sur l'autre

// les notes d'un motif : départ, durée, hauteur de 0 à 1
function events(steps, len, kit) {
  const ev = []; let last = [];
  for (let s = 0; s < len; s++) {
    const q = steps[s]; if (!q || q.time === 2) { last = []; continue; } if (q.time === 1) { last.forEach((e) => { e.n++; }); continue; }
    last = [...(kit ? [0, 1, 2, 3, 4, 5, 6, 7].filter((k) => q.hit >> k & 1).map((k) => ({ s, n: 1, y: k })) : []), ...q.notes.map((y) => ({ s, n: 1, y: kit ? 8 : y }))]; ev.push(...last);
  }
  const ys = ev.map((e) => e.y), a = Math.min(...ys), d = Math.max(kit ? 7 : 12, Math.max(...ys) - a); ev.forEach((e) => { e.h = (e.y - a) / d; }); return ev;
}

export function buildOrbit(p, { dev, el, COL }) {
  const Z = el("div", "orb", '<canvas aria-hidden="true"></canvas><div class="ob"><b></b><small></small></div><div class="oc"><b></b><small></small></div><div class="ov1"></div>'); Z.setAttribute("role", "img"); Z.setAttribute("aria-label", "Les six pistes en mouvement"); p.append(Z);
  const c = Z.firstChild, g = c.getContext("2d"), [bpm, bs] = Z.children[1].children, [chd, cs] = Z.children[2].children, big = Z.children[3], col = COL.map(rgb), offs = [];
  const on = (n, f) => { const h = (e) => f(e.detail); dev.addEventListener(n, h); offs.push(() => dev.removeEventListener(n, h)); };
  let W = 0, H = 0, raf = 0, then = performance.now(), kick = 0, chat = 0; const sparks = [], waves = [];
  const T = COL.map(() => ({ ev: [], len: 16, sig: "", pos: 0, from: 0, at: 0, per: 125, h: -1, lit: 0, a: 1 }));
  const fit = () => { const r = Z.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; c.width = W * k; c.height = H * k; g.setTransform(k, 0, 0, k, 0, 0); };
  const ro = new ResizeObserver(fit); ro.observe(Z); offs.push(() => ro.disconnect());
  const read = () => T.forEach((o, i) => { const t = dev.t[i], n = Math.max(1, t.p[P.SLEN]), kit = isKit(t.eng), s = dev.steps[i], sig = n + "|" + kit + s.slice(0, n).map((q) => q ? q.time + "," + q.notes.join(".") + "," + q.hit : "-").join(";"); if (sig !== o.sig) { o.sig = sig; o.len = n; o.kit = kit; o.ev = events(s, n, kit); } });
  let soon = 0; const later = () => { soon ||= setTimeout(() => { soon = 0; read(); }, 40); }; offs.push(() => clearTimeout(soon)); on("step", later); on("mix", later);
  const say = (t, notes) => { if (t !== dev.sel || !notes.length) return; const l = [...new Set(notes)].sort((a, b) => a - b); chd.textContent = l.length > 1 && nameOf(l) || l.slice(0, 4).map((x) => N[x % 12]).join(" "); chat = performance.now(); };
  const burst = (t, hs) => { const o = T[t]; o.lit = 1; if (dev.mute[t]) return; waves.push({ t, a: 1 }); if (o.kit && hs.includes(0)) kick = 1; for (const h of hs) for (let k = 0; k < 5; k++) sparks.push({ t, x: (Math.random() - .5) * .1, y: .06 + h * .3, z: 0, vx: (Math.random() - .5) * .5, vy: .3 + Math.random() * .6, vz: (Math.random() - .5) * .3, a: 1 }); if (sparks.length > 240) sparks.splice(0, sparks.length - 240); };
  on("head", () => T.forEach((o, i) => {
    const h = dev.head[i], now = performance.now(); if (h === o.h) return; if (o.h >= 0 && now - o.at < 3000) o.per = o.per * .5 + (now - o.at) * .5; const d = o.h < 0 || h < 0 ? 0 : ((h - o.h) % o.len + o.len * 1.5) % o.len - o.len / 2; o.dir = d < 0 ? -1 : 1; o.h = h; o.at = now; if (h < 0) return;
    const l = o.ev.filter((e) => e.s === h); if (l.length) { burst(i, l.map((e) => e.h)); if (!dev.mute[i] && !o.kit) say(i, l.map((e) => e.y)); }
  }));
  on("rung", (t) => { if (dev.playing && T[t].ev.length) return; const s = dev.rung[t]; burst(t, [.4]); if (!T[t].kit) say(t, s.ns); });      // joué au clavier
  // un potard tourné : sa valeur en grand
  on("changed", ({ x }) => { const k = dev.eng.home.indexOf(x); if (k < 0 || !dev.dsc(x)) return; const d = dev.dsc(x); big.style.setProperty("--c", `var(${KN[k]})`); big.innerHTML = "<small></small><b></b>"; big.firstChild.textContent = d.label; big.lastChild.textContent = show(d, dev.val(x)).join(" ").trim(); big.classList.add("on"); clearTimeout(big.t); big.t = setTimeout(() => big.classList.remove("on"), 1100); });

  // un doigt fait tourner la scène
  let f = null; Z.onpointerdown = (e) => { if (f) return; f = { id: e.pointerId, x: e.clientX, y: e.clientY }; Z.setPointerCapture(f.id); };
  Z.onpointermove = (e) => { if (e.pointerId !== f?.id) return; yaw -= (e.clientX - f.x) / W * 3; tilt = Math.min(1.35, Math.max(.16, tilt + (e.clientY - f.y) / H * 1.6)); f.x = e.clientX; f.y = e.clientY; }; Z.onpointerup = Z.onpointercancel = (e) => { if (e.pointerId === f?.id) f = null; };

  const frame = (now) => {
    raf = requestAnimationFrame(frame); if (!W) return; const dt = Math.min(.05, (now - then) / 1000); then = now; kick *= Math.exp(-dt * 7);
    if (!f) yaw += (0 - yaw) * Math.min(1, dt * .8);      // le point de vue revient doucement : ce qui joue reste devant
    const sw = Math.sin(now / 5200) * .06, ct = Math.cos(tilt), st = Math.sin(tilt), D = 3.1, F = Math.min(W * .98, H * (1.55 + (1 - st) * .55)) * (1 + kick * .025), cx = W / 2, cy = H * (.44 + .1 * ct);
    const pt = (r, a, y) => { const x = r * Math.sin(a + yaw + sw), z = r * Math.cos(a + yaw + sw), k = F / (D - z * ct - y * st); return [cx + x * k, cy + (z * st - y * ct) * k, z, k]; };
    g.globalCompositeOperation = "source-over"; g.fillStyle = "#07070a"; g.fillRect(0, 0, W, H);
    const hub = g.createRadialGradient(cx, cy, 0, cx, cy, W * .5), sc = col[dev.sel]; hub.addColorStop(0, `rgba(${sc},${.2 + kick * .16})`); hub.addColorStop(1, `rgba(${sc},0)`); g.fillStyle = hub; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "lighter"; g.lineCap = "round"; g.lineJoin = "round";
    const R = (i) => .36 + i * .148, draw = [];
    T.forEach((o, i) => {
      o.lit *= Math.exp(-dt * 5); o.a += ((dev.mute[i] ? .16 : 1) - o.a) * Math.min(1, dt * 8);
      const to = o.h >= 0 ? o.h + o.dir * Math.min(1, (now - o.at) / o.per) : o.pos + dt * .35; let d = ((to - o.pos) % o.len + o.len * 1.5) % o.len - o.len / 2; o.pos += o.h >= 0 ? d * Math.min(1, dt * 22) : d; o.pos = (o.pos % o.len + o.len) % o.len;
      const r = R(i), ang = (s) => (s - o.pos) / o.len * TAU, rs = col[i], sel = i === dev.sel;
      g.beginPath(); for (let k = 0; k <= 72; k++) { const q = pt(r, k / 72 * TAU, 0); k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } g.strokeStyle = `rgba(${rs},${(sel ? .75 : .3) * o.a + o.lit * .25})`; g.lineWidth = sel ? 2.4 : 1.2; g.stroke();
      const every = o.len > 32 ? 4 : 1; for (let s = 0; s < o.len; s += every) { const q = pt(r, ang(s), 0); g.fillStyle = `rgba(${rs},${(s % 4 ? .35 : .8) * o.a})`; const z = (s % 4 ? .9 : 1.7) * q[3] / F * D; g.beginPath(); g.arc(q[0], q[1], z, 0, TAU); g.fill(); }
      for (const e of o.ev) { const a = ang(e.s), b = ang(e.s + Math.min(e.n, o.len - e.s) - .22), m = pt(r, (a + b) / 2, 0); draw.push({ i, o, e, a, b, r, z: m[2] }); }
    });
    // les notes, de la plus loin à la plus proche : un rideau de lumière, haut comme la note
    draw.sort((x, y) => x.z - y.z);
    for (const { i, o, e, a, b, r, z } of draw) {
      const act = o.h >= 0 && !dev.mute[i] && (o.h - e.s + o.len) % o.len < e.n ? 1 : 0, near = .45 + .55 * (z / r + 1) / 2, y = .05 + e.h * .3 + act * o.lit * .07, n = Math.max(1, Math.min(18, Math.ceil(Math.abs(b - a) * 7))), up = [], lo = [], y0 = o.kit ? Math.max(0, y - .05) : 0;
      for (let k = 0; k <= n; k++) { const t = a + (b - a) * k / n; up.push(pt(r, t, y)); lo.push(pt(r, t, y0)); }
      const al = o.a * near, cc = act ? col[i].map((v) => Math.round(v + (255 - v) * (.12 + .5 * o.lit))) : col[i], m = n >> 1, gr = g.createLinearGradient(up[m][0], up[m][1], lo[m][0], lo[m][1] + .1);
      gr.addColorStop(0, `rgba(${cc},${(act ? .5 : .42) * al})`); gr.addColorStop(1, `rgba(${cc},${(act ? .2 : .03) * al})`); g.fillStyle = gr; g.beginPath(); up.forEach((q, k) => k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); lo.reverse().forEach((q) => g.lineTo(q[0], q[1])); g.closePath(); g.fill();
      g.beginPath(); up.forEach((q, k) => k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); if (act) { g.strokeStyle = `rgba(${col[i]},${.35 * al})`; g.lineWidth = 11; g.stroke(); } g.strokeStyle = `rgba(${cc},${Math.min(1, (act ? 1 : .85) * al)})`; g.lineWidth = act ? 3.6 : 2; g.stroke();
    }
    // ce qui vient de jouer : une onde sur l'anneau, des étincelles
    for (let k = waves.length - 1; k >= 0; k--) { const w = waves[k]; w.a -= dt * 2.2; if (w.a <= 0) { waves.splice(k, 1); continue; } const s = (1 - w.a) * .2, q = pt(R(w.t), -yaw - sw, 0); g.strokeStyle = `rgba(${col[w.t]},${w.a * .8})`; g.lineWidth = 2; g.beginPath(); g.ellipse(q[0], q[1], (.03 + s) * q[3], (.03 + s) * q[3] * st, 0, 0, TAU); g.stroke(); }
    for (let k = sparks.length - 1; k >= 0; k--) { const s = sparks[k]; s.a -= dt * 1.5; if (s.a <= 0) { sparks.splice(k, 1); continue; } s.x += s.vx * dt; s.y += s.vy * dt; s.vy -= dt * .8; s.z += s.vz * dt; const r = R(s.t) + s.z, q = pt(r, s.x / r - yaw - sw, s.y); g.fillStyle = `rgba(${col[s.t].map((v) => Math.min(255, v + 60))},${s.a})`; g.beginPath(); g.arc(q[0], q[1], 1 + s.a * 1.6, 0, TAU); g.fill(); }
    const o = T[dev.sel], b = String(show(dev.dsc(G), dev.g[0])[0]); if (bpm.textContent !== b) bpm.textContent = b; const l = o.h < 0 ? "BPM" : `BPM  ${o.h + 1}/${o.len}`; if (bs.textContent !== l) bs.textContent = l;
    chd.style.opacity = Math.max(0, 1 - Math.max(0, now - chat - 700) / 900); const nm = `Piste ${dev.sel + 1}`; if (cs.textContent !== nm) cs.textContent = nm; cs.style.color = COL[dev.sel];
  };
  read(); fit(); T.forEach((o, i) => { o.h = dev.head[i]; o.at = then; o.pos = Math.max(0, o.h); o.dir = 1; }); dev.watchSteps(null, dev.sel); raf = requestAnimationFrame(frame);
  return { mix: later, off: () => { cancelAnimationFrame(raf); clearTimeout(big.t); offs.forEach((x) => x()); dev.stepsOn = null; } };
}
