// SPDX-License-Identifier: GPL-3.0-only
// Le bouton SAVE du FM-1, en plus simple. Le morceau entier d'un appui, les quatre projets, et les sons à soi.
import { icon } from "./skiff.js";
import { ico } from "./icons.js";
const L = "ABCD", MIN = 2500;
const clean = (s) => s.toUpperCase().normalize("NFD").replace(/[^\x20-\x7e]/g, "").trim().slice(0, 12);

export function buildSave(B, Z, { dev, el, say, idle }) {
  let tab = 0, busy = false, armed = null, at, edit = null, sig = "";
  const P = () => dev.proj, me = () => dev.ups.find((u) => u.slot === dev.sound().slot && dev.sound().slot !== undefined);
  // où va le gros bouton : le projet en cours, sinon la première place libre ; -1, tout est pris
  const goal = () => { const p = P(); return !p ? -1 : p.cur >= 0 ? p.cur : p.slots.findIndex((s) => !s.used); };
  const button = (t, c, f) => { const b = el("button", c); b.textContent = t; b.onclick = f; return b; };
  // ce qui efface quelque chose : un premier appui prévient, le second agit
  const twice = (b, k, warn, f) => { if (armed === k) { b.classList.add("er"); b.textContent = warn; } b.onclick = () => { if (armed === k) { armed = null; clearTimeout(at); return f(); } armed = k; clearTimeout(at); at = setTimeout(() => { armed = null; draw(); }, MIN + 1500); draw(); }; return b; };
  const run = async (f) => { if (busy) return; if (dev.tooling || dev.hist.busy || dev.lrun) return say("Encore une seconde, le FM-1 finit autre chose."); busy = true; draw(); let m; try { m = await f(); } catch { m = "Pas de réponse du FM-1 : regarde son écran avant de recommencer."; } busy = false; armed = edit = null; draw(); if (m) say(m); };
  const save = (k, name) => run(async () => { idle(); const p = P(), was = p.slots[k].used, rc = await dev.projSave(k, clean(name ?? (p.name && !/^MORCEAU [A-D]$/.test(p.name) ? p.name : `MORCEAU ${L[k]}`))); return !rc ? `Sauvegardé dans ${L[k]}${was ? ", à la place de l'ancienne version" : ""}.` : rc === 1 ? "Refusé : la réserve de motifs est pleine, ou la lecture tourne encore." : "Le FM-1 n'a pas pu écrire. Rien n'est sauvegardé."; });
  const load = (k, sure) => run(async () => { idle(); if (!sure) { await dev.projRead(); if (P().dirty) return "Tu viens de changer quelque chose : touche encore Ouvrir pour confirmer."; } return await dev.projOpen(k) ? `Projet ${L[k]} ouvert.` : "Le FM-1 n'a pas ouvert ce projet."; });
  const keep = (slot, name) => run(async () => { idle(); return await dev.soundSave(slot, clean(name)) ? `Son gardé${name ? " : " + clean(name) : ""}. Il est dans la liste des sons.` : "Le FM-1 n'a pas pu garder ce son."; });
  // un nom à écrire : Entrée ou OK valide
  const field = (v, f) => { const w = el("form", "svn"), i = el("input"); i.maxLength = 12; i.value = v; i.autocomplete = "off"; i.spellcheck = false; i.enterKeyHint = "done"; i.setAttribute("aria-label", "Nom, 12 lettres au plus"); w.append(i, el("button", "", "OK")); w.onsubmit = (e) => { e.preventDefault(); const n = clean(i.value); if (n) { i.blur(); f(n); } }; return w; };
  const big = (t, s, st, c, f) => { const b = el("button", "svb" + c, `${ico("disk")}<b></b><span></span><small></small>`); b.children[1].textContent = t; b.children[2].textContent = s; b.children[3].textContent = st; b.onclick = f; b.disabled = busy; return b; };

  const song = (R) => {
    const p = P(), k = goal(), o = p.slots[k];
    Z.append(big(busy ? "Un instant…" : "Sauvegarder", k < 0 ? "Les quatre places sont prises : choisis à droite" : p.cur >= 0 ? `remplace ${L[k]} · ${o.name || "sans nom"}` : `dans ${L[k]}, une place libre`, dev.playing ? "La lecture va s'arrêter" : p.cur >= 0 && !p.dirty ? "Tout est déjà sauvegardé" : "Des changements à garder", p.cur >= 0 && !p.dirty ? " done" : "", () => k < 0 ? say("Choisis à droite le projet à remplacer.") : save(k)), R);
    p.slots.forEach((s, i) => {
      const r = el("div", "pj" + (i === p.cur ? " isme" : "")); r.append(el("b", "", L[i])); R.append(r);
      if (edit === i) { const f = field(s.name, (n) => run(async () => await dev.projName(i, n) ? `Projet ${L[i]} renommé.` : "Le FM-1 n'a pas pu le renommer.")); r.append(f, button("Annuler", "", () => { edit = null; draw(); })); queueMicrotask(() => f.firstChild.focus()); return; }
      const n = el("span"); n.textContent = s.used ? s.name || "Sans nom" : "Libre"; if (i === p.cur) n.append(el("small", "", p.dirty ? "en cours, modifié" : "en cours")); r.append(n); if (!s.used) r.classList.add("free");
      if (s.used) { const e = button("", "ed", () => { edit = i; draw(); }); e.innerHTML = ico("edit"); e.setAttribute("aria-label", `Renommer le projet ${L[i]}`); r.append(e); }
      if (i !== p.cur) { const v = button(s.used ? "Remplacer" : "Sauver ici", "", () => save(i)); r.append(s.used ? twice(v, "w" + i, "Confirmer", () => save(i, s.name)) : v); }
      if (s.used && (i !== p.cur || p.dirty)) { const q = button(i === p.cur ? "Recharger" : "Ouvrir", "op", () => load(i)); r.append(p.dirty ? twice(q, "o" + i, "Confirmer", () => load(i, true)) : q); }
      r.querySelectorAll("button").forEach((b) => { b.disabled = busy; });
    });
  };
  const sound = (R) => {
    const u = me(), t = dev.sel + 1, free = Array.from({ length: 32 }, (_, i) => i).find((i) => !dev.ups.some((x) => x.slot === i)), name = dev.presets(dev.sound().eng).find((q) => q.slot === undefined && q.preset === dev.sound().preset)?.name || "";
    Z.append(big(busy ? "Un instant…" : u ? "Mettre à jour" : "Garder ce son", u ? `remplace ${u.name}` : free === undefined ? "Les 32 places sont prises : efface un son" : "nouveau son, avec tes réglages", dev.playing ? "La lecture va s'arrêter" : `Piste ${t}`, "", () => u ? keep(u.slot, u.name) : free === undefined ? say("Efface d'abord un son à droite.") : keep(free, R.querySelector("input").value || name)), R);
    const f = field(u ? "" : name, (n) => free === undefined ? say("Efface d'abord un son.") : keep(free, n)); f.lastChild.textContent = u ? "Garder comme nouveau" : "Garder"; f.firstChild.placeholder = "Nom du nouveau son"; R.append(f);
    const g = el("div", "my"); R.append(g); if (!dev.ups.length) g.append(el("p", "", "Aucun son à toi pour l'instant."));
    for (const s of dev.ups) { const r = el("div", s.slot === u?.slot ? "isme" : "", `${icon(s.eng)}<span></span>`); r.children[1].textContent = s.name; const x = button("✕", "", null); x.setAttribute("aria-label", `Effacer ${s.name}`); r.append(twice(x, "x" + s.slot, "Effacer ?", () => run(async () => { idle(); return await dev.soundErase(s.slot) ? `${s.name} effacé.` : "Le FM-1 n'a pas pu l'effacer."; }))); x.disabled = busy; g.append(r); }
  };
  const draw = () => {
    if (Z.hidden) return; const old = Z.querySelector(".my")?.scrollTop, typed = Z.querySelector(".sv2 input")?.value; Z.innerHTML = ""; const h = el("div", "svh"), R = el("div", tab ? "sv2" : "sv1"); Z.classList.toggle("wt", busy);
    ["Tout le morceau", `Le son de la piste ${dev.sel + 1}`].forEach((n, i) => { const b = button(n, "", () => { tab = i; armed = edit = null; draw(); }); b.setAttribute("aria-pressed", i === tab); h.append(b); }); h.append(button("Fermer", "x", close)); Z.append(h);
    if (!P()) return Z.append(el("p", "", "Lecture des projets…")); (tab ? sound : song)(R); if (tab && armed && typed !== undefined) R.querySelector("input").value = typed; if (old) Z.querySelector(".my").scrollTop = old;
  };
  // le point sur le bouton : des changements pas encore sauvegardés
  const key = () => JSON.stringify([P(), dev.playing, dev.sel, dev.sound(), dev.ups]);
  const sync = () => { B.classList.toggle("dirty", !!P() && (P().dirty || P().cur < 0)); const k = key(); if (k === sig) return; sig = k; if (!busy && !Z.contains(document.activeElement?.closest("input"))) draw(); };
  const close = () => { if (busy) return; Z.hidden = true; B.setAttribute("aria-pressed", false); armed = edit = null; };
  const open = () => { Z.hidden = false; B.setAttribute("aria-pressed", true); sig = ""; draw(); dev.projRead().then(sync, () => {}); dev.readUser().then(sync, () => {}); };
  B.onclick = () => Z.hidden ? open() : close();
  return { sync, close, open: () => { if (Z.hidden) open(); } };
}
