// SPDX-License-Identifier: GPL-3.0-only
// La forme commune : des pistes, des réglages, des valeurs. L'écran ne parle qu'à ça, quel que soit le firmware.
// Un réglage est un numéro : n, de la piste choisie ; 1000 + n, commun au morceau ; 3000 + n, un octet du son (FMini-1).
import { C, rd, str, v14 } from "../midi.js";
import { ESYNC, F } from "../skiff.js";
const G = 1000, SON = 3000, SAT = [["Drive", 1], ["Tone", 5], ["Level", 6]], MOD = [["Rate", 4], ["Depth", 1], ["Feedback", 1]];
// les mêmes réglages s'écrivent en entier chez certains (Skiff), en abrégé chez d'autres : un seul nom pour les reconnaître
const MEME = { LEVEL: "LVL", ATTACK: "ATK", DECAY: "DEC", SUSTAIN: "SUS", RELEASE: "REL", PITCH: "PIT", SHAPE: "SHP", PHASE: "PHS", OCTAVE: "OCT", SWING: "SWG", "SWING+": "SWG", CHANCE: "PROB", ORDER: "ORD", SCALE: "SCL", QUANTIZE: "QNT", TRANSP: "TRN", LENGTH: "LEN", DIST: "DST", CHORUS: "CHO", DELAY: "DLY", REVERB: "REV", VOICE: "VCE", GLIDE: "GLD", "GL MODE": "GLMOD", PRIORITY: "PRIO", DETUNE: "DTUNE", SLICER: "SLCR", PATTERN: "PAT", DEST1: "DST1", DEST2: "DST2", DEST3: "DST3", DEST4: "DST4", VOICING: "VOIC", POLARITY: "POL", SPREAD: "SPRD", "ENV SYNC": "ESYNC", FEEDBACK: "FDBK", COLOR: "COLR", "CL HAT": "HATCL", "OP HAT": "HATOP" };
const cle = (d) => d.type === 8 && d.names.includes("CRUSH") && d.names.includes("PHASR") ? "INSRT" : d.brut === "LEVEL" && d.type !== 6 ? "LEVEL" : d.brut === "CUTOFF" ? d.type === 5 ? "CUT" : "FLT" : MEME[d.brut] || d.brut;
const FILTRE = [["Cutoff", 5], ["Res", 1], ["Shape", 15]], INS = { FILT: FILTRE, FILTR: FILTRE, FILTER: FILTRE, SVF: FILTRE, SOFT: SAT, HARD: SAT, FOLD: SAT, FUZZ: SAT, CRUSH: [["Bits", 0], ["Rate", 0], ["LPF", 5]], PHASR: MOD, FLANG: MOD, CHOR: MOD };

// un réglage prêt à dessiner : type connu, texte de la valeur, et milieu s'il y en a un
export function habiller(d, types = {}) {
  const t = types[d.type]; let r = d; if (t) r = { ...d, fmt: F.INT, txt: t.txt, zero: t.zero }; else if (d.fmt === undefined) r = { ...d, fmt: d.type > 13 ? F.INT : d.type, txt: d.type > 13 ? (v) => [String(v), ""] : undefined };
  if (r.fmt === F.ONOFF) r = { ...r, fmt: F.ENUM, names: ["OFF", "ON"] }; if (r.fmt !== F.ENUM && r.names?.length && !r.txt) r = { ...r, split: r.names, names: [] };
  // un 0..127 dont le milieu est neutre : on le décale pour que la couleur parte du milieu
  if (r.zero) { const z = r.zero, x = r.txt; r = { ...r, dec: z, min: r.min - z, max: r.max - z, txt: x ? (v) => x(v + z) : undefined }; }
  return { names: [], unit: "", label: "", ...r };
}

export class Modele {
  constructor(r) { Object.assign(this, { lien: r.lien, info: r.info, fiche: r.fiche, port: r.port, desc: new Map(), hab: new Map(), g: [], p: [], pistes: [], sel: 0, pe: r.info.pe, np: r.info.np, ng: r.info.ng, moi: new Map(), noms: new Map(), titres: null, son: null, sur: {}, ecrit: r.fiche.ecrit, rate: 0 }); }
  static pour(r) { return r.fiche.cc ? new Cc(r) : new Modele(r); }
  get eng() { return this.pistes[this.sel]?.eng ?? 0; }
  get batterie() { return !!this.fiche.batterie?.(this.info, this.eng); }
  nomMoteur(e) { return this.info.moteurs[e] || (this.fiche.batterie?.(this.info, e) ? this.fiche.moteurBatterie || "DRUM" : "?"); }
  get moteur() { return this.nomMoteur(this.eng); }
  ask(...a) { return this.lien.ask(...a); }
  adr(x) { return x >= G ? [1, x - G] : x > 127 ? [2, x & 127] : [0, x]; }

  async lireDesc(x) {
    const a = await this.ask(C.DESC, this.adr(x)); let i = 9, s; const d = { x, type: a[2], min: rd(a, 3), max: rd(a, 5), def: rd(a, 7), names: [] };
    [d.brut, i] = str(a, i); [d.unit, i] = str(a, i); while (i < a.length) { [s, i] = str(a, i); d.names.push(s); }
    d.label = this.fiche.noms?.[x] || d.brut; if (d.type === 8 && !d.names.length) d.names = Array.from({ length: d.max - d.min + 1 }, (_, k) => String(d.min + k)); 
    if (x < this.pe || x >= G) d.brut = cle(d);
    // l'insert et l'enveloppe à la mesure changent de nom ou de type selon un autre réglage : garder leur nom de base, dsc() fait le reste
    for (let k = 1; k < 4; k++) if (x < G && this.desc.get(x - k)?.brut === "INSRT") { if (d.label.length < 6) d.label = "INS " + "ABC"[k - 1]; d.ins = d.brut = "INS " + "ABC"[k - 1]; }
    if (x < 5 && /^(ATK|DEC|REL)$/.test(d.brut) && d.type === 0) { d.type = 3; d.names = []; }
    this.desc.set(x, d); this.hab.delete(x); return d;
  }
  async charger(progres) {
    const f = this.fiche; f.permis.forEach((c) => this.lien.permis.add(c));
    if (f.large) { const w = this.info.balise(0x49, 4); this.np = w[0] | w[1] << 7; this.pe = w[2] | w[3] << 7; }
    const ids = [...Array.from({ length: this.np }, (_, i) => i), ...Array.from({ length: this.ng }, (_, i) => G + i)]; let k = 0;
    this.lien.on.push = (c, a) => this.pousse(c, a); await this.lireTout();
    for (const x of ids) { await this.lireDesc(x).catch(() => {}); progres?.(++k / ids.length); }
    await this.lireNoms(); await this.ask(C.WATCH, [3]).catch(() => {}); this.pret = true; this.tm = setInterval(() => this.battre(), 800);
  }
  async lireTout() {
    const a = await this.ask(C.TRACK), n = a[1]; this.sel = a[0]; this.pistes = Array.from({ length: this.fiche.solo ? 1 : n }, (_, t) => { const i = 2 + 6 * t; return { eng: a[i], preset: a[i + 1], niveau: rd(a, i + 2), muet: !!a[i + 4] }; });
    const d = await this.ask(C.DUMP, [], { timeout: 900 }); for (let i = 0; i < this.np; i++) this.p[i] = rd(d, 2 + 2 * i); for (let i = 0; i < this.ng; i++) this.g[i] = rd(d, 2 + 2 * (this.np + i)); await this.lireSon();
  }
  async lireSon() {
    const s = this.fiche.son; if (!s) return; if (this.moteur !== s.moteur) { this.son = null; return; } const t = this.sel, a = await this.ask(s.lire, [0, t]); if (a[2] || this.lien.q.some((q) => q.key === "son") || performance.now() < (this.sonA || 0) || t !== this.sel) return;
    const n = Array.from(a.subarray(3, 3 + s.taille)), v = this.son; this.pistes[t].preset = a[3 + s.taille] | a[4 + s.taille] << 7; this.son = n; if (!this.pret || !v) return; for (const x in s.desc) if (s.desc[x].lire(v) !== s.desc[x].lire(n)) this.vu(+x);
  }
  async lireNoms() {
    const e = this.eng; if (e < this.info.moteurs.length) await this.presets(e).catch(() => {});
    this.titres = this.noms.get(e)?.titres.map((t) => t ? t[0] + t.slice(1).toLowerCase() : "");
  }
  // un autre moteur : ses huit réglages changent de sens
  async relire() {
    const e = this.moteur, s = this.sel; await this.lireTout(); if (e !== this.moteur || s !== this.sel) { for (let x = this.pe; x < this.np; x++) await this.lireDesc(x).catch(() => {}); await this.lireNoms(); } this.on.pages?.();
  }
  dsc(x) {
    if (x === null || x === undefined) return null; if (x >= SON) { const d = this.son && this.fiche.son.desc[x]; return d ? this.hab.get(x) || this.garder(x, habiller({ x, unit: "", names: [], ...d }, {})) : null; }
    let d = this.desc.get(x); if (!d) return null; if (d.ins) { const l = INS[this.choix("INSRT")]; if (l) { const [label, type] = l["ABC".indexOf(d.ins[4])]; d = { ...d, label, type, names: [] }; } return habiller(d, this.fiche.types); }
    let h = this.hab.get(x); h ||= this.garder(x, habiller(d, this.fiche.types)); if (x < 5 && d.type === 3 && this.choix("ESYNC") === "ON") return { ...h, fmt: F.INT, unit: "", split: ESYNC }; return this.fiche.special ? this.fiche.special(x, h, this) : h;
  }
  choix(brut) { for (const d of this.desc.values()) if (d.brut === brut) return d.names[this.val(d.x) - d.min]; }
  garder(x, d) { this.hab.set(x, d); return d; }
  brute(x) { return x >= SON ? this.son ? this.fiche.son.desc[x].lire(this.son) : 0 : x >= G ? this.g[x - G] : this.p[x]; }
  val(x) { return this.brute(x) - (this.hab.get(x)?.dec || 0); }
  set(x, v) {
    const d = this.dsc(x); if (!d || !this.ecrit) return; v = Math.max(d.min, Math.min(d.max, Math.round(v))) + (d.dec || 0); if (v === this.brute(x)) return; this.moi.set(x, performance.now());
    if (x >= SON) { const s = this.fiche.son; s.desc[x].ecrire(this.son, v); this.sonA = performance.now() + 400; this.ask(s.ecrire, [0, this.sel, ...this.son], { key: "son" }).catch(() => {}); }
    else { if (x >= G) this.g[x - G] = v; else this.p[x] = v; const [s, i] = this.adr(x); this.ask(C.SET, [s, i, ...v14(v)], { key: "s" + x + "." + this.sel, front: true }).then((a) => { const r = rd(a, 2); if (this.brute(x) !== r && !this.lien.q.some((q) => q.key === "s" + x + "." + this.sel)) { this.ranger(x, r); this.on.peindre?.(x); } }, () => {}); this.suite(x); }
    this.on.peindre?.(x);
  }
  ranger(x, v) { if (x >= G) this.g[x - G] = v; else this.p[x] = v; }
  suite(x) {
    const d = this.desc.get(x), e = x >= this.pe && x < G; if (d?.brut === "INSRT" || d?.brut === "ESYNC" || this.fiche.special && x === G + 4) return this.on.pages?.(); if (!e || d?.type !== 8) return;
    // un choix du moteur peut renommer ses voisins
    clearTimeout(this.dt); this.dt = setTimeout(async () => { const l = () => JSON.stringify([...this.desc.values()].filter((q) => q.x >= this.pe && q.x < G)), avant = l(); for (let y = this.pe; y < this.np; y++) await this.lireDesc(y).catch(() => {}); if (l() !== avant) this.on.pages?.(); }, 120);
  }
  vu(x) { this.on.peindre?.(x); if (performance.now() - (this.moi.get(x) || -1e4) > 500) this.on.potard?.(x); }
  pousse(c, a) {
    if (c === C.CHANGED) { const x = a[0] === 1 ? G + a[1] : a[1] + (a[0] === 2 ? 128 : 0), v = rd(a, 2); if (performance.now() - (this.moi.get(x) || -1e4) < 250 || this.brute(x) === v) return; this.ranger(x, v); const d = this.desc.get(x); if (d?.brut === "MUTE" && this.pistes[this.sel]) { this.pistes[this.sel].muet = !!v; this.on.pistes?.(); } this.suite(x); this.vu(x); }
    else if (c === C.TCHANGED) { const t = this.pistes[a[0]], d = this.desc.get(a[1]); if (t && d?.brut === "MUTE") { t.muet = !!rd(a, 2); this.on.pistes?.(); } }
    else if (c === C.RELOAD && this.pret) { clearTimeout(this.rl); this.rl = setTimeout(() => this.relire().catch(() => {}), 60); }
  }
  async battre() { if (this.bat) return; this.bat = true; try { if (this.son) await this.lireSon(); else await this.ask(C.PING); this.rate = 0; } catch { if (++this.rate > 2 && !this.lien.closed) { this.fermer(); this.on.perdu?.(); } } finally { this.bat = false; } }
  async choisir(t) { await this.ask(C.TRACK, [t], { front: true }); await this.relire(); }
  muet(t) { const d = [...this.desc.values()].find((q) => q.brut === "MUTE"), p = this.pistes[t]; if (!d || !this.ecrit) return; p.muet = !p.muet; if (t === this.sel) this.p[d.x] = +p.muet; this.ask(C.TPARAM, [t, d.x, ...v14(+p.muet)], { front: true }).catch(() => {}); this.on.pistes?.(); }
  get sons() { return !this.ecrit || !this.info.moteurs[this.eng] ? [] : this.info.moteurs.map((n, e) => [n, e]).filter(([n]) => n && n !== "-" && (!this.fiche.moteurs || this.fiche.moteurs.includes(n))); }
  async presets(e) {
    if (!this.noms.has(e)) { const a = await this.ask(C.NAMES, [e], { timeout: 1500 }), l = [], w = this.fiche.nomsLarges, n = w ? a[1] | a[2] << 7 : a[1]; let i = w ? 3 : 2, q; while (i < a.length) { [q, i] = str(a, i); l.push(q); } this.noms.set(e, { presets: l.slice(0, n), titres: l.slice(n, n + 2) }); }
    return this.noms.get(e).presets;
  }
  async charge(e, p) { await this.ask(C.PRESET, this.fiche.nomsLarges ? [e, p & 127, p >> 7] : [e, p]); await this.relire(); }
  get nomSon() { return this.noms.get(this.eng)?.presets[this.pistes[this.sel]?.preset] || ""; }
  fermer() { clearInterval(this.tm); clearTimeout(this.rl); clearTimeout(this.dt); this.lien.close(); }
  on = {};
}

// un firmware qui accepte les réglages en MIDI sans dire où ils en sont : « ? » tant qu'on n'y a pas touché
class Cc extends Modele {
  async charger() {
    this.pistes = this.fiche.canaux.map((n) => ({ nom: n, vals: new Map() })); this.fiche.cc.forEach((d, x) => { this.desc.set(x, { x, type: d.fmt, brut: d.label, ...d }); });
    // un accusé : la seule question que ce firmware comprend. Sans réponse, il est débranché
    this.pret = true; this.tm = setInterval(async () => { const h = await this.lien.hello([0x7D, 0x4F, 0x42, 0], [0x7D, 0x4F, 0x42, 0], 600); this.rate = h ? 0 : this.rate + 1; if (this.rate > 2) { this.fermer(); this.on.perdu?.(); } }, 2500);
  }
  get moteur() { return ""; } nomMoteur() { return ""; } get batterie() { return false; } get sons() { return []; } get nomSon() { return ""; }
  ou(x) { const [a, b] = this.fiche.commun; return x >= a && x <= b ? 0 : this.sel; }
  dsc(x) { if (x === null) return null; let h = this.hab.get(x); if (!h) { const d = this.desc.get(x); if (!d) return null; h = this.garder(x, habiller({ ...d, fmt: d.fmt }, {})); } if (this.connu(x)) return h; return { ...h, inconnu: true, txt: () => ["?", ""] }; }
  val(x) { if (this.connu(x)) return super.val(x); const h = this.hab.get(x) || this.dsc(x); return h.names.length ? h.min - 1 : Math.max(0, h.min); }
  connu(x) { return this.pistes[this.ou(x)].vals.has(x); }
  brute(x) { return this.pistes[this.ou(x)].vals.get(x) ?? this.desc.get(x).def; }
  set(x, v) {
    const h = this.dsc(x); v = Math.max(h.min, Math.min(h.max, Math.round(v))) + (h.dec || 0); const t = this.ou(x), k = t + "." + x, d = this.desc.get(x); this.pistes[t].vals.set(x, v); this.on.peindre?.(x);
    const f = () => { (this.att ??= new Map()).delete(k); const w = this.pistes[t].vals.get(x); this.lien.cc(t, d.cc, d.max === 127 ? w : Math.round(w * 127 / d.max)); }; if (!this.att?.has(k)) (this.att ??= new Map()).set(k, setTimeout(f, 12));
  }
  async choisir(t) { this.sel = t; this.on.pages?.(); }
  muet() {}
}
