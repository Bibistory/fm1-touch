// SPDX-License-Identifier: GPL-3.0-only
// Une fiche par firmware : à quoi on le reconnaît, les commandes permises, le sens de ses types, ses exceptions. L'écran ne connaît que ça.
// D'après les sources de SLOOP (isod89/sloop-fm1), FMini-1 (ruppert/fmini-1), Felucca (hugelton/Felucca), Skiff (illuminus5/skiff) et OberVave (zvenson/obervave), GPL-3.0.
import { C } from "../midi.js";
import { F } from "../skiff.js";

const LIRE = [C.INFO, C.DUMP, C.DESC, C.NAMES, C.WATCH, C.PING, C.TRACK, C.TPARAM], REGLER = [...LIRE, C.SET, C.PRESET];
const swing = (v) => [String(v), ""], dj = (v) => v ? [`${v < 0 ? "LP" : "HP"} ${Math.round(Math.abs(v) * 100 / (v < 0 ? 64 : 63))}`, "%"] : ["OFF", ""];
const dixieme = (t) => (t > 0 ? "+" : t < 0 ? "−" : "") + (Math.abs(t) / 10).toFixed(1);
// types au-delà de 13 : ils changent de sens d'un firmware à l'autre. Sans fiche, le nombre brut
const SLOOP_T = { 14: { txt: swing }, 15: { txt: dj, repere: 0 } };
const FMINI_T = { 14: { txt: (v) => { const n = v * 200 - 12700; return [dixieme(Math.trunc((n + (n < 0 ? -127 : 127)) / 254)), ""]; }, zero: 64 }, 15: { txt: (v) => [(Math.floor((v * 100 + 63) / 127) / 10).toFixed(1), ""] } };

export const SLOOP = {
  id: "sloop", nom: "SLOOP", niveau: "C", est: (n) => /SLOOP/i.test(n.version), version: (n) => n.version.match(/[\d.]+$/)?.[0], permis: REGLER, types: SLOOP_T, ecrit: true,
  batterie: (n, e) => e === n.moteurs.length, moteurBatterie: "DRUMS", seulement: { 58: "ANALOG" },
  // sur la piste de batterie, le firmware ne garde que ces pages
  gardeBatterie: ["Kit", "Kit 2", "Effets", "Slicer", "Insert", "Mix d'insert", "Motif", "Filtre DJ"],
};
export const FELUCCA = { id: "felucca", nom: "Felucca", niveau: "C", est: (n) => /^FELUCCA v?1\.[4-9]/i.test(n.version) && !n.balise(0x49, 4), version: (n) => n.version.replace(/^FELUCCA\s*/i, ""), permis: REGLER, types: {}, ecrit: true, morts: [8], seulement: { 101: "ANALOG" }, voies: ["DRUM"], batterie: (n, e) => n.moteurs[e] === "DRUM" };
export const SKIFF = { id: "skiff", nom: "Skiff", niveau: "C", est: (n) => n.pe >= 127 && !!n.balise(0x49, 4), version: (n) => n.version.replace(/^FELUCCA\s*/i, ""), permis: REGLER, types: { 14: { txt: (v) => [((v) => (v > 0 ? "+" : "") + v.toFixed(1))((v - 64) * 3 / 16), "st"], zero: 64 }, 15: { txt: (v) => [v <= 0 ? "LP" : v === 64 ? "BP" : v >= 127 ? "HP" : String(v), ""], zero: 64 } }, large: true, ecrit: true, voies: ["DRUM", "DRUM-X"], batterie: (n, e) => /^DRUM/.test(n.moteurs[e]), app: "../v2/" };

// FMini-1 : ses descripteurs gardent des restes de Felucca que rien ne lit. On suit donc les pages de son écran (ui_fmini.c, FMG_PAGE)
const o = (n) => 3000 + n, G = 1000, R = ["LO", "32'", "16'", "8'", "4'", "2'"], W = ["TRI", "SHARK", "SAW", "SQR", "PULSE L", "PULSE F", "SIN"];
const cent = (a, b) => ({ min: -700, max: 700, lire: (p) => { const m = p[a] | (p[b] & 7) << 7; return p[b] & 8 ? -m : m; }, ecrire: (p, c) => { const m = Math.abs(c); p[a] = m & 127; p[b] = m >> 7 & 7 | (c < 0 ? 8 : 0); }, txt: (v) => [`${v > 0 ? "+" : ""}${v}`, "ct"] });
const oct = (label, n, x = {}) => ({ label, min: 0, max: 127, fmt: F.PCT, lire: (p) => p[n], ecrire: (p, v) => { p[n] = v; }, ...x }), liste = (label, n, names) => oct(label, n, { max: names.length - 1, fmt: F.ENUM, names });
const bit = (label, n, b, names = ["OFF", "ON"]) => oct(label, n, { max: 1, fmt: F.ENUM, names, lire: (p) => p[n] & b ? 1 : 0, ecrire: (p, v) => { p[n] = v ? p[n] | b : p[n] & ~b; } });
const SON = { [o(0)]: liste("Osc 1", 0, R), [o(1)]: liste("Osc 2", 1, R), [o(2)]: liste("Osc 3", 2, R), [o(3)]: liste("Osc 1", 3, W), [o(4)]: liste("Osc 2", 4, W), [o(5)]: liste("Osc 3", 5, W),
  [o(18)]: { ...oct("Det 2", 18), fmt: F.INT, ...cent(18, 19) }, [o(20)]: { ...oct("Det 3", 20), fmt: F.INT, ...cent(20, 21) }, [o(8)]: oct("Osc 1", 8), [o(9)]: oct("Osc 2", 9), [o(10)]: oct("Osc 3", 10), [o(11)]: oct("Noise", 11),
  [o(40)]: bit("Osc 1", 12, 1), [o(41)]: bit("Osc 2", 12, 2), [o(42)]: bit("Osc 3", 12, 4), [o(43)]: bit("Noise", 12, 8), [o(44)]: bit("Noise", 12, 16, ["WHITE", "PINK"]), [o(45)]: bit("Mod osc", 12, 32), [o(46)]: bit("Mod filter", 12, 64),
  [o(47)]: bit("Glide", 13, 1), [o(48)]: bit("LFO", 13, 2, ["TRI", "SQR"]), [o(49)]: bit("Type", 13, 4, ["LP", "HP"]),
  [o(14)]: oct("Tune", 14, { fmt: F.INT, zero: 64, txt: (v) => { const c = Math.round((v - 64) * 100 / (v < 64 ? 64 : 63)); return [(c > 0 ? "+" : "") + c, "ct"]; } }), [o(15)]: oct("Mod mix", 15), [o(16)]: oct("Kbd ctrl", 16),
  [o(17)]: oct("Glide", 17, { ecrire: (p, v) => { p[17] = v; p[13] = v ? p[13] | 1 : p[13] & ~1; } }) };
const ms = (v) => [String(10 + Math.floor(v * v * 1390 / 16129)), "ms"], DIV = ["1/4", "1/8", "1/16", "1/32", "1/8T", "1/16T", "1/2", "1/1", "2BAR", "4BAR", "1/2T", "1/4T"];
export const FMINI = {
  id: "fmini", nom: "FMini-1", niveau: "C", est: (n) => n.moteurs.includes("FMINI") && !!n.balise(0x47, 1), version: (n) => (n.balise(0x49, 3) || []).join("."), permis: [...REGLER, 82, 83], types: FMINI_T, ecrit: true,
  // une seule partie, un seul moteur, 200 sons : leurs numéros sur deux octets
  solo: true, moteurs: ["FMINI"], nomsLarges: true,
  // le son : 32 octets par piste, lus par 82 et rendus par 83
  son: { lire: 82, ecrire: 83, moteur: "FMINI", taille: 32, desc: SON },
  noms: { 0: "Volume", 1: "Attack", 2: "Decay", 3: "Sustain", 4: "Release", 9: "LFO rate", 33: "Drive", 34: "Chorus", 35: "Delay", 36: "Reverb", 104: "Cutoff", 105: "Emphasis", 106: "Contour", 107: "Attack", 108: "Decay", 109: "Sustain", [G + 4]: "Type", [G + 15]: "Type", [G + 21]: "Type", [G + 24]: "Type", [G + 5]: "Feedback", [G + 8]: "Decay", [G + 9]: "Tone", [G + 10]: "Rate", [G + 11]: "Depth", [G + 12]: "Output", [G + 25]: "Tone", [G + 26]: "Time" },
  special: (x, d, m) => x !== G + 26 ? d : m.val(G + 4) === 7 ? { ...d, max: 11, fmt: F.ENUM, names: DIV } : { ...d, txt: ms },
  pages: [
    ["Son", "Filter", [104, 105, 106, o(16)], "filtre", [o(49), o(46)]], ["Son", "Filter env", [107, 108, 109, null], "env"], ["Son", "Loudness", [1, 2, 3, 4], "env"], ["Son", "Waves", [o(3), o(4), o(5), null]], ["Son", "Ranges", [o(0), o(1), o(2), null]], ["Son", "Detune", [o(18), o(20), o(14), null]], ["Son", "Mixer", [o(8), o(9), o(10), o(11)], "", [o(40), o(41), o(42), o(43), o(44)]],
    ["Mod", "Controls", [o(17), o(15), 9, 0], "", [o(45), o(46), o(48)]],
    ["Effets", "Sends", [36, 35, 34, 33]], ["Effets", "Reverb", [36, G + 24, G + 8, G + 9]], ["Effets", "Delay", [35, G + 4, G + 26, G + 5]], ["Effets", "Chorus", [34, G + 21, G + 11, G + 10]], ["Effets", "Drive", [33, G + 15, G + 25, G + 12]],
    ["Jeu", "Arp", [17, 18, 19, 20]], ["Jeu", "Arp 2", [21, 22, 23, 24]], ["Jeu", "Gamme", [25, 26, 27, 28]], ["Jeu", "Motif", [29, 30, 31, 32]], ["Morceau", "Tempo", [G, G + 1, null, null]],
  ],
};
// OberVave : ne décrit rien et ne dit pas ses valeurs, mais accepte chaque réglage en MIDI (obv_params.h, PDEF et PAGE). nom, max, type, CC fixe
const P = `WAVE 3 W;PW;LEVEL;NOISE;WAVE 3 W;PW;LEVEL;SEMI 48 S;SYNC 1 O;X-MOD;ENV>O2 127 B;FINE 127 B;CUTOFF 127 C 74;RESO 127 N 71;ENV_AMT 127 B;KEY_TRK;TYPE 5 F;DRIVE;VEL>FLT;VEL>AMP;ATTACK 127 T;DECAY 127 T;SUSTAIN;RELEASE 127 T;ATTACK 127 T 73;DECAY 127 T;SUSTAIN;RELEASE 127 T 72;SHAPE 5 L;RATE;DELAY;PHASE 2 P;PITCH;PWM;FILTER;AMP;PITCH> 2 D;PWM> 2 D;MODE 3 M;VOICES 8;DETUNE;GLIDE 127 N 5;VINTAGE;SPREAD;BEND 24;VOLUME;MOD_DPT 127 N 1;ARP 5 A;DIV 6 V;OCTAVES 4;GATE;MORPH;RATE;DEPTH;MIX;TIME 6 Y;FEEDBK;TONE;MIX;SIZE;DAMP;PRE-DLY;MIX`.split(";").map((s) => s.split(" "));
const N = { W: "OFF SAW PULSE SAW+PLS", O: "OFF ON", F: "LP12 HP12 BP12 NOTCH LP24 SEM", L: "TRI SAW RAMP SQUARE S&H RANDOM", P: "SYNC FREE SPREAD", D: "OSC1 OSC2 BOTH", M: "POLY DUAL UNISON MONO", A: "OFF UP DOWN UP/DN RANDOM PLAYED", V: "1/4 1/8 1/8T 1/16 1/16T 1/32 1/32T", Y: "1/16 1/8T 1/8 1/8. 1/4 1/4. 1/2" };
const DEF = [1, 64, 110, 0, 1, 64, 100, 24, 0, 0, 64, 70, 80, 20, 90, 64, 4, 0, 40, 60, 20, 70, 40, 60, 10, 70, 100, 60, 0, 70, 0, 1, 0, 0, 0, 0, 2, 2, 0, 4, 30, 0, 30, 60, 2, 100, 0, 0, 3, 1, 64, 0, 40, 50, 0, 3, 50, 70, 0, 80, 60, 20, 0];
const cc = P.map((p) => +p[3] || 0); { const pris = new Set(cc); let n = 20; P.forEach((p, i) => { if (cc[i]) return; while (pris.has(n) || n === 64) n++; cc[i] = n++; }); }
export const OBERVAVE = {
  id: "obervave", nom: "OberVave", niveau: "MIDI", est: () => false, version: (n) => n.version.replace("OberVave ", ""), permis: [C.INFO], ecrit: true, canaux: ["A", "B", "C", "D"], commun: [52, 62],
  cc: P.map(([label, max = 127, k = "N"], i) => { const names = N[k]?.split(" ") || []; return { label: label.replace("_", " "), min: 0, max: +max, def: DEF[i], cc: cc[i], names, unit: "", fmt: names.length ? F.ENUM : F.INT, zero: k === "B" ? 64 : k === "S" ? 24 : undefined, txt: names.length ? undefined : k === "B" ? (v) => [(v > 64 ? "+" : "") + (v - 64), ""] : k === "S" ? (v) => [(v > 24 ? "+" : "") + (v - 24), "st"] : undefined }; }),
  pages: [["Son", "Perform", [12, 13, 14, 27]], ["Son", "Filter", [13, 14, 15, 16], ""], ["Son", "Filter +", [17, 18, 19, 51]], ["Son", "Filter env", [20, 21, 22, 23], "env"], ["Son", "Amp env", [24, 25, 26, 27], "env"], ["Son", "Osc 1", [0, 1, 2, 3]], ["Son", "Osc 2", [4, 5, 6, 7]], ["Son", "Osc mod", [8, 9, 10, 11]],
    ["Mod", "LFO", [28, 29, 30, 31], "lfo"], ["Mod", "LFO dest", [32, 33, 34, 35]], ["Mod", "LFO +", [36, 37, null, null]], ["Effets", "Chorus", [52, 53, 54, null]], ["Effets", "Delay", [55, 56, 57, 58]], ["Effets", "Reverb", [59, 60, 61, 62]], ["Jeu", "Arp", [47, 48, 49, 50]], ["Jeu", "Voice", [38, 39, 40, 41]], ["Jeu", "Output", [42, 43, 44, 45]]],
};
export const CORALFLOWER = { id: "coralflower", nom: "CoralFlower", niveau: "D", est: (n) => /^CoralFlower/i.test(n.version), version: (n) => n.version.replace(/^CoralFlower\s*/i, ""), permis: [C.INFO], dit: "Ce firmware ne donne pas ses réglages. Ils se changent seulement sur le FM-1." };
export const INCONNU = { id: "inconnu", nom: "Firmware inconnu", niveau: "?", est: () => false, permis: LIRE, types: {}, ecrit: false };
export const MUET = { id: "muet", nom: "Pas de réponse", niveau: "D", est: () => false, permis: [C.INFO], dit: "Quelque chose est branché, mais ne dit pas son nom." };
export const FICHES = [SLOOP, FMINI, CORALFLOWER, SKIFF, FELUCCA];
