// SPDX-License-Identifier: GPL-3.0-only
import { Device } from "./device.js";
import { buildViz } from "./viz.js";
import { COL, E, F, FAM, FX, G, MASTER, P, ZONES, engOf, icon, show, vis } from "./skiff.js";
import { buildCombos, comboBar, st as cst } from "./combo.js";
import { Live, buildLive } from "./live.js";
import { buildPads } from "./pads.js";
import { buildSave } from "./save.js";
import { buildDeck, vizHead } from "./deck.js";
import { buildHome } from "./home.js";
import { buildOrbit } from "./orbit.js";
import { ib, ico } from "./icons.js";
import { arpView } from "./arpview.js";
import { nameOf } from "./deck.js";
import { buildSound } from "./sound.js";
import { buildSeq, setTab } from "./seq.js";
const NAV = document.getElementById("nav"), KEEP = Object.assign(document.createElement("button"), { id: "keep", textContent: "Garder l'effet" }), $ = (i) => document.getElementById(i), cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const LAUNCH = ["boucle", "mesure", "temps", "direct"], WHEN = ["à la fin de la boucle", "à la prochaine mesure", "au prochain temps", "tout de suite"];
// quand les haut-parleurs agissent : au-dessus de leur colonne
const quant = () => { const b = $("lq"), l = dev.launch; if (b.l === l) return; b.l = l; b.innerHTML = ib(["loop", "bar", "note", "bolt"][l], LAUNCH[l]); b.setAttribute("aria-label", `Couper ou relancer une piste : ${WHEN[l]}`); };
let dev = null, access = null, demo = null, view = "son", zone = 0, sub = {}, keep = false, busy = false, wanted = false, lock = null;
let paint = new Map(), mixPaint = () => {}, offAll = () => {};
const el = (tag, cls, html = "") => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const APP = 44; let sav = null; let sayT; function say(m) { $("say").textContent = m; $("say").hidden = false; clearTimeout(sayT); sayT = setTimeout(() => { $("say").hidden = true; }, 4200); }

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
    wanted = !isDemo; part = new Live(dev); window.fm1 = { dev, demo, live: part };
    const on = (n, f) => dev.addEventListener(n, (e) => f(e.detail));
    on("head", () => { if (view === "son") vizHead(); if (view === "mix" && mixAt === 4) mixHead(); }); on("rung", (t) => { if (view === "son" && t === dev.sel) vizHead(); }); on("heard", (e) => { if (view === "arp") arpHear(e); }); on("cursor", (c) => { if (view === "seq") seqUI?.cursor(c); }); let usr = false; on("changed", ({ x }) => { if (x === E && usr !== !!dev.eng.usr) { usr = !usr; if (view === "son") page(true); } if (x === P.ROOT || x === P.SCALE) sndSync(); arpSeen = [x, performance.now()]; if (view === "arp") arpTurn(); else if (view === "mix") mixTurn(); else if (view === "son") sonTurn(); paint.get(x)?.(); if (x >= E && x < E + 8) paint.get("fm")?.(); mixPaint(); }); on("mix", () => { mixPaint(); tabs(); }); on("play", play); on("knob", ({ k }) => { if (view === "arp") { arpTurn(); arpKnob(k); } else if (view === "mix") { mixTurn(); mixKnob(k); } else { if (view === "son") sonTurn(); hot([k]); } });
    sav = buildSave($("m5"), $("sav"), { dev, el, say, idle: () => { if (view === "jeu") offAll(); return part?.end(); }, other: { name: "Version 2", go: () => { location.href = "v2/#" + (demo ? "demo" : "go"); } } }); for (const n of ["proj", "sound", "play", "reload"]) on(n, () => sav.sync()); on("save", () => { if (view !== "jeu") sav.open(); }); on("hist", undos); on("rec", recs); on("sound", () => sndSync()); on("page", () => { if (view === "son") page(); }); on("fm", () => { if (view === "son" && fam() === "EDIT") paint.forEach((f) => f()); }); on("op", () => { if (view === "son" && fam() === "EDIT" && cur().fm) page(); }); on("reload", () => { build(); tabs(); }); sndSync = buildSound($("snd"), { dev, el, say, S: snd, host: () => view === "son" ? $("pg") : $(view) }); on("goto", follow); on("eu", () => { if (!dev.eu?.hand || view === "jeu") return; if (view === "seq") seqUI.show(2); else { setTab(2); mode("seq"); } }); on("lost", lost);
    $("hi").hidden = true; $("st").textContent = `App ${APP} · Skiff ${dev.version.replace(/^\D+/, "")}`; $("st").classList.toggle("demo", !!demo);
    if (dev.recovered) say("Effets ou solo restés en place au dernier branchement : réglages d'origine remis.");
    else if (!dev.panel) say("Skiff 2.7 ou plus est nécessaire pour changer la page du FM-1 et pour les effets sur tout le mix.");
    else if (!dev.bpmLock) say("Active BPM LOCK dans le menu du FM-1 pour que ses pages suivent le téléphone.");
    play(); undos(); mode(view); wake();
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
const hot = (a) => a.forEach((i) => { for (const k of [[...document.querySelectorAll("main:not([hidden]) :is(.apg.act,.kn4) [data-k]")].find((e) => (e.dataset.k || "").split(" ").includes(String(i)))]) if (k) { k.classList.add("on"); clearTimeout(k.t); k.t = setTimeout(() => k.classList.remove("on"), 500); } });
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
  const e = el("div", "t env", '<svg preserveAspectRatio="none" viewBox="0 0 400 100"><path fill="url(#kg)" opacity=".45"/><path fill="none" stroke="url(#kg)" stroke-width="4" vector-effect="non-scaling-stroke"/></svg>' + ids.map((x, i) => `<b style="left:calc(${i * 25}% + 12px)">${dev.dsc(x).label} ${i === 2 ? "↕" : "↔"}</b><output style="left:calc(${i * 25}% + 12px)"></output>`).join(""));
  const P = e.querySelectorAll("path"), o = e.querySelectorAll("output");
  const sh = () => { const [a, d, s, r] = ids.map(norm), y = 100 - s * 58, A = 5 + a * 90, D = A + 5 + d * (190 - A), c = `M0 100L${A} 42Q${A + (D - A) * .25} ${y} ${D} ${y}L300 ${y}Q${300 + r * 25} 100 ${305 + r * 95} 100`; P[0].setAttribute("d", c + "Z"); P[1].setAttribute("d", c); ids.forEach((x, i) => text(o[i], x)); };
  ids.forEach((x) => paint.set(x, sh)); sh(); let q = 0;
  drag(e, () => ids.map(norm), (s, dx, dy) => { put(ids[q], s[q] + (q === 2 ? dy * 1.3 : dx * 2.2)); hot([q]); }, { down: (ev, r) => { q = Math.min(3, Math.floor((ev.clientX - r.left) / r.width * 4)); } }); p.append(e);
}

// une liste de choix, tous visibles
function pick(p, x, cols, names, cls = "") {
  const d = dev.dsc(x), n = d.names.length ? d.names : Array.from({ length: d.max - d.min + 1 }, (_, k) => String(d.min + k)), e = el("div", "t pick " + cls, `<b>${d.label}</b>`); e.style.setProperty("--n", cols);
  n.forEach((v, k) => { const b = el("button", ""); b.textContent = names?.[k] ?? v; if (n.length > 1 && b.textContent.length > 7) b.classList.add("lg"); b.onclick = () => { dev.set(x, d.min + k); paint.get(x)?.(); }; e.append(b); });
  paint.set(x, () => e.querySelectorAll("button").forEach((b, k) => b.setAttribute("aria-pressed", d.min + k === dev.val(x)))); paint.get(x)(); p.append(e); return e;
}

// longue liste : le choix en grand, deux flèches, et « Liste » ouvre tous les choix par-dessus `box`
// o : names (libellés), pic (dessin de la valeur), only (le dessin seul), tag (texte du coin), dress (habille la liste)
function long(p, x, cols, box, o = {}) {
  const d = dev.dsc(x), e = el("div", "t step" + (o.only ? " only" : ""), `<b>${o.label || d.label}</b><small></small><div class="now"><output></output><span></span></div><button aria-label="${d.label} précédent">◀</button><button>Liste</button><button aria-label="${d.label} suivant">▶</button>`), [dn, li, up] = e.querySelectorAll("button");
  const own = () => { const v = dev.val(x); text(e.querySelector("output"), x); if (o.names) e.querySelector("output").textContent = o.names[v - d.min]; if (o.pic) e.querySelector("span").innerHTML = o.pic(); e.querySelector("small").textContent = o.tag?.() ?? `${v - d.min + 1} / ${d.max - d.min + 1}`; dn.disabled = v <= d.min; up.disabled = v >= d.max; };
  own.own = own; paint.set(x, own); own(); p.append(e); e.own = own;
  const go = (k) => { dev.set(x, cl(dev.val(x) + k, d.min, d.max)); paint.get(x)(); }; dn.onclick = () => go(-1); up.onclick = () => go(1);
  li.onclick = () => { const base = paint.get(x), v = el("div", "over"), l = (v.style.setProperty("--c", getComputedStyle(e).getPropertyValue("--c")), pick(v, x, cols, o.names)), ls = paint.get(x); o.dress?.(l); paint.set(x, () => { base(); ls(); }); l.addEventListener("click", (ev) => { if (!ev.target.closest("button")) return; paint.set(x, base); base(); v.remove(); }); box.append(v); };
  return own;
}
// les durées utiles, dans l'ordre du potard (binaire et ternaire mêlés, de la plus lente à la plus rapide) ; les autres restent au potard et s'affichent en haut
function times(p, x, names, cols) {
  const d = dev.dsc(x), e = el("div", "t pick rate", `<b>${d.label}</b><small></small>`); e.style.setProperty("--n", cols);
  const bs = names.map((n) => { const v = d.min + d.names.indexOf(n), b = el("button", "", n); b.onclick = () => { dev.set(x, v); paint.get(x)(); }; e.append(b); return [b, v]; });
  paint.set(x, () => { const v = dev.val(x); bs.forEach(([b, w]) => b.setAttribute("aria-pressed", v === w)); e.querySelector("small").textContent = d.names[v - d.min]; }); paint.get(x)(); p.append(e);
}
// un niveau : on glisse sur la barre, ou on touche une valeur. marks : [libellé, valeur] ; par défaut les quarts
function level(p, x, marks, name) {
  const d = dev.dsc(x), z = d.min < 0 ? -d.min / (d.max - d.min) : 0, e = el("div", "t lvl", `<b>${name || d.label}</b><small></small><div class="lvb"></div>`), bar = e.lastChild; marks ??= d.fmt !== F.PCT ? [] : [25, 50, 75, 100].map((q) => [String(q), d.max === 100 ? q : Math.min(d.max, Math.round(q / 100 * 127))]).map(([n, v]) => [n === "100" && d.max === 120 ? "Max" : n, v]);
  e.style.setProperty("--m", marks.length || 1); if (!marks.length) e.classList.add("solo");
  const bs = marks.map(([n, v]) => { const b = el("button", "", n); b.onclick = () => { dev.set(x, v); paint.get(x)(); }; e.append(b); return [b, v]; });
  paint.set(x, () => { const n = norm(x); bar.style.setProperty("--v", n); bar.style.setProperty("--a", Math.min(n, z)); bar.style.setProperty("--b", Math.max(n, z)); e.querySelector("small").textContent = show(dev.dsc(x), dev.val(x)).join(" ").trim(); bs.forEach(([b, w]) => b.setAttribute("aria-pressed", dev.val(x) === w)); }); paint.get(x)();
  drag(bar, () => norm(x), (s, dx) => put(x, s + dx)); bar.setAttribute("aria-label", name || d.label); keys(bar, (a, b) => put(x, norm(x) + (a + b) / (d.max - d.min))); p.append(e);
}

let seqUI = null;
// --- Son
// pads ou curseurs, au choix page par page (gardé d'une fois sur l'autre)
const PADS = ["Mix", "Delay", "Reverb", "Insert", "Env", "Env 2"]; let flats = {}; try { flats = JSON.parse(localStorage.flats || "{}"); } catch { /* rien de gardé */ }
const vw = () => { const d = DECK(fam()), t = d && cur().t; $("vw").hidden = view !== "son" || !d || !PADS.includes(t); $("vw").innerHTML = flats[t] ? ib("pad", "Pads") : ib("sliders", "Curseurs"); };
let deck = null;                             // l'écran à deux lignes affiché : { key, frame }
const DECK = (f) => !!f;
const snd = { open: null }; let sndSync = () => {}, homeOff = () => {};             // la liste des sons ouverte
// la colonne FX, Scale… reste visible partout, Home est en haut ; rien n'y est allumé dans Séq, Arp, Punch FX et Mix
const lit = () => { [...NAV.children].forEach((b, i) => { b.setAttribute("aria-pressed", view === "son" && i + 1 === zone); b.disabled = !!dev && !vis(ZONES[i + 1][1], dev.eng).length; }); $("m0").setAttribute("aria-pressed", view === "son" && !zone); };
const dock = () => { for (const e of [NAV, $("snd")]) e.style.setProperty("--c", COL[dev?.sel || 0]); lit(); };
const fam = () => ZONES[zone][1], pages = () => vis(fam(), dev.eng), cur = () => pages()[Math.min(sub[fam()] || 0, pages().length - 1)];
function page(same) {
  if (same && deck && DECK(fam()) && deck.key === fam() && deck.frame(cur())) { sndSync(); return vw(); }
  deck = null; homeOff(); homeOff = () => {};
  const p = $("pg"), z = ZONES[zone]; paint = new Map(); $("son").style.setProperty("--c", COL[dev.sel]); p.innerHTML = '<div id="tabs"></div>';
  p.classList.toggle("ess", !z[1]); mixPaint = () => {}; lit();
  if (z[1] && !pages().length) { zone = 0; return page(); }
  const dk = DECK(z[1]); p.classList.toggle("dk", dk); $("son").classList.toggle("dk", dk);
  if (dk) { const f = z[1]; deck = { key: f, frame: buildDeck(p, { dev, el, drag, keys, pad, pick, long, times, level, env, paint, norm, put, cont, dead, say, flat: (t) => flats[t], pages: pages(), cur: cur(), open: (q) => { sub[f] = pages().indexOf(q); page(true); open(); } }) }; sndSync(); return vw(); }
  $("vw").hidden = true; sndSync(); p.classList.toggle("orbs", orbit); const h = (orbit ? buildOrbit : buildHome)(p, { dev, el, COL, drag, keys, level, pick, paint, cont, dead, say });
  homeOff = h.off; mixPaint = () => { h.mix(); quant(); }; mixPaint();
}
let orbit = false;                                              // Home, second appui : la vue animée
const open = () => dev.go(fam(), fam() ? cur() : null);       // la même page sur le FM-1
// Punch FX, second appui : l'écran de la page où est vraiment le FM-1 ; à défaut, celui d'avant
let leaving = false, before = "son";
function leave() { leaving = true; try { if (dev?.loc) follow(dev.loc); } finally { leaving = false; } if (view === "jeu") mode(before); }
function follow({ fam: f, page: q, again }) {
  if (f) orbit = false; else if (again && view === "son" && !zone && !snd.open && $("sav").hidden) { orbit = !orbit; return page(); }
  if (view !== "jeu") sav?.close();
  if (view === "jeu" && !leaving) return; if (f === "GLO") { const i = FAM.GLO.pages.indexOf(q); if (view !== "mix") mode("mix"); else mixFrame(i); return; }
  if (f === "SEQ") { const i = FAM.SEQ.pages.indexOf(q); if (view === "seq") return seqUI.show(i); setTab(i); return mode("seq"); } if (f === "ARP") { if (view !== "arp") mode("arp"); else arpFrame(FAM.ARP.pages.indexOf(q)); return; }
  const z = ZONES.findIndex((x) => x[1] === f); if (z < 0) return; zone = z; snd.open = null; if (f) sub[f] = Math.max(0, vis(f, dev.eng).indexOf(q)); if (view === "son") page(true); else mode("son"); }
function tabs() { recs(); spk(); [...$("tr").children].forEach((b, i) => { b.setAttribute("aria-pressed", i === dev.sel); b.classList.toggle("off", dev.mute[i]); const g = dev.t[i].eng; if (b.g !== g) { b.g = g; b.innerHTML = `${icon(g)}<b>${i + 1}</b>`; b.setAttribute("aria-label", `Piste ${i + 1}, ${dev.engines[g]}`); } }); }
const goZone = (i) => { const again = !i && dev && view === "son" && !zone && $("sav").hidden && !snd.open; orbit = again && !orbit; sav?.close(); zone = i; snd.open = null; if (view !== "son") return mode("son"); page(); open(); }; $("m0").onclick = () => goZone(0);
NAV.innerHTML = ZONES.slice(1).map((z) => `<button><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${z[2]}"/></svg>${z[0]}</button>`).join(""); [...NAV.children].forEach((b, i) => { b.onclick = () => goZone(i + 1); });
// la colonne des haut-parleurs, au même endroit partout : allumé, la piste joue ; barré, elle est coupée. En mode « Effacer » de Séq, elle vide la piste
$("sp").innerHTML = COL.map((c) => `<button style="--c:${c}"></button>`).join(""); [...$("sp").children].forEach((b, i) => { const f = () => { if (dev) dev.toggle(i).catch(() => {}); }; b.onpointerdown = f; b.onclick = (e) => { if (!e.detail) f(); }; });
function spk() { if (!dev) return; [...$("sp").children].forEach((b, i) => { const m = !!dev.mute[i], k = m ? "off" : "on"; if (b.k !== k) { b.k = k; b.innerHTML = ico(k); } b.classList.toggle("off", m); b.classList.toggle("wait", !!dev.staged[i]); b.setAttribute("aria-pressed", !m); b.setAttribute("aria-label", `Piste ${i + 1} : ${m ? "coupée" : "joue"}`); }); }
$("tr").innerHTML = COL.map((c, i) => `<button style="--c:${c}" aria-label="Piste ${i + 1}"></button>`).join(""); [...$("tr").children].forEach((b, i) => { const f = () => { if (view === "seq") seqUI?.track(i); if (dev.sel !== i) dev.select(i).then(tabs).catch(() => {}); }; b.onpointerdown = f; b.onclick = (e) => { if (!e.detail) f(); }; });

// --- Jeu. Un effet : tenir pour l'entendre, glisser pour doser, lâcher pour le rendre
// rel : la dose part aux trois quarts, et suit le doigt à partir de là
function hold(e, on, off, rel) {
  let id = null, lat = false, x0 = 0; const stop = () => { id = null; lat = false; e.classList.remove("on"); e.style.setProperty("--v", 0); off(); };
  e.addEventListener("pointerdown", (ev) => { if (id !== null) return; if (lat) return stop(); id = ev.pointerId; x0 = ev.clientX; e.setPointerCapture(id); e.classList.add("on"); mv(ev); });
  const mv = (ev) => { if (ev.pointerId !== id) return; const r = e.getBoundingClientRect(), v = cl(rel ? .75 + (ev.clientX - x0) / r.width : (ev.clientX - r.left) / r.width, .06); e.style.setProperty("--v", v); on(v); };
  const up = (ev) => { if (ev.pointerId !== id) return; id = null; if (keep && ev.type === "pointerup") lat = true; else stop(); };
  e.addEventListener("pointermove", mv); e.addEventListener("pointerup", up); e.addEventListener("pointercancel", up); e.addEventListener("lostpointercapture", up); return () => { if (id !== null || lat) stop(); };
}
let dropped = null; const live = { dep: 100, shi: 0 };
let part = null;                                                // les parties du morceau : elles restent en place quand on change d'écran
function buildJeu() {
  offAll(); const J = $("jeu"), offs = [], duo = cst.tab === 1; J.innerHTML = ""; const tiles = [], W = el("div", "jl"), Q = el("div", "cols"); J.append(W); comboBar(W, { el, redo: buildJeu });
  if (cst.tab === 2) offs.push(buildLive(W, J, { dev, live: part, el, say, COL, redo: buildJeu })); else if (duo) offs.push(buildCombos(W, J, { dev, el, hold, say, COL, redo: buildJeu })); else W.append(Q);
  if (!cst.tab) dev.t.forEach((t, i) => {
    const c = el("div", "col"); c.style.setProperty("--c", COL[i]); const b = el("div", "t f mix", `<b>T${i + 1} <i>${dev.engines[t.eng]}</i></b><output></output><small></small>`); b.setAttribute("role", "button");
    const tap = () => dev.toggle(i).catch(() => {});
    drag(b, () => dev.t[i].p[0], (s, _, dy) => { dev.level(i, s + dy * 127); mixPaint(); }, { up: (m, x) => { if (!m && !x) tap(); } });
    keys(b, (x, y) => { dev.level(i, dev.t[i].p[0] + x + y); mixPaint(); }); b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(); } });
    c.append(b); tiles.push(b);
    for (const n of engOf(t.eng).fx) { const f = el("div", "t fx", `${ico(n)}<b>${FX[n].n}</b>`), lab = f.lastChild; offs.push(hold(f, (v) => { dev.fx(i, n, v); if (FX[n].steps) lab.textContent = FX[n].steps[Math.min(2, Math.floor(v * 3))]; }, () => { lab.textContent = FX[n].n; dev?.fxOff(i, n); })); c.append(f); }
    Q.append(c);
  });
  // FX live : tout ce que donne le bouton FX du FM-1, tenu avec une touche ou un potard
  const M = el("div"), C = el("div", "mc"); M.id = "ma"; J.append(M); J.classList.toggle("duo", duo);
  let want = { xy: null, thr: 0 }, thr = 0; const mk = new Set();
  const go = () => dev?.master({ keys: [...mk], xy: want.xy, thr: Math.max(thr, want.thr), dep: live.dep, shi: live.shi });
  offs.push(buildPads(M, duo ? 2 : 1, { dev, el, drag, cl, kept: () => keep, master: (w) => { want = w; go(); } })); (duo ? W.querySelector(".cw") : M).append(C);
  const R = el("div", "two"); C.append(R);
  const T = el("div", "t fx kn3", "<b>Envoi écho</b>"); offs.push(hold(T, (v) => { thr = Math.round(v * 100); go(); }, () => { thr = 0; go(); })); R.append(T);
  const I = el("div", "t fx amt kn4c", "<b></b><output></output>"), harm = () => { const l = [...mk].filter((k) => k !== 7 && k !== 9 && k !== 18 && k !== 19).pop(); return l === 14 || l === 16; };
  const pi = () => { const k = harm() ? "shi" : "dep"; I.firstChild.textContent = k === "shi" ? "Shimmer" : "Intensité"; I.lastChild.textContent = live[k]; I.style.setProperty("--v", live[k] / 100); }; pi();
  drag(I, () => live[harm() ? "shi" : "dep"], (s, dx) => { live[harm() ? "shi" : "dep"] = Math.round(cl(s + dx * 110, 0, 100)); pi(); go(); }); R.append(I); if (duo) W.querySelector(".jt").append(KEEP); else { R.append(KEEP); R.className = "three"; }
  // un doigt posé joue l'effet ; en glissant, il passe d'un bouton à l'autre
  const K = el("div", "keys"), at = new Map(), lat = new Set(); C.append(K);
  const set = (b, o) => { const k = +b.dataset.k; b.classList.toggle("on", o); mk.delete(k); if (o) mk.add(k); pi(); go(); };
  for (const [n, k, i] of MASTER) { const b = el("button", "", ib(i, n)); b.dataset.k = k; if (i[0] === "r" && k < 5) b.setAttribute("aria-label", "Repeat " + n); if (k === 7 || k === 9) b.setAttribute("aria-label", k === 7 ? "Passe-bas" : "Passe-haut"); b.onkeydown = (e) => { if (e.key === " " && !e.repeat) set(b, true); }; b.onkeyup = b.onblur = (e) => { if (e.type === "blur" ? mk.has(k) && !lat.has(b) && ![...at.values()].includes(b) : e.key === " ") set(b, false); }; K.append(b); }
  K.onpointerdown = (e) => { const b = e.target.closest("[data-k]"); if (!b) return; if (lat.delete(b)) return set(b, false); if (b.classList.contains("on")) return; K.setPointerCapture(e.pointerId); at.set(e.pointerId, b); set(b, true); };
  K.onpointermove = (e) => { const o = at.get(e.pointerId); if (!o) return; const b = document.elementFromPoint(e.clientX, e.clientY)?.closest(".mc [data-k]"); if (!b || b === o || b.classList.contains("on")) return; at.set(e.pointerId, b); o.classList.remove("on"); mk.delete(+o.dataset.k); set(b, true); };
  K.onpointerup = K.onpointercancel = K.onlostpointercapture = (e) => { const b = at.get(e.pointerId); if (!b) return; at.delete(e.pointerId); if (keep && e.type === "pointerup") lat.add(b); else set(b, false); };
  offs.push(() => { at.clear(); lat.clear(); K.querySelectorAll(".on").forEach((b) => b.classList.remove("on")); mk.clear(); pi(); go(); });
  const D = el("button", ""); D.id = "drop"; K.append(D);
  D.onclick = async () => { dev.soloEnd(); const l = dropped || dev.mute.map((m, i) => m !== !!dev.staged[i] ? -1 : i).filter((i) => i >= 0); if (dropped) dropped = null; else if (l.length) dropped = l; for (const i of l) await dev.toggle(i).catch(() => {}); mixPaint(); };
  if (!dev.panel) C.querySelectorAll(".t,[data-k]").forEach((e) => { e.style.opacity = .3; e.style.pointerEvents = "none"; });
  mixPaint = () => { tiles.forEach((b, i) => { const l = dev.t[i].p[0], o = b.children[1], [v, u] = show(dev.dsc(P.LEVEL), l); b.style.setProperty("--v", l / 127); b.classList.toggle("off", dev.mute[i]); b.classList.toggle("wait", !!dev.staged[i]); o.textContent = v; if (u) o.append(el("small", "", u)); b.children[2].textContent = dev.staged[i] ? (dev.mute[i] ? "Relance…" : "Coupe…") : dev.mute[i] ? "Muet" : ""; b.setAttribute("aria-label", `Piste ${i + 1}, ${dev.mute[i] ? "muette" : "active"}`); }); D.innerHTML = dropped ? ib("on", "Relancer") : ib("off", "Couper"); D.setAttribute("aria-label", dropped ? "Tout relancer" : "Tout couper"); quant(); };
  offAll = () => offs.forEach((f) => f()); mixPaint();
}
// --- Mix : par piste, volume, pan, reverb, muet, solo
// Le bouton GLO du FM-1 : le mixeur, puis delay, reverb, chorus et tempo, communs à tout le morceau, deux pages à la fois
let mixAt = 0, mixHead = () => {}, mixFrame = () => {}, mixKnob = () => {};
const mixTurn = () => { if (!arpSeen || dev.loc?.fam !== "GLO" || performance.now() - arpSeen[1] > 150) return; const i = dev.turned("GLO", arpSeen[0]); if (i >= 0 && i !== mixAt) mixFrame(i); };
function buildMix() {
  const R = $("mix"), pgs = FAM.GLO.pages, B = el("div", "tabs"), M = el("div", mixAt ? "arps" : "strips"); R.innerHTML = ""; R.classList.toggle("bus", mixAt > 0); R.append(B, M); paint = new Map(); mixKnob = mixHead = () => {};
  const go = (i) => { mixFrame(i); dev.go("GLO", pgs[i]); };
  pgs.forEach((q, i) => { const b = el("button", "", q.t); b.onclick = () => go(i); B.append(b); });
  const tabsOn = () => [...B.children].forEach((b, i) => b.setAttribute("aria-pressed", i === mixAt)), first = mixAt ? mixAt - (mixAt + 1) % 2 : 0; tabsOn();
  if (!mixAt) { mixFrame = (i) => { if (i !== mixAt) { mixAt = i; buildMix(); } }; return strips(M); }
  R.style.setProperty("--c", "#f6f4ec");
  const rows = [first, first + 1].map((i) => {
    const p = el("section", "apg"); p.setAttribute("aria-label", `Page ${pgs[i].t} du FM-1`); M.append(p);
    pgs[i].ids.forEach((x) => {
      if (x === null || dead(x)) p.append(el("div", "t off")); else if (x === G + 4) times(p, x, ["1/4", "1/8D", "1/8", "8T", "1/16", "16T"], 3); else if (x === G) level(p, x, [90, 120, 140].map((n) => [String(n), n])); else if (cont(x)) level(p, x); else pick(p, x, 1);
      p.lastChild.dataset.k = pgs[i].ids.indexOf(x);
    });
    return p;
  });
  // à gauche, le dessin de la page encadrée ; il suit chaque réglage, au doigt comme au potard
  const vz = buildViz(dev, { el, pick }); M.before(vz.el); paint.forEach((f, x) => paint.set(x, () => { f(); vz.f(); })); mixHead = vz.f;
  mixFrame = (i) => { if (!i || i < first || i > first + 1) { mixAt = i; return buildMix(); } mixAt = i; vz.to(i); tabsOn(); rows.forEach((p, k) => p.classList.toggle("act", first + k === i)); };
  mixKnob = (k) => { for (const e of [rows[mixAt - first].children[k]]) { e.classList.add("hot"); clearTimeout(e.t); e.t = setTimeout(() => e.classList.remove("hot"), 700); } };
  mixFrame(mixAt); mixPaint = () => paint.forEach((f) => f());
}
// Filtre d'une piste, comme sur une table de DJ : au milieu rien, à gauche on coupe les aigus, à droite les graves. C'est l'INSERT de Skiff
// en FILTR (forme 0 passe-bas, 127 passe-haut). Un autre effet dans l'INSERT ne se remplace qu'au second geste, et revient au milieu
const insOld = new Map();
function filter(i, c) {
  const e = el("div", "t fx pan flt", "<b>Filtre</b><output></output>"), o = e.lastChild; let ask = 0, hold = null, base = 0; const snd = () => dev.t[i].eng + ":" + dev.t[i].preset, was = () => { const q = insOld.get(i); return q?.k === snd() ? q.n : null; };
  const at = () => { const [ty, a, , s] = dev.insOf(i); return !ty ? 0 : ty !== 9 || s > 42 && s < 85 ? null : s < 64 ? a - 127 : a; };
  const sh = () => { const v = hold ?? at(), ty = dev.insOf(i)[0], x = v === null ? 0 : v; e.classList.toggle("oth", v === null); e.style.setProperty("--v", (x + 127) / 254); o.textContent = v === null ? (ty === 9 ? "BP" : dev.dsc(P.ITYPE).names[ty]) : !x ? "Off" : (x < 0 ? "LP " : "HP ") + Math.round(Math.abs(x) / 1.27); e.setAttribute("aria-label", `Filtre de la piste ${i + 1}`); };
  const go = (v) => {
    if (hold === null) return; v = Math.round(cl(v, -115, 115)); if (Math.abs(v) < 8) v = 0; const n = dev.insOf(i); if (hold === v) return;
    if (n[0] !== 9 && !v) { hold = 0; return sh(); } hold = v; dev.insSet(i, [9, v < 0 ? 127 + v : v || (n[3] < 64 ? 127 : 0), n[0] === 9 ? n[2] : 40, v < 0 ? 0 : v > 0 ? 127 : n[3] < 64 ? 0 : 127, 127]); sh();
  };
  const end = () => { if (hold === 0 && dev.insOf(i)[0] === 9) { dev.insSet(i, was() || [0]); insOld.delete(i); } hold = null; if (i === dev.sel) dev.readInsert().catch(() => {}); sh(); };
  const open = () => {
    const v = at(), n = dev.insOf(i); if (v !== null) { if (!n[0]) insOld.delete(i); hold = v; return v; } hold = null;
    if (performance.now() - ask > 5000) { ask = performance.now(); say(`L'INSERT de la piste ${i + 1} fait ${o.textContent}. Glisse encore pour mettre le filtre à la place.`); return null; }
    ask = 0; insOld.set(i, { n, k: snd() }); hold = 0; return 0;
  };
  drag(e, () => base, (s, dx) => { if (s !== null) go(s + dx * 270); }, { down: () => { base = open(); }, up: (m, x) => { if (base === null) return; if (!m && !x && base) go(0); end(); } });      // un tap remet au milieu
  keys(e, (x, y) => { const v = open(); if (v !== null) { go(v + (x + y) * 8); end(); } }); c.append(e); return () => { if (hold === null) sh(); };
}
function strips(M) {
  const pt = [];
  dev.t.forEach((t, i) => {
    const c = el("div", "strip"); c.style.setProperty("--c", COL[i]);
    const bar = (cls, id, name, vert, f) => {
      const e = el("div", "t " + cls, `<b>${name}</b><output></output>`), d = dev.dsc(id), n = d.max - d.min;
      const sh = () => { const v = dev.t[i].p[id], [a, u] = id === P.PAN && !v ? ["C", ""] : show(d, v); e.style.setProperty("--v", (v - d.min) / n); e.lastChild.textContent = a; if (u) e.lastChild.append(el("small", "", u)); };
      const go = (v) => { dev.tset(i, id, f ? f(v) : v); sh(); };
      drag(e, () => dev.t[i].p[id], (s, dx, dy) => go(s + (vert ? dy : dx) * n * 1.1), { up: (m, x) => { if (vert && !m && !x && i !== dev.sel) dev.select(i).catch(() => {}); } }); keys(e, (x, y) => go(dev.t[i].p[id] + x + y)); c.append(e); pt.push(sh);
    };
    bar("f", P.LEVEL, `T${i + 1} ${dev.engines[t.eng]}`, true); bar("fx pan", P.PAN, "Pan", false, (v) => Math.abs(v) < 5 ? 0 : v); bar("fx", P.REV, "Reverb", false);
    const flt = filter(i, c); pt.push(flt);
    const w = el("div", "two"), m = el("button", "", "Muet"), s = el("button", "", "Solo"); m.onclick = () => dev.toggle(i).catch(() => {}); s.onclick = () => dev.solo(i).catch(() => {}); w.append(m, s); c.insertBefore(w, c.lastChild); M.append(c);
    pt.push(() => { const so = dev.solos.has(i); c.classList.toggle("off", dev.mute[i]); m.classList.toggle("wait", !!dev.staged[i]); m.setAttribute("aria-pressed", dev.mute[i] && !dev.solos.size); s.setAttribute("aria-pressed", so); });
  });
  const S = [...M.querySelectorAll(".strip")]; mixKnob = (k) => { const e = S[dev.sel].children[k]; e.classList.add("hot"); clearTimeout(e.t); e.t = setTimeout(() => e.classList.remove("hot"), 700); };
  mixPaint = () => { pt.forEach((f) => f()); S.forEach((c, i) => c.classList.toggle("sel", i === dev.sel)); quant(); }; mixPaint();
}
// --- Arp : en haut les quatre potards, dessous une ligne par page du FM-1, huit cases égales. Le cadre : la page que les potards contrôlent
let arpHear = () => {}, arpFrame = () => {}, arpKnob = () => {}, arpAt = 0, arpSeen = null;
// un réglage et un potard qui bougent ensemble disent quelle page est ouverte (les deux messages arrivent dans un ordre ou l'autre)
// sur les pages du patch FM6, un potard remet aussi SLOT, ALGO et FEEDBACK d'aplomb : ça ne dit rien de la page
const sonTurn = () => { const f = fam(); if (!DECK(f) || dev.loc?.page?.fm && [E, E + 1, E + 7].includes(arpSeen?.[0]) || !arpSeen || dev.loc?.fam !== f || performance.now() - arpSeen[1] > 150) return; const i = dev.turned(f, arpSeen[0]), n = i < 0 ? -1 : pages().indexOf(FAM[f].pages[i]); if (n >= 0 && n !== (sub[f] || 0)) { sub[f] = n; page(true); } };
const arpTurn = () => { if (!arpSeen || performance.now() - arpSeen[1] > 150) return; const i = dev.turned("ARP", arpSeen[0]); if (i >= 0) arpFrame(i); };
function buildArp() {
  const A = $("arp"), side = el("div", "aps"), box = el("div", "arps"), pgs = FAM.ARP.pages; paint = new Map(); A.innerHTML = ""; A.style.setProperty("--c", COL[dev.sel]); A.append(side, box);
  const nm = dev.dsc(P.AMODE).names, labs = dev.t.map((t, i) => {
    const r = el("div", "lab"); r.style.setProperty("--c", COL[i]); const m = el("button", "mu", "<b></b><span></span>"); m.firstChild.textContent = i + 1;
    m.onclick = () => { const v = dev.t[i].p[P.AMODE]; dev.tset(i, P.AMODE, v ? 0 : dev.lastArp[i] || 1); paint.get(P.AMODE)(); mixPaint(); }; r.append(m); side.append(r); return [r, m]; });
  const lb = () => labs.forEach(([r, m], i) => { const v = dev.t[i].p[P.AMODE]; r.classList.toggle("off", !v); m.lastChild.textContent = nm[v]; m.setAttribute("aria-label", `Arpège de la piste ${i + 1}`); });
  const P2 = pgs.map((q, i) => {
    const p = el("section", "apg"); p.setAttribute("aria-label", `Page ${i + 1} du FM-1`); box.append(p);
    q.ids.forEach((x, k) => { if (x === P.AMODE) long(p, x, 5, box); else if (x === P.ARATE) times(p, x, ["1/4", "1/8", "8T", "1/16", "16T", "1/32"], 3); else if (x === P.AOCT) pick(p, x, 2); else if (cont(x)) level(p, x); else fader(p, k, x); p.lastChild.dataset.k = k; });
    return p;                      // toucher une case règle sa valeur : la page des potards ne bouge pas
  });
  // à gauche, l'arpège dessiné, aux proportions de l'onde du LFO
  const Z = el("div", "t scv"), NN = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], T = dev.sel, q = (x) => dev.t[T].p[x]; box.prepend(Z); box.classList.add("av");
  const V = arpView(Z, () => ({ a: { mode: q(P.AMODE), oct: q(P.AOCT), gate: q(P.AGATE), swing: q(P.ASWING), prob: q(P.APROB), order: q(P.AORDER) }, heard: dev.heard[T], name: (n) => NN[n % 12] + (Math.floor(n / 12) - 1), label: `${nm[q(P.AMODE)]} · ${show(dev.dsc(P.ARATE), q(P.ARATE))[0]}`, tag: (ns) => ns.length > 1 ? nameOf(ns) || "" : "" }));
  arpHear = (e) => { if (e.t === T) { V.draw(); V.flash(e.n); } }; let was = [P.AMODE, P.AOCT, P.AORDER].map((x) => q(x)).join();
  const vd = () => { const k = [P.AMODE, P.AOCT, P.AORDER].map((x) => q(x)).join(); if (k !== was) { was = k; dev.heard[T].g = []; } V.draw(); };
  for (const x of [P.AMODE, P.ARATE, P.AOCT, P.AGATE, P.ASWING, P.APROB, P.AORDER]) { const f = paint.get(x); paint.set(x, () => { f(); vd(); }); }
  arpFrame = (i) => { arpAt = i; if (i) box.querySelector(".over")?.remove(); P2.forEach((p, k) => p.classList.toggle("act", k === i)); };
  arpKnob = (k) => { for (const e of [P2[arpAt].children[k]]) { e.classList.add("hot"); clearTimeout(e.t); e.t = setTimeout(() => e.classList.remove("hot"), 700); } };
  arpFrame(dev.loc?.fam === "ARP" ? Math.max(0, pgs.indexOf(dev.loc.page)) : 0);
  { const f = paint.get(P.AMODE); paint.set(P.AMODE, () => { f(); lb(); }); }
  mixPaint = () => { lb(); paint.forEach((f) => f()); }; mixPaint();
}
// --- REC et métronome. REC : la piste choisie ; à l'arrêt, le décompte de Skiff d'abord
let ct = 0, c0 = 0;
function recs() {
  if (!dev) return; $("met").setAttribute("aria-pressed", dev.click === 2); const b = $("rec"); b.setAttribute("aria-pressed", !!(dev.armed >> dev.sel & 1)); b.setAttribute("aria-label", `Enregistrer la piste ${dev.sel + 1}`); clearInterval(ct);
  const w = () => { if (!dev) return clearInterval(ct); b.textContent = dev.counting ? String(Math.max(1, Math.ceil(4 * dev.cin - (performance.now() - c0) * dev.g[0] / 60000))) : `● REC ${dev.sel + 1}`; }; if (dev.counting) { if (!c0) c0 = performance.now(); ct = setInterval(w, 60); } else c0 = 0; w();
}
$("met").onclick = () => dev?.setClick(!dev.click).catch(() => {});
$("rec").onclick = () => dev?.rec().then((on) => { if (on) say(dev.counting ? `Piste ${dev.sel + 1} : ${4 * dev.cin} temps de décompte, puis joue sur le FM-1.` : `La piste ${dev.sel + 1} enregistre ce que tu joues.`); }, () => {});
// --- annuler, rétablir
function undos() { const [a, b] = dev?.hist.can || [false, false]; $("un").disabled = !a && !dev?.arEnd; $("re").disabled = !b; }
for (const [b, d] of [["un", -1], ["re", 1]]) $(b).onclick = () => { dev?.arEnd?.(true); dev?.hist.step(d).then((m) => { if (m) say(m); }, () => {}); };
{ const dn = new Set(); addEventListener("pointerdown", (e) => { if (!dn.size) dev?.hist.touch(); dn.add(e.pointerId); }, true); for (const n of ["pointerup", "pointercancel"]) addEventListener(n, (e) => dn.delete(e.pointerId), true); addEventListener("keydown", (e) => { if (!e.repeat) dev?.hist.touch(); }, true); }
function play() { $("play").classList.toggle("on", dev.playing); $("play").textContent = dev.playing ? "■" : "▶"; }
const build = () => {
  if (view === "jeu") buildJeu(); else if (view === "son") page(); else if (view === "mix") buildMix(); else if (view === "arp") buildArp();
  else { offAll(); paint = new Map(); const q = buildSeq(dev, { spk, col: COL, el, say, drag, fader, pick, times, level, launch: () => { quant(); } }); offAll = q.off; seqUI = q; mixPaint = () => { paint.forEach((f) => f()); q.mix(); }; }
  dock(); sndSync();
};
function mode(v) {
  sav?.close();   offAll(); homeOff(); homeOff = offAll = mixPaint = () => {}; if (view !== "jeu") before = view; view = v; const son = v === "son";
  $("app").classList.toggle("spk", son || v === "seq" || v === "arp" || v === "jeu");
  for (const [b, k] of [[null, "son"], ["m2", "seq"], ["m4", "arp"], ["m1", "jeu"], ["m3", "mix"]]) { if (b) $(b).setAttribute("aria-pressed", k === v); $(k).hidden = k !== v; } lit(); snd.open = null;
  if (!son) $("vw").hidden = true;
  if (!dev) return; dev.wantFollow = true; dev.setFollow(true); if (v !== "seq") dev.stepsOn = null;
  build(); tabs(); if (son) open(); if (v === "mix") { if (dev.loc?.fam === "GLO") mixFrame(FAM.GLO.pages.indexOf(dev.loc.page)); dev.go("GLO", FAM.GLO.pages[mixAt]); } if (v === "arp") dev.go("ARP", dev.loc?.fam === "ARP" ? dev.loc.page : FAM.ARP.pages[0]);
  if (v === "jeu" || v === "mix" || v === "arp") (async () => { for (let i = 0; i < 6; i++) await dev?.dumpTrack(i); await dev?.readPerform(); mixPaint(); })().catch(() => {}); else if (!son) dev.readPerform().catch(() => {});
}
$("m1").onclick = () => view === "jeu" ? leave() : mode("jeu"); $("m2").onclick = () => mode("seq"); $("m4").onclick = () => mode("arp"); $("m3").onclick = () => mode("mix"); $("go").onclick = () => { full(); connect(false); }; $("dm").onclick = () => connect(true);
$("vw").onclick = () => { if (DECK(fam())) { const t = cur().t; flats[t] = !flats[t]; try { localStorage.flats = JSON.stringify(flats); } catch { /* pas de mémoire */ } } page(); };
KEEP.innerHTML = ib("lock", "Garder"); KEEP.setAttribute("aria-label", "Garder l'effet"); KEEP.setAttribute("aria-pressed", false); KEEP.onclick = () => { keep = !keep; KEEP.setAttribute("aria-pressed", keep); if (!keep && view === "jeu") offAll(); };
$("lq").onclick = () => { const l = (dev.launch + 1) % 4; say(`Couper ou relancer une piste : ${WHEN[l]}.`); dev.setLaunch(l).catch(() => {}); }; $("play").onclick = () => dev.transport(dev.playing ? 2 : 1).catch(() => {});
const full = () => { if (!document.fullscreenElement && matchMedia("(pointer:coarse)").matches) document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).then(() => screen.orientation?.lock?.("landscape")).catch(() => {}); };
$("fs").onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.("landscape")).catch(() => {}); };
document.addEventListener("fullscreenchange", () => { $("fs").hidden = !!document.fullscreenElement; }); if (matchMedia("(display-mode:fullscreen)").matches) $("fs").hidden = true;
document.addEventListener("contextmenu", (e) => e.preventDefault()); mode("son");
// une nouvelle version : avant la connexion, la page se recharge ; en plein jeu, elle le dit seulement
$("hi").append(el("p", "ver", `Version ${APP}`));
// en venant de la version 2 : la connexion reprend, et le premier doigt rend le plein écran et le son
if (/^#(go|demo)$/.test(location.hash)) { const d = location.hash === "#demo"; history.replaceState(null, "", location.pathname); addEventListener("pointerup", () => { full(); demo?.sound(); }, { once: true }); connect(d); }
if ("serviceWorker" in navigator) {
  const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register("sw.js").then((r) => document.addEventListener("visibilitychange", () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!had) return; if (!dev && !wanted) location.reload(); else say("Nouvelle version prête : ferme l'app et rouvre-la."); });
}
