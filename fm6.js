// SPDX-License-Identifier: GPL-3.0-only
// Le moteur FM6 vu par l'app : le patch d'une piste (155 octets), ses réglages, ses algorithmes, et ses courbes calculées
// comme le firmware les joue. D'après fm6_core.c (portage de msfa, Google Inc. et Pascal Gauthier, Apache-2.0), eng_fm6.c, ui_fm6.c de Skiff.
const hex = (s) => s.match(/../g).map((x) => parseInt(x, 16)), ALG = hex("c1111114011401111114c114c11114011114c11194011114c11401140114c19401140114c111051401140111c514011401110514c114010514c11114c1051401111401050514c114c10505140114c1051114011401051114c114c1110225051401110225c514011111c50514c11414011114010514c11414011414c11414c11414140114c11414011404c11414140404c11414040404c10514011404010514c1140404c111140114c1140114040404c111140404c11404040404c40404040404"), CELL = hex("001001112131001002122232001020011121001020011121001001110212001001110212001001111222001001121121001002121323001020011112001020011112001003121314001002111213001001112021001002122122011011211222011210201121011012112131001020010211000110021213000110020312001001020312000111020312000102030413000102030413000111021213000111031314001001112102000102120313000102122203000102030414000102030405");
const STATICS = [1764000,1764000,1411200,1411200,1190700,1014300,992250,882000,705600,705600,584325,507150,502740,441000,418950,352800,308700,286650,253575,220500,220500,176400,145530,145530,125685,110250,110250,88200,88200,74970,61740,61740,55125,48510,44100,37485,31311,30870,27562,27562,22050,18522,17640,15435,14112,13230,11025,9261,9261,7717,6615,6615,5512,5512,4410,3969,3969,3439,2866,2690,2249,1984,1896,1808,1411,1367,1234,1146,926,837,837,705,573,573,529,441,441];
const PRATE = [1,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13,14,14,15,16,16,17,18,18,19,20,21,22,23,24,25,26,27,28,30,31,33,34,36,37,38,39,41,42,44,46,47,49,51,53,54,56,58,60,62,64,66,68,70,72,74,76,79,82,85,88,91,94,98,102,106,110,115,120,125,130,135,141,147,153,159,165,171,178,185,193,202,211,232,243,254,255];
const PTAB = [-128,-116,-104,-95,-85,-76,-68,-61,-56,-52,-49,-46,-43,-41,-39,-37,-35,-33,-32,-31,-30,-29,-28,-27,-26,-25,-24,-23,-22,-21,-20,-19,-18,-17,-16,-15,-14,-13,-12,-11,-10,-9,-8,-7,-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,38,40,43,46,49,53,58,65,73,82,92,103,115,127];
const LVL = [0,5,9,13,17,20,23,25,27,29,31,33,35,37,39,41,42,43,45,46];
const VEL = [0,70,86,97,106,114,121,126,132,138,142,148,152,156,160,163,166,170,173,174,178,181,184,186,189,190,194,196,198,200,202,205,206,209,211,214,216,218,220,222,224,225,227,229,230,232,233,235,237,238,240,241,242,243,244,246,246,248,249,250,251,252,253,254];
const XSC = [0,1,2,3,4,5,6,7,8,9,11,14,16,19,23,27,33,39,47,56,66,80,94,110,126,142,158,174,190,206,222,238,250];
const PMS = [0,10,20,33,55,92,153,255];
const LDELTA = [201379,402594,1005891,1407506,2011215,2417200,3014939,3623420,4023683,4626371,5026074,5641620,6037790,6641135,7235851,7645622,8244666,8651140,9254070,9656481,10265255,10850729,11270402,11856591,12274673,12882391,13479377,13880307,14493850,14886520,15502906,15875918,16492285,17114670,17499751,18087595,18516123,19148155,19521972,20119682,20709762,21136628,21732950,22115069,22707714,23346534,23749475,24330919,24753644,25365953,25739040,26345557,26958758,27385219,27965554,28369639,28935604,29373782,29947488,30590480,30937298,31549618,32039344,32577437,36228104,36657035,40451683,44036570,44771328,48595745,52699737,53576605,57540278,61803339,62547667,67082373,67731468,72456209,77291263,78116302,82903038,87498749,88801820,93548924,98832228,100435246,105158523,110499451,111648891,117259796,122992895,124130839,130046607,131212468,137252941,142728457,144522171,150605894,156460350,158618424];
// le patch : six opérateurs de 21 octets (le sixième d'abord), puis la voix
const R = 0, L = 4, BP = 8, LD = 9, RD = 10, LC = 11, RC = 12, RS = 13, AMS = 14, KVS = 15, OL = 16, MODE = 17, FC = 18, FF = 19, DET = 20;
const PR = 126, PL = 130, AL = 134, FB = 135, LFS = 137, LFD = 138, LPMD = 139, LAMD = 140, LKS = 141, LFW = 142, LPMS = 143, TRN = 144;
export const at = (op) => (5 - op) * 21;       // op : 0..5 pour OP1..OP6
const cl = (v, a, b) => Math.min(b, Math.max(a, v));

export function unpack(b) {
  const v = Array(155).fill(0);
  for (let k = 0; k < 6; k++) { const o = b.subarray(k * 17), d = k * 21; for (let i = 0; i < 11; i++) v[d + i] = o[i]; v[d + LC] = o[11] & 3; v[d + RC] = o[11] >> 2 & 3; v[d + RS] = o[12] & 7; v[d + DET] = o[12] >> 3 & 15; v[d + AMS] = o[13] & 3; v[d + KVS] = o[13] >> 2 & 7; v[d + OL] = o[14]; v[d + MODE] = o[15] & 1; v[d + FC] = o[15] >> 1 & 31; v[d + FF] = o[16]; }
  for (let i = 0; i < 9; i++) v[PR + i] = b[102 + i]; v[FB] = b[111] & 7; v[136] = b[111] >> 3 & 1; for (let i = 0; i < 4; i++) v[LFS + i] = b[112 + i];
  v[LKS] = b[116] & 1; v[LFW] = b[116] >> 1 & 7; v[LPMS] = b[116] >> 4 & 7; v[TRN] = b[117]; for (let i = 0; i < 10; i++) v[145 + i] = b[118 + i]; return v;
}
export function pack(v) {
  const b = Array(128).fill(0);
  for (let k = 0; k < 6; k++) { const o = k * 21, d = k * 17; for (let i = 0; i < 11; i++) b[d + i] = v[o + i]; b[d + 11] = v[o + LC] | v[o + RC] << 2; b[d + 12] = v[o + RS] | v[o + DET] << 3; b[d + 13] = v[o + AMS] | v[o + KVS] << 2; b[d + 14] = v[o + OL]; b[d + 15] = v[o + MODE] | v[o + FC] << 1; b[d + 16] = v[o + FF]; }
  for (let i = 0; i < 9; i++) b[102 + i] = v[PR + i]; b[111] = v[FB] | v[136] << 3; for (let i = 0; i < 4; i++) b[112 + i] = v[LFS + i];
  b[116] = v[LKS] | v[LFW] << 1 | v[LPMS] << 4; b[117] = v[TRN]; for (let i = 0; i < 10; i++) b[118 + i] = v[145 + i]; return b;
}

// --- les réglages, page par page, comme les fenêtres du FM-1 (ui_fm6.c FM_F). Octet dans l'opérateur, ou dans le patch
export const WIN = { 17: [[OL, FC, FF, DET], [R, L, R + 1, L + 1], [R + 2, L + 2, R + 3, L + 3], [LC, LD, RD, RC], [BP, RS, KVS, AMS]], 18: [[AL, FB, TRN, null], [PR, PL, PR + 1, PL + 1], [PR + 2, PL + 2, PR + 3, PL + 3], [LFW, LFS, LFD, LKS], [LPMD, LPMS, LAMD, null]] };
const NOTE = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], sg = (v) => (v > 0 ? "+" : "") + v, HZ = ["1", "10", "100", "1K"], num = (n) => Array.from({ length: n }, (_, i) => String(i));
export const RATIOS = ["×0.5", ...Array.from({ length: 31 }, (_, i) => "×" + (i + 1)), ...HZ.map((h) => h + " Hz")];
const N = { fmt: 0, min: 0, max: 99, marks: [["0", 0], ["50", 50], ["99", 99]] }, S = (n) => ({ fmt: 0, min: 0, max: n, marks: [["0", 0], [String(n >> 1), n >> 1], [String(n), n]] }), EN = (names) => ({ fmt: 8, min: 0, max: names.length - 1, names });
const fine = (p, o) => { const f = p[o + FF]; if (!p[o + MODE]) return ["×" + ((p[o + FC] || .5) * (1 + f / 100)).toFixed(2), ""]; const h = 10 ** ((p[o + FC] & 3) + f / 100); return [h < 10 ? h.toFixed(2) : h < 100 ? h.toFixed(1) : String(Math.floor(h)), "Hz"]; };
const st = (v) => { const t = Math.trunc(PTAB[v + 50] * 15 / 4) / 10; return [(t > 0 ? "+" : "") + t.toFixed(1), "st"]; };
const OPD = { [OL]: ["OUTPUT", N], [FC]: ["RATIO", EN(RATIOS)], [FF]: ["FINE", { ...N, marks: [] }], [DET]: ["DETUNE", { fmt: 0, min: -7, max: 7, marks: [["−7", -7], ["0", 0], ["+7", 7]], txt: (v) => [sg(v), ""] }],
  [LC]: ["L CURVE", EN(["−LIN", "−EXP", "+EXP", "+LIN"])], [RC]: ["R CURVE", EN(["−LIN", "−EXP", "+EXP", "+LIN"])], [LD]: ["L DEPTH", N], [RD]: ["R DEPTH", N],
  [BP]: ["BREAK", { ...N, marks: [["C2", 15], ["C4", 39], ["C6", 63]], txt: (v) => [NOTE[(v + 21) % 12] + (Math.floor((v + 21) / 12) - 1), ""] }], [RS]: ["KEY RATE", S(7)], [KVS]: ["VELOCITY", S(7)], [AMS]: ["LFO AMP", { ...S(3), marks: num(4).map((n) => [n, +n]) }] };
for (let i = 0; i < 4; i++) { OPD[R + i] = ["RATE " + (i + 1), N]; OPD[L + i] = ["LEVEL " + (i + 1), N]; }
const VD = { [AL]: ["ALGO", EN(num(33).slice(1))], [FB]: ["FEEDBACK", S(7)], [TRN]: ["TRANSP", { fmt: 0, min: -24, max: 24, marks: [["−12", -12], ["0", 0], ["+12", 12]], txt: (v) => [sg(v), "st"] }],
  [LFW]: ["WAVE", EN(["TRI", "SAW DN", "SAW UP", "SQUARE", "SINE", "RANDOM"])], [LFS]: ["RATE", { ...N, marks: [], txt: (v) => [(Math.floor(LDELTA[v] * 13781 / 2 ** 32) / 10).toFixed(1), "Hz"] }], [LFD]: ["FADE", N], [LKS]: ["KEY SYNC", EN(["OFF", "ON"])],
  [LPMD]: ["VIBRATO", N], [LPMS]: ["VIB SENS", S(7)], [LAMD]: ["TREMOLO", N] };
for (let i = 0; i < 4; i++) { VD[PR + i] = ["RATE " + (i + 1), N]; VD[PL + i] = ["PITCH " + (i + 1), { fmt: 0, min: -50, max: 49, marks: [["0", 0]], txt: st }]; }
export function desc(i, p) { const o = i < 126 ? i % 21 : -1, [label, d] = o >= 0 ? OPD[o] : VD[i]; return { unit: "", names: [], label, ...d, ...(o === FF ? { txt: () => fine(p, i - o) } : {}) }; }
// la valeur d'un réglage, dans l'unité de desc. RATIO réunit deux octets : ×0.5 à ×31, puis quatre fréquences fixes
export const get = (p, i) => { const o = i < 126 ? i % 21 : -1; return o === FC ? p[i - 1] ? 32 + (p[i] & 3) : p[i] : o === DET ? p[i] - 7 : i === TRN ? p[i] - 24 : i >= PL && i < AL ? p[i] - 50 : p[i]; };
export function put(p, i, v) { const o = i < 126 ? i % 21 : -1; if (o === FC) { p[i - 1] = +(v > 31); p[i] = v > 31 ? v - 32 : v; } else p[i] = o === DET ? v + 7 : i === TRN ? v + 24 : i >= PL && i < AL ? v + 50 : v; }
// l'octet i : { op, n : page, w : fenêtre, i : l'octet du réglage }. MODE se règle avec RATIO
export function place(i) { const o = i < 126 ? i % 21 : i, n = i < 126 ? 17 : 18, b = i < 126 && o === MODE ? FC : o, w = WIN[n].findIndex((l) => l.includes(b)); return w < 0 ? null : { op: i < 126 ? 5 - Math.floor(i / 21) : null, n, w, i: i - o + b }; }
export const I = { AL, FB, OL, FC, MODE };

// --- les algorithmes : qui module qui (m[i], bit j : OP j+1 module OP i+1), porteuses, opérateur à feedback, case de chacun
export function algo(a) {
  const f = ALG.slice(a * 6, a * 6 + 6), m = Array(6).fill(0), bus = [0, 0, 0, 0]; let car = 0, fb = 0;
  f.forEach((x, k) => { const op = 5 - k, i = x >> 4 & 3, o = x & 3; m[op] = i ? bus[i] : 0; bus[o] = (x & 4 ? bus[o] : 0) | 1 << op; if (!o) car |= 1 << op; if ((x & 0xC0) === 0xC0) fb = op; });
  return { m, car, fb, at: CELL.slice(a * 6, a * 6 + 6).map((c) => [c & 7, c >> 4]) };
}
// le schéma : modulateurs au-dessus de ce qu'ils modulent, porteuses en bas sur la sortie. on : bits des opérateurs qui sonnent
export function chart(a, { sel = -1, on = 63, fb = 1, mini } = {}) {
  const A = algo(a), hi = Math.max(...A.at.map((c) => c[0])), top = Math.max(...A.at.map((c) => c[1])), W = 24, H = 23, X = (k) => 14 + A.at[k][0] * W, Y = (k) => 4 + (top - A.at[k][1]) * H, bus = 4 + top * H + 22; let s = "", d = "";
  for (let k = 0; k < 6; k++) { for (let j = 0; j < 6; j++) if (A.m[k] >> j & 1) d += `M${X(j)} ${Y(j) + 15}V${Y(k) - 4}H${X(k)}V${Y(k)}`; if (A.car >> k & 1) d += `M${X(k)} ${Y(k) + 15}V${bus}`; }
  const cs = [0, 1, 2, 3, 4, 5].filter((k) => A.car >> k & 1).map(X); d += `M${Math.min(...cs)} ${bus}H${Math.max(...cs)}`; const x = X(A.fb), y = Y(A.fb);
  s = `<path d="${d}"/><path class="${fb ? "" : "z"}" d="M${x + 6} ${y}V${y - 3}H${x + 12.5}V${y + 18}H${x + 6}V${y + 15}"/>`;
  for (let k = 0; k < 6; k++) s += `<g class="${A.car >> k & 1 ? "ca" : ""}${on >> k & 1 ? "" : " z"}${k === sel ? " se" : ""}"><rect x="${X(k) - 9}" y="${Y(k)}" width="18" height="15" rx="3"/>${mini ? "" : `<text x="${X(k)}" y="${Y(k) + 12}">${k + 1}</text>`}</g>`;
  return `<svg class="alg${mini && 28 + hi * W > 1.6 * (bus + 3) ? " wi" : ""}" viewBox="0 0 ${28 + hi * W} ${bus + 3}" aria-hidden="true">${s}</svg>`;
}

// --- l'enveloppe d'un opérateur, bloc par bloc (32 échantillons, 1378 par seconde). Niveaux en log2, 6 dB par unité
const scaleout = (o) => o >= 20 ? 28 + o : LVL[Math.max(0, o)];
const curve = (g, dep, c) => { const s = c === 0 || c === 3 ? g * dep * 329 >> 12 : XSC[Math.min(32, g)] * dep * 329 >> 15; return c < 2 ? -s : s; };
export const keyLevel = (n, p, o) => { const f = n - p[o + BP] - 17; return f >= 0 ? curve(Math.trunc((f + 1) / 3), p[o + RD], p[o + RC]) : curve(Math.trunc(-(f - 1) / 3), p[o + LD], p[o + LC]); };
class Env {
  constructor(p, o, note, vel) { this.p = p; this.o = o; let ol = Math.min(127, scaleout(p[o + OL]) + keyLevel(note, p, o)) << 5; ol += (p[o + KVS] * (VEL[vel >> 1] - 239) + 7 >> 3) << 4; this.ol = Math.max(0, ol); this.rs = p[o + RS] * cl(Math.trunc(note / 3) - 7, 0, 31) >> 3; this.lv = 0; this.down = 1; this.go(0); }
  go(ix) {
    this.ix = ix; if (ix > 3) return; const p = this.p, o = this.o, l = p[o + L + ix], r = p[o + R + ix]; this.to = Math.max(16, (scaleout(l) >> 1 << 6) + this.ol - 4256) * 65536; this.up = this.to > this.lv;
    const q = Math.min(63, (r * 41 >> 6) + this.rs); if (this.to === this.lv || !ix && !l) { const sr = Math.min(99, r + this.rs); this.hold = sr < 77 ? STATICS[sr] : 20 * (99 - sr); if (sr < 77 && !ix && !l) this.hold = Math.trunc(this.hold / 20); } else this.hold = 0;
    this.inc = (4 + (q & 3)) * 2 ** (7 + (q >> 2));
  }
  get() {
    if (this.hold) { this.hold -= 32; if (this.hold <= 0) { this.hold = 0; this.go(this.ix + 1); } }
    if (this.ix < 3 || this.ix < 4 && !this.down) if (this.hold) { /* palier */ } else if (this.up) { this.lv = Math.max(this.lv, 1716 * 65536); this.lv += Math.floor((17 * 2 ** 24 - this.lv) / 2 ** 24) * this.inc; if (this.lv >= this.to) { this.lv = this.to; this.go(this.ix + 1); } } else { this.lv -= this.inc; if (this.lv <= this.to) { this.lv = this.to; this.go(this.ix + 1); } }
    return this.lv;
  }
  off() { this.down = 0; this.go(3); }
}
class PEnv {
  constructor(p) { this.p = p; this.lv = PTAB[p[PL + 3]] * 2 ** 19; this.down = 1; this.go(0); }
  go(ix) { this.ix = ix; if (ix > 3) return; this.to = PTAB[this.p[PL + ix]] * 2 ** 19; this.up = this.to > this.lv; this.inc = PRATE[this.p[PR + ix]] * 572; }
  get() { if (this.ix < 3 || this.ix < 4 && !this.down) { this.lv += this.up ? this.inc : -this.inc; if (this.up ? this.lv >= this.to : this.lv <= this.to) { this.lv = this.to; this.go(this.ix + 1); } } return this.lv; }
  off() { this.down = 0; this.go(3); }
}
// le patch comme il joue, avec les macros E1..E8 de la piste (eng_fm6.c fm6_macro)
export function played(p, e) {
  const q = [...p], a = e[0] >= 1 && e[0] <= 32 ? e[0] - 1 : p[AL], A = algo(a), meg = Math.trunc(cl(e[4], -64, 63) * 40 / 64); let live = 0;
  for (let k = 0; k < 6; k++) { const o = at(k); if (q[o + OL]) live |= 1 << k; if (A.car >> k & 1) continue; if (!q[o + MODE]) q[o + FC] = cl(q[o + FC] + e[3], 0, 31); for (let j = 0; j < 4; j++) q[o + R + j] = cl(q[o + R + j] - meg, 0, 99); q[o + KVS] = cl(q[o + KVS] + e[5], 0, 7); }
  return { q, a, A, live, fb: cl(p[FB] + e[1], 0, 7), mod: cl(e[2], -64, 63) * 24 / 256 };          // mod : MOD LVL, en log2
}
const NV = 100, note = (q) => cl(60 + q[TRN] - 24, 0, 127);
// une note (do 4, vélocité 100) : tenue jusqu'à ce que les porteuses se posent, puis relâchée. ln[0..5] : OP1..OP6, ln[6] : la hauteur
export function sim(P) {
  const { q, A, live } = P, snd = A.car & live, run = (cap, rec) => {
    const e = [0, 1, 2, 3, 4, 5].map((k) => new Env(q, at(k), note(q), NV)), pe = new PEnv(q), all = [...e, pe], ln = all.map((x, i) => [i > 5 ? x.lv : 0]), end = all.map(() => []), prev = all.map(() => 0);
    for (let b = 0; ; b++) {
      if (b === cap) { if (!rec) return cap; all.forEach((x) => x.off()); } let quiet = true, hold = true;
      all.forEach((x, k) => { const v = x.get(); if (k < 6 && snd >> k & 1) { hold &&= x.ix >= 3; quiet &&= v < 5 * 2 ** 24; } if (rec) { ln[k].push(v); while (prev[k] < x.ix && prev[k] < 4) end[k][prev[k]++] = b + 1; } });
      if (!rec && hold) return Math.max(482, b + 1 + (b + 1 >> 2)); if (rec && b >= cap && (quiet || b - cap >= 2756)) return { held: cap, n: b + 1, ln, end };
    }
  };
  return run(run(5512), true);
}
// deux secondes de vibrato (demi-tons) et de trémolo (0..1) depuis la touche
export function wobble(q, n = 400) {
  const pmd = q[LPMD] * 165 >> 6, amd = q[LAMD] * 165 >> 6, r = []; let a = 99 - q[LFD], i1, i2, ph = q[LKS] ? 2 ** 31 - 1 : 0, ds = 0, rnd = 0, x = 0;
  if (a === 99) i1 = i2 = 2 ** 32 - 1; else { a = 16 + (a & 15) << 1 + (a >> 4); i1 = 18279 * a; i2 = 18279 * Math.max(128, a & 0xff80); }
  for (let b = 0; b < 2756 && x < n; b++) {
    const o = ph; ph = (ph + LDELTA[q[LFS]]) % 2 ** 32; if (ph < o) rnd = rnd * 179 + 17 & 255; const f = ph / 2 ** 32, w = q[LFW];
    const v = w === 0 ? f < .5 ? f * 2 : 2 - f * 2 : w === 1 ? (1.5 - f) % 1 : w === 2 ? (f + .5) % 1 : w === 3 ? +(f < .5) : w === 4 ? .5 + Math.sin(f * 2 * Math.PI) / 2 : ((rnd ^ 128) + 1) / 256;
    let d = 1; if (ds < 2 ** 32) { ds += ds < 2 ** 31 ? i1 : i2; d = ds >= 2 ** 32 ? 1 : ds < 2 ** 31 ? 0 : ds / 2 ** 31 - 1; }
    if (b >= x * 2755 / (n - 1)) { r.push([12 * pmd * d * PMS[q[LPMS]] * (v - .5) / 2 ** 15, amd / 255 * d * (1 - v)]); x++; }
  }
  return { r, pmd, amd, hz: LDELTA[q[LFS]] * 1378.1 / 2 ** 32 };
}
// les opérateurs qui alimentent la porteuse c, directement ou à travers d'autres
export function feeders(A, c) { let seen = 0, todo = [c]; while (todo.length) { const k = todo.pop(); for (let j = 0; j < 6; j++) if (A.m[k] >> j & 1 && !(seen >> j & 1)) { seen |= 1 << j; todo.push(j); } } return seen; }
