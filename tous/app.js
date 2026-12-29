// SPDX-License-Identifier: GPL-3.0-only
// Tous les firmwares : reconnaître celui qui est branché, puis montrer ses réglages.
import { el } from "../v2/kit.js";
import { COL } from "../skiff.js";
import { FAUX, fauxAcces } from "./faux/faux.js";
import { carte, DESSINS, ligne, trousse } from "./dessins.js";
import { grouper, MENUS } from "./groupes.js";
import { Modele } from "./modele.js";
import { demanderObervave, rapport, reconnaitre } from "./reconnaitre.js";
const $ = (s) => document.querySelector(s), acc = $("#acc"), app = $("#app");
let access = null, r = null, m = null, pages = [], cur = null, trs = [], dess = [], fige = false, occupe = false, joue = false;
const dit = (t = "") => { $("#msg").textContent = t; }, avance = (v) => $("#av").style.setProperty("--v", v);
const bouton = (p, n, f, c) => { const b = el("button", "", n); b.onclick = f; if (c) b.style.setProperty("--c", c); p.append(b); return b; };

// --- l'accueil
function accueil(msg = "") {
  app.hidden = true; acc.hidden = false; avance(0); $("#nom").textContent = r ? r.fiche.nom : "FM-1"; const A = $("#act"), E = $("#ess"); A.replaceChildren(); E.replaceChildren();
  $("#ver").textContent = r ? [r.fiche.version?.(r.info) || r.info.version, { C: "réglages tactiles", MIDI: "envoi seulement, valeurs inconnues au départ", "?": "jamais vu, lecture seule" }[r.fiche.niveau], r.access?.faux && "simulé"].filter(Boolean).join(" · ") : ""; dit(msg || r?.fiche.dit || "");
  if (r) {
    if (r.fiche.niveau === "?" && r.info.np) bouton(A, "Ouvrir en lecture seule", ouvrir); else if (r.fiche.niveau !== "D" && r.fiche.niveau !== "?") bouton(A, "Ouvrir les réglages", ouvrir);
    if (r.fiche.id === "muet") bouton(A, "C'est OberVave", async () => { const o = await demanderObervave(r); if (o) { r = o; accueil(); } else dit("OberVave ne répond pas."); });
    if (r.fiche.app && !globalThis.FM1_ESSAI) { const a = el("a", "", "App Skiff"); a.href = r.fiche.app; A.append(a); }
    bouton(A, "Copier le rapport", async (e) => { const t = rapport(r); try { await navigator.clipboard.writeText(t); e.target.textContent = "Copié"; } catch { dit(t); } }); bouton(A, "Changer", () => { quitter(); accueil(); });
  } else { if (!globalThis.FM1_ESSAI) bouton(A, "Connecter le FM-1", connecter); FAUX.forEach(([id, n], i) => bouton(E, n, () => essayer(id), COL[i])); }
}
function quitter() { m?.fermer(); r?.lien.close(); r?.access?.stop?.(); if (r?.access?.faux) access = null; r = m = null; joue = false; }
async function connecter() {
  if (!navigator.requestMIDIAccess) return dit("Ce navigateur n'a pas le MIDI. Ouvre la page dans Chrome sur Android.");
  try { access = await navigator.requestMIDIAccess({ sysex: true }); } catch { return dit("Le MIDI est refusé. Autorise-le dans les réglages du site."); }
  access.onstatechange = () => { if (!acc.hidden && !r) chercher(); }; await chercher();
}
async function essayer(id) { dit("…"); quitter(); try { access = await fauxAcces(id); } catch (e) { return dit(`Simulation impossible : ${e.message}`); } await chercher(); }
async function chercher() { if (occupe) return; occupe = true; const a = access; try { r = await reconnaitre(a); if (r) r.access = a; accueil(r ? "" : "Aucun FM-1 branché."); } catch (e) { r = null; accueil(e.message); } finally { occupe = false; } }
async function ouvrir() {
  $("#act").replaceChildren(); try { const n = Modele.pour(r); await n.charger(avance); m = n; } catch (e) { r.lien.close(); r = null; return accueil(`La lecture s'est arrêtée : ${e.message}`); }
  m.on = { peindre, potard, pistes: peindrePistes, pages: () => batir(cur && [cur[0], cur[1]]), perdu: () => { r.access?.stop?.(); const f = r.access?.faux; r = m = null; if (f) access = null; accueil("Le FM-1 ne répond plus."); if (!f) setTimeout(chercher, 1500); } };
  acc.hidden = true; app.hidden = false; $("#play").hidden = !r.access?.sonore; $("#play").setAttribute("aria-pressed", false); $("#qui").textContent = r.fiche.nom; app.classList.toggle("solo", !!r.fiche.solo); cur = null; batir();
}

// --- l'écran
function peindre(x) { for (const t of trs) t.get(x)?.(); for (const f of dess) f(); }
function peindrePistes() {
  const T = $("#tr"); T.replaceChildren(); T.style.setProperty("--nt", Math.max(4, m.pistes.length));
  m.pistes.forEach((p, t) => {
    const d = el("div"), b = el("button", "tk", "<b></b><span></span>"); d.style.setProperty("--c", COL[t]); b.firstChild.textContent = p.nom || t + 1; b.lastChild.textContent = p.nom ? "" : m.nomMoteur(p.eng); b.setAttribute("aria-pressed", t === m.sel); b.onclick = () => m.choisir(t).catch(() => {}); d.append(b);
    if (!p.nom) { const u = el("button", "mu", "<i></i>"); u.setAttribute("aria-label", `Piste ${t + 1} en marche`); u.setAttribute("aria-pressed", !p.muet); u.onclick = () => m.muet(t); d.append(u); } T.append(d);
  });
  app.style.setProperty("--t", COL[m.sel]);
}
function batir(garde) {
  pages = grouper(m).pages; const p = garde && pages.find((q) => q[0] === garde[0] && q[1] === garde[1]); peindrePistes();
  const S = $("#snd"); S.innerHTML = "<b></b><span></span>"; S.firstChild.textContent = m.nomSon || (m.batterie ? "Batterie" : r.fiche.nom); S.lastChild.textContent = m.moteur; S.style.setProperty("--c", COL[m.sel]); S.disabled = !m.sons.length; aller(p || pages[0]);
}
function aller(p, x) {
  if (!p) return; cur = p; const N = $("#nav"), Z = $("#pg"); N.replaceChildren();
  for (const n of MENUS) { const l = pages.filter((q) => q[0] === n); if (!l.length) continue; const b = bouton(N, n, () => aller(l.includes(cur) ? cur : dern[n] && l.find((q) => q[1] === dern[n]) || l[0])); b.setAttribute("aria-pressed", n === p[0]); } dern[p[0]] = p[1];
  const D = el("div", "deck"), R = el("div", "stage"), A = el("section", "side"), F = el("section", "four"), L = el("div", "tabs"), [menu, nom, ids, dessin = "", cote = []] = p; D.append(R, L); R.append(A, F); Z.replaceChildren(D);
  const kit = trousse(m), kh = trousse(m, true); trs = [kit.table, kh.table]; dess = []; F.setAttribute("aria-label", nom);
  for (let k = 0; k < 4; k++) { const e = carte(kit, m, F, ids[k] ?? null, R); e.dataset.k = k; if (ids[k] !== null && ids[k] !== undefined) e.dataset.x = ids[k]; }
  if (DESSINS[dessin]) dess.push(DESSINS[dessin](A, m, ids, cote)); const mis = (l, q) => l.forEach((y, i) => { const e = ligne(kh, m, A, y); if (e) { e.dataset.k = q ? i : 3; e.dataset.x = y; } });
  mis(cote.filter((y) => m.dsc(y)));
  // sans dessin : la page d'à côté, réglable sans l'ouvrir
  const freres = pages.filter((q) => q[0] === menu); if (!DESSINS[dessin] && cote.length < 3 && freres.length > 1) { const v = freres[(freres.indexOf(p) + 1) % freres.length], b = bouton(A, v[1], () => aller(v)); b.className = "vers"; mis(v[2].filter((y) => y !== null && !ids.includes(y) && !cote.includes(y)), true); }
  for (const q of freres) { const b = bouton(L, q[1], () => aller(q)); b.setAttribute("aria-pressed", q === p); if (q === p) requestAnimationFrame(() => b.scrollIntoView({ inline: "nearest", block: "nearest" })); }
  dess.forEach((f) => f()); if (x !== undefined) eclairer(x);
}
const dern = {};
function eclairer(x) { document.querySelectorAll(`#pg [data-x="${x}"]`).forEach((e) => { e.classList.add("vif"); clearTimeout(e.vt); e.vt = setTimeout(() => e.classList.remove("vif"), 1200); }); }
// un potard tourné sur le FM-1 : sa page s'ouvre, sauf si on la garde
function potard(x) { if (document.querySelector(`#pg .four [data-x="${x}"]`)) return eclairer(x); const p = pages.find((q) => q[2].includes(x)); if (!p || fige || $("#pg .over")) return eclairer(x); aller(p, x); }
$("#fige").onclick = (e) => { fige = !fige; e.currentTarget.setAttribute("aria-pressed", fige); };
$("#play").onclick = (e) => { joue = !joue; r.access.jouer(joue); e.currentTarget.setAttribute("aria-pressed", joue); };
$("#qui").onclick = () => { quitter(); accueil(); };
$("#snd").onclick = async () => {
  const Z = $("#pg"); if (Z.querySelector(".sons")) return aller(cur); const v = el("div", "over sons", "<div></div><div></div>"), [a, b] = v.children; v.style.setProperty("--c", COL[m.sel]); Z.append(v); let e0 = m.eng;
  const liste = async (e) => { e0 = e; [...a.children].forEach((q) => q.setAttribute("aria-pressed", +q.dataset.e === e)); const l = await m.presets(e).catch(() => []); if (e0 !== e) return; b.replaceChildren(); l.forEach((n, i) => { const q = bouton(b, n || String(i + 1), () => m.charge(e, i).then(() => aller(cur)).catch(() => {})); q.setAttribute("aria-pressed", e === m.eng && i === m.pistes[m.sel].preset); }); };
  for (const [n, e] of m.sons) bouton(a, n, () => liste(e)).dataset.e = e; liste(e0);
};
globalThis.FM1 = { get m() { return m; }, get r() { return r; }, get pages() { return pages; }, get page() { return cur; }, get access() { return access; } };
accueil(); const veut = new URLSearchParams(location.search).get("essai"); if (veut) essayer(veut);
