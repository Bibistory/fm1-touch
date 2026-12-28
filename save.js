// SPDX-License-Identifier: GPL-3.0-only
// Le bouton SAVE du FM-1, en plus simple. Le morceau entier d'un appui, les quatre projets, et les sons à soi.
import { icon } from "./skiff.js";
import { ico } from "./icons.js";
import * as lib from "./lib.js";
const L = "ABCD", MIN = 2500;
const clean = (s) => s.toUpperCase().normalize("NFD").replace(/[^\x20-\x7e]/g, "").trim().slice(0, 12);

export function buildSave(B, Z, { dev, el, say, idle, other }) {
  let tab = 0, songs = null, full = 0, busy = false, armed = null, at, edit = null, sig = "";
  const P = () => dev.proj, me = () => dev.ups.find((u) => u.slot === dev.sound().slot && dev.sound().slot !== undefined);
  // où va le gros bouton : le projet en cours, sinon la première place libre ; -1, tout est pris
  const goal = () => { const p = P(); return !p ? -1 : p.cur >= 0 ? p.cur : p.slots.findIndex((s) => !s.used); };
  const button = (t, c, f) => { const b = el("button", c); b.textContent = t; b.onclick = f; return b; };
  // ce qui efface quelque chose : un premier appui prévient, le second agit
  const twice = (b, k, warn, f) => { if (armed === k) { b.classList.add("er"); b.textContent = warn; } b.onclick = () => { if (armed === k) { armed = null; clearTimeout(at); return f(); } armed = k; clearTimeout(at); at = setTimeout(() => { armed = null; draw(); }, MIN + 1500); draw(); }; return b; };
  const run = async (f) => { if (busy) return; if (dev.tooling || dev.hist.busy || dev.lrun) return say("Encore une seconde, le FM-1 finit autre chose."); busy = true; draw(); let m; try { m = await f(); } catch { m = "Pas de réponse du FM-1 : regarde son écran avant de recommencer."; } busy = false; armed = edit = null; draw(); if (m) say(m); };
  const save = (k, name) => run(async () => { await idle(); const p = P(), was = p.slots[k].used, rc = await dev.projSave(k, clean(name ?? (p.name && !/^MORCEAU [A-D]$/.test(p.name) ? p.name : `MORCEAU ${L[k]}`))); return !rc ? `Sauvegardé dans ${L[k]}${was ? ", à la place de l'ancienne version" : ""}.` : rc === 1 ? "Refusé : la réserve de motifs est pleine, ou la lecture tourne encore." : "Le FM-1 n'a pas pu écrire. Rien n'est sauvegardé."; });
  const load = (k, sure) => run(async () => { await idle(); if (!sure) { await dev.projRead(); if (P().dirty) return "Tu viens de changer quelque chose : touche encore Ouvrir pour confirmer."; } return await dev.projOpen(k) ? `Projet ${L[k]} ouvert.` : "Le FM-1 n'a pas ouvert ce projet."; });
  const keep = (slot, name) => run(async () => { await idle(); return await dev.soundSave(slot, clean(name)) ? `Son gardé${name ? " : " + clean(name) : ""}. Il est dans la liste des sons.` : "Le FM-1 n'a pas pu garder ce son."; });
  // New : garder d'abord, dans le projet en cours, une place libre, ou le téléphone ; puis repartir à vide
  const blank = () => { const p = P(); return p.cur < 0 && !p.dirty; };
  const fresh = () => run(async () => {
    await idle(); await dev.projRead(); const p = P(), k = goal(); let where = "";
    if (!blank() && (p.dirty || p.cur < 0)) {
      if (k >= 0) { const rc = await dev.projSave(k, clean(p.name || `MORCEAU ${L[k]}`)); if (rc) return "Je n'ai rien effacé : le FM-1 n'a pas pu sauvegarder le morceau d'abord."; where = `Sauvegardé dans ${L[k]}. `; }
      else { await phone(); where = "Copié sur le téléphone. "; }
    } else if (p.cur >= 0) where = `Il est dans ${L[p.cur]}. `;
    return where + (await dev.projNew() ? "Nouveau morceau, tout est vide." : "Mais le FM-1 n'a pas ouvert de morceau vide.");
  });
  const phone = async () => { const p = P(), r = await lib.take(dev, clean(p.name || (p.cur >= 0 ? `MORCEAU ${L[p.cur]}` : "MORCEAU"))); await lib.keep(r); songs = await lib.all(); return r; };
  // un nom à écrire : Entrée ou OK valide
  const field = (v, f) => { const w = el("form", "svn"), i = el("input"); i.maxLength = 12; i.value = v; i.autocomplete = "off"; i.spellcheck = false; i.enterKeyHint = "done"; i.setAttribute("aria-label", "Nom, 12 lettres au plus"); w.append(i, el("button", "", "OK")); w.onsubmit = (e) => { e.preventDefault(); const n = clean(i.value); if (n) { i.blur(); f(n); } }; return w; };
  const big = (t, s, st, c, f) => { const b = el("button", "svb" + c, `${ico("disk")}<b></b><span></span><small></small>`); b.children[1].textContent = t; b.children[2].textContent = s; b.children[3].textContent = st; b.onclick = f; b.disabled = busy; return b; };

  const song = (R) => {
    const p = P(), k = goal(), o = p.slots[k];
    Z.append(big(busy ? "Un instant…" : "Sauvegarder", k < 0 ? "Les quatre places sont prises : choisis à droite" : p.cur >= 0 ? `remplace ${L[k]} · ${o.name || "sans nom"}` : `dans ${L[k]}, une place libre`, dev.playing ? "La lecture va s'arrêter" : p.cur >= 0 && !p.dirty ? "Tout est déjà sauvegardé" : blank() ? "Morceau vide, rien à garder" : "Des changements à garder", p.cur >= 0 && !p.dirty ? " done" : "", () => k < 0 ? say("Choisis à droite le projet à remplacer.") : save(k)), R); left("new", "New", blank() ? "déjà vide" : !p.dirty && p.cur >= 0 ? `${L[p.cur]} est gardé, on repart à vide` : `garde dans ${k < 0 ? "le téléphone" : L[k]}, puis vide tout`, fresh);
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
  // sous le gros bouton, un second
  const left = (pic, t, s, f) => { const w = el("div", "svl"), b = el("button", "svm", `${ico(pic)}<b></b><small></small>`); b.children[1].textContent = t; b.children[2].textContent = s; b.onclick = f; b.disabled = busy; const g = Z.querySelector(".svb"); g.replaceWith(w); w.append(g, b); return b; };
  const when = (d) => new Date(d).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const shelf = (R) => {
    Z.append(big(busy ? "Un instant…" : "Copier ici", "le morceau en cours, notes comprises", dev.playing ? "La lecture va s'arrêter" : "Une copie figée", "", () => run(async () => { await idle(); const r = await phone(); return `Copié sur le téléphone : ${r.name}.`; })), R);
    const inp = el("input"); inp.type = "file"; inp.accept = ".json,application/json"; inp.hidden = true; inp.onchange = () => { const f = inp.files[0]; if (f) run(async () => { let r; try { r = lib.fromFile(await f.text()); } catch { return "Ce fichier n'est pas un morceau de l'app, ou il est abîmé."; } await lib.keep(r); songs = await lib.all(); return `${r.name} ajouté.`; }); }; Z.append(inp); left("file", "Importer", "un fichier déjà exporté", () => inp.click());
    if (!songs) return R.append(el("p", "", "Lecture…")); if (!songs.length) return R.append(el("p", "", "Aucun morceau ici pour l'instant. Une copie garde les sons, les effets, le mix et les notes, même si tu changes tout sur le FM-1."));
    if (full) { const b = button("", "", null); b.textContent = `Il manque ${full} motif${full > 1 ? "s" : ""} : effacer ceux qui ne servent nulle part`; b.classList.add("room"); R.append(twice(b, "room", "Confirmer : effacer les motifs inutilisés", () => run(async () => { await dev.halt(); const a = await dev.link.ask(78, [3], { timeout: 9000, retries: 0 }); full = 0; return a[1] ? "Aucun motif à effacer. Libère un projet, puis recommence." : "C'est fait. Touche Ouvrir à nouveau."; }))); }
    for (const s of songs) {
      const r = el("div", "pj"), n = el("span"); R.append(r); if (edit === "p" + s.id) { const f = field(s.name, (v) => run(async () => { await lib.keep({ ...s, name: v }); songs = await lib.all(); return "Renommé."; })); r.append(f, button("Annuler", "", () => { edit = null; draw(); })); queueMicrotask(() => f.firstChild.focus()); continue; }
      n.textContent = s.name; n.append(el("small", "", when(s.date))); r.append(n);
      const pic = (i, t, f) => { const b = button("", "ed", f); b.innerHTML = ico(i); b.setAttribute("aria-label", `${t} ${s.name}`); r.append(b); return b; };
      pic("edit", "Renommer", () => { edit = "p" + s.id; draw(); });
      pic("out", "Exporter", () => { const u = URL.createObjectURL(new Blob([lib.toFile(s)], { type: "application/json" })), a = el("a"); a.href = u; a.download = `${s.name.replace(/[^\w-]+/g, "-") || "morceau"}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); say("Fichier enregistré dans les téléchargements."); });
      const x = pic("bin", "Effacer", null); twice(x, "d" + s.id, "Sûr ?", () => run(async () => { await lib.drop(s.id); songs = await lib.all(); return `${s.name} effacé du téléphone.`; }));
      const go = () => run(async () => { await idle(); full = await lib.give(dev, s); return full ? `Le FM-1 manque de place : ${full} motif${full > 1 ? "s" : ""} de trop. Rien n'a changé.` : `${s.name} est ouvert. Save le range dans un projet du FM-1.`; }), q = button("Ouvrir", "op", go); r.append(!blank() && (P().dirty || P().cur < 0) ? twice(q, "g" + s.id, "Confirmer", go) : q);
      r.querySelectorAll("button").forEach((b) => { b.disabled = busy; });
    }
  };
  const sound = (R) => {
    const u = me(), t = dev.sel + 1, free = Array.from({ length: 32 }, (_, i) => i).find((i) => !dev.ups.some((x) => x.slot === i)), name = dev.presets(dev.sound().eng).find((q) => q.slot === undefined && q.preset === dev.sound().preset)?.name || "";
    Z.append(big(busy ? "Un instant…" : u ? "Mettre à jour" : "Garder ce son", u ? `remplace ${u.name}` : free === undefined ? "Les 32 places sont prises : efface un son" : "nouveau son, avec tes réglages", dev.playing ? "La lecture va s'arrêter" : `Piste ${t}`, "", () => u ? keep(u.slot, u.name) : free === undefined ? say("Efface d'abord un son à droite.") : keep(free, R.querySelector("input").value || name)), R);
    const f = field(u ? "" : name, (n) => free === undefined ? say("Efface d'abord un son.") : keep(free, n)); f.lastChild.textContent = u ? "Garder comme nouveau" : "Garder"; f.firstChild.placeholder = "Nom du nouveau son"; R.append(f);
    const g = el("div", "my"); R.append(g); if (!dev.ups.length) g.append(el("p", "", "Aucun son à toi pour l'instant."));
    for (const s of dev.ups) { const r = el("div", s.slot === u?.slot ? "isme" : "", `${icon(s.eng)}<span></span>`); r.children[1].textContent = s.name; const x = button("✕", "", null); x.setAttribute("aria-label", `Effacer ${s.name}`); r.append(twice(x, "x" + s.slot, "Effacer ?", () => run(async () => { await idle(); return await dev.soundErase(s.slot) ? `${s.name} effacé.` : "Le FM-1 n'a pas pu l'effacer."; }))); x.disabled = busy; g.append(r); }
  };
  const draw = () => {
    if (Z.hidden) return; const old = Z.querySelector(".my,.sv3")?.scrollTop, typed = Z.querySelector(".sv2 input")?.value; Z.innerHTML = ""; const h = el("div", "svh"), R = el("div", ["sv1", "sv2", "sv1 sv3"][tab]); Z.classList.toggle("wt", busy);
    ["Tout le morceau", `Le son de la piste ${dev.sel + 1}`, "Sur le téléphone"].forEach((n, i) => { const b = button(n, "", () => { tab = i; armed = edit = null; draw(); }); b.setAttribute("aria-pressed", i === tab); h.append(b); }); if (other) h.append(button(other.name, "vs", other.go)); h.append(button("Fermer", "x", close)); Z.append(h);
    if (!P()) return Z.append(el("p", "", "Lecture des projets…")); [song, sound, shelf][tab](R); if (tab === 1 && armed && typed !== undefined) R.querySelector("input").value = typed; if (old) { const m = Z.querySelector(".my,.sv3"); if (m) m.scrollTop = old; }
  };
  // le point sur le bouton : des changements pas encore sauvegardés
  const key = () => JSON.stringify([P(), dev.playing, dev.sel, dev.sound(), dev.ups]);
  const sync = () => { B.classList.toggle("dirty", !!P() && !blank()); const k = key(); if (k === sig) return; sig = k; if (!busy && !Z.contains(document.activeElement?.closest("input"))) draw(); };
  const close = () => { if (busy) return; Z.hidden = true; B.setAttribute("aria-pressed", false); armed = edit = null; };
  const open = () => { Z.hidden = false; B.setAttribute("aria-pressed", true); sig = ""; draw(); lib.all().then((l) => { songs = l; if (!busy && !edit) draw(); }, () => { songs = []; }); dev.projRead().then(sync, () => {}); dev.readUser().then(sync, () => {}); };
  B.onclick = () => Z.hidden ? open() : close();
  return { sync, close, open: () => { if (Z.hidden) open(); } };
}
