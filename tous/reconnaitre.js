// SPDX-License-Identifier: GPL-3.0-only
// Quel firmware est branché. Deux questions seulement partent d'elles-mêmes : INFO, puis, après un silence, le HELLO du lecteur d'écran.
import { C, str } from "../midi.js";
import { Lien, paires } from "./lien.js";
import { INCONNU, FICHES, MUET, OBERVAVE } from "./fiches.js";

export function lireInfo(a) {
  let i, s; const o = { moteurs: [], balises: [] }; [o.version, i] = str(a, 0);
  const n = a[i++] || 0; o.np = a[i++] || 0; o.ng = a[i++] || 0; o.pas = a[i++] || 0; o.pe = a[i++] || 0;
  for (let k = 0; k < n && i < a.length; k++) { [s, i] = str(a, i); o.moteurs.push(s); }
  o.pistes = a[i++] || 0; i++; o.reste = Array.from(a.subarray(i));
  o.balise = (id, n) => { for (let k = 0; k + 2 + n <= o.reste.length; k++) if (o.reste[k] === id && o.reste[k + 1] === 1) return o.reste.slice(k + 2, k + 2 + n); return null; };
  return o;
}
export async function reconnaitre(access) {
  const l = paires(access); let muet = null; if (!l.length) return null;
  for (const [i, o] of l) {
    const lien = new Lien(i, o), r = await lien.ask(C.INFO, [], { timeout: 500, retries: 1 }).catch(() => null);
    if (r) { const info = lireInfo(r); muet?.lien.close(); return { lien, info, port: i.name, fiche: FICHES.find((f) => f.est(info)) || INCONNU }; }
    const h = await lien.hello([0x7D, 0x53, 0x52, 1, 1], [0x7D, 0x53, 0x52], 400);
    if (h || !muet) { muet?.lien.close(); muet = { lien, port: i.name, info: { version: h ? texte(h) : "", moteurs: [], np: 0, ng: 0, pistes: 0, reste: [] }, fiche: MUET }; if (h) break; } else lien.close();
  }
  return muet;
}
// à la demande de la personne : OberVave ne répond qu'à sa propre question. Elle ne fait que lire
export async function demanderObervave(r) {
  const h = await r.lien.hello([0x7D, 0x4F, 0x42, 0], [0x7D, 0x4F, 0x42, 0], 700); if (!h) return null;
  return { ...r, info: { ...r.info, version: "OberVave " + str(h, 3 + 4 * h[2])[0], pistes: 4 }, fiche: OBERVAVE };
}
const texte = (a) => (String.fromCharCode(...a).match(/[ -~]{3,}/g) || []).join(" ");

export function rapport(r) {
  const { info: n, fiche: f, port, lien } = r, cmds = [...new Set(lien.journal.map((d) => d[0] !== 0xF0 ? "CC" : d[2] === 0x46 ? d[4] : `${d[2].toString(16)} ${d[3].toString(16)}`))];
  return [`Firmware : ${f.nom}`, `Version : ${f.version?.(n) || n.version || "?"}`, `Réponse : ${n.version || "aucune"}`, `Niveau : ${f.niveau}`, `Port : ${port}`,
    `Moteurs : ${n.moteurs.join(", ") || "aucun"}`, `Réglages annoncés : ${n.np} par piste, ${n.ng} communs`, `Pistes : ${n.pistes}`, `Fin d'INFO : ${n.reste.map((b) => b.toString(16).padStart(2, "0")).join(" ")}`, `Envoyé : ${cmds.join(", ")}`].join("\n");
}
