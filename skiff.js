// SPDX-License-Identifier: GPL-3.0-only
// Ce que l'app sait de Skiff : ses pages, ses moteurs, ses effets. D'après firmware/src/params.c, ui.c, perform.c.
import { WIN, at as opAt } from "./fm6.js";
import { TIME_MS_X10, LFO_HZ_X100, CUTOFF_HZ } from "./tables.js";
export const F = { INT: 0, PCT: 1, BIPCT: 2, TIME: 3, HZ: 4, CUT: 5, DB: 6, SEMI: 7, ENUM: 8, BPM: 9, NOTE: 10, ONOFF: 11, ST16: 14, SHAPE: 15 };
export const G = 1000;                      // un id global g s'écrit G + g
export const FM = 3000;                     // un octet n du patch FM6 s'écrit FM + n (fm6.js)
export const E = 2000;                      // un paramètre moteur n s'écrit E + n
export const KIT = 4000;                    // un octet n d'une voie du kit DRUM-X s'écrit KIT + n (KIT_GET : voie, onde, filtre, snap, pmod, drive, 5 de A, 5 de B)
export const P = { LEVEL: 0, DIST: 33, CHOR: 34, DLY: 35, REV: 36, PAN: 39, MUTE: 40, STRUM: 138, ROOT: 25, SCALE: 26, SLEN: 29, SDIV: 30, SSWING: 31, SGATE: 32, AMODE: 17, ARATE: 18, AOCT: 19, AGATE: 20, ASWING: 21, APROB: 22, AHOLD: 23, AORDER: 24, GLIDE: 38, VOICE: 37, DIR: 91, SLCR: 45, SLPAT: 46, SLRATE: 47, SLDEPTH: 48, ITYPE: 121, IA: 122, IB: 123, IC: 124, IMIX: 125 };
export const B = { FX: 0, SCL: 1, ENV: 2, LFO: 3, EDIT: 4, GLO: 5, HOME: 6, SAVE: 7, ARP: 8, SEQ: 9, OCTDN: 12, OCTUP: 13 };
export const PANEL_BTN = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 0, 1];   // étiquette -> bouton matriciel (panel.c)
export const EN = { SELECT: 0, ALGO: 1, PRESETS: 2, K1: 3 };

// numéro de moteur -> ses 4 réglages d'accueil (n : moteur, "A" "R" : enveloppe), son cutoff, ses 3 effets de jeu
const e = (home, cut, fx, x = {}) => ({ home: home.map((k) => k === "A" ? 1 : k === "R" ? 4 : E + k), cut, fx, ...x });
export const ENG = {
  0: e([4, 5, "A", "R"], 4, ["filtre", "disto", "stutter"]), 2: e([2, 3, 4, "R"], null, ["filtre", "echo", "stutter"]),
  3: e([1, 2, 3, "R"], null, ["crush", "echo", "stutter"]), 4: e([0, 4, "A", "R"], 4, ["filtre", "echo", "reverb"]),
  5: e([0, 4, 5, 2], null, ["filtre", "echo", "gate"]), 6: e([5, 6, 7, 1], 5, ["filtre", "echo", "stutter"]),
  7: e([0, 4, 6, 7], null, ["filtre", "disto", "reverb"]), 8: e([1, 2, 3, 5], null, ["filtre", "gate", "reverb"]),
  9: e([1, 2, 3, 4], null, ["filtre", "echo", "reverb"]), 10: e([1, 2, 3, 4], null, ["crush", "stutter", "reverb"], { oneshot: 1, lanes: 2 }),
  11: e([2, 3, 1, "R"], 2, ["filtre", "echo", "gate"]), 12: e([2, 3, 4, 7], null, ["filtre", "echo", "reverb"], { ownenv: 1, sheets: 1 }),
  13: e([0, 1, 3, 6], 7, ["filtre", "stutter", "echo"], { slices: 1 }), 14: e([0, 1, 2, 3], null, ["crush", "echo", "stutter"], { oneshot: 1, lanes: 1, sheet: 1 }),
};
export const engOf = (n) => ENG[n] || ENG[0];
// batterie (kits, boucles découpées) ou synthé : l'icône d'une piste
export const isKit = (n) => !!(engOf(n).oneshot || engOf(n).slices);
export const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${isKit(n) ? "M3 12c0-2 4-3.4 9-3.4s9 1.400 9 3.400-4 3.400-9 3.400-9-1.400-9-3.400zM3 12v6c0 2 4 3.400 9 3.400s9-1.400 9-3.400v-6M10 11.500 4 3M14 11.500 20 3" : "M2.500 5.500h19v14h-19zM8.800 12.500v7M15.200 12.500v7M7.300 5.500v7h3v-7M13.700 5.500v7h3v-7"}"/></svg>`;

// Les pages, dans l'ordre du FM-1. n : son numéro dans Skiff 2.8 (params.c PAGES). on(e) : visible sur ce moteur. w : ses
// fenêtres, que SELECT traverse avant la page suivante. dyn(d) : ses réglages quand le potard 1 choisit une voie ou une liaison.
// unit : l'app la suit mais ne sait pas en lire les valeurs
const mel = (e) => !e.oneshot, env = (e) => !e.oneshot && !e.ownenv, NONE = [null, null, null, null];
export const LANE = { lvl: 83, tune: 101, decay: 109, pan: 127 };
// les quatre fenêtres de SOUND (ui_dx.c DX_WIN)
const KWIN = [[6, 11, 7, 12], [8, 13, 9, 14], [10, 15, null, 5], [1, 2, 3, 4]]; export const kitIds = (w, lane) => KWIN[w].map((i) => i === null ? LANE.lvl + lane : KIT + i);
export const ROUTES = [["LFO", "PITCH", 13], ["LFO", "CUT", 14], ["LFO", "SHP", 15], ["LFO", "AMP", 16], ["ENV", "PITCH", 6], ["ENV", "CUT", 5], ["ENV", "SHP", 7], [49], [52], [55], [58]];
// les dix fenêtres d'OPERATOR (17) et ALL OPS (18), que SELECT traverse une à une : une page chacune ici. g : ce qui partage un écran
const FMT = [["Tone", "to"], ["Env 1", "en"], ["Env 2", "en"], ["Keys", "ke"], ["Touch", "ke"], ["Algo", "al"], ["Pitch 1", "pi"], ["Pitch 2", "pi"], ["LFO FM", "lf"], ["Depth", "lf"]];
const fmPages = FMT.map(([t, g], i) => { const n = i < 5 ? 17 : 18, l = WIN[n][i % 5]; return { t, n, g, win: i % 5, fm: 1, on: (e) => e.sheets, dyn: (d) => l.map((b) => b === null ? null : FM + b + (n === 17 ? opAt(d.fop) : 0)) }; });
export const FAM = {
  ENV: { btn: B.ENV, pages: [{ t: "Env", n: 0, ids: [1, 2, 3, 4], env: 1, on: env }, { t: "Env 2", n: 1, ids: [97, 98, 99, 100], env: 1, on: env }] },
  LFO: { btn: B.LFO, pages: [{ t: "LFO", n: 2, ids: [9, 10, 11, 12] }, { t: "LFO 2", n: 3, ids: [117, 118, 119, 126] },
    { t: "MOD", n: 4, ids: NONE, dyn: (d) => { const r = ROUTES[d.route]; return r.length > 1 ? [null, null, null, r[2]] : [null, r[0], r[0] + 1, r[0] + 2]; } }] },
  FX: { btn: B.FX, pages: [{ t: "Mix", n: 5, ids: [33, 34, 35, 36] }, { t: "Delay", n: 6, ids: [35, G + 4, G + 5, G + 6], extra: G + 27 },
    { t: "Reverb", n: 7, ids: [36, G + 24, G + 8, G + 9] }, { t: "Drive", n: 8, ids: [33, 95, 96, null] }, { t: "Insert", n: 9, ids: [121, 122, 123, 124], extra: 125 },
    { t: "Slicer", n: 10, ids: [45, 46, 47, 48] }, { t: "Duck", n: 11, ids: [92, 93, 94, null] }] },
  SCL: { btn: B.SCL, pages: [{ t: "Gamme", n: 12, ids: [25, 26, 27, 28], on: mel }, { t: "Accord", n: 13, ids: [81, 82, 138, 139], on: mel }, { t: "Follow", n: 14, ids: [135, 136, 137, null], on: mel }] },
  EDIT: { btn: B.EDIT, pages: [{ t: "Engine 1", n: 15, ids: [E, E + 1, E + 2, E + 3] }, { t: "Engine 2", n: 16, ids: [E + 4, E + 5, E + 6, E + 7] },
    ...fmPages,
    { t: "Voies", n: 19, ids: NONE, dyn: (d) => [null, LANE.lvl + d.lane, LANE.tune + d.lane, LANE.decay + d.lane], on: (e) => e.lanes === 2 }, { t: "Son", n: 20, w: 4, ids: NONE, unit: 1, dyn(d) { return kitIds(d.wins.get(this) || 0, d.lane); }, on: (e) => e.sheet },
    { t: "Mix voies", n: 21, ids: NONE, dyn: (d) => [null, LANE.lvl + d.lane, LANE.pan + d.lane, null], on: (e) => e.lanes }, { t: "Tranches", n: 22, ids: NONE, unit: 1, on: (e) => e.slices }, { t: "Samples", n: 23, ids: NONE, unit: 1, on: (e) => e.usr },
    { t: "Voix", n: 29, ids: [37, 38, 41, 42], on: mel }, { t: "Voix 2", n: 30, ids: [43, 44, 120, null], on: mel }] },
  ARP: { btn: B.ARP, pages: [{ t: "Arp", n: 40, ids: [17, 18, 19, 20] }, { t: "Arp 2", n: 41, ids: [21, 22, 23, 24] }] },
  SEQ: { btn: B.SEQ, pages: [{ t: "Notes", n: 42 }, { t: "Feel", n: 43 }, { t: "Pattern", n: 44, ids: [29, 30, 31, 32, 91] }, { t: "Auto", n: 45 }, { t: "Song", n: 46 }] },
  GLO: { btn: B.GLO, pages: [{ t: "Mixer", n: 31, ids: [0, 39, 36, 40] }, { t: "Delay", n: 32, ids: [G + 4, G + 5, G + 6, G + 7] }, { t: "Reverb", n: 33, ids: [G + 24, G + 8, G + 9, null] }, { t: "Chorus", n: 34, ids: [G + 10, G + 11, G + 25, G + 26] }, { t: "Global", n: 35, ids: [G, G + 1, null, null] }] },
};
export const NPAGES = 47;
export const pageNo = (n) => { for (const f in FAM) { const page = FAM[f].pages.find((p) => p.n === n); if (page) return { fam: f, page }; } return null; };
export const idsOf = (p, d) => p.dyn ? p.dyn(d) : p.ids || NONE;
// EDIT 1 et 2 portent le nom que leur donne le moteur (engines : page_title)
const EDITS = { 0: ["OSC", "FLT"], 2: ["PHASE", "LINE"], 3: ["CHIP", "MOTION"], 4: ["SET", "TONE"], 5: ["VOWEL", "TONE"], 6: ["OSC", "TONE"], 7: ["BARS", "TONE"], 8: ["GRAIN", "SPRAY"], 9: ["BODY", "EXCITE"], 10: ["KIT", "HIT"], 11: ["SOURCE", "MOVE"], 12: ["OPS", "PATCH"], 13: ["SLICE", "PLAYBACK"], 14: ["KIT", "HIT"] };
export const pageName = (p, eng) => p.n === 15 || p.n === 16 ? EDITS[eng]?.[p.n - 15] || p.t : p.t;
// les pistes en couleurs froides : violet, rose, jaune et orange sont réservés aux potards 1 à 4 (style.css --k1 à --k4)
export const COL = ["#4c9bff", "#8bdc65", "#35d0e6", "#a9bccb", "#2fbf87", "#c3e8f2"];
// nom court, bouton du FM-1, dessin ; dans l'ordre des boutons de la machine
export const ZONES = [["Home", null, "M5 3v8M5 16v5M12 3v3M12 11v10M19 3v11M19 19v2M2.500 13.500h5M9.500 8.500h5M16.500 16.500h5"], ["FX", "FX", "M3 20V5M8.500 20V9M14 20v-7M19.500 20v-3"], ["Scale", "SCL", "M4 19h16M4 12h16M4 5h16"],
  ["Env", "ENV", "M2 20 7 4l4 7h6l5 9"], ["LFO", "LFO", "M2 12c3-11 7-11 10 0s7 11 10 0"], ["Engine", "EDIT", "M2 12h3l2.500-7 4 14 4-14 2.500 7h4"]];
// les moteurs, dans l'ordre du FM-1 (engines.c)
export const ENG_ORDER = [0, 12, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 10, 14];
// ce qu'un son garde de la piste quand on en charge un autre (params.c param_kept)
export const kept = (i) => i === 0 || i === 39 || i === 40 || i >= 17 && i <= 32 || i >= 45 && i <= 48 || i === 81 || i === 82 || i >= 91 && i <= 94 || i >= 135 && i <= 139;
// ENV SYNC : ATTACK, DECAY, RELEASE en durées de notes (params.c ESYNC_NAMES)
export const ESYNC = "0 1/64T 1/64 1/32T 1/64D 1/32 1/16T 1/32D 1/16 1/8T 1/16D 1/8 1/4T 1/8D 1/4 1/2T 1/4D 1/2 1/1T 1/2D 1/1 1/1D 2BAR 3BAR 4BAR".split(" ");
// où va une source de modulation : ses réglages fixes, puis les quatre lignes libres de MOD (mod.c)
const MDST = ["", "PITCH", "CUT", "SHP", "AMP", "PAN", "DIST", "CHO", "DLY", "REV", "RATE", "VIB", "E1", "E2", "E3", "E4", "E5", "E6", "E7", "E8", "DEPTH", "VEL", "TIME"];
export const LDEST = [["PITCH", 13], ["CUT", 14], ["SHP", 15], ["AMP", 16]], EDEST = [["PITCH", 6], ["CUT", 5], ["SHP", 7]];
export const freeRoutes = (p, src) => [49, 52, 55, 58].filter((i) => p[i] === src && p[i + 1] && p[i + 2]).map((i) => MDST[p[i + 1]]);
export const vis = (fam, e) => FAM[fam].pages.filter((p) => !p.on || p.on(e));
// crans de SELECT depuis la première page de la famille
export function detents(fam, page, e) { let n = 0; for (const p of vis(fam, e)) { if (p === page) break; n += p.w || 1; } return n; }

// Effets de jeu. a : dosage 0..1 ; b(id) : la valeur d'origine. Rend [[id, valeur]...], dans l'ordre d'envoi.
const up = (id) => (a, b) => [[id, b(id) + (127 - b(id)) * a]];
const ins = (type, f) => (a) => [[P.IMIX, 127], ...f(a), [P.ITYPE, type]];
export const FX = {
  filtre: { n: "Filtre", f: (a, b, en) => en.cut != null && engOf(en.id).cut != null ? [[E + en.cut, b(E + en.cut) * (1 - a)]] : ins(9, (a) => [[P.IA, 118 - a * 100], [P.IB, 60], [P.IC, 0]])(a) },
  haut: { n: "Passe-haut", f: ins(9, (a) => [[P.IA, 20 + a * 80], [P.IB, 60], [P.IC, 127]]) },
  disto: { n: "Disto", f: up(P.DIST) }, echo: { n: "Écho", f: up(P.DLY) }, reverb: { n: "Reverb", f: up(P.REV) },
  crush: { n: "Bitcrush", f: ins(5, (a) => [[P.IA, 64 - a * 48], [P.IB, 110 - a * 85], [P.IC, 127]]) },
  stutter: { n: "Stutter", steps: ["1/8", "1/16", "1/32"], f: (a) => [[P.SLRATE, Math.min(2, Math.floor(a * 3))], [P.SLPAT, 7], [P.SLDEPTH, 127], [P.SLCR, 2]] },
  gate: { n: "Gate", f: (a) => [[P.SLRATE, 1], [P.SLPAT, 1], [P.SLDEPTH, 30 + a * 97], [P.SLCR, 1]] },
};
// Effets sur tout le mix : touche du clavier (demi-tons depuis fa3) tenue avec FX
export const MASTER = [["1/8", 0, "r8"], ["1/16", 2, "r16"], ["1/32", 4, "r32"], ["Reverse", 6, "rvs"], ["Tape stop", 11, "tape"], ["Freeze", 12, "freeze"], ["Flanger", 21, "flang"], ["Vinyle", 23, "vinyl"], ["Gate", 18, "gate"], ["Dub", 19, "dub"], ["Octave −", 16, "od"], ["Octave +", 14, "ou"], ["LP", 7, "filtre"], ["HP", 9, "haut"]];

// Outils du séquenceur : touche blanche tenue avec SEQ (ui_tools.c). lane : agit sur la voie choisie, batterie seulement
export const WHITE = [0, 2, 4, 6, 7, 9, 11, 12, 14, 16, 18, 19, 21, 23], BLACK = [1, 3, 5, 8, 10, 13, 15, 17];
export const TOOLS = [["Vider", 0], ["Inverser", 1], ["◀ Décaler", 2], ["Décaler ▶", 3], ["Hasard", 4], ["Varier", 5], ["Rythme", 6, "drum"], ["Doubler", 12], ["Moitié", 13], ["Vider la voie", 8, "lane"], ["Inverser la voie", 9, "lane"], ["Remplir la voie", 10, "lane"], ["Voie au hasard", 11, "lane"]];
export const EUCLID = 7;

const fix = (x, n) => x.toFixed(n);
export function show(d, v) {
  if (!d) return ["", ""]; if (d.txt) return d.txt(v); if (d.split) return [d.split[(v & 127) * d.split.length >> 7], d.unit || ""];
  switch (d.fmt) {
    case F.ENUM: return [d.names[v - d.min] ?? String(v), ""];
    case F.PCT: return [String(d.max === 100 ? v : Math.floor((v * 100 + 63) / 127)), "%"];
    case F.BIPCT: { const p = Math.trunc(v * 100 / (v > 0 ? 63 : 64)); return [(p > 0 ? "+" : "") + p, "%"]; }
    case F.TIME: { const m = TIME_MS_X10[v & 127] / 10; return m < 10 ? [fix(m, 1), "ms"] : m < 1000 ? [fix(m, 0), "ms"] : [fix(m / 1000, m < 10000 ? 2 : 1), "s"]; }
    case F.HZ: { const h = LFO_HZ_X100[v & 127] / 100; return [fix(h, h < 10 ? 2 : 1), "Hz"]; }
    case F.CUT: { const h = CUTOFF_HZ[v & 127]; return h < 1000 ? [String(h), "Hz"] : [fix(h / 1000, 1), "kHz"]; }
    case F.DB: return v <= 0 ? ["OFF", ""] : [fix((v - 112) / 2, 1), "dB"];
    case F.SEMI: return [(v > 0 ? "+" : "") + v, "st"];
    case F.NOTE: return [["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][((v % 12) + 12) % 12], ""];
    case F.ST16: { const t = (v - 64) * 3 / 16; return [(t > 0 ? "+" : "") + fix(t, 1).replace("-0.0", "0.0"), "st"]; }
    case F.ONOFF: return [v ? "ON" : "OFF", ""];
    case F.SHAPE: return [v <= 0 ? "LP" : v === 64 ? "BP" : v >= 127 ? "HP" : String(v), ""];
    default: return [String(v), d.unit || ""];
  }
}
// la voie de batterie d'une note, comme le firmware
export const LNOTE = [36, 38, 39, 42, 46, 45, 37, 56];
export const laneOf = (n) => { const i = LNOTE.indexOf(n); return i >= 0 ? i : n === 35 ? 0 : n === 40 ? 1 : n === 44 ? 3 : [41, 43, 47, 48, 50].includes(n) ? 5 : 7; };
export const isDrum = (eng) => eng === 10 || eng === 14;
// les gammes, en demi-tons depuis la tonique ; CHR (0) garde ici les touches blanches, pour teinter le clavier
export const SCALES = [[0, 2, 4, 5, 7, 9, 11], [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 9, 10], [0, 2, 4, 5, 7, 9, 10], [0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 2, 3, 5, 7, 8, 11],
  [0, 1, 3, 5, 7, 8, 10], [0, 2, 4, 6, 7, 9, 11], [0, 1, 3, 5, 6, 8, 10], [0, 2, 3, 5, 7, 9, 11], [0, 3, 5, 6, 7, 10], [0, 2, 4, 6, 8, 10], [0, 1, 3, 4, 6, 7, 9, 10], [0, 2, 3, 5, 6, 8, 9, 11]];
// une note montée de k degrés dans la gamme de la piste (de k demi-tons sans gamme)
export const degree = (n, k, p) => { const s = p[P.SCALE] && SCALES[p[P.SCALE]], u = Math.sign(k); for (let m = n; k; k -= u) { do m += u; while (s && m > 0 && m < 127 && !s.includes((m - p[P.ROOT] + 144) % 12)); if (m < 12 || m > 120) break; n = m; } return n; };
