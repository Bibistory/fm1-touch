// SPDX-License-Identifier: GPL-3.0-only
import { Device } from "./device.js";
import { E, ENG, F, FAM, FX, MASTER, P, ZONES, engOf, show, shown } from "./skiff.js";
import { buildSeq, setTab } from "./seq.js";
const $ = (i) => document.getElementById(i), cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const COL = ["#ff5a36", "#22c3b4", "#ffbf00", "#9580ff", "#ff6fae", "#a3e635"], LAUNCH = ["boucle", "mesure", "temps", "direct"];
let dev = null, access = null, demo = null, view = "son", zone = 0, sub = {}, flat = false, keep = false, busy = false, wanted = false, lock = null;
let paint = new Map(), mixPaint = () => {}, offAll = () => {};
const el = (tag, cls, html = "") => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
let sayT; function say(m) { $("say").textContent = m; $("say").hidden = false; clearTimeout(sayT); sayT = setTimeout(() => { $("say").hidden = true; }, 4200); }

// --- branchement
async function connect(isDemo) {
  if (busy || dev) return; busy = true; $("msg").classList.remove("err"); $("bar").style.visibility = "visible"; const bar = $("bar").firstChild;
  try {
    if (isDemo) { $("msg").textContent = "Démarrage du FM-1 simulé…"; demo = access = await (await import("./demo/demo.js")).demoAccess(); demo.sound(); }
    else {
      if (!navigator.requestMIDIAccess) throw Object.assign(new Error(isSecureContext ? "Ce navigateur ne gère pas le MIDI. Ouvre cette page dans Chrome." : "Le MIDI demande une adresse en https."), { user: 1 });
      $("msg").textContent = "Accepte l'accès MIDI si Chrome le demande…";
      if (!access || demo) { try { access = await navigator.requestMIDIAccess({ sysex: true }); } catch { throw Object.assign(new Error("Accès MIDI refusé. Touche l'icône à gauche de l'adresse, Autorisations, puis autorise les appareils MIDI."), { user: 1 }); } demo = null; }
      access.onstatechange = (e) => { if (!dev && wanted && e.port.state === "connected" && e.port.type === "output") { clearTimeout(connect.t); connect.t = setTimeout(() => connect(false), 800); } else if (dev && e.port.state === "disconnected" && (e.port.id === dev.link.input.id || e.port.id === dev.link.output.id)) dev.lose(); };
    }
    $("msg").textContent = "Lecture du FM-1…";
    dev = await Device.open(access, (v) => { bar.style.transform = `scaleX(${v})`; });
    wanted = !isDemo; window.fm1 = { dev, demo };
    const on = (n, f) => dev.addEventListener(n, (e) => f(e.detail));
    on("changed", ({ x }) => { if (view === "arp") { arpSeen = [x, performance.now()]; arpTurn(); } paint.get(x)?.(); mixPaint(); }); on("mix", () => { mixPaint(); tabs(); }); on("play", play); on("knob", ({ k }) => { if (view === "arp") { arpTurn(); arpKnob(k); } else hot([k]); });
    on("page", () => { if (view === "son") page(); }); on("reload", () => { build(); tabs(); }); on("goto", follow); on("lost", lost);
    $("hi").hidden = true; $("st").textContent = `Skiff ${dev.version.replace(/^\D+/, "")}`; $("st").classList.toggle("demo", !!demo);
    if (dev.recovered) say("Effets ou solo restés en place au dernier branchement : réglages d'origine remis.");
    else if (!dev.panel) say("Skiff 2.7 ou plus est nécessaire pour changer la page du FM-1 et pour les effets sur tout le mix.");
    else if (!dev.bpmLock) say("Active BPM LOCK dans le menu du FM-1 pour que ses pages suivent le téléphone.");
    play(); mode(view); wake();
  } catch (e) { console.error(e); dev = null; if (isDemo) { demo?.stop(); demo = access = null; } $("msg").textContent = e.user ? e.message : `Connexion interrompue (${e.message}). Rebranche le câble et réessaie.`; $("msg").classList.add("err"); }
  finally { busy = false; $("bar").style.visibility = "hidden"; }
}
function lost() { dev = null; offAll = () => {}; $("hi").hidden = false; $("msg").textContent = "Le FM-1 ne répond plus. Rebranche le câble : la connexion reprend toute seule. Sinon, touche Connecter."; $("msg").classList.add("err"); }
async function wake() { try { lock = await navigator.wakeLock.request("screen"); } catch { /* sans verrou d'écran */ } }
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (view === "jeu") offAll(); } else if (dev) wake(); });

// --- gestes. Relatifs : la valeur part de là où elle était, sans saut
function drag(e, get, set, opt = {}) {
  let id = null;
  e.addEventListener("pointerdown", (ev) => {
    if (id !== null) return; id = ev.pointerId; e.setPointerCapture(id);
    const r = e.getBoundingClientRect(), x = ev.clientX, y = ev.clientY; let s = get(), ox = x, oy = y, moved = false; opt.down?.(ev, r);
    const mv = (ev) => { if (ev.pointerId !== id) return; if (!moved) { if (Math.hypot(ev.clientX - x, ev.clientY - y) < 6) return; moved = true; ox = ev.clientX; oy = ev.clientY; s = get(); } set(s, (ev.clientX - ox) / r.width, (oy - ev.clientY) / r.height); };
    const up = (ev) => { if (ev.pointerId !== id) return; id = null; e.removeEventListener("pointermove", mv); e.removeEventListener("pointerup", up); e.removeEventListener("pointercancel", up); opt.up?.(moved, ev.type === "pointercancel"); };
    e.addEventListener("pointermove", mv); e.addEventListener("pointerup", up); e.addEventListener("pointercancel", up);
  });
}
const hot = (a) => a.forEach((i) => { const k = document.querySelectorAll(".k")[i]; if (k) { k.classList.add("on"); clearTimeout(k.t); k.t = setTimeout(() => k.classList.remove("on"), 500); } });
function keys(e, step) { e.tabIndex = 0; e.addEventListener("keydown", (ev) => { const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0] }[ev.key]; if (d) { ev.preventDefault(); step(...d); } }); }
const norm = (x) => { const d = dev.dsc(x); return (dev.val(x) - d.min) / (d.max - d.min); };
const put = (x, n) => { const d = dev.dsc(x); dev.set(x, d.min + cl(n) * (d.max - d.min)); paint.get(x)?.(); };
const text = (o, x) => { const [v, u] = show(dev.dsc(x), dev.val(x)); o.textContent = v; o.classList.toggle("w", v.length > 5); if (u) o.append(el("small", "", u)); };
const cont = (x) => { const d = x === null ? null : dev.dsc(x); return !!d && d.fmt !== F.ENUM && d.max - d.min >= 24; };
const dead = (x) => { const d = x === null ? null : dev.dsc(x); return !d || d.max <= d.min; };

function fader(p, i, x) {
  if (dead(x)) return p.append(el("div", "t f nil"));
  const d = dev.dsc(x), n = d.max - d.min;
  if (d.fmt === F.ENUM && d.names.length > 1 && d.names.length <= 4) {
    const e = el("div", "t seg", `<b>${d.label}</b><output></output>` + d.names.map((_, k) => `<button data-v="${k}"></button>`).join(""));
    e.querySelectorAll("button").forEach((b, k) => { b.textContent = d.names[k]; b.onclick = () => { dev.set(x, d.min + k); paint.get(x)(); hot([i]); }; });
    paint.set(x, () => e.querySelectorAll("button").forEach((b, k) => b.setAttribute("aria-pressed", d.min + k === dev.val(x)))); paint.get(x)(); return p.append(e);
  }
  const e = el("div", "t f", `<b>${d.label}</b><output></output>`); paint.set(x, () => { e.style.setProperty("--v", norm(x)); text(e.lastChild, x); }); paint.get(x)();
  drag(e, () => norm(x), (s, _, dy) => { put(x, s + dy * 1.15); hot([i]); }); keys(e, (a, b) => { put(x, norm(x) + (a + b) / n); hot([i]); }); p.append(e);
}
function pad(p, i, a, b) {
  const e = el("div", "t xy", `<i class="v"></i><i class="h"></i><i class="p"></i><b>${dev.dsc(a).label} ↔</b><output></output><b class="y">${dev.dsc(b).label} ↕</b><output class="y"></output>`), o = e.querySelectorAll("output");
  const sh = () => { e.style.setProperty("--x", norm(a)); e.style.setProperty("--y", norm(b)); text(o[0], a); text(o[1], b); }; paint.set(a, sh); paint.set(b, sh); sh();
  drag(e, () => [norm(a), norm(b)], (s, dx, dy) => { put(a, s[0] + dx * 1.1); put(b, s[1] + dy * 1.1); hot([i, i + 1]); }); keys(e, (x, y) => { put(a, norm(a) + x / 127); put(b, norm(b) + y / 127); hot([i, i + 1]); }); p.append(e);
}
function env(p, ids) {
  const e = el("div", "t env", '<svg preserveAspectRatio="none" viewBox="0 0 400 100"><path fill="var(--c)" opacity=".45"/><path fill="none" stroke="var(--c)" stroke-width="4" vector-effect="non-scaling-stroke"/></svg>' + ids.map((x, i) => `<b style="left:calc(${i * 25}% + 12px)">${dev.dsc(x).label} ${i === 2 ? "↕" : "↔"}</b><output style="left:calc(${i * 25}% + 12px)"></output>`).join(""));
  const P = e.querySelectorAll("path"), o = e.querySelectorAll("output");
  const sh = () => { const [a, d, s, r] = ids.map(norm), y = 100 - s * 58, A = 5 + a * 90, D = A + 5 + d * (190 - A), c = `M0 100L${A} 42Q${A + (D - A) * .25} ${y} ${D} ${y}L300 ${y}Q${300 + r * 25} 100 ${305 + r * 95} 100`; P[0].setAttribute("d", c + "Z"); P[1].setAttribute("d", c); ids.forEach((x, i) => text(o[i], x)); };
  ids.forEach((x) => paint.set(x, sh)); sh(); let q = 0;
  drag(e, () => ids.map(norm), (s, dx, dy) => { put(ids[q], s[q] + (q === 2 ? dy * 1.3 : dx * 2.2)); hot([q]); }, { down: (ev, r) => { q = Math.min(3, Math.floor((ev.clientX - r.left) / r.width * 4)); } }); p.append(e);
}

// une liste de choix, tous visibles
function pick(p, x, cols, names, cls = "") {
  const d = dev.dsc(x), n = d.names.length ? d.names : Array.from({ length: d.max - d.min + 1 }, (_, k) => String(d.min + k)), e = el("div", "t pick " + cls, `<b>${d.label}</b>`); e.style.setProperty("--n", cols);
  n.forEach((v, k) => { const b = el("button", ""); b.textContent = names?.[k] ?? v; b.onclick = () => { dev.set(x, d.min + k); paint.get(x)?.(); }; e.append(b); });
  paint.set(x, () => e.querySelectorAll("button").forEach((b, k) => b.setAttribute("aria-pressed", d.min + k === dev.val(x)))); paint.get(x)(); p.append(e); return e;
}

// --- Son
const fam = () => ZONES[zone][1], pages = () => shown(fam(), dev.eng), cur = () => pages()[Math.min(sub[fam()] || 0, pages().length - 1)];
function page() {
  const p = $("pg"), z = ZONES[zone]; paint = new Map(); $("son").style.setProperty("--c", COL[dev.sel]); p.innerHTML = '<div id="tabs"></div>';
  [...$("nav").children].forEach((b, i) => { b.setAttribute("aria-pressed", i === zone); b.hidden = !!ZONES[i][1] && !shown(ZONES[i][1], dev.eng).length; });
  if (z[1] && !pages().length) { zone = 0; return page(); }
  let ids = dev.eng.home, pads = [0];
  if (z[1]) {
    const c = cur(), l = pages(); ids = c.ids; pads = c.pad || [];
    if (l.length > 1) l.forEach((q, i) => { const b = el("button", ""); b.textContent = q.t; b.setAttribute("aria-pressed", q === c); b.onclick = () => { sub[fam()] = i; page(); open(); }; $("tabs").append(b); });
    if (c.env && !flat) { env(p, ids); pads = null; }
  }
  if (pads) for (let i = 0; i < 4; i++) if (!flat && pads.includes(i) && cont(ids[i]) && cont(ids[i + 1])) { pad(p, i, ids[i], ids[i + 1]); i++; } else fader(p, i, ids[i]);
  for (let i = 1; i < 5; i++) p.append(el("div", "k", `Potard ${i}`));
}
const open = () => dev.go(fam(), fam() ? cur() : null);       // la même page sur le FM-1
function follow({ fam: f, page: q }) {
  if (view !== "son" && view !== "seq" && view !== "arp") return;
  if (f === "SEQ") { setTab(FAM.SEQ.pages.indexOf(q)); return mode("seq"); } if (f === "ARP") { if (view !== "arp") mode("arp"); else arpFrame(FAM.ARP.pages.indexOf(q)); return; }
  const z = ZONES.findIndex((x) => x[1] === f); if (z < 0) return; zone = z; if (f) sub[f] = Math.max(0, shown(f, dev.eng).indexOf(q)); if (view === "son") page(); else mode("son"); }
function tabs() { [...$("tr").children].forEach((b, i) => { b.setAttribute("aria-pressed", i === dev.sel); b.style.opacity = dev.mute[i] ? .45 : 1; }); }
$("nav").innerHTML = ZONES.map((z) => `<button>${z[0]}</button>`).join(""); [...$("nav").children].forEach((b, i) => { b.onclick = () => { zone = i; page(); open(); }; });
$("tr").innerHTML = COL.map((c, i) => `<button style="--c:${c}" aria-label="Piste ${i + 1}">T${i + 1}</button>`).join(""); [...$("tr").children].forEach((b, i) => { b.onclick = () => dev.select(i).then(tabs).catch(() => {}); });

// --- Jeu. Un effet : tenir pour l'entendre, glisser pour doser, lâcher pour le rendre
function hold(e, on, off) {
  let id = null, lat = false; const stop = () => { id = null; lat = false; e.classList.remove("on"); e.style.setProperty("--v", 0); off(); };
  e.addEventListener("pointerdown", (ev) => { if (id !== null) return; if (lat) return stop(); id = ev.pointerId; e.setPointerCapture(id); e.classList.add("on"); mv(ev); });
  const mv = (ev) => { if (ev.pointerId !== id) return; const r = e.getBoundingClientRect(), v = cl((ev.clientX - r.left) / r.width, .06); e.style.setProperty("--v", v); on(v); };
  const up = (ev) => { if (ev.pointerId !== id) return; id = null; if (keep && ev.type === "pointerup") lat = true; else stop(); };
  e.addEventListener("pointermove", mv); e.addEventListener("pointerup", up); e.addEventListener("pointercancel", up); e.addEventListener("lostpointercapture", up); return () => { if (id !== null || lat) stop(); };
}
let dropped = null; const live = { dep: 100, shi: 0 };
function buildJeu() {
  offAll(); const J = $("jeu"), offs = []; J.innerHTML = ""; const tiles = [], Q = el("div", "cols"); J.append(Q);
  dev.t.forEach((t, i) => {
    const c = el("div", "col"); c.style.setProperty("--c", COL[i]); const b = el("div", "t f mix", `<b>T${i + 1} <i>${dev.engines[t.eng]}</i></b><output></output><small></small>`); b.setAttribute("role", "button");
    const tap = () => dev.toggle(i).catch(() => {});
    drag(b, () => dev.t[i].p[0], (s, _, dy) => { dev.level(i, s + dy * 127); mixPaint(); }, { up: (m, x) => { if (!m && !x) tap(); } });
    keys(b, (x, y) => { dev.level(i, dev.t[i].p[0] + x + y); mixPaint(); }); b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(); } });
    c.append(b); tiles.push(b);
    for (const n of engOf(t.eng).fx) { const f = el("div", "t fx", `<b>${FX[n].n}</b>`), lab = f.firstChild; offs.push(hold(f, (v) => { dev.fx(i, n, v); if (FX[n].steps) lab.textContent = FX[n].steps[Math.min(2, Math.floor(v * 3))]; }, () => { lab.textContent = FX[n].n; dev?.fxOff(i, n); })); c.append(f); }
    Q.append(c);
  });
  // FX live : tout ce que donne le bouton FX du FM-1, tenu avec une touche ou un potard
  const M = el("div", "", '<div class="t xy"><i class="v"></i><i class="h"></i><i class="p"></i><b>Filtre ↔</b><output></output><b class="y">Crush ↕</b><output class="y"></output></div>'); M.id = "ma"; J.append(M);
  let xy = null, thr = 0; const mk = new Set(), x = M.firstChild, xo = x.querySelectorAll("output");
  const go = () => dev?.master({ keys: [...mk], xy, thr, dep: live.dep, shi: live.shi });
  const px = () => { const [a, b] = xy || [0, 0]; x.style.setProperty("--x", .5 + a / 200); x.style.setProperty("--y", b / 100); x.classList.toggle("on", !!xy); xo[0].textContent = a ? (a < 0 ? "Bas " : "Haut ") + Math.abs(a) : "Off"; xo[1].textContent = b || "Off"; }; px();
  drag(x, () => xy || [0, 0], (s, dx, dy) => { xy = [Math.round(cl(s[0] + dx * 230, -100, 100)), Math.round(cl(s[1] + dy * 130, 0, 100))]; if (Math.abs(xy[0]) < 4) xy[0] = 0; px(); go(); }, { up: () => { if (!keep) { xy = null; px(); go(); } } });
  const R = el("div", "two"); M.append(R);
  const T = el("div", "t fx", "<b>Envoi écho</b>"); offs.push(hold(T, (v) => { thr = Math.round(v * 100); go(); }, () => { thr = 0; go(); })); R.append(T);
  const I = el("div", "t fx amt", "<b></b><output></output>"), harm = () => { const l = [...mk].filter((k) => k !== 7 && k !== 9 && k !== 18 && k !== 19).pop(); return l === 14 || l === 16; };
  const pi = () => { const k = harm() ? "shi" : "dep"; I.firstChild.textContent = k === "shi" ? "Shimmer" : "Intensité"; I.lastChild.textContent = live[k]; I.style.setProperty("--v", live[k] / 100); }; pi();
  drag(I, () => live[harm() ? "shi" : "dep"], (s, dx) => { live[harm() ? "shi" : "dep"] = Math.round(cl(s + dx * 110, 0, 100)); pi(); go(); }); R.append(I);
  // un doigt posé joue l'effet ; en glissant, il passe d'un bouton à l'autre
  const K = el("div", "keys"), at = new Map(), lat = new Set(); M.append(K);
  const set = (b, o) => { const k = +b.dataset.k; b.classList.toggle("on", o); mk.delete(k); if (o) mk.add(k); pi(); go(); };
  for (const [n, k] of MASTER) { const b = el("button", "", n); b.dataset.k = k; b.onkeydown = (e) => { if (e.key === " " && !e.repeat) set(b, true); }; b.onkeyup = b.onblur = (e) => { if (e.type === "blur" ? mk.has(k) && !lat.has(b) && ![...at.values()].includes(b) : e.key === " ") set(b, false); }; K.append(b); }
  K.onpointerdown = (e) => { const b = e.target.closest("[data-k]"); if (!b) return; if (lat.delete(b)) return set(b, false); if (b.classList.contains("on")) return; K.setPointerCapture(e.pointerId); at.set(e.pointerId, b); set(b, true); };
  K.onpointermove = (e) => { const o = at.get(e.pointerId); if (!o) return; const b = document.elementFromPoint(e.clientX, e.clientY)?.closest("#ma [data-k]"); if (!b || b === o || b.classList.contains("on")) return; at.set(e.pointerId, b); o.classList.remove("on"); mk.delete(+o.dataset.k); set(b, true); };
  K.onpointerup = K.onpointercancel = K.onlostpointercapture = (e) => { const b = at.get(e.pointerId); if (!b) return; at.delete(e.pointerId); if (keep && e.type === "pointerup") lat.add(b); else set(b, false); };
  offs.push(() => { at.clear(); lat.clear(); K.querySelectorAll(".on").forEach((b) => b.classList.remove("on")); mk.clear(); xy = null; px(); pi(); go(); });
  const D = el("button", ""); D.id = "drop"; K.append(D);
  D.onclick = async () => { dev.soloEnd(); const l = dropped || dev.mute.map((m, i) => m !== !!dev.staged[i] ? -1 : i).filter((i) => i >= 0); if (dropped) dropped = null; else if (l.length) dropped = l; for (const i of l) await dev.toggle(i).catch(() => {}); mixPaint(); };
  if (!dev.panel) M.querySelectorAll(".t,[data-k]").forEach((e) => { e.style.opacity = .3; e.style.pointerEvents = "none"; });
  mixPaint = () => { tiles.forEach((b, i) => { const l = dev.t[i].p[0], o = b.children[1], [v, u] = show(dev.dsc(P.LEVEL), l); b.style.setProperty("--v", l / 127); b.classList.toggle("off", dev.mute[i]); b.classList.toggle("wait", !!dev.staged[i]); o.textContent = v; if (u) o.append(el("small", "", u)); b.children[2].textContent = dev.staged[i] ? (dev.mute[i] ? "Relance…" : "Coupe…") : dev.mute[i] ? "Muet" : ""; b.setAttribute("aria-label", `Piste ${i + 1}, ${dev.mute[i] ? "muette" : "active"}`); }); D.textContent = dropped ? "Tout relancer" : "Tout couper"; $("lq").textContent = "Coupe : " + LAUNCH[dev.launch]; };
  offAll = () => offs.forEach((f) => f()); mixPaint();
}
// --- Mix : par piste, volume, pan, reverb, muet, solo
function buildMix() {
  const M = $("mix"), pt = []; M.innerHTML = "";
  dev.t.forEach((t, i) => {
    const c = el("div", "strip"); c.style.setProperty("--c", COL[i]);
    const bar = (cls, id, name, vert, f) => {
      const e = el("div", "t " + cls, `<b>${name}</b><output></output>`), d = dev.dsc(id), n = d.max - d.min;
      const sh = () => { const v = dev.t[i].p[id], [a, u] = id === P.PAN && !v ? ["C", ""] : show(d, v); e.style.setProperty("--v", (v - d.min) / n); e.lastChild.textContent = a; if (u) e.lastChild.append(el("small", "", u)); };
      const go = (v) => { dev.tset(i, id, f ? f(v) : v); sh(); };
      drag(e, () => dev.t[i].p[id], (s, dx, dy) => go(s + (vert ? dy : dx) * n * 1.1)); keys(e, (x, y) => go(dev.t[i].p[id] + x + y)); c.append(e); pt.push(sh);
    };
    bar("f", P.LEVEL, `T${i + 1} ${dev.engines[t.eng]}`, true); bar("fx pan", P.PAN, "Pan", false, (v) => Math.abs(v) < 5 ? 0 : v); bar("fx", P.REV, "Reverb", false);
    const w = el("div", "two"), m = el("button", "", "Muet"), s = el("button", "", "Solo"); m.onclick = () => dev.toggle(i).catch(() => {}); s.onclick = () => dev.solo(i).catch(() => {}); w.append(m, s); c.append(w); M.append(c);
    pt.push(() => { const so = dev.solos.has(i); c.classList.toggle("off", dev.mute[i]); m.classList.toggle("wait", !!dev.staged[i]); m.setAttribute("aria-pressed", dev.mute[i] && !dev.solos.size); s.setAttribute("aria-pressed", so); });
  });
  mixPaint = () => { pt.forEach((f) => f()); $("lq").textContent = "Coupe : " + LAUNCH[dev.launch]; }; mixPaint();
}
// --- Arp : en haut les quatre potards, dessous une ligne par page du FM-1, huit cases égales. Le cadre : la page que les potards contrôlent
const lastArp = {}; let arpFrame = () => {}, arpKnob = () => {}, arpAt = 0, arpSeen = null;
// un réglage et un potard qui bougent ensemble disent quelle page est ouverte (les deux messages arrivent dans un ordre ou l'autre)
const arpTurn = () => { if (!arpSeen || performance.now() - arpSeen[1] > 150) return; const i = dev.turned("ARP", arpSeen[0]); if (i >= 0) arpFrame(i); };
function buildArp() {
  const A = $("arp"), side = el("div", "side"), box = el("div", "arps"), pgs = FAM.ARP.pages; paint = new Map(); A.innerHTML = ""; A.style.setProperty("--c", COL[dev.sel]); A.append(side, box);
  const nm = dev.dsc(P.AMODE).names, labs = dev.t.map((t, i) => {
    const r = el("div", "lab"); r.style.setProperty("--c", COL[i]); const b = el("button", "", `<b>T${i + 1}</b> <span>${dev.engines[t.eng]}</span>`), m = el("button", "mu"); b.onclick = () => { if (dev.sel !== i) dev.select(i).catch(() => {}); };
    m.onclick = () => { const v = dev.t[i].p[P.AMODE]; if (v) lastArp[i] = v; dev.tset(i, P.AMODE, v ? 0 : lastArp[i] || 1); paint.get(P.AMODE)(); mixPaint(); }; r.append(b, m); side.append(r); return [r, b, m]; });
  // longue liste : le choix en grand, deux flèches, et « Liste » ouvre tous les choix sur tout l'écran
  const long = (p, x, cols) => {
    const d = dev.dsc(x), e = el("div", "t step", `<b>${d.label}</b><small></small><output></output><button aria-label="${d.label} précédent">◀</button><button>Liste</button><button aria-label="${d.label} suivant">▶</button>`), [dn, li, up] = e.querySelectorAll("button");
    const sh = () => { const v = dev.val(x); text(e.querySelector("output"), x); e.querySelector("small").textContent = `${v - d.min + 1} / ${d.names.length}`; dn.disabled = v <= d.min; up.disabled = v >= d.max; }, go = (k) => { dev.set(x, Math.max(d.min, Math.min(d.max, dev.val(x) + k))); paint.get(x)(); };
    const base = () => { sh(); lb(); }; paint.set(x, base); sh(); dn.onclick = () => go(-1); up.onclick = () => go(1); p.append(e);
    li.onclick = () => { const o = el("div", "over"), l = pick(o, x, cols), ls = paint.get(x); paint.set(x, () => { base(); ls(); }); l.addEventListener("click", (ev) => { if (ev.target.tagName !== "BUTTON") return; paint.set(x, base); base(); o.remove(); }); box.append(o); };
  };
  // les vitesses utiles, dans l'ordre du potard (DIV_ORDER du firmware : binaire et ternaire mêlés, du plus lent au plus rapide) ; les autres restent au potard et s'affichent en haut
  const rate = (p, x) => {
    const d = dev.dsc(x), e = el("div", "t pick rate", `<b>${d.label}</b><small></small>`); e.style.setProperty("--n", 3);
    const bs = ["1/4", "1/8", "8T", "1/16", "16T", "1/32"].map((n) => { const v = d.min + d.names.indexOf(n), b = el("button", "", n); b.onclick = () => { dev.set(x, v); paint.get(x)(); }; e.append(b); return [b, v]; });
    paint.set(x, () => { const v = dev.val(x); bs.forEach(([b, w]) => b.setAttribute("aria-pressed", v === w)); e.querySelector("small").textContent = d.names[v - d.min]; }); paint.get(x)(); p.append(e);
  };
  // un pourcentage : on glisse sur la barre, ou on touche un quart
  const level = (p, x) => {
    const d = dev.dsc(x), e = el("div", "t lvl", `<b>${d.label}</b><small></small><div class="lvb"></div>`), bar = e.lastChild, bs = [25, 50, 75, 100].map((q) => { const v = Math.round(q / 100 * d.max), b = el("button", "", String(q)); b.onclick = () => { dev.set(x, v); paint.get(x)(); }; e.append(b); return [b, v]; });
    paint.set(x, () => { bar.style.setProperty("--v", norm(x)); const [v, u] = show(d, dev.val(x)); e.querySelector("small").textContent = `${v} ${u || ""}`; bs.forEach(([b, w]) => b.setAttribute("aria-pressed", dev.val(x) === w)); }); paint.get(x)();
    drag(bar, () => norm(x), (s, dx) => put(x, s + dx)); bar.setAttribute("aria-label", d.label); keys(bar, (a, b) => put(x, norm(x) + (a + b) / (d.max - d.min))); p.append(e);
  };
  const lb = () => labs.forEach(([r, b, m], i) => { const v = dev.t[i].p[P.AMODE]; b.setAttribute("aria-pressed", dev.sel === i); r.classList.toggle("off", !v); m.textContent = nm[v]; m.setAttribute("aria-label", `Arpège de la piste ${i + 1}`); });
  const kh = el("div", "khead", [1, 2, 3, 4].map((k) => `<span><i>${k}</i>Potard ${k}</span>`).join("")); box.append(kh);
  const go = (i) => { if (dev.panel && dev.bpmLock) arpFrame(i); dev.go("ARP", pgs[i]); };
  const P2 = pgs.map((q, i) => {
    const p = el("section", "apg"); p.setAttribute("aria-label", `Page ${i + 1} du FM-1`); box.append(p);
    q.ids.forEach((x, k) => { if (x === P.AMODE) long(p, x, 5); else if (x === P.ARATE) rate(p, x); else if (x === P.AOCT) pick(p, x, 2); else if (cont(x)) level(p, x); else fader(p, k, x); });
    p.addEventListener("pointerdown", () => go(i), true); return p;                      // la page du FM-1 suit la case touchée
  });
  arpFrame = (i) => { arpAt = i; if (i) box.querySelector(".over")?.remove(); P2.forEach((p, k) => p.classList.toggle("act", k === i)); };
  arpKnob = (k) => { for (const e of [P2[arpAt].children[k], kh.children[k]]) { e.classList.add("hot"); clearTimeout(e.t); e.t = setTimeout(() => e.classList.remove("hot"), 700); } };
  arpFrame(dev.loc?.fam === "ARP" ? Math.max(0, pgs.indexOf(dev.loc.page)) : 0);
  mixPaint = () => { lb(); paint.forEach((f) => f()); }; mixPaint();
}
function play() { $("play").classList.toggle("on", dev.playing); $("play").textContent = dev.playing ? "■" : "▶"; }
const build = () => {
  if (view === "jeu") buildJeu(); else if (view === "son") page(); else if (view === "mix") buildMix(); else if (view === "arp") buildArp();
  else { offAll(); paint = new Map(); const q = buildSeq(dev, { col: COL, el, say, drag, fader, pick, launch: () => { $("lq").textContent = "Coupe : " + LAUNCH[dev.launch]; } }); offAll = q.off; mixPaint = () => { paint.forEach((f) => f()); q.mix(); }; }
};
function mode(v) {
  offAll(); offAll = mixPaint = () => {}; view = v; const son = v === "son";
  for (const [b, k] of [["m0", "son"], ["m2", "seq"], ["m4", "arp"], ["m1", "jeu"], ["m3", "mix"]]) { $(b).setAttribute("aria-pressed", k === v); $(k).hidden = k !== v; }
  $("vw").hidden = $("tr").hidden = !son; $("keep").hidden = v !== "jeu"; $("lq").hidden = son || v === "arp";
  if (!dev) return; dev.wantFollow = son || v === "seq" || v === "arp"; dev.setFollow(dev.wantFollow); if (v !== "seq") dev.stepsOn = null;
  build(); tabs(); if (son) open(); if (v === "arp") dev.go("ARP", dev.loc?.fam === "ARP" ? dev.loc.page : FAM.ARP.pages[0]);
  if (v === "jeu" || v === "mix" || v === "arp") (async () => { for (let i = 0; i < 6; i++) await dev?.dumpTrack(i); await dev?.readPerform(); mixPaint(); })().catch(() => {}); else if (!son) dev.readPerform().catch(() => {});
}
$("m0").onclick = () => mode("son"); $("m1").onclick = () => mode("jeu"); $("m2").onclick = () => mode("seq"); $("m4").onclick = () => mode("arp"); $("m3").onclick = () => mode("mix"); $("go").onclick = () => { full(); connect(false); }; $("dm").onclick = () => connect(true);
$("vw").onclick = () => { flat = !flat; $("vw").textContent = flat ? "Pads" : "Curseurs"; page(); };
$("keep").onclick = () => { keep = !keep; $("keep").setAttribute("aria-pressed", keep); if (!keep && view === "jeu") offAll(); };
$("lq").onclick = () => dev.setLaunch((dev.launch + 1) % 4).catch(() => {}); $("play").onclick = () => dev.transport(dev.playing ? 2 : 1).catch(() => {});
const full = () => { if (!document.fullscreenElement && matchMedia("(pointer:coarse)").matches) document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).then(() => screen.orientation?.lock?.("landscape")).catch(() => {}); };
$("fs").onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.("landscape")).catch(() => {}); };
document.addEventListener("fullscreenchange", () => { $("fs").hidden = !!document.fullscreenElement; }); if (matchMedia("(display-mode:fullscreen)").matches) $("fs").hidden = true;
document.addEventListener("contextmenu", (e) => e.preventDefault()); mode("son");
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
