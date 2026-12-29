// SPDX-License-Identifier: GPL-3.0-only
// Home, bouton Reset : ce que la piste choisie a de changé, à enlever un par un, puis trois remises à zéro.
import { closer } from "./pop.js";
import { P, show } from "./skiff.js";
// [nom, réglage qui met en route, ce qu'il montre]. Un son chargé n'y touche pas (skiff.js kept) : c'est ici qu'on les retrouve
const LIST = [["Longueur", P.SLEN], ["Vitesse", P.SDIV], ["Swing", P.SSWING], ["Gate", P.SGATE], ["Sens", P.DIR], ["Slicer", P.SLCR, P.SLPAT], ["Arpège", P.AMODE], ["Duck", 92], ["Accord", 81], ["Follow", 135], ["Gamme", P.SCALE], ["Tonique", P.ROOT], ["Quantize", 27], ["Transpo", 28], ["Pan", P.PAN]];
const FEEL = [["Chance", 0, 100], ["Répétition", 1, 1], ["Flam", 2, 0], ["Condition", 3, 0], ["Décalage", 4, 32]];
let open = -1;                             // la piste dont le panneau est ouvert : changer de piste reconstruit Home

export function buildReset(p, { dev, el, say, on }) {
  let Z = null, sig = "", busy = false;
  const close = () => { open = -1; Z?.remove(); Z = null; };
  const played = (t) => dev.steps[t].slice(0, dev.t[t].p[P.SLEN]).filter((s) => s && s.time !== 2 && (s.time === 1 || s.notes.length || s.hit));
  const chips = () => {
    if (!Z || busy) return; const t = dev.sel, l = [];
    for (const [n, x, y] of LIST) { const d = dev.dsc(x), v = dev.t[t].p[x]; if (d && v !== d.def) l.push([n, show(dev.dsc(y ?? x), dev.t[t].p[y ?? x]).join(" ").trim(), () => dev.tset(t, x, d.def)]); }
    for (const [n, k, z] of FEEL) { const c = played(t).filter((s) => s.more.length > k && s.more[k] !== z).length; if (c) l.push([n, c + " pas", () => { dev.hist.touch(); dev.steps[t].forEach((s, i) => { if (s && s.more.length > k && s.more[k] !== z) dev.putStep(t, i, { ...s, more: s.more.map((v, j) => j === k ? z : v) }); }); }]); }
    const m = dev.motion[t]?.ev.length; if (m) l.push(["Automation", m + (m > 1 ? " points" : " point"), () => { dev.hist.touch(); dev.motionClear(t).catch(() => {}); }]);
    const s = JSON.stringify(l); if (s === sig) return; sig = s; const B = Z.children[1]; B.innerHTML = ""; if (!l.length) B.append(el("p", "", "Rien de changé dans le motif ni les effets de piste. Le son, lui, a pu être retouché."));
    for (const [n, v, f] of l) { const b = el("button", "", "<span></span><b></b><i>✕</i>"); b.children[0].textContent = n; b.children[1].textContent = v; b.setAttribute("aria-label", `${n} ${v} : remettre d'origine`); b.onclick = () => { f(); chips(); }; B.append(b); }
  };
  const show1 = () => {
    Z?.remove(); sig = ""; const t = dev.sel; open = t; Z = el("div", "over rz", '<div class="sh"><b></b><button>Fermer</button></div><div class="rc1"></div><div class="rb"></div>'); Z.children[0].firstChild.textContent = `Piste ${t + 1} : ce qui a changé`; Z.children[0].lastChild.onclick = close; if (globalThis.FM1_FACE) Z.children[0].lastChild.replaceWith(closer(close));
    const act = (n, d, f, c) => { const b = el("button", c, "<b></b><span></span>"); b.children[0].textContent = n; b.children[1].textContent = d; b.onclick = async () => { if (busy || dev.lrun || dev.hist.busy) return; busy = true; open = -1; Z?.classList.add("wt"); let m; try { m = await f(); } catch { m = "Remise à zéro interrompue. Regarde la piste, puis recommence."; } busy = false; close(); say(m); }; Z.children[2].append(b); };
    act("Le son", "Le preset d'origine. Le motif ne bouge pas.", async () => await dev.pickSound(dev.sound()) || "Preset remis comme à l'origine. Annuler ramène tes réglages.");
    act("Tous les réglages", "Son, effets, arpège, motif et automation. Tes notes restent.", () => dev.resetTrack(t, false));
    act("Tout, notes comprises", "La piste repart à vide, avec son preset.", () => dev.resetTrack(t, true), "er");
    p.append(Z); chips(); dev.readMotion(t).then(chips, () => {});
  };
  for (const e of ["changed", "step", "motion", "mix"]) on(e, chips);
  if (open === dev.sel) show1(); else open = -1;
  return (i) => { if (i === dev.sel) return show1(); open = i; dev.select(i).catch(() => { open = -1; }); };
}
