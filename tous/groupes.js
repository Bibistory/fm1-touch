// SPDX-License-Identifier: GPL-3.0-only
// Reconnaître tout seul les groupes de fonctions. Un groupe n'est reconnu que si les noms ET les types concordent, dans l'ordre des numéros.
// Une page : [menu, nom, quatre réglages, dessin, réglages d'à côté]. Un réglage : NOM/type ; « ? » : facultatif.
const PISTE = [
  ["Son", "Enveloppe", "ATK/3 DEC/3 SUS/1 REL/3", "env", "ESYNC/8"],
  ["Son", "Env vers", "FLT/2 PIT/2 SHP/2 TRIM|FX/0|2?"],
  ["Mod", "LFO", "RATE/4 WAVE/8 PHS/0|11 FADE/3", "lfo"],
  ["Mod", "Enveloppe 2", "ATK/3 DEC/3 SUS/1 REL/3", "env"],
  ["Mod", "LFO vers", "PIT/2 FLT/2 SHP/2 AMP/1"],
  ["Mod", "LFO sync", "SYNC/8 TRIG/8 POL/8"],
  ["Mod", "Mod 1", "SRC1/8 DST1/8 AMT1/2"], ["Mod", "Mod 2", "SRC2/8 DST2/8 AMT2/2"], ["Mod", "Mod 3", "SRC3/8 DST3/8 AMT3/2"], ["Mod", "Mod 4", "SRC4/8 DST4/8 AMT4/2"],
  ["Mod", "Aftertouch", "AT/8 ATDST/8 ATAMT/2"],
  ["Jeu", "Arp", "MODE/8 RATE/8 OCT/0 GATE/1"], ["Jeu", "Arp 2", "SWG PROB/1 HOLD/8 ORD/8"],
  ["Jeu", "Gamme", "ROOT/10 SCL/8 QNT/8 TRN/7"], ["Jeu", "Accord", "CHORD|CHRD/8 VOIC/8? STRUM/0? VLEAD/8?"],
  ["Jeu", "Motif", "LEN/13 DIV/8 SWG GATE/1", "", "QNTZ|DIR/8"],
  ["Jeu", "Voix", "VCE/8 GLD/3 GLMOD/8 PRIO/8"], ["Jeu", "Voix 2", "PAN/2 ALLOC/8 DTUNE/0 SPRD/1?"],
  ["Effets", "Effets", "DST/1 CHO/1 DLY/1 REV/1"],
  ["Effets", "Slicer", "SLCR/8 PAT/0 RATE/8 DEPTH/1"], ["Effets", "Insert", "INSRT/8 INS_A INS_B INS_C", "", "MIX/1"],
  ["Effets", "Drive", "TYPE/8 TONE/2"], ["Effets", "Duck", "BY/8 DEPTH/1 REL/3"], ["Jeu", "Follow", "FOLLOW/8 MODE/8 NOTE/8"],
  ["Effets", "Filtre DJ", "FILT/15"],
];
const COMMUN = [
  ["Effets", "Delay", "TIME/8 FDBK/1 COLR/1 MIX/1", "echo"], ["Effets", "Reverb", "SIZE/1 DAMP/1 TYPE/8?"], ["Effets", "Chorus", "CRT|RATE/4 CDP|DEPTH/1 FDBK/1? MODE/8?"],
  ["Morceau", "Tempo", "BPM/9 SWING|SWG CLICK/8? TUNE/0?"], ["Morceau", "Master", "DUST/1 DUCK/1 FILT/15"], ["Morceau", "Drums", "LVL/0 REV/0 DLY/0? ROLL/8?"],
  ["Morceau", "Texture", "SRC/8 LEVEL/1 TONE/15 MOVE/1"], ["Morceau", "Texture 2", "RATE/8 WHEN/8 DUCK/8"],
];
export const MENUS = ["Son", "Mod", "Jeu", "Effets", "Morceau"];
const lire = (s) => s.split(" ").filter(Boolean).map((e) => { const opt = e.endsWith("?"), [n, t] = e.replace("?", "").split("/"), noms = n.replace("_", " ").split("|"), ty = t && t.split("|").map(Number); return { opt, va: (d) => noms.includes(d.brut) && (!ty || ty.includes(d.type)) }; });
// une liste d'actions (LOAD, SAVE, INIT...) n'est pas un réglage : jamais montrée, jamais envoyée
export const action = (d) => d.type === 8 && d.names.length > 0 && d.names.length < 3 && d.names[0] === "--";
export const vivant = (d) => !!d && d.max > d.min && !!d.brut && d.brut !== "-" && !action(d);

function chercher(l, regles, pris) {
  const pages = [];
  for (const [menu, nom, seq, dessin = "", cote = ""] of regles) {
    const s = lire(seq); let bon = null;
    for (const a of l) {
      if (pris.has(a.x) || !s[0].va(a)) continue; const ids = [a.x]; let at = a.x, ok = true;
      // les réglages obligatoires se suivent ; un facultatif peut être plus loin
      for (const e of s.slice(1)) { const d = l.find((d) => !pris.has(d.x) && !ids.includes(d.x) && e.va(d) && (e.opt || d.x > at && d.x - at < 20)); if (d) { ids.push(d.x); if (!e.opt) at = d.x; } else if (!e.opt) { ok = false; break; } }
      if (ok) { bon = ids; break; }
    }
    if (!bon) continue; bon.forEach((x) => pris.add(x));
    const c = cote ? lire(cote).map((e) => l.find((d) => !pris.has(d.x) && d.x > bon[0] && e.va(d))?.x).filter((x) => x !== undefined) : []; c.forEach((x) => pris.add(x)); pages.push([menu, nom, bon, dessin, c]);
  }
  return pages;
}

// m : le modèle. Rend les pages, et ce qui n'a pas trouvé de groupe
export function grouper(m) {
  const { fiche: f } = m; if (f.pages) return { pages: f.pages.filter((p) => p[2].some((x) => x !== null && m.dsc(x))), reste: [] };
  const eng = m.moteur, tous = [...m.desc.values()].filter(vivant), piste = tous.filter((d) => d.x < 1000 && d.x < m.pe), son = tous.filter((d) => d.x >= m.pe && d.x < 1000), com = tous.filter((d) => d.x >= 1000), pris = new Set(f.morts || []);
  for (const d of piste) if (d.brut === "LVL" && d.type === 6 || d.brut === "MUTE") pris.add(d.x);
  const seul = f.seulement || {}; for (const x in seul) if (seul[x] !== eng) pris.add(+x);
  // les voies de batterie n'ont de sens que sur le moteur de batterie ; les enveloppes d'opérateur, que sur l'ancien moteur FM
  const V = ["KICK", "SNARE", "CLAP", "HATCL", "HATOP", "TOM", "RIM", "BELL"], voies = piste.filter((d) => V.includes(d.brut)); voies.forEach((d) => pris.add(d.x));
  // huit fois le même réglage de suite : un par voie de batterie
  const lots = []; for (let i = 0; i + 8 <= piste.length; i++) { const l = piste.slice(i, i + 8); if (l.every((d, k) => d.brut === l[0].brut && d.type === l[0].type && d.x === l[0].x + k)) { lots.push(l); l.forEach((d, k) => { d.lot ??= d.label; d.label = V[k]; pris.add(d.x); m.hab.delete(d.x); }); i += 7; } }
  const ops = []; piste.forEach((d, i) => { if (i && d.brut === "ATK" && d.type === 3 && d.x > 4 && ["DEC", "SUS", "REL", "LVL"].every((n, k) => piste[i + k + 1]?.brut === n)) ops.push(piste.slice(i, i + 5).map((q) => q.x)); }); ops.flat().forEach((x) => pris.add(x));
  let pages = [];
  for (let i = 0; i < son.length; i += 4) {
    const l = son.slice(i, i + 4), c = l.find((d) => d.type === 5), ty = c && piste.find((d) => d.brut === "TYPE" && d.names.join() === "LP,BP,HP" && !pris.has(d.x)); if (ty) pris.add(ty.x);
    const cut = c && l.find((d) => /^(RES|RESO|EMPH)$/.test(d.brut)); pages.push(["Son", m.batterie ? "Kit" : m.titres?.[i / 4] || (son.length > 4 ? `${eng} ${i / 4 + 1}` : eng), l.map((d) => d.x), cut ? "filtre" : "", ty ? [ty.x] : []]);
  }
  if (voies.length && f.voies?.includes(eng)) for (let i = 0; i < voies.length; i += 4) pages.push(["Son", i ? "Voies 2" : "Voies", voies.slice(i, i + 4).map((d) => d.x)]);
  if (f.voies?.includes(eng)) for (const l of lots) for (let i = 0; i < 8; i += 4) pages.push(["Son", l[0].lot[0] + l[0].lot.slice(1).toLowerCase(), l.slice(i, i + 4).map((d) => d.x)]);
  if (eng === "DIGITAL") ops.forEach((o, i) => pages.push(["Son", `Op ${i + 1}`, o.slice(0, 4), "env", o.slice(4)]));
  pages.push(...chercher(piste, PISTE, pris)); const r = piste.filter((d) => !pris.has(d.x)); for (let i = 0; i < r.length; i += 4) pages.push(["Jeu", i ? `Autres ${i / 4 + 1}` : "Autres", r.slice(i, i + 4).map((d) => d.x)]);
  const pc = new Set(); pages.push(...chercher(com, COMMUN, pc));
  if (m.batterie && f.gardeBatterie) pages = pages.filter((p) => p[2][0] >= 1000 || f.gardeBatterie.includes(p[1]));
  const deja = {}; for (const p of pages) { const k = p[0] + p[1], n = deja[k] = (deja[k] || 0) + 1; if (n > 1) p[1] += ` ${n}`; }
  return { pages, reste: com.filter((d) => !pc.has(d.x)).map((d) => d.brut) };
}
