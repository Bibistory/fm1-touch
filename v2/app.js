// SPDX-License-Identifier: GPL-3.0-only
// Version 2 : même moteur que la version 1 (device.js et les siens, à la racine), autre écran.
// Les aplats sont des valeurs, les ronds et les gélules ce qui joue. À gauche les six pistes, en bas tout le reste, au milieu une chose à la fois.
import { Device } from "../device.js";
import { COL, E, FAM, FX, KIT, MASTER, P, ZONES, engOf, isDrum, show, vis } from "../skiff.js";
import { buildCombos, comboBar, st as cst } from "../combo.js";
import { Live, buildLive } from "../live.js";
import { buildPads } from "../pads.js";
import { buildSave } from "../save.js";
import { nameOf } from "../deck.js";
import { buildOrbit } from "../orbit.js";
import { ib, ico } from "../icons.js";
import { arpView } from "../arpview.js";
import { buildSound } from "../sound.js";
import { sonsView } from "./sons.js";
import { buildSeq, setTab } from "../seq.js";
import { relief } from "./relief.js";
import { bar, cl, drag, el, keys, makeKit } from "./kit.js";
import { buildDeck, vizHead } from "./deck.js";
import { buildHome } from "./home.js";
import { buildMix } from "./mix.js";
import { waveNote, waveSync } from "./wave.js";
import { vizNote } from "./engviz.js";
const $ = (i) => document.getElementById(i), APP = "1.46", LAUNCH = ["Boucle", "Mesure", "Temps", "Direct"], WHEN = ["à la fin de la boucle", "à la prochaine mesure", "au prochain temps", "tout de suite"];
const KEEP = el("button", "", ib("lock", "Garder")), LQ = el("button"); KEEP.id = "keep"; LQ.id = "lq";
let dev = null, access = null, demo = null, view = "son", zone = 0, sub = {}, keep = false, busy = false, wanted = false, part = null, sav = null;
let paint = new Map(), mixPaint = () => {}, offAll = () => {}, kit = null, flat = null;      // kit : les cases debout ; flat : couchées
let sayT; function say(m) { $("say").textContent = m; $("say").hidden = false; clearTimeout(sayT); sayT = setTimeout(() => { $("say").hidden = true; }, 4200); }
// quand les ronds de la colonne agissent
const quant = () => { const l = dev.launch; if (LQ.l === l) return; LQ.l = l; LQ.innerHTML = ib(["loop", "bar", "note", "bolt"][l], LAUNCH[l]); LQ.setAttribute("aria-label", `Couper ou relancer une piste : ${WHEN[l]}`); };

// --- branchement
async function connect(isDemo) {
  if (busy || dev) return; busy = true; $("msg").classList.remove("err"); $("bar").style.visibility = "visible"; const gauge = $("bar").firstChild;
  try {
    if (isDemo) { $("msg").textContent = "Démarrage du FM-1 simulé…"; demo = access = await (await import("../demo/demo.js")).demoAccess(); demo.sound(); }
    else {
      if (!navigator.requestMIDIAccess) throw Object.assign(new Error(isSecureContext ? "Ce navigateur ne gère pas le MIDI. Ouvre cette page dans Chrome." : "Le MIDI demande une adresse en https."), { user: 1 });
      $("msg").textContent = "Accepte l'accès MIDI si Chrome le demande…";
      if (!access || demo) { try { access = await navigator.requestMIDIAccess({ sysex: true }); } catch { throw Object.assign(new Error("Accès MIDI refusé. Touche l'icône à gauche de l'adresse, Autorisations, puis autorise les appareils MIDI."), { user: 1 }); } demo = null; }
      access.onstatechange = (e) => { if (!dev && wanted && e.port.state === "connected" && e.port.type === "output") { clearTimeout(connect.t); connect.t = setTimeout(() => connect(false), 800); } else if (dev && e.port.state === "disconnected" && (e.port.id === dev.link.input.id || e.port.id === dev.link.output.id)) dev.lose(); };
    }
    $("msg").textContent = "Lecture du FM-1…";
    dev = await Device.open(access, (v) => { gauge.style.transform = `scaleX(${v})`; }); kit = makeKit(dev, () => paint); flat = makeKit(dev, () => paint, true);
    wanted = !isDemo; part = new Live(dev); window.fm1 = { dev, demo, live: part }; listen();
    $("hi").hidden = true;
    if (dev.recovered) say("Effets ou solo restés en place au dernier branchement : réglages d'origine remis.");
    else if (!dev.panel) say("Skiff 2.7 ou plus est nécessaire pour changer la page du FM-1 et pour les effets sur tout le mix.");
    else if (!dev.bpmLock) say("Active BPM LOCK dans le menu du FM-1 pour que ses pages suivent le téléphone.");
    play(); undos(); mode(view); wake();
  } catch (e) { console.error(e); dev = null; if (isDemo) { demo?.stop(); demo = access = null; } $("msg").textContent = e.user ? e.message : `Connexion interrompue (${e.message}). Rebranche le câble et réessaie.`; $("msg").classList.add("err"); }
  finally { busy = false; $("bar").style.visibility = "hidden"; }
}
function listen() {
  const on = (n, f) => dev.addEventListener(n, (e) => f(e.detail)); let usr = false;
  on("head", () => { if (view === "son") vizHead(); if (view === "mix" && mixAt === 4) mixUI.head(); });
  on("rung", (t) => { if (view === "son" && t === dev.sel) vizHead(); ring(t); if (view === "seq") seqUI?.ring(t, dev.last); }); on("heard", (e) => { if (view === "arp") arpHear(e); }); on("cursor", (c) => { if (view === "seq") seqUI?.cursor(c); });
  on("changed", ({ x }) => {
    if (x === E && usr !== !!dev.eng.usr) { usr = !usr; if (view === "son") page(true); } if (x === P.ROOT || x === P.SCALE) sndSync(); if (x === 135) tabs(); seen = [x, performance.now()];
    if (view === "arp") arpTurn(); else if (view === "mix") mixTurn(); else if (view === "son") sonTurn(); paint.get(x)?.(); if (x >= E && x < E + 8) paint.get("fm")?.(); mixPaint();
  });
  on("past", ({ f, d }) => { if (f === "FX" && d > 0 && view === "son" && fam() === "FX" && !atCho()) { sub.FX = pages().length - 1; page(true); go(); } });
  on("midi", (e) => { waveNote(e); vizNote(dev, e); if (e.v && e.t === dev.sel) deck?.note?.(); }); for (const n of ["changed", "fm", "sound", "reload", "lane", "kit"]) on(n, waveSync);
  on("win", () => { if (view === "son") page(true); }); on("kit", () => { if (view === "son") { if (deck?.nokit) return page(); deck?.kit?.(); paint.forEach((f, x) => { if (x >= KIT) f(); }); } }); on("slice", () => { if (view === "son") deck?.slice?.(); });
  on("sound", () => { if (dev.kit) dev.readKit().catch(() => {}); });
  on("mix", () => { mixPaint(); tabs(); }); on("play", play);
  on("knob", ({ k }) => { if (view === "mix") { mixTurn(); return mixUI.knob(k); } if (view === "arp") arpTurn(); else if (view === "son") sonTurn(); hot(k); });
  sav = buildSave($("m5"), $("sav"), { dev, el, say, idle: () => { if (view === "jeu") offAll(); return part?.end(); }, other: { name: `Version ${APP}`, go: () => { location.href = "../#" + (demo ? "demo" : "go"); } } });
  for (const n of ["proj", "sound", "play", "reload"]) on(n, () => sav.sync()); on("save", () => { if (view !== "jeu") sav.open(); }); on("hist", undos); on("rec", recs); on("sound", () => sndSync());
  on("page", () => { if (view === "son") page(); }); on("fm", () => { if (view === "son" && fam() === "EDIT") paint.forEach((f) => f()); }); on("op", () => { if (view === "son" && fam() === "EDIT" && cur().fm) page(); });
  on("reload", () => { build(); tabs(); }); sndSync = buildSound($("snd"), { dev, el, say, S: snd, view: sonsView, closed: () => { if (view === "son") build(); }, host: () => view === "son" ? $("pg") : $(view) }); on("goto", follow); on("fxhold", fxHold);
  on("eu", () => { if (!dev.eu?.hand || view === "jeu") return; if (view === "seq") seqUI.show(2); else { setTab(2); mode("seq"); } }); on("lost", lost);
}
function lost() { dev = null; offAll = () => {}; $("hi").hidden = false; $("msg").textContent = "Le FM-1 ne répond plus. Rebranche le câble : la connexion reprend toute seule. Sinon, touche Connecter."; $("msg").classList.add("err"); }
async function wake() { try { await navigator.wakeLock.request("screen"); } catch { /* sans verrou d'écran */ } }
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (view === "jeu") offAll(); } else if (dev) wake(); });

// --- la page du son, d'après ce que tient le FM-1
let sonOff = () => {}, deck = null, orbit = false, seen = null, sndSync = () => {}; const snd = { open: null };
const hot = (k) => { const e = [...document.querySelectorAll("main:not([hidden]) [data-k]")].find((q) => q.dataset.k === String(k) && !q.closest(".nums") && q.offsetParent); if (!e) return; e.classList.add("on"); clearTimeout(e.t); e.t = setTimeout(() => e.classList.remove("on"), 600); };
const fam = () => ZONES[zone][1], CHO = FAM.GLO.pages[3], pages = () => { const l = vis(fam(), dev.eng); return fam() === "FX" ? [...l, CHO] : l; }, cur = () => pages()[Math.min(sub[fam()] || 0, pages().length - 1)];
function page(same) {
  if (same && deck && deck.key === fam() && deck.frame(cur())) return sndSync(); deck = null; sonOff(); sonOff = () => {}; mixPaint = () => {};
  const p = $("pg"), f = fam(); if (f && !pages().length) { zone = 0; return page(); } paint = new Map(); p.innerHTML = ""; p.className = f ? "" : orbit ? "orbs" : "home"; lit();
  if (f) { const ps = pages(), q = cur(); deck = { key: f, ...buildDeck(p, { dev, kit, paint, say, pages: ps, cur: q, open: (n) => { sub[f] = pages().indexOf(n); if (n.w && dev.loc?.page !== n) dev.wins.set(n, 0); page(true); go(); } }) }; for (const x of [P.ROOT, P.SCALE]) { const o = paint.get(x); if (o) paint.set(x, () => { o(); sndSync(); }); } return sndSync(); }
  const h = orbit ? buildOrbit(p, { dev, el, COL, drag, keys, paint, say, ...kit }) : buildHome(p, { dev, kit: flat, paint, COL, say, notes: () => { setTab(0); mode("seq"); } }); sonOff = h.off; p.querySelector(".k4")?.append(LQ); mixPaint = () => { h.mix(); quant(); }; mixPaint(); sndSync();
}
// Chorus, à la suite de FX : sur le FM-1 cette page est dans GLO, c'est là qu'on l'ouvre pour que les potards la tiennent
const atCho = () => fam() === "FX" && cur() === CHO;
const go = () => dev.go(atCho() ? "GLO" : fam(), fam() ? cur() : null);       // la même page sur le FM-1
// Punch FX, second appui : l'écran de la page où est vraiment le FM-1 ; à défaut, celui d'avant
let leaving = false, before = "son", guest = false;      // guest : Punch FX n'est là que le temps où FX est tenu sur le FM-1
function fxHold({ on, keys: k }) { if (on) { if (view !== "jeu") { mode("jeu"); guest = true; } } else if (guest) { guest = false; if (view === "jeu") leave(); } for (const b of $("jeu").querySelectorAll(".mc .keys [data-k]")) b.classList.toggle("hw", !!(k >> b.dataset.k & 1)); }
function leave() { leaving = true; try { if (dev?.loc) follow(dev.loc); } finally { leaving = false; } if (view === "jeu") mode(before); }
function follow({ fam: f, page: q, again }) {
  if (f) orbit = false; else if (again && view === "son" && !zone && !snd.open && $("sav").hidden) { orbit = !orbit; return page(); }
  if (view !== "jeu") sav?.close(); if (view === "jeu" && !leaving) return;
  if (f === "GLO" && atCho() && (view === "son" || view === "jeu" && before === "son")) {
    if (q === CHO) return view === "son" || mode("son");
    if (view === "son" && performance.now() - (dev.st || -1e4) < 100) { if (FAM.GLO.pages.indexOf(q) < 3) sub.FX--; page(true); return go(); }      // SELECT : à gauche Duck, à droite il n'y a plus rien
  }
  if (f === "GLO") { const i = FAM.GLO.pages.indexOf(q); if (view !== "mix") mode("mix"); else if (i !== mixAt) mixTo(i); return; }
  if (f === "SEQ") { const i = FAM.SEQ.pages.indexOf(q); if (view === "seq") return seqUI.show(i); setTab(i); return mode("seq"); }
  if (f === "ARP") { if (view !== "arp") mode("arp"); else arpTo(FAM.ARP.pages.indexOf(q)); return; }
  const z = ZONES.findIndex((x) => x[1] === f); if (z < 0) return; zone = z; snd.open = null; if (f) sub[f] = Math.max(0, vis(f, dev.eng).indexOf(q)); if (view === "son") page(true); else mode("son");
}
// un réglage et un potard qui bougent ensemble disent quelle page est ouverte. Sur le patch FM6, un potard remet aussi SLOT, ALGO et FEEDBACK d'aplomb : ça ne dit rien
const turned = (f) => !seen || performance.now() - seen[1] > 150 ? -1 : dev.turned(f, seen[0]);
const sonTurn = () => { const f = fam(); if (!f || dev.loc?.page?.fm && [E, E + 1, E + 7].includes(seen?.[0]) || dev.loc?.fam !== f) return; const i = turned(f), n = i < 0 ? -1 : pages().indexOf(FAM[f].pages[i]); if (n >= 0 && n !== (sub[f] || 0)) { sub[f] = n; page(true); } };
const mixTurn = () => { if (dev.loc?.fam !== "GLO") return; const i = turned("GLO"); if (i >= 0 && i !== mixAt) mixTo(i); }, arpTurn = () => { const i = turned("ARP"); if (i >= 0) arpTo(i); };

// --- les six pistes : le numéro la choisit, le rond la coupe. Plein il joue, vide il est muet, il bat quand une coupure attend son heure
$("tr").innerHTML = COL.map((c) => `<div style="--c:${c}"><button class="tk"><b></b><u hidden></u><span></span></button><button class="mu"><i></i></button></div>`).join("");
const TR = [...$("tr").children].map((r, i) => {
  const [t, m] = r.children, tap = (b, f) => { b.onpointerdown = f; b.onclick = (e) => { if (!e.detail) f(); }; }; t.firstChild.textContent = i + 1;
  tap(t, () => { if (!dev) return; if (view === "seq") seqUI?.track(i); if (dev.sel !== i) dev.select(i).then(tabs).catch(() => {}); }); tap(m, () => { dev?.toggle(i).catch(() => {}); }); return { t, m };
});
function tabs() {
  if (!dev) return; recs(); $("app").style.setProperty("--t", COL[dev.sel]); $("snd").style.setProperty("--c", COL[dev.sel]);
  TR.forEach(({ t, m }, i) => { const n = dev.engines[dev.t[i].eng], f = isDrum(dev.t[i].eng) ? 0 : dev.t[i].p[135] || 0, w = f && f !== i + 1 ? f : 0, off = !!dev.mute[i]; t.setAttribute("aria-pressed", i === dev.sel); const l = `Piste ${i + 1}, ${n}${w ? `, suit la piste ${w}` : ""}`;
    if (t.getAttribute("aria-label") !== l) { t.setAttribute("aria-label", l); t.lastChild.textContent = n; const u = t.children[1]; u.hidden = !w; u.textContent = w ? `↳${w}` : ""; if (w) u.style.setProperty("--w", COL[w - 1]); } m.classList.toggle("wait", !!dev.staged[i]); m.setAttribute("aria-pressed", !off); m.setAttribute("aria-label", `Piste ${i + 1} : ${off ? "coupée" : "joue"}`); });
}
const calm = matchMedia("(prefers-reduced-motion:reduce)"); function ring(t) { const e = TR[t]?.m.firstChild; if (e && !calm.matches && !dev.mute[t]) e.animate([{ scale: 1.3 }, { scale: 1 }], { duration: 180, easing: "ease-out" }); }

// --- Punch FX. Un effet : tenir pour l'entendre, glisser pour doser, lâcher pour le rendre. rel : la dose part aux trois quarts et suit le doigt
function hold(e, on, off, rel) {
  let id = null, lat = false, x0 = 0; const stop = () => { id = null; lat = false; e.classList.remove("on"); e.style.setProperty("--v", 0); off(); };
  e.addEventListener("pointerdown", (ev) => { if (id !== null) return; if (lat) return stop(); id = ev.pointerId; x0 = ev.clientX; e.setPointerCapture(id); e.classList.add("on"); mv(ev); });
  const mv = (ev) => { if (ev.pointerId !== id) return; const r = e.getBoundingClientRect(), v = cl(rel ? .75 + (ev.clientX - x0) / r.width : (ev.clientX - r.left) / r.width, .06); e.style.setProperty("--v", v); on(v); };
  const up = (ev) => { if (ev.pointerId !== id) return; id = null; if (keep && ev.type === "pointerup") lat = true; else stop(); };
  e.addEventListener("pointermove", mv); e.addEventListener("pointerup", up); e.addEventListener("pointercancel", up); e.addEventListener("lostpointercapture", up); return () => { if (id !== null || lat) stop(); };
}
let dropped = null; const live = { dep: 100, shi: 0 };
function buildJeu() {
  offAll(); const J = $("jeu"), offs = [], duo = cst.tab === 1; J.innerHTML = ""; const W = el("div", "jl"), Q = el("div", "cols"); J.append(W); comboBar(W, { el, redo: buildJeu }); W.querySelector(".jt").append(LQ, KEEP);
  if (cst.tab === 2) offs.push(buildLive(W, J, { dev, live: part, el, say, COL, redo: buildJeu })); else if (duo) offs.push(buildCombos(W, J, { dev, el, hold, say, COL, redo: buildJeu })); else W.append(Q);
  if (!cst.tab) dev.t.forEach((t, i) => { const c = el("div", "col"); c.style.setProperty("--c", COL[i]); for (const n of engOf(t.eng).fx) { const f = el("div", "t fx", `${ico(n)}<b>${FX[n].n}</b>`), lab = f.lastChild; offs.push(hold(f, (v) => { dev.fx(i, n, v); if (FX[n].steps) lab.textContent = FX[n].steps[Math.min(2, Math.floor(v * 3))]; }, () => { lab.textContent = FX[n].n; dev?.fxOff(i, n); })); c.append(f); } Q.append(c); });
  // tout ce que donne le bouton FX du FM-1 sur l'ensemble, tenu avec une touche ou un potard
  const M = el("div"), C = el("div", "mc"); M.id = "ma"; J.append(M); J.classList.toggle("duo", duo);
  let want = { xy: null, thr: 0 }, thr = 0; const mk = new Set(), send = () => dev?.master({ keys: [...mk], xy: want.xy, thr: Math.max(thr, want.thr), dep: live.dep, shi: live.shi });
  offs.push(buildPads(M, duo ? 2 : 1, { dev, el, drag, cl, kept: () => keep, master: (w) => { want = w; send(); } })); (duo ? W.querySelector(".cw") : M).append(C);
  const R = el("div", "two"), T = el("div", "t fx kn3", "<b>Envoi écho</b>"); C.append(R); offs.push(hold(T, (v) => { thr = Math.round(v * 100); send(); }, () => { thr = 0; send(); })); R.append(T);
  const harm = () => { const l = [...mk].filter((k) => k !== 7 && k !== 9 && k !== 18 && k !== 19).pop(); return l === 14 || l === 16; }, which = () => harm() ? "shi" : "dep";
  const I = bar("Intensité", { get: () => live[which()] / 100, set: (n) => { live[which()] = Math.round(cl(n) * 100); send(); }, text: () => [live[which()]] }); I.e.classList.add("kn4c"); R.append(I.e);
  const pi = () => { I.e.querySelectorAll("b").forEach((b) => { b.textContent = harm() ? "Shimmer" : "Intensité"; }); I.sh(); };
  // un doigt posé joue l'effet ; en glissant, il passe d'un bouton à l'autre
  const K = el("div", "keys"), at = new Map(), lat = new Set(); C.append(K);
  const set = (b, o) => { const k = +b.dataset.k; b.classList.toggle("on", o); mk.delete(k); if (o) mk.add(k); pi(); send(); };
  for (const [n, k, i] of MASTER) { const b = el("button", "", ib(i, n)); b.dataset.k = k; if (i[0] === "r" && k < 5) b.setAttribute("aria-label", "Repeat " + n); if (k === 7 || k === 9) b.setAttribute("aria-label", k === 7 ? "Passe-bas" : "Passe-haut"); b.onkeydown = (e) => { if (e.key === " " && !e.repeat) set(b, true); }; b.onkeyup = b.onblur = (e) => { if (e.type === "blur" ? mk.has(k) && !lat.has(b) && ![...at.values()].includes(b) : e.key === " ") set(b, false); }; K.append(b); }
  K.onpointerdown = (e) => { const b = e.target.closest("[data-k]"); if (!b) return; if (lat.delete(b)) return set(b, false); if (b.classList.contains("on")) return; K.setPointerCapture(e.pointerId); at.set(e.pointerId, b); set(b, true); };
  K.onpointermove = (e) => { const o = at.get(e.pointerId); if (!o) return; const b = document.elementFromPoint(e.clientX, e.clientY)?.closest(".mc .keys [data-k]"); if (!b || b === o || b.classList.contains("on")) return; at.set(e.pointerId, b); o.classList.remove("on"); mk.delete(+o.dataset.k); set(b, true); };
  K.onpointerup = K.onpointercancel = K.onlostpointercapture = (e) => { const b = at.get(e.pointerId); if (!b) return; at.delete(e.pointerId); if (keep && e.type === "pointerup") lat.add(b); else set(b, false); };
  offs.push(() => { at.clear(); lat.clear(); K.querySelectorAll(".on").forEach((b) => b.classList.remove("on")); mk.clear(); pi(); send(); });
  const D = el("button", ""); D.id = "drop"; K.append(D);
  D.onclick = async () => { dev.soloEnd(); const l = dropped || dev.mute.map((m, i) => m !== !!dev.staged[i] ? -1 : i).filter((i) => i >= 0); if (dropped) dropped = null; else if (l.length) dropped = l; for (const i of l) await dev.toggle(i).catch(() => {}); mixPaint(); };
  if (!dev.panel) C.inert = true;
  mixPaint = () => { D.innerHTML = dropped ? ib("on", "Relancer") : ib("off", "Couper"); D.setAttribute("aria-label", dropped ? "Tout relancer" : "Tout couper"); quant(); }; offAll = () => offs.forEach((f) => f()); mixPaint();
}

// --- Mix, et les effets communs
let mixAt = 0, mixUI = { mix() {}, knob() {}, head() {} };
function mixTo(i) { mixAt = i; paint = new Map(); mixUI = buildMix($("mix"), { dev, kit, paint: () => paint, COL, say, at: i, quant: LQ, go: (n) => { mixTo(n); dev.go("GLO", FAM.GLO.pages[n]); } }); mixPaint = () => { mixUI.mix(); quant(); }; mixPaint(); sndSync(); }

// --- Arp : à gauche l'arpège de chaque piste, puis celui de la piste choisie, dessiné, et les quatre potards de la page
let arpHear = () => {}, arpAt = 0;
let arpUI = [];
const arpFront = () => arpUI.forEach(({ b, R }, i) => { const o = i === arpAt; b.setAttribute("aria-pressed", o); R.classList.toggle("act", o); [...R.children].forEach((e, k) => { if (o) e.dataset.k = k; else delete e.dataset.k; }); });
const arpTo = (i) => { if (i >= 0 && i !== arpAt) { arpAt = i; arpFront(); } };
function buildArp() {
  const A = $("arp"), pgs = FAM.ARP.pages, B = el("div", "tabs"), S = el("div", "stage"), side = el("div", "aps"), Z = el("section", "side"), F = el("div", "pair"); paint = new Map(); A.innerHTML = ""; A.append(B, S); S.append(side, Z, F);
  pgs.forEach((q, i) => { const b = el("button", "", `<span>${["Mode", "Jeu"][i]}</span>`); b.onclick = () => { arpTo(i); dev.go("ARP", q); }; B.append(b); });
  const nm = dev.dsc(P.AMODE).names, T = dev.sel, q = (x) => dev.t[T].p[x], labs = COL.map((c, i) => { const m = el("button"); m.style.setProperty("--c", c); m.onclick = () => { const v = dev.t[i].p[P.AMODE]; dev.tset(i, P.AMODE, v ? 0 : dev.lastArp[i] || 1); paint.get(P.AMODE)?.(); mixPaint(); }; side.append(m); return m; });
  // les deux pages restent là : les potards tiennent celle qui est pleine, l'autre se règle au doigt sans changer de page
  arpUI = pgs.map((pg, n) => { const R = el("section", "four"); R.setAttribute("aria-label", `Page ${n + 1} du FM-1`); F.append(R); pg.ids.forEach((x) => { if (x === P.AMODE) kit.long(R, x, 5, S); else if (kit.dead(x)) R.append(el("div", "nil")); else if (x === P.ARATE) kit.times(R, x, ["1/4", "1/8", "8T", "1/16", "16T", "1/32"], 2); else if (kit.cont(x)) kit.level(R, x); else { const d = dev.dsc(x); kit.pick(R, x, 1); if (d.max - d.min > 2) R.lastChild.style.setProperty("--n", 2); } if (x === P.ARATE) R.lastChild.style.setProperty("--n", 2); }); return { b: B.children[n], R }; }); arpFront();
  const NN = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], V = arpView(Z, () => ({ a: { mode: q(P.AMODE), oct: q(P.AOCT), gate: q(P.AGATE), swing: q(P.ASWING), prob: q(P.APROB), order: q(P.AORDER) }, heard: dev.heard[T], name: (n) => NN[n % 12] + (Math.floor(n / 12) - 1), label: `${nm[q(P.AMODE)]}, ${show(dev.dsc(P.ARATE), q(P.ARATE))[0]}`, tag: (ns) => ns.length > 1 ? nameOf(ns) || "" : "" }));
  arpHear = (e) => { if (e.t === T) { V.draw(); V.flash(e.n); } }; const K3 = () => [P.AMODE, P.AOCT, P.AORDER].map(q).join(); let was = K3();
  const vd = () => { const k = K3(); if (k !== was) { was = k; dev.heard[T].g = []; } V.draw(); };
  for (const x of [P.AMODE, P.ARATE, P.AOCT, P.AGATE, P.ASWING, P.APROB, P.AORDER]) { const f = paint.get(x); paint.set(x, () => { f?.(); vd(); }); }
  mixPaint = () => { labs.forEach((m, i) => { const v = dev.t[i].p[P.AMODE]; m.setAttribute("aria-pressed", !!v); m.textContent = v ? nm[v] : "Off"; m.setAttribute("aria-label", `Arpège de la piste ${i + 1}`); }); paint.forEach((f) => f()); }; mixPaint(); sndSync();
}

// --- REC, métronome, annuler, lecture
let ct = 0, c0 = 0, seqUI = null;
function recs() {
  if (!dev) return; $("met").setAttribute("aria-pressed", dev.click === 2); const b = $("rec"); b.setAttribute("aria-pressed", !!(dev.armed >> dev.sel & 1)); b.setAttribute("aria-label", `Enregistrer la piste ${dev.sel + 1}`); clearInterval(ct);
  const w = () => { if (!dev) return clearInterval(ct); b.textContent = dev.counting ? String(Math.max(1, Math.ceil(4 * dev.cin - (performance.now() - c0) * dev.g[0] / 60000))) : dev.sel + 1; }; if (dev.counting) { if (!c0) c0 = performance.now(); ct = setInterval(w, 60); } else c0 = 0; w();
}
$("met").onclick = () => dev?.setClick(!dev.click).catch(() => {});
$("rec").onclick = () => dev?.rec().then((on) => { if (on) say(dev.counting ? `Piste ${dev.sel + 1} : ${4 * dev.cin} temps de décompte, puis joue sur le FM-1.` : `La piste ${dev.sel + 1} enregistre ce que tu joues.`); }, () => {});
function undos() { const [a, b] = dev?.hist.can || [false, false]; $("un").disabled = !a && !dev?.arEnd; $("re").disabled = !b; }
for (const [b, d] of [["un", -1], ["re", 1]]) $(b).onclick = () => { dev?.arEnd?.(true); dev?.hist.step(d).then((m) => { if (m) say(m); }, () => {}); };
{ const dn = new Set(); addEventListener("pointerdown", (e) => { if (!dn.size) dev?.hist.touch(); dn.add(e.pointerId); }, true); for (const n of ["pointerup", "pointercancel"]) addEventListener(n, (e) => dn.delete(e.pointerId), true); addEventListener("keydown", (e) => { if (!e.repeat) dev?.hist.touch(); }, true); }
function play() { $("play").setAttribute("aria-pressed", dev.playing); $("play").setAttribute("aria-label", dev.playing ? "Arrêter" : "Lecture"); }
$("play").onclick = () => dev?.transport(dev.playing ? 2 : 1).catch(() => {});

// --- les écrans
const build = () => {
  if (view === "jeu") buildJeu(); else if (view === "son") page(); else if (view === "mix") mixTo(mixAt); else if (view === "arp") buildArp();
  else { offAll(); paint = new Map(); const q = buildSeq(dev, { spk: tabs, col: COL, el, say, drag, fader: flat.level, pick: flat.pick, times: flat.times, level: flat.level, up: kit, launch: quant, mark: relief }); offAll = q.off; seqUI = q; mixPaint = () => { paint.forEach((f) => f()); q.mix(); }; } sndSync();
};
function mode(v) {
  guest = false;
  sav?.close(); offAll(); sonOff(); sonOff = offAll = mixPaint = () => {}; if (view !== "jeu") before = view; view = v; const son = v === "son"; for (const k of ["son", "seq", "arp", "jeu", "mix"]) $(k).hidden = k !== v; snd.open = null; lit();
  if (!dev) return; dev.wantFollow = true; dev.setFollow(true); if (v !== "seq") dev.stepsOn = null; if (v === "arp") arpAt = dev.loc?.fam === "ARP" ? Math.max(0, FAM.ARP.pages.indexOf(dev.loc.page)) : 0; if (v === "mix" && dev.loc?.fam === "GLO") mixAt = Math.max(0, FAM.GLO.pages.indexOf(dev.loc.page));
  build(); tabs(); if (son) go(); if (v === "mix") dev.go("GLO", FAM.GLO.pages[mixAt]); if (v === "arp") dev.go("ARP", FAM.ARP.pages[arpAt]);
  if (v === "jeu" || v === "mix" || v === "arp") (async () => { for (let i = 0; i < 6; i++) await dev?.dumpTrack(i); await dev?.readPerform(); mixPaint(); })().catch(() => {}); else if (!son) dev.readPerform().catch(() => {});
}
// la barre du haut, dans l'ordre des boutons du FM-1 : Home et MIX ARP SEQ, puis FX SEL ENV LFO EDIT. Punch FX n'existe que sur l'écran : il est à part, un éclair sur une pastille
const Z = (n) => ZONES.findIndex((z) => z[0] === n), NAV = [["Home", "son", 0], ["Mix", "mix"], ["Arp", "arp"], ["Séq", "seq"], null, ...["FX", "Scale", "Env", "LFO", "Engine"].map((n) => [n, "son", Z(n)]), ["Punch FX", "jeu"]].map((q) => {
  if (!q) { $("nav").append(el("i")); return null; } const [n, v, z] = q, b = v === "jeu" ? $("px") : el("button", v === "seq" || v === "arp" || z ? "tr" : "", z === 0 ? ico("home") : n); if (v === "jeu") { b.innerHTML = ico("bolt"); b.setAttribute("aria-label", n); } else $("nav").append(b); if (z === 0) { b.id = "hm"; b.setAttribute("aria-label", n); }
  b.onclick = () => { if (v !== "son") { if (v === "jeu" && guest) { guest = false; return; } return v === "jeu" && view === "jeu" ? leave() : mode(v); } const again = !z && dev && view === "son" && !zone && $("sav").hidden && !snd.open; orbit = again && !orbit; sav?.close(); zone = z; snd.open = null; if (view !== "son") return mode("son"); page(); go(); }; return { b, v, z };
});
const lit = () => NAV.forEach((q) => { if (!q) return; q.b.setAttribute("aria-pressed", view === q.v && (q.v !== "son" || q.z === zone)); q.b.disabled = !!dev && !!q.z && !vis(ZONES[q.z][1], dev.eng).length; });
KEEP.setAttribute("aria-pressed", false); KEEP.onclick = () => { keep = !keep; KEEP.setAttribute("aria-pressed", keep); if (!keep && view === "jeu") offAll(); };
LQ.onclick = () => { const l = (dev.launch + 1) % 4; say(`Couper ou relancer une piste : ${WHEN[l]}.`); dev.setLaunch(l).then(quant, () => {}); };
const full = () => { if (!document.fullscreenElement && matchMedia("(pointer:coarse)").matches) document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).then(() => screen.orientation?.lock?.("landscape")).catch(() => {}); };
$("go").onclick = () => { full(); connect(false); }; $("dm").onclick = () => connect(true);
$("fs").onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.("landscape")).catch(() => {}); };
document.addEventListener("fullscreenchange", () => { $("fs").hidden = !!document.fullscreenElement; }); if (matchMedia("(display-mode:fullscreen)").matches) $("fs").hidden = true;
document.addEventListener("contextmenu", (e) => e.preventDefault()); mode("son"); $("vn").textContent = `Version ${APP}`;
// en venant de l'autre version : la connexion reprend, et le premier doigt rend le plein écran et le son
if (/^#(go|demo)$/.test(location.hash)) { const d = location.hash === "#demo"; history.replaceState(null, "", location.pathname); addEventListener("pointerup", () => { full(); demo?.sound(); }, { once: true }); connect(d); }
if ("serviceWorker" in navigator) {
  const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register("../sw.js", { scope: "../" }).then((r) => document.addEventListener("visibilitychange", () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!had) return; if (!dev && !wanted) location.reload(); else say("Nouvelle version prête : ferme l'app et rouvre-la."); });
}
