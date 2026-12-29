// SPDX-License-Identifier: GPL-3.0-only
// L'état du FM-1 vu par l'app : lecture au branchement, suivi en direct, navigation, effets tenus.
import { C, Link, ports, rd, str, u32, v14 } from "./midi.js";
import { I, desc, get, pack, place, put, unpack } from "./fm6.js";
import { B, BLACK, degree, E, EN, ENG_ORDER, ESYNC, EUCLID, F, FAM, FM, FX, G, LANE, NPAGES, P, PANEL_BTN, ROUTES, KIT, WHITE, detents, engOf, idsOf, isDrum, kept, laneOf, pageNo, vis } from "./skiff.js";
import { Hist } from "./hist.js";
const JOURNAL = "fm1-effets-tenus", SOLO = "fm1-solo";
const BUF = new Set([0, 2, 4, 6, 11, 12, 14, 16, 21, 23]);      // les effets à mémoire : le dernier appuyé joue
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const store = (o) => { try { o ? localStorage.setItem(JOURNAL, JSON.stringify(o)) : localStorage.removeItem(JOURNAL); } catch { /* mode privé */ } };

const M7 = [1, 2, 3, 4, 5, 6, 7].reduce((a) => Math.imul(a, 31), 1), INV = (() => { let x = 1; for (let i = 0; i < 6; i++) x = Math.imul(x, 2 - Math.imul(M7, x)); return x; })();      // 31^7 et son inverse, modulo 2^32

// les réglages d'une voie du kit DRUM-X, dans l'ordre de KIT_GET
const KDSC = [["Voie", 7], ["Wave", ["SINE", "FM", "METAL", "BELL"]], ["Filter", ["LP", "BP", "HP"]], ["Snap", ["OFF", "ON"]], ["P shape", ["DECAY", "LONG", "NOISE", "SINE"]], ["Drive", ["OFF", "ON"]], ...["A", "B"].flatMap((s) => ["Pitch", "P mod", "Decay", "Noise", "Color"].map((n) => [`${n} ${s}`, 127]))].map(([label, m]) => ({ label, unit: "", min: 0, max: Array.isArray(m) ? m.length - 1 : m, fmt: Array.isArray(m) ? F.ENUM : F.INT, names: Array.isArray(m) ? m : [] }));
export class Device extends EventTarget {
  t = []; g = []; sel = 0; desc = new Map(); edesc = new Map(); playing = false; mute = Array(6).fill(false); staged = Array(6).fill(0); launch = 1;
  steps = Array.from({ length: 6 }, () => []); head = Array(6).fill(-1); tick = null; ver = new Map(); held = new Map(); back = new Set(); loc = null; follow = false; castFails = 0; ready = false; gone = false;
  emit(n, detail) { this.dispatchEvent(new CustomEvent(n, { detail })); }

  static async open(access, progress) {
    let seen = false;
    for (const [i, o] of ports(access)) {
      seen = true;
      const d = new Device();
      d.link = new Link(i, o, { push: (c, a) => d.push(c, a), cast: (a) => d.cast(a), clock: (b) => d.clock(b), note: (n, c, v) => { d.note = [n, performance.now()]; d.struck(); d.hear(c, n); d.emit("midi", { t: c, n, v }); }, off: (n, c) => d.emit("midi", { t: c, n, v: 0 }) });
      try { await d.link.ask(C.INFO, [], { timeout: 700, retries: 2 }).then((a) => d.info(a)); } catch (e) { d.link.close(); if (e.user) throw e; continue; }
      try { await d.load(progress); } catch (e) { d.close(); throw e; }
      return d;
    }
    const e = new Error(seen ? "Le FM-1 est vu mais ne répond pas. Ferme l'éditeur Skiff s'il est ouvert, puis rebranche le câble." : "Aucun appareil MIDI. Branche le FM-1, allume-le, puis réessaie.");
    e.user = true; throw e;
  }
  info(a) {
    let i, s; [this.version, i] = str(a, 0);
    const ne = a[i++]; let pc = a[i++]; this.gc = a[i++]; i++; let pe = a[i++];
    this.engines = []; for (let k = 0; k < ne; k++) { [s, i] = str(a, i); this.engines.push(s); }
    // blocs de fin : 49 01 = nombres larges, 59 01 = écran et panneau. On les cherche tels quels, en partant de la fin
    const find = (tag, n) => { for (let k = a.length - 2 - n; k >= i; k--) if (a[k] === tag && a[k + 1] === 1) return a.subarray(k + 2); return null; };
    const w = find(0x49, 4), c = find(0x59, 1);
    if (w) { pc = w[0] | w[1] << 7; pe = w[2] | w[3] << 7; }
    const l = find(0x54, 4); if (l) this.light = [l[0], l[1] | l[2] << 7 | l[3] << 14];
    this.pc = pc; this.pe = pe; this.panel = !!(c && c[0] & 2);
    if (pe < 140) { const e = new Error(`Firmware trop ancien (${this.version}). Il faut Skiff 2.7 ou plus.`); e.user = true; throw e; }
  }
  // id de l'app (G+n, E+n) -> id réel
  id(x) { return x >= E ? this.pe + x - E : x; }
  async readDesc(x) {
    const id = this.id(x), sc = id >= G ? 1 : id > 127 ? 2 : 0, a = await this.link.ask(C.DESC, [sc, sc === 1 ? id - G : id & 127]);
    const d = { fmt: a[2], min: rd(a, 3), max: rd(a, 5), def: rd(a, 7), names: [] }; let i = 9;
    [d.label, i] = str(a, i); [d.unit, i] = str(a, i);
    if (d.fmt === 8) while (i < a.length) { let s; [s, i] = str(a, i); d.names.push(s); }
    return d;
  }
  async load(progress) {
    const ids = new Set([P.LEVEL, P.PAN, 5, 6, 7, 13, 14, 15, 16, 126, ...Array.from({ length: 12 }, (_, i) => 49 + i), ...Object.values(LANE).flatMap((a) => Array.from({ length: 8 }, (_, i) => a + i))]); for (const f of Object.values(FAM)) for (const p of f.pages) p.ids?.forEach((x) => x !== null && x < E && ids.add(x));
    for (const p of FAM.FX.pages) if (p.extra && p.extra - G < this.gc) ids.add(p.extra);
    const all = [...ids], n = all.length + 18; let k = 0; const tick = () => progress?.(++k / n);
    await this.link.ask(C.WATCH, [3]);
    for (const x of all) { this.desc.set(x, await this.readDesc(x)); tick(); }
    for (let i = 0; i < 6; i++) { await this.dumpTrack(i); tick(); }
    await this.dumpSel(); tick();
    await this.readEngine(); await this.fmRead(this.sel, 1).catch(() => {}); tick();
    this.bpmLock = true;
    for (let i = 0; i < 40; i++) {                    // SELECT ne doit pas changer le tempo quand l'app navigue
      const a = await this.link.ask(C.MDESC, [i]).catch(() => null); if (!a || a[1] === 127) break;
      const v = rd(a, 3), [name] = str(a, 9); if (name === "BPM LOCK") this.bpmLock = !!v; else if (name === "CLICK") this.click = v; else if (name === "COUNT-IN") this.cin = v;
    }
    await this.readUser().catch(() => {}); await this.whose(this.sel).catch(() => {}); await this.readNames(this.t[this.sel].eng).catch(() => {});
    await this.recover(); await this.readPerform(); await this.poll();
    this.ready = true;
    this.timer = setInterval(() => this.poll().catch(() => {}), 700);
  }
  async dumpTrack(i) {
    const a = await this.link.ask(C.TDUMP, [i]), old = this.t[i], t = this.t[i] = { eng: a[1], preset: a[2], p: [] };
    // un autre son chargé pendant un effet : ses réglages à lui, on ne lui rend pas ceux de l'ancien
    if (old && (old.eng !== t.eng || old.preset !== t.preset)) for (const [k, h] of this.held) if (h.t === i) this.held.delete(k);
    for (let k = 0; k < this.pc; k++) t.p.push(rd(a, 3 + 2 * k));
    for (const h of [...this.back, ...this.held.values()]) if (h.t === i) for (const [id, b] of h.base) t.p[id] = b;   // un effet tenu, ou lâché mais pas encore rendu : garder l'origine
    this.mute[i] = !!t.p[P.MUTE];
  }
  async dumpSel() {
    const a = await this.link.ask(C.TRACK); this.toTrack(a[0]);
    const d = await this.link.ask(C.DUMP); this.g = []; for (let k = 0; k < this.gc; k++) this.g.push(rd(d, 2 + 2 * (this.pc + k))); return a;
  }
  async readEngine() {
    for (let k = 0; k < 8; k++) this.edesc.set(k, await this.readDesc(E + k));
    await this.readInsert();
  }
  async readInsert() {
    for (const x of [P.IA, P.IB, P.IC]) this.desc.set(x, await this.readDesc(x));
    // le protocole n'envoie que A, B, C : leur sens dépend du type (params.c INS_DESC, N_IBITS, N_IRATE)
    const ty = this.val(P.ITYPE), l = !ty ? null : ty < 5 ? [["DRIVE", F.PCT], ["TONE", F.CUT], ["LEVEL", F.DB]] : ty === 5 ? [["BITS", F.INT, Array.from({ length: 16 }, (_, i) => String(i + 1))], ["RATE", F.INT, "689 919 1.1k 1.4k 1.8k 2.2k 2.8k 3.7k 4.4k 5.5k 7.4k 8.8k 11k 15k 22k 44k".split(" ")], ["LPF", F.CUT]]
      : ty < 9 ? [["RATE", F.HZ], ["DEPTH", F.PCT], ["FDBK", F.PCT]] : [["CUTOFF", F.CUT], ["RES", F.PCT], ["SHAPE", F.SHAPE]];
    l?.forEach(([label, fmt, split], k) => Object.assign(this.desc.get(P.IA + k), { label, fmt, split }));
  }
  get eng() { const n = this.t[this.sel].eng, e = engOf(n); return n === 4 ? { ...e, usr: /^USR/i.test(this.edesc.get(0)?.names[this.val(E)] || "") } : e; }
  dsc(x) { if (x === null) return null; if (x >= KIT) return this.kit ? KDSC[x - KIT] : null; if (x >= FM) { const p = this.fm[this.sel]; return p ? desc(x - FM, p) : null; } const d = x >= E ? this.edesc.get(x - E) : this.desc.get(x); return d && (x === 1 || x === 2 || x === 4) && this.val(126) ? { ...d, fmt: F.INT, unit: "", split: ESYNC } : d; }
  val(x) { return x >= KIT ? this.kit?.[this.lane][x - KIT] ?? 0 : x >= FM ? this.fmVal(x - FM) : x >= G && x < E ? this.g[x - G] : this.t[this.sel].p[this.id(x)]; }

  // --- le son : moteur et preset, ou un son de l'utilisateur (slot)
  names = []; ups = []; upv = []; user = []; light = [0, 0]; goal = null; lrun = null;
  engList(t) { return ENG_ORDER.filter((e) => e < this.engines.length && this.engines[e] !== "-" && !(this.light[0] >> t & 1 && this.light[1] >> e & 1)); }
  sound() { const g = this.goal, t = this.t[this.sel]; return g ? { eng: g.eng, preset: g.preset, slot: g.slot } : { eng: t.eng, preset: t.preset, slot: this.user[this.sel] }; }
  // les presets d'un moteur, puis les sons de l'utilisateur sur ce moteur. Vide tant que la réponse n'est pas là
  // un nom déjà vu est un ancien numéro gardé pour les vieux projets (SAMPLE 1 et 4) : le FM-1 le saute aussi
  presets(e) { if (!this.names[e]) { this.readNames(e).catch(() => {}); return []; } return [...this.names[e].map((name, preset) => ({ eng: e, preset, name })).filter((w, i) => this.names[e].indexOf(w.name) === i), ...this.ups.filter((u) => u.eng === e).map((u) => ({ eng: e, preset: 0, slot: u.slot, name: u.name }))]; }
  async readNames(e) { if (this.asked === e) return; this.asked = e; try { const a = await this.link.ask(C.NAMES, [e]), l = []; let i = 2; for (let k = 0; k < a[1]; k++) { let s; [s, i] = str(a, i); l.push(s); } this.names[e] = l; } finally { this.asked = null; } this.emit("sound"); }
  async readUser() {
    const l = []; for (let n = 0, tot = 1; n < tot; n += 16) { const a = await this.link.ask(C.UPLIST, [n, 16]); tot = a[2]; let i = 3; for (let k = 0; k < a[1]; k++) { const [s, j] = str(a, i + 2); if (a[i]) l.push({ slot: a[0] + k, eng: a[i + 1], name: s }); i = j; } }
    this.ups = l; this.upv = [];
  }
  // un son de l'utilisateur s'annonce comme le preset 0 : on le reconnaît à ses valeurs
  async whose(t, fresh) {
    const r = this.t[t]; if (r.preset) { this.user[t] = undefined; return; } if (this.user[t] !== undefined && !fresh) return; let hit;
    for (const u of this.ups.filter((u) => u.eng === r.eng)) {
      if (!this.upv[u.slot]) { const a = await this.link.ask(C.UPGET, [u.slot]), i = str(a, 3)[1]; this.upv[u.slot] = r.p.map((_, k) => rd(a, i + 2 * k)); }
      if (this.upv[u.slot].every((v, k) => kept(k) || v === r.p[k])) { hit = u.slot; break; }
    }
    this.user[t] = hit;
  }
  shot(t) { const r = this.t[t], m = this.motion[t]; return { eng: r.eng, preset: r.preset, slot: this.user[t], p: [...r.p], f: r.eng === 12 ? this.fm[t] : null, m: m ? { on: m.on, ev: m.ev.map((e) => ({ ...e })) } : null }; }
  put1(w) { return w.slot !== undefined ? this.link.ask(C.UPLOAD, [w.slot], { timeout: 900 }).then((a) => !a[1]) : this.link.ask(C.PRESET, [w.eng, w.preset], { timeout: 900 }).then((a) => a[0] === w.eng); }
  // charge un son ; appels rapprochés : seul le dernier compte. Rend un message, ou rien
  pickSound(w) { this.goal = w; this.emit("sound"); return this.lrun ??= this.loadPump().finally(() => { this.lrun = null; this.goal = null; this.emit("sound"); }); }
  async loadPump() {
    const t = this.sel; await this.readMotion(t).catch(() => {}); const a = this.shot(t); let w, ok = true;
    do { do { w = this.goal; ok = await this.put1(w); if (ok) this.user[t] = w.slot; } while (w !== this.goal); this.lt = performance.now(); await this.refresh(); } while (w !== this.goal);      // (un appui pendant la relecture compte aussi)
    this.undoT = t; let n = a.m?.ev.length || 0; if (n) { await this.readMotion(t).catch(() => {}); n -= this.motion[t].ev.length; }
    this.hist.sound(t, a, this.shot(t)); return !ok ? "Le FM-1 refuse ce son sur cette piste." : n > 0 ? "Ce son a remplacé l'ancien, et l'automation de la piste est partie avec. Annuler la ramène." : null;
  }
  // l'historique remet un son : le preset, puis ce qui avait été retouché
  async restore(t, s) {
    if (this.sel !== t) { await this.link.ask(C.TRACK, [t]); this.toTrack(t); }
    if (!await this.put1(s) && s.slot !== undefined) await this.put1({ eng: s.eng, preset: s.preset }); this.user[t] = s.slot; await this.dumpTrack(t);
    await Promise.all(s.p.map((v, i) => kept(i) || v === this.t[t].p[i] ? null : this.send(t, i, v)));
    if (s.f && s.eng === 12) { this.fm[t] = s.f; await this.fmSend(t); }
    if (s.m) { for (const e of s.m.ev) await this.motionSet(t, e.s, e.id, e.v, e.k).catch(() => {}); if (s.m.ev.length) await this.motionOp(t, [1, +s.m.on]).catch(() => {}); }
    this.lt = performance.now(); await this.refresh(); this.undoT = null;
  }

  // --- la piste entière : son, réglages, pas, automation. Muet et volume restent ceux du mixeur
  async whole(t) { for (let i = 0; i < 64; i++) await this.readStep(t, i); await this.readMotion(t); await this.dumpTrack(t); /* les valeurs du son, pas celles que l'automation joue en ce moment */ await this.fmRead(t, 1).catch(() => {}); return { ...this.shot(t), s: this.steps[t].slice(0, 64).map((s) => ({ ...s, notes: [...s.notes], more: [...s.more] })) }; }
  // garde les notes, ou les efface aussi. Une seule entrée dans l'historique ; rend le message à afficher
  async resetTrack(t, wipe) {
    const h = this.hist, mine = (i) => kept(i) && i !== P.LEVEL && i !== P.MUTE; if (h.busy || this.sel !== t) return "Le FM-1 est occupé, recommence."; h.busy = true; let a, b, ok, bad;
    try {
      a = await this.whole(t); ok = await this.put1({ eng: a.eng, preset: a.preset, slot: a.slot }); this.lt = performance.now(); await this.dumpTrack(t); this.user[t] = a.slot;
      const want = new Map(); for (let i = 0; i < this.pc; i++) if (mine(i)) { const d = this.desc.get(i) || await this.readDesc(i); want.set(i, d.def); } if (!wipe) want.set(P.SLEN, Math.max(want.get(P.SLEN), a.p[P.SLEN]));      // (un motif plus long que 16 pas garde sa longueur : ses notes aussi)
      await Promise.all([...want].map(([i, v]) => this.t[t].p[i] === v ? null : this.send(t, i, v)));
      const Z = [100, 1, 0, 0, 32], st = a.s.map((s) => wipe ? { notes: [], time: 2, flags: 0, vel: 100, hit: 0, acc: 0, more: s.more.map((v, k) => Z[k] ?? 0) } : { ...s, more: s.more.map((v, k) => Z[k] ?? v) });
      await Promise.all(st.map((s, i) => JSON.stringify({ ...s, k: 0 }) === JSON.stringify({ ...a.s[i], k: 0 }) ? null : this.putStep(t, i, s)));
      if (this.motion[t].ev.length || this.motion[t].on) await this.motionOp(t, [2]); await this.refresh(); b = await this.whole(t);
      bad = [...want].some(([i, v]) => b.p[i] !== v) || b.m.ev.length > 0 || (wipe ? b.s.some((s) => s.time !== 2 && (s.notes.length || s.hit)) : b.s.some((s, i) => s.more.some((v, k) => k < 5 && v !== Z[k]) && s.time !== 2));
    } finally { h.busy = false; if (a) { h.push({ k: "piste", name: "la remise à zéro", t, at: 0, ops: new Map([[0, { t, from: 0, to: 1 }]]), trk: { from: a, to: b || a } }); this.undoT = null; } this.emit("page"); this.emit("mix"); }
    return bad ? "Le FM-1 a refusé une partie : arrête le morceau, puis recommence." : (ok ? "" : "Le son n'a pas pu être rechargé, le reste est fait. ") + (wipe ? `Piste ${t + 1} remise à neuf. Annuler ramène tout.` : `Réglages de la piste ${t + 1} remis d'origine, notes gardées. Annuler ramène tout.`);
  }
  // l'historique remet une piste entière. Un pas retouché depuis (it : l'état attendu) est laissé tel quel
  async putTrack(t, s, it) {
    await this.restore(t, { ...s, m: null }); await Promise.all(s.p.map((v, i) => !kept(i) || i === P.LEVEL || i === P.MUTE || v === this.t[t].p[i] ? null : this.send(t, i, v)));
    const k = (x) => JSON.stringify([x.time, [...x.notes].sort(), x.hit]); for (let i = 0; i < 64; i++) await this.readStep(t, i);
    await Promise.all(s.s.map((x, i) => k(this.steps[t][i]) === k(it.s[i]) ? this.putStep(t, i, { ...x, notes: [...x.notes], more: [...x.more] }) : null));
    await this.readMotion(t); if (this.motion[t].ev.length) await this.motionOp(t, [2]); for (const e of s.m?.ev || []) await this.motionSet(t, e.s, e.id, e.v, e.k); if (s.m?.ev.length) await this.motionOp(t, [1, +s.m.on]);
    this.lt = performance.now(); await this.refresh(); this.undoT = null; this.emit("page");
  }

  // --- écriture
  send(t, id, v) { if (id === 135 && t >= 0) this.emit("mix"); if (t < 0) return this.link.ask(C.SET, [1, id, ...v14(v)], { key: "g" + (G + id) }).catch(() => {}); return this.link.ask(C.TPARAM, [t | (id & 128 ? 64 : 0), id & 127, ...v14(v)], { key: `p${t}:${id}` }).catch(() => {}); }
  set(x, v) {
    if (x >= KIT) return this.kitPut(x - KIT, v);
    if (x >= FM) return this.fmSet(x - FM, v); const d = this.dsc(x); if (!d || d.max <= d.min) return;
    v = Math.max(d.min, Math.min(d.max, Math.round(v)));
    if (v === this.val(x)) return;
    if (x >= G && x < E) { this.hist.add({ id: x - G, from: this.g[x - G], to: v }); this.g[x - G] = v; this.link.ask(C.SET, [1, x - G, ...v14(v)], { key: "g" + x }).catch(() => {}); }
    else { this.hist.add({ t: this.sel, id: this.id(x), from: this.val(x), to: v }); this.t[this.sel].p[this.id(x)] = v; const p = this.send(this.sel, this.id(x), v); if (x === P.ITYPE) p.then(() => this.readInsert()).then(() => this.emit("page"), () => {}); if (x === E + 7) p.then(() => this.fmLater(1)); }
    if (x >= E && x < E + 8 && this.t[this.sel].eng === 12) this.emit("fm"); if (x === P.SLEN) this.emit("len");
  }
  lastArp = {}; arSrc = {};                 // par piste : le dernier mode d'arpège, et les accords d'où vient l'arpège écrit dans le motif
  // sans passer par l'historique
  quiet(t, id, v) { if (v !== this.t[t].p[id]) { this.t[t].p[id] = v; this.send(t, id, v); this.emit("changed", { x: id }); } }
  tset(t, id, v) { if (id === P.AMODE && !v && this.t[t].p[id]) this.lastArp[t] = this.t[t].p[id]; const d = this.desc.get(id); v = Math.max(d.min, Math.min(d.max, Math.round(v))); if (v !== this.t[t].p[id]) { this.hist.add({ t, id, from: this.t[t].p[id], to: v }); this.t[t].p[id] = v; this.send(t, id, v); } }
  // l'INSERT d'une piste : [type, A, B, C, mix]. Les bornes de A, B et C dépendent du type, d'où l'écriture sans desc. Le type part en dernier
  insOf(t) { return [P.ITYPE, P.IA, P.IB, P.IC, P.IMIX].map((id) => this.t[t].p[id]); }
  insSet(t, a) { [[P.IA, a[1]], [P.IB, a[2]], [P.IC, a[3]], [P.IMIX, a[4]], [P.ITYPE, a[0]]].forEach(([id, v]) => { const o = this.t[t].p[id]; if (v === undefined || v === o) return; this.hist.add({ t, id, from: o, to: v }); this.t[t].p[id] = v; this.send(t, id, v); }); }
  // une valeur remise par l'historique, sur n'importe quelle piste
  write(t, id, v) {
    if (t === undefined) { this.g[id] = v; this.link.ask(C.SET, [1, id, ...v14(v)], { key: "g" + (G + id) }).catch(() => {}); return this.emit("changed", { x: G + id }); }
    this.t[t].p[id] = v; const p = this.send(t, id, v); if (t !== this.sel) return; this.emit("changed", { x: id >= this.pe ? E + id - this.pe : id }); if (id === P.ITYPE) p.then(() => this.readInsert()).then(() => this.emit("page"), () => {}); if (id === this.pe + 7) p.then(() => this.fmLater(1));
  }
  level(t, v) { v = Math.max(0, Math.min(127, Math.round(v))); if (v !== this.t[t].p[0]) { this.hist.add({ t, id: 0, from: this.t[t].p[0], to: v }); this.t[t].p[0] = v; this.send(t, 0, v); } }
  async select(t) { await this.lrun?.catch(() => {}); await this.link.ask(C.TRACK, [t]); this.toTrack(t); await this.refresh(); }
  // loaded : le FM-1 annonce un son chargé (à ses potards, ou un projet entier)
  async refresh(loaded) {
    const s0 = this.sel, own = this.lrun || this.hist.busy || this.tooling, before = this.shot(s0), old = this.t.map((x) => x.eng + ":" + x.preset), a = await this.dumpSel(), t = this.sel;
    await this.dumpTrack(t); for (let k = 0; k < 6; k++) if (k !== t && a[2 + 6 * k] + ":" + a[3 + 6 * k] !== old[k]) { await this.dumpTrack(k); this.user[k] = undefined; loaded = 2; }
    const late = performance.now() - (this.lt || -1e4) < 1500; await this.whose(t, loaded && t === s0 && !own && !(late && old[t] === this.t[t].eng + ":" + this.t[t].preset)); if (loaded === true && t === s0 && !own && (old[t] !== this.t[t].eng + ":" + this.t[t].preset || before.slot !== this.user[t])) { this.undoT = t; this.hist.sound(t, before, this.shot(t)); }
    await this.readEngine(); await this.fmRead(this.sel, 1).catch(() => {}); this.settle(); this.emit("reload"); }
  // une page que la piste n'a plus (autre moteur, autre piste) : le FM-1 passe à la première de la famille, sinon à HOME (ui_draw.c)
  settle() {
    const l = this.loc; if (!l?.page || this.nav || vis(l.fam, this.eng).includes(l.page)) return; const p = vis(l.fam, this.eng)[0];
    this.hr = null; if (p) this.at({ fam: l.fam, page: p }, this.sure); else this.loc = { fam: null }; this.emit("goto", this.loc);
  }

  // --- le patch FM6 d'une piste : ses 155 octets, lus et écrits d'un bloc (EDITOR_PROTOCOL.md, 68 et 69)
  fm = []; fv = 0; fop = 0; fopSure = false; fw = { 17: 0, 18: 0 };      // fop : l'opérateur choisi (PRESETS). fw : la fenêtre de chaque page
  fmVal(i) { const p = this.fm[this.sel], e = this.t[this.sel].p, v = p ? get(p, i) : 0; return i === I.AL ? (e[this.pe] > 0 ? e[this.pe] - 1 : v) : i === I.FB ? Math.max(0, Math.min(7, v + e[this.pe + 1])) : v; }
  // ALGO et FEEDBACK montrent ce qui joue ; les tourner l'inscrit dans le patch et remet la macro au neutre, comme sur le FM-1
  fmSet(i, v) {
    const t = this.sel, p = this.fm[t], d = p && desc(i, p); if (!d) return; v = Math.max(d.min, Math.min(d.max, Math.round(v))); if (v === this.fmVal(i)) return;
    const from = get(p, i); if (from !== v) { this.hist.add({ t, f: i, from, to: v }); this.fmWrite(t, i, v); } if (i === I.AL) this.set(E, 0); if (i === I.FB) this.set(E + 1, 0); this.emit("fm");
  }
  fmWrite(t, i, v) { const p = [...this.fm[t]]; put(p, i, v); this.fm[t] = p; this.fmSend(t); if (t === this.sel) this.emit("fm"); }
  fmSend(t) { this.fv++; this.fmt = performance.now(); return this.link.ask(C.FMPUT, [0, t, ...pack(this.fm[t])], { key: "fm" + t, timeout: 600 }).catch(() => {}); }
  fmLabel(i) { const w = place(i); return (desc(i, this.fm[this.sel] || Array(155).fill(0)).label) + (w.op === null ? "" : ` d'OP${w.op + 1}`); }
  // quiet : un autre son ou un autre SLOT, pas un geste sur une case
  async fmRead(t, quiet) {
    if (this.t[t].eng !== 12) return; const v = this.fv, a = await this.link.ask(C.FMGET, [0, t], { key: "fg" + t }); if (a[1] !== t || a[2] || v !== this.fv || this.t[t].eng !== 12) return;
    const p = unpack(a.subarray(3)), o = this.fm[t]; this.fm[t] = p; const l = o ? [...new Set(p.flatMap((x, i) => x !== o[i] && place(i) ? [place(i).i] : []))] : []; if (o && !l.length) return;
    if (!quiet && l.length < 3 && t === this.sel && this.loc?.page?.fm && !this.nav && performance.now() - (this.fkt || -1e4) < 1200) for (const i of l) { this.hist.add({ t, f: i, from: get(o, i), to: get(p, i) }, "kf" + t + ":" + i); this.fmSeen(place(i)); }
    if (t === this.sel) this.emit("fm");
  }
  // relu pendant qu'un potard tourne, et une fois après
  fmLater(quiet) { this.fq ||= quiet; if (this.ft) { this.fa = true; return; } this.ft = setTimeout(async () => { const q = this.fq; this.fa = this.fq = false; await this.fmRead(this.sel, q).catch(() => {}); this.ft = null; if (this.fa && !this.gone) this.fmLater(); }, 40); }
  // l'octet qui vient de changer dit quel opérateur et quelle fenêtre le FM-1 a sous les potards
  fmSeen({ op, n, w }) {
    if (op !== null && op !== this.fop) { this.fop = op; this.fopSure = true; this.emit("op"); }
    const l = this.loc; if (l.page.n === n && l.page.win === w || performance.now() - (this.st || -1e4) < 400) return; this.fw[n] = w; this.at({ fam: "EDIT", page: this.winOf(pageNo(n).page) }, true); this.emit("goto", this.loc);
  }
  opSet(v) { v = Math.max(0, Math.min(5, v)); if (v !== this.fop) { this.fop = v; this.emit("op"); } }
  // choisir un opérateur au doigt : PRESETS tourne d'autant. Position inconnue : à fond à gauche d'abord
  async opTo(v) { const d = v - this.fop, on = this.panel && this.sure && this.loc?.page?.fm && !this.nav; this.opSet(v); if (!on) { this.fopSure = false; return; } if (!this.fopSure) return this.opSync(); if (d) await this.spin(() => { this.ours = performance.now() + 250; return this.enc(EN.PRESETS, d); }).catch(() => {}); }
  async opSync() { if (this.fopSure || !this.panel) return; this.fopSure = true; const go = async (n) => { this.ours = performance.now() + 250; await this.enc(EN.PRESETS, n); await wait(25); }; try { await go(-8); if (this.fop) await go(this.fop); } catch { this.fopSure = false; } }

  // --- lecture en direct
  push(c, a) {
    if (c === C.CHANGED) {
      const x = a[0] === 1 ? G + a[1] : a[1] + (a[0] === 2 ? 128 : 0), v = rd(a, 2);
      if (x >= G) { if (this.isHeld(-1, x - G)) return; if (this.ready && this.g[x - G] !== v) this.hist.fromUnit({ id: x - G, from: this.g[x - G], to: v }); this.g[x - G] = v; } else if (this.t[this.sel]) { if (this.isHeld(this.sel, x)) return; const fm7 = this.t[this.sel].eng === 12 && x === this.pe + 7; if (fm7 && this.t[this.sel].p[x] !== v) this.fmLater(!this.loc?.page?.fm); if (this.ready && x !== P.MUTE && !(fm7 && (this.loc?.page?.fm || performance.now() - (this.fmt || -1e4) < 900)) && this.t[this.sel].p[x] !== v) this.hist.fromUnit({ t: this.sel, id: x, from: this.t[this.sel].p[x], to: v }); if (x === P.AMODE && !v && this.t[this.sel].p[x]) this.lastArp[this.sel] = this.t[this.sel].p[x]; this.t[this.sel].p[x] = v; if (x === P.MUTE) this.mute[this.sel] = !!v; }
      if (this.ready && x < G) this.pickSeen(x);
      if (this.ready) { this.emit("changed", { x: x >= this.pe && x < G ? E + x - this.pe : x }); if (x === P.ITYPE) this.readInsert().then(() => this.emit("page"), () => {}); }
    } else if (c === C.TCHANGED) {
      const t = this.t[a[0]]; if (!t) return; t.p[a[1]] = rd(a, 2); if (a[1] === P.MUTE) this.mute[a[0]] = !!rd(a, 2); this.emit("mix");
    } else if (c === C.STEP) { if ((a[1] ?? this.sel) === this.sel) this.stepSeen(a[0]); this.readStep(a[1] ?? this.sel, a[0]).catch(() => {});      // tout de suite, quel que soit l'écran : une prise se voit pendant qu'on joue
    } else if (c === C.RELOAD && this.ready) { clearTimeout(this.rl); this.rl = setTimeout(() => this.refresh(true).catch(() => {}), 60); }
  }
  async poll() {
    if (this.busy) return; this.busy = true;
    try {
      const a = await this.link.ask(C.TRANSPORT), p = !!a[1], c = !!a[2], m = a[4] || 0; if (c !== this.counting || m !== this.armed) { this.counting = c; this.armed = m; this.emit("rec"); } if (!this.hist.busy && !this.tooling) await this.hist.record(p || c ? m : 0); if (p !== this.playing) { this.playing = p; if (!p) this.stopHead(); this.emit("play"); }
      this.miss = 0; if (this.staged.some(Boolean)) await this.readPerform(); if (this.loc?.page?.fm) await this.fmRead(this.sel); if (performance.now() - this.pt > 4000 && !this.hist.busy && !this.tooling && !this.lrun) await this.projRead();
    } catch (e) { if (!this.link.closed && (this.miss = (this.miss || 0) + 1) >= 3) this.lose(); } finally { this.busy = false; }
  }
  lose() { if (!this.gone) { this.close(); this.emit("lost"); } }
  close() { this.gone = true; clearInterval(this.timer); clearTimeout(this.rl); this.link.close(); }
  // REC, comme le bouton du FM-1 : arme la piste choisie ; à l'arrêt, le décompte puis la lecture
  counting = false; armed = 0; click = 0; cin = 0; hist = new Hist(this);
  menu(id, v) { return this.link.ask(C.MSET, [id, ...v14(v)]).then((a) => rd(a, 2)); }
  async setClick(on) { this.click = await this.menu(12, on ? 2 : 0); this.emit("rec"); }
  async rec() {
    if (!this.playing && !this.counting && !(this.armed >> this.sel & 1)) { if (!this.cin) this.cin = await this.menu(14, 1); this.go(null); for (let i = 0; i < 60 && (this.nav || this.want); i++) await wait(20); }   // (sur NOTES, REC n'écrirait que pas à pas)
    await this.transport(4); return !!(this.armed >> this.sel & 1);
  }
  transport(op) { return this.link.ask(C.TRANSPORT, [op]).then(() => wait(60)).then(() => this.poll()); }

  // --- pas du séquenceur. Un pas : n, notes, type (0 note, 1 liaison, 2 silence), hit et acc (voies de batterie)
  stepOf(a) { return { notes: [...a.subarray(1, 5)].slice(0, a[0]), time: a[5], flags: a[6], vel: a[7], hit: a[8] | (a[10] & 1) << 7, acc: a[9] | (a[10] & 2) << 6, more: [...a.subarray(11)] }; }
  stepGot(t, i, a) { const s = this.stepOf(a.subarray(2)), k = JSON.stringify(s); if (this.steps[t][i]?.k !== k) {
    // HIT ou ACC tourné sur le FM-1 : la voie qui change est la sienne
    const o = this.steps[t][i], x = o ? o.hit ^ s.hit || o.acc ^ s.acc : 0; if (x && !(x & x - 1) && t === this.sel && this.kind() === "glane" && performance.now() - (this.hk || -1e4) < 600) { this.pickSet("glane", 31 - Math.clz32(x)); this.gsure = true; }
    s.k = k; this.steps[t][i] = s; this.emit("step", { t, i }); } }
  async readStep(t, i) { const id = t * 64 + i, v = this.ver.get(id) || 0, a = await this.link.ask(C.TSTEP, [t, i], { key: "r" + id }); if ((this.ver.get(id) || 0) === v) this.stepGot(t, i, a); }
  putStep(t, i, s, quiet) {
    if (!quiet) this.undoT = null;                         // défaire un outil effacerait aussi ce geste
    if (!quiet && this.steps[t][i]) this.hist.add({ t, s: i, from: this.steps[t][i], to: s });
    const id = t * 64 + i, v = (this.ver.get(id) || 0) + 1, n = s.notes.slice(0, 4); this.ver.set(id, v); s = { ...s, notes: n, k: null }; this.steps[t][i] = s; this.emit("step", { t, i });
    const args = [t, i, n.length, ...[0, 1, 2, 3].map((k) => n[k] || 0), s.time, s.flags, s.vel || 100, s.hit & 127, s.acc & 127, s.hit >> 7 | s.acc >> 7 << 1, ...s.more];
    // (la réponse est l'état réel : une lecture de morceau enchaîné refuse les écritures)
    return this.link.ask(C.TSTEP, args, { key: "s" + id }).then((a) => { if (this.ver.get(id) === v) this.stepGot(t, i, a); }, () => { if (!this.gone) this.readStep(t, i).catch(() => {}); });
  }
  // tant que l'écran Séq est ouvert : relire en tournant, le FM-1 ne signale que les pas de la piste choisie
  // range : les pas affichés, ou null pour tout le motif de chaque piste
  async watchSteps(range, first = 0) {
    // une réponse perdue ne doit pas vider l'écran : on relit au tour suivant ; seul le câble débranché arrête la boucle
    const lostOne = (e) => { if (this.gone || this.link.closed) throw e; };
    this.stepsOn = { range, first }; if (this.reading) return; this.reading = true;       // (la boucle repart sur la nouvelle page)
    try {
      for (let r = 0; this.stepsOn && !this.gone; r++) {
        const now = this.stepsOn; await this.dumpTrack(r % 6).catch(lostOne); this.emit("mix");
        for (let k = 0; k < 6 && this.stepsOn === now; k++) { const t = (now.first + k) % 6; if (this.armed && this.playing && !(this.armed >> t & 1)) continue;      // pendant une prise, seulement les pistes qui enregistrent
          const [a, b] = now.range || [0, this.t[t].p[P.SLEN]]; for (let i = a; i < b && this.stepsOn === now; i++) { const had = this.steps[t][i]; await this.readStep(t, i).catch(lostOne); if (had) await wait(12); } }
      }
    } catch { /* câble : poll s'en charge */ } finally { this.reading = false; this.stepsOn = null; }
  }
  // tête de lecture, d'après l'horloge MIDI du FM-1 (24 par temps ; FA : départ, son premier top est le pas 1)
  clock(b) {
    if (b === 0xFA) { this.tick = -1; this.rev = Array(6).fill(false); return; }
    if (b === 0xFC) return this.stopHead();
    if (b !== 0xF8 || this.tick === null) return;
    const n = ++this.tick; let ch = false; this.onTick?.(n);
    for (let t = 0; t < 6 && this.t[t]; t++) {
      const p = this.t[t].p, len = Math.max(1, p[P.SLEN]), d = p[P.DIR], h = this.head[t]; if (n % [24, 12, 6, 3, 8, 4, 48, 96, 192, 384][p[P.SDIV]]) continue;
      if (d === 3) this.head[t] = -1; else if (!n || h < 0) this.head[t] = d === 1 ? len - 1 : 0;
      else if (d === 1) this.head[t] = h ? h - 1 : len - 1;
      else if (d === 2 && len > 1) { if (h >= len - 1) this.rev[t] = true; else if (!h) this.rev[t] = false; this.head[t] = h + (this.rev[t] ? -1 : 1); }
      else this.head[t] = (h + 1) % len;
      ch = true;
    }
    if (ch) this.emit("head");
  }
  stopHead() { this.tick = null; this.head.fill(-1); this.emit("head"); }

  // --- outils du séquenceur : SEQ tenu + touche, comme sur le FM-1. Ils agissent sur la piste choisie
  tooling = false; undoT = null;              // undoT : la piste dont le dernier outil peut encore être défait
  busyTool(v) { this.tooling = v; this.emit("tool"); }
  async layer(f) {
    if (!this.panel || this.tooling) return false; this.busyTool(true);
    try { while (this.nav || this.mrun) await wait(20); this.nav = true; await this.contacts(1 << B.SEQ, 0); await wait(30); await f((k) => this.contacts(1 << B.SEQ, 1 << k).then(() => wait(35)).then(() => this.contacts(1 << B.SEQ, 0)).then(() => wait(35))); return true; }
    catch (e) { this.nav = false; this.busyTool(false); throw e; }
  }
  async before(t) { this.busyTool(true); try { return await this.hist.snap(t); } finally { this.busyTool(false); } }       // boutons bloqués dès la photo
  async layerEnd() { await this.contacts(0, 0).catch(() => {}); await wait(300); this.nav = false; if (this.want) this.go(...this.want); try { await this.reread(); } finally { this.busyTool(false); } }
  async tool(n, lane) { const t0 = this.sel; if (this.tooling) return false; const b = await this.before(t0); if (!await this.layer(async (key) => { if (lane !== undefined) await key(BLACK[lane]); await key(WHITE[n]); })) return false; this.undoT = this.sel; await this.layerEnd(); this.hist.commit("l'outil", t0, b, true); return true; }
  // SAVE tenu : défait le dernier outil
  async undo() { if (!this.panel || this.tooling) return; this.undoT = null; this.busyTool(true); try { while (this.nav || this.mrun) await wait(20); this.nav = true; await this.contacts(1 << B.SAVE, 0); await wait(750); } finally { await this.layerEnd(); } }
  async reread() { const t = this.sel; await this.dumpTrack(t); this.emit("mix"); for (let i = 0; i < this.t[t].p[P.SLEN] && t === this.sel; i++) await this.readStep(t, i); this.emit("mix"); }
  // Euclide : la couche reste ouverte tant qu'on règle. Tout ramené au plus bas d'abord, l'app sait alors où ils sont.
  // at : ce que le FM-1 a ; to : ce qu'on veut. Les potards du FM-1 déplacent les deux, et le motif est calculé ici, comme lui, sans attendre
  // hand : ouvert avec les doigts sur le FM-1 (SEQ tenu), l'app ne fait que montrer
  eu = null; euLast = [4, 16, 0];
  async euOpen(lane, v) {
    if (this.tooling || this.eu) return false; const from = this.steps[this.sel].slice(); this.eb = [this.sel, await this.before(this.sel)];
    if (!await this.layer(async (key) => { if (lane !== undefined) await key(BLACK[lane]); await key(WHITE[EUCLID]); await this.enc(EN.K1 + 1, -63); await wait(4); await this.enc(EN.K1, -63); await wait(4); })) return false;
    this.eu = { at: [0, 1, 0], to: v, t: this.sel, lane, from, sh: 0 }; if (lane !== undefined) this.glane = lane; this.busyTool(true); this.euShow(); this.euPump(); return true;
  }
  euSet(v) { if (this.eu) { this.eu.to = v; this.euShow(); this.euPump(); } }
  // un cran de potard, avec les bornes du FM-1
  euTurn([h, n, r], k, s) { const L = this.t[this.eu.t].p[P.SLEN]; if (k === 0) h = Math.max(0, Math.min(n, h + s)); if (k === 1) n = Math.max(1, Math.min(L, n + s)); if (k === 2) r = ((r + s) % n + n) % n; return [Math.min(h, n), n, r % n]; }
  euKnob(k, s) { const e = this.eu; if (k === 3) return this.euPitch(e.sh + s); if (k > 2) return; if (!e.at) return this.euRead(); e.at = this.euTurn(e.at, k, s); e.to = this.euTurn(e.to, k, s); e.can = e.can?.map((v) => this.euTurn(v, k, s)); this.euShow(); this.euTune(); this.euRead(); }
  euHit([h, n, r], i) { const p = ((i - r) % n + n) % n; return p * h % n < h; }
  // le motif tel que le FM-1 vient de le faire ; la lecture qui suit confirme
  euShow() {
    const e = this.eu, t = e.t, L = this.t[t].p[P.SLEN], root = 60 + this.t[t].p[P.ROOT] % 12, own = root > 66 ? root - 12 : root, F = e.from;
    if (e.to) this.euLast = [...e.to];
    for (let i = 0; e.to && i < L; i++) {
      const s = F[i]; if (!s) continue; const hit = this.euHit(e.to, i); let n = s;
      if (e.lane !== undefined) { const b = 1 << e.lane, base = s.time ? { ...s, time: 0, notes: [], hit: 0, acc: 0 } : s, notes = base.notes.filter((x) => laneOf(x) !== e.lane), h = hit ? base.hit | b : base.hit & ~b; n = { ...base, notes, hit: h, acc: base.acc & h, time: h || notes.length ? 0 : 2 }; }
      else if (hit) { let j = i; while (j && F[j]?.time === 1) j--; const o = F[j]?.time === 0 && F[j].notes.length ? F[j] : null; n = s.time === 0 && s.notes.length ? s : { ...s, time: 0, notes: o ? [...o.notes] : [own] }; if (e.sh) n = { ...n, notes: n.notes.map((x) => degree(x, e.sh, this.t[t].p)) }; }
      else n = { ...s, time: 2, notes: [], hit: 0, acc: 0 };
      const id = t * 64 + i; this.ver.set(id, (this.ver.get(id) || 0) + 1); this.steps[t][i] = { ...n, k: "" };
    }
    this.emit("step", { t }); this.emit("eu");
  }
  // la hauteur des coups, en degrés de la gamme. Le FM-1 n'a pas ce réglage et son potard 4 ne fait rien ici : l'app réécrit
  // les notes par-dessus ce qu'il vient de faire, et recommence s'il a refait le motif entre-temps
  euPitch(k) { const e = this.eu; if (!e || e.lane !== undefined || !e.to) return; e.sh = Math.max(-24, Math.min(24, k)); this.euShow(); this.euTune(); }
  euTune() {
    const e = this.eu; if (!e || e.lane !== undefined || !e.sh && !e.had) return; if (e.tu) { e.td = true; return; }
    e.tu = (async () => { do { e.td = false; if (e.run) await e.run; e.had = !!e.sh; const L = this.t[e.t].p[P.SLEN]; if (this.eu === e) this.euShow(); await Promise.all(Array.from({ length: L }, (_, i) => { const s = this.steps[e.t][i]; return s && this.euHit(e.to, i) && s.notes.length ? this.putStep(e.t, i, { ...s, notes: [...s.notes], more: [...s.more] }, true) : null; })); } while (e.td && !this.gone); })().catch(() => {}).finally(() => { e.tu = null; if (this.eu === e) this.euRead(); });
  }
  // relit les pas une fois les potards posés ; un nouveau geste repousse la lecture
  euRead(d = 140) {
    const e = this.eu; clearTimeout(this.et); this.et = setTimeout(async () => {
      if (e.run || e.tu) return this.euRead(60); const g = e.g = {}; try { for (let k = 0; k < this.t[e.t].p[P.SLEN]; k++) { if (this.eu !== e || e.g !== g || this.gone) return; await this.readStep(e.t, k); } } catch { return; }
      if (this.eu !== e) return; if (e.hand) this.euGuess(); this.emit("mix");
      if (e.sh && (e.fix = (e.fix || 0) + 1) < 4 && this.euOff()) this.euTune(); else e.fix = 0;
    }, d);
  }
  euOff() { const e = this.eu, was = this.steps[e.t].slice(); this.euShow(); return was.some((s, i) => s && this.euHit(e.to, i) && s.notes.join() !== this.steps[e.t][i].notes.join()); }
  // ouvert sur le FM-1 sans que l'app sache où en étaient ses trois valeurs : les retrouver dans le motif
  euGuess() {
    const e = this.eu, L = this.t[e.t].p[P.SLEN], on = (i) => { const s = this.steps[e.t][i]; return !!s && s.time === 0 && (e.lane !== undefined ? !!(s.hit >> e.lane & 1) || s.notes.some((x) => laneOf(x) === e.lane) : s.notes.length > 0); };
    const m = Array.from({ length: L }, (_, i) => on(i)), fits = (v) => m.every((x, i) => x === this.euHit(v, i)); const all = () => { const o = []; for (const n of [Math.min(16, L), ...Array.from({ length: L }, (_, i) => i + 1)]) { const h = m.slice(0, n).filter(Boolean).length; for (let r = 0; r < n; r++) if (fits([h, n, r])) o.push([h, n, r]); } return o; };
    // plusieurs réponses donnent parfois le même motif : chaque cran de potard en élimine
    if (!e.can && e.at && fits(e.at)) return; e.can = e.can?.filter(fits); if (!e.can?.length) e.can = all(); const v = e.can[0]; if (v && (!e.at || e.at.join() !== v.join())) { e.at = [...v]; e.to = [...v]; this.euLast = [...v]; this.emit("eu"); }
  }
  euHand() {
    const t = this.sel, k = isDrum(this.t[t].eng); this.eu = { hand: true, sh: 0, t, lane: k ? this.glane : undefined, at: null, to: null, from: this.steps[t].slice() };
    if (this.euLast) { const L = this.t[t].p[P.SLEN], [h, n0, r] = this.euLast, n = n0 > L ? Math.min(16, L) : n0; this.eu.at = [Math.min(h, n), n, r % n]; this.eu.to = [...this.eu.at]; }
    if (this.eu.at) this.euShow(); else this.emit("eu"); this.euRead(60);
  }
  // refermé sur le FM-1 : OCT+ garde, OCT- abandonne, SEQ relâché garde
  euEnd() { const e = this.eu; this.eu = null; clearTimeout(this.et); this.emit("eu"); if (!e.hand) this.layerEnd().then(() => this.hist.commit("Euclide", ...this.eb, true), () => {}); else { this.reread().catch(() => {}); if (this.loc) this.emit("goto", this.loc); } }
  euPump() {
    const e = this.eu; if (e.run) return; e.run = (async () => {
      for (;;) {
        const i = [1, 0, 2].find((i) => e.at[i] !== e.to[i]); if (i === undefined) break;
        const d = Math.max(-60, Math.min(60, e.to[i] - e.at[i])); e.at[i] += d; if (i === 1) { e.at[0] = Math.min(e.at[0], e.at[1]); e.at[2] %= e.at[1]; } await this.enc(EN.K1 + i, d); await wait(4);
      }
    })().catch(() => {}).finally(() => { e.run = null; if (this.eu !== e || this.gone) return; if (e.at.some((x, i) => x !== e.to[i])) this.euPump(); else { this.euTune(); this.euRead(80); } });
  }
  async euClose(apply) {
    const e = this.eu; if (!e || e.hand) return; if (apply) while ((e.run || e.tu) && !this.gone) await wait(10); this.eu = null; clearTimeout(this.et); if (apply) this.undoT = this.sel; await e.run; await e.tu;
    if (!this.gone) { await this.contacts(1 << B.SEQ | 1 << (apply ? B.OCTUP : B.OCTDN), 0); await wait(40); await this.contacts(1 << B.SEQ, 0); await wait(40); await this.layerEnd(); if (apply) this.hist.commit("Euclide", ...this.eb, true); }
  }
  // --- automation d'une piste. k : 1 verrou (ce pas seulement), 0 automation (tient jusqu'à la suivante)
  motion = []; mv = 0;
  motionGot(a) { const n = Math.floor((a.length - 5) / 5), ev = []; for (let i = 0; i < n; i++) { const o = 5 + 4 * i; ev.push({ s: a[o] & 63, id: a[o + 1] | (a[o] & 64) << 1, v: rd(a, o + 2), k: a[5 + 4 * n + i] }); } this.motion[a[0]] = { on: !!a[2], ev }; this.emit("motion"); }
  async readMotion(t) { const v = this.mv, a = await this.link.ask(C.MOTION, [t, 7]); if (v === this.mv) this.motionGot(a); }
  motionOp(t, args, key) { this.undoT = null; const v = ++this.mv; return this.link.ask(C.MOTION, [t, ...args], { key }).then((a) => { if (v === this.mv) return this.readMotion(t).then(() => a[1]); return a[1]; }); }
  motionSet(t, s, id, v, k) {
    const m = this.motion[t] ??= { on: true, ev: [] }, e = m.ev.find((e) => e.s === s && e.id === id); if (e ? e.v === v && e.k === k : v === null) return Promise.resolve(0);
    this.hist.add({ t, m: [s, id], from: e ? { v: e.v, k: e.k } : null, to: v === null ? null : { v, k } });
    if (v === null) m.ev = m.ev.filter((x) => x !== e); else if (e) { e.v = v; e.k = k; } else m.ev.push({ s, id, v, k }); this.emit("motion");
    const at = [s | (id & 128 ? 64 : 0), id & 127]; return this.motionOp(t, v === null ? [4, ...at] : [k ? 5 : 3, ...at, ...v14(v)], `m${t}:${s}:${id}`);
  }
  motionClear(t) { const m = this.motion[t]; for (const e of m?.ev || []) this.hist.add({ t, m: [e.s, e.id], from: { v: e.v, k: e.k }, to: null }); if (m?.on) this.hist.add({ t, on: 1, from: 1, to: 0 }); return this.motionOp(t, [2]); }
  // --- morceau : la liste de chaque piste (16 cases), et ce que la réserve de motifs contient
  lists = null; pool = [];
  listGot(a) { let i = 3; this.lists = { song: a[2], tr: Array.from({ length: 6 }, () => { const r = { cur: a[i], next: a[i + 1], pid: a[i + 2], ent: [] }; i += 3; for (let e = 0; e < 16; e++, i += 4) r.ent.push({ p: a[i], r: a[i + 1], s0: a[i + 2], s1: a[i + 3] }); return r; }) }; this.emit("lists"); return a[1]; }
  list(...op) { return this.link.ask(C.LIST, op, op.length ? { retries: 0, timeout: 1500 } : {}).then((a) => this.listGot(a)); }      // (jamais renvoyé : copier deux fois copie deux fois)
  async readPool() { const a = await this.link.ask(C.POOL); this.pool = Array.from({ length: 64 }, (_, k) => a[2 + 2 * k]); }
  sceneOp(op, n) { return this.link.ask(C.PERFORM, n === undefined ? [op] : [op, n], { retries: 0 }).then((a) => { this.perf(a); return a[1]; }); }

  // --- coupures, au point de lancement du FM-1
  perf(a) {
    if (a[1] && a[0]) return; this.launch = a[2]; this.scene = a[3]; this.scenes = a[4] | a[5] << 7 | a[6] << 14; let i = a.length - 12;
    for (let k = 0; k < 6; k++) { this.mute[k] = !!a[i++]; this.staged[k] = a[i++]; this.t[k].p[P.MUTE] = +this.mute[k]; } this.emit("mix");
  }
  readPerform() { return this.link.ask(C.PERFORM).then((a) => this.perf(a)); }
  // solo : les autres pistes coupées tout de suite, puis remises comme avant. Le journal survit à un câble arraché
  // --- les quatre projets et les sons à soi (EDITOR_PROTOCOL.md, PROJ_NAME). Écrire dans la mémoire arrête la lecture
  proj = null; pt = 0; wrote = 0;
  projGot(a) { const [name, i] = str(a, 4), s = []; let j = i; for (let k = 0; k < 4; k++) { const [n, e] = str(a, j + 1); s.push({ used: !!a[j], name: n }); j = e; } const o = this.proj; this.proj = { cur: a[2] < 4 ? a[2] : -1, dirty: !!a[3], name, slots: s }; this.pt = performance.now(); this.emit("proj"); return o; }
  async projRead() { const w = this.wrote, a = await this.link.ask(C.PROJ, [], { key: "pj" }), o = this.projGot(a), p = this.proj; if (o && w === this.wrote && p.cur >= 0 && p.cur !== o.cur && !p.dirty && JSON.stringify(o.slots) === JSON.stringify(p.slots)) await this.fresh(); }      // (ouvert avec les potards de SAVE)
  async halt() { if (this.playing || this.counting) await this.transport(2); for (let i = 0; i < 20 && (this.playing || this.counting); i++) { await wait(50); await this.poll(); } }
  async projSave(k, name) {
    this.wrote++; await this.halt(); const b = [...name].map((c) => c.charCodeAt(0));
    try { const a = await this.link.ask(C.PROJ, [1, k, ...b], { timeout: 9000, retries: 0 }); this.projGot(a); return a[1]; }
    catch { this.projGot(await this.link.ask(C.PROJ, [], { timeout: 3000 })); const p = this.proj; return p.cur === k && !p.dirty && p.slots[k].name === name ? 0 : 2; }      // (réponse perdue : l'état dit si c'est écrit)
  }
  async projName(k, name) { this.wrote++; await this.halt(); const a = await this.link.ask(C.PROJ, [2, k, ...[...name].map((c) => c.charCodeAt(0))], { timeout: 9000, retries: 0 }); this.projGot(a); return !a[1]; }
  async projOpen(k) { this.wrote++; await this.halt(); await this.link.ask(C.PROJECT, [0, k], { timeout: 9000, retries: 0 }); await wait(150); this.projGot(await this.link.ask(C.PROJ, [], { timeout: 3000 })); await this.fresh(); return this.proj.cur === k && !this.proj.dirty; }
  // SAVE > PROJECT, KNOB 3 sur NEW, OCT+ : la commande du FM-1. Une case vide de préférence : LOAD n'y existe pas
  async projNew() {
    if (!this.panel) return false; this.wrote++; await this.halt(); while (this.nav || this.mrun || this.ms?.down) await wait(20); this.nav = true;
    const step = async (r, n) => { for (; n > 0; n--) { await this.enc(r, 1); await wait(130); } }, look = async () => { await wait(350); this.projGot(await this.link.ask(C.PROJ, [], { timeout: 3000 })); return this.proj.cur < 0 && !this.proj.dirty && !this.proj.name; };
    let ok = false; try {
      const f = this.proj.slots.findIndex((s) => !s.used); await this.tap(B.SAVE); await wait(60); await this.enc(EN.SELECT, 40); await wait(130); await this.enc(EN.K1, -20); await wait(130); await step(EN.K1, Math.max(0, f));
      await this.enc(EN.K1 + 2, -20); await wait(130); await step(EN.K1 + 2, f < 0 ? 2 : 1); await this.tap(B.OCTUP); ok = await look(); if (!ok) { await this.tap(B.OCTUP); ok = await look(); }      // (le second : son dialogue, s'il restait des changements)
      await this.tap(B.HOME);
    } finally { this.loc = { fam: null }; this.sure = true; this.nav = false; } await this.fresh(); return ok;
  }
  // un autre morceau est là : tout relire. Ce qu'on savait de l'ancien, historique compris, ne vaut plus rien
  async fresh() {
    clearTimeout(this.rl); this.hist.past = []; this.hist.next = []; this.hist.pass.clear(); this.steps = Array.from({ length: 6 }, () => []); this.motion = []; this.user = []; this.lastArp = {}; this.arSrc = {}; this.solos.clear(); this.base0 = null; this.lists = null;
    for (let i = 0; i < 6; i++) await this.dumpTrack(i); await this.dumpSel(); await this.readEngine(); await this.fmRead(this.sel, 1).catch(() => {}); for (let i = 0; i < 6; i++) await this.whose(i).catch(() => {}); await this.readPerform().catch(() => {}); clearTimeout(this.rl); this.settle(); this.emit("hist"); this.emit("reload");
  }
  async soundSave(k, name) { const t = this.sel; await this.halt(); const a = await this.link.ask(C.UPSTORE, [k, ...[...name].map((c) => c.charCodeAt(0)), 0], { timeout: 9000, retries: 0 }); await this.readUser(); await this.dumpTrack(t); await this.whose(t, true); this.emit("sound"); return !a[1]; }
  async soundErase(k) { await this.halt(); const a = await this.link.ask(C.UPERASE, [k], { timeout: 9000, retries: 0 }); this.user = this.user.map((u) => u === k ? undefined : u); await this.readUser(); this.emit("sound"); return !a[1]; }

  solos = new Set(); base0 = null;
  async solo(t) {
    if (!this.solos.size) { if (this.staged.some(Boolean)) this.perf(await this.link.ask(C.PERFORM, [4])); this.base0 = [...this.mute]; }
    this.solos.has(t) ? this.solos.delete(t) : this.solos.add(t);
    const want = this.base0.map((b, i) => this.solos.size ? !this.solos.has(i) : b); this.soloKeep(want);
    want.forEach((m, i) => { if (m !== this.mute[i]) { this.mute[i] = m; this.t[i].p[P.MUTE] = +m; this.send(i, P.MUTE, +m); } }); this.emit("mix");
  }
  soloKeep(now) { try { this.solos.size ? localStorage.setItem(SOLO, JSON.stringify({ base: this.base0, now })) : localStorage.removeItem(SOLO); } catch { /* mode privé */ } }
  soloEnd() { this.solos.clear(); this.soloKeep(); }                         // garde les coupures telles qu'elles sont
  async toggle(t) {
    if (this.solos.size) return this.solo(t);          // en solo, toucher une piste la fait entrer ou sortir
    this.perf(await this.link.ask(C.PERFORM, [3, t], { retries: 0 }));   // (jamais renvoyé : deux fois = annulé)
    clearTimeout(this.pt); const go = () => { if (this.staged.some(Boolean) && !this.gone) this.pt = setTimeout(() => this.readPerform().then(go, () => {}), 90); }; go();
  }
  idOf(t, x) { return x < E ? x : x - E + this.pe; }
  engInfo(t) { const en = this.t[t].eng; return { id: en, cut: engOf(en)?.cut }; }
  // les six pistes coupées ou relancées ensemble à la prochaine mesure (à l'arrêt : tout de suite), quel que soit le réglage de « Coupe », remis après
  async stageMutes(want) {
    const ask = async (a) => this.perf(await this.link.ask(C.PERFORM, a, { retries: 0 })), l = this.launch; await this.readPerform(); if (want.every((m, i) => m === this.mute[i] && !this.staged[i])) return;
    if (l !== 1) await ask([5, 1]); try { for (let i = 0; i < 6; i++) { if (this.staged[i]) await ask([3, i]); if (this.mute[i] !== want[i]) await ask([3, i]); } } finally { if (l !== 1) await this.setLaunch(l); }
    clearTimeout(this.pt); const go = () => { if (this.staged.some(Boolean) && !this.gone) this.pt = setTimeout(() => this.readPerform().then(go, () => {}), 90); }; go();
  }
  setLaunch(v) { return this.link.ask(C.PERFORM, [5, v]).then((a) => { this.launch = a[2]; this.emit("mix"); }); }

  // --- effets par piste, tenus puis rendus. Le journal survit à un câble arraché
  isHeld(t, id) { for (const h of this.held.values()) if (h.t === t && h.base.has(id)) return true; return false; }
  base(t, id) { for (const h of this.held.values()) if (h.t === t && h.base.has(id)) return h.base.get(id); return this.cell(t)[id]; }
  cell(t) { return t < 0 ? this.g : this.t[t].p; }      // t = -1 : les réglages communs au morceau
  fx(t, name, amt, f = FX[name].f) {
    if (this.gone) return;
    const key = t + name; let h = this.held.get(key); if (!h) this.held.set(key, h = { t, base: new Map(), last: new Map(), rng: new Map() });
    const en = this.t[t]?.eng, list = f(amt, (x) => this.base(t, t < 0 ? x : this.id(x)), { id: en, cut: engOf(en)?.cut });
    const send = []; for (const [x, v] of list) {
      const id = t < 0 ? x : this.id(x), r = Math.round(v); if (!h.base.has(id)) h.base.set(id, this.base(t, id));
      if (h.last.get(id) !== r) { h.last.set(id, r); const g = h.rng.get(id) || [r, r]; h.rng.set(id, [Math.min(g[0], r), Math.max(g[1], r)]); send.push([id, r]); }
    }
    this.journal(); for (const [id, v] of send) { this.send(t, id, v); if (id === P.MUTE) this.muted(t, !!v); }      // (le journal avant l'envoi)
  }
  fxOff(t, name) {
    if (this.gone) return;      // câble parti : le journal reste, pour tout rendre au retour
    const h = this.held.get(t + name); if (!h) return; this.held.delete(t + name); this.back.add(h);
    // l'interrupteur (type d'insert, slicer) d'abord : pas de saut de timbre pendant le retour
    const l = [...h.base].sort((a, b) => (b[0] === P.ITYPE || b[0] === P.SLCR) - (a[0] === P.ITYPE || a[0] === P.SLCR));
    if (h.base.has(P.MUTE)) this.muted(t, this.isHeld(t, P.MUTE) || !!h.base.get(P.MUTE)); Promise.all(l.map(([id, b]) => this.send(t, id, id === P.MUTE && this.isHeld(t, id) ? 1 : b))).then(() => { this.back.delete(h); this.journal(); });
  }
  muted(t, m) { if (this.mute[t] !== m) { this.mute[t] = m; this.emit("mix"); } }
  journal() { const o = []; for (const h of this.held.values()) for (const [id, b] of h.base) o.push([h.t, id, b, ...h.rng.get(id)]); store(o.length ? o : null); }
  async recover() {
    let o = null; try { o = JSON.parse(localStorage.getItem(JOURNAL)); } catch { /* rien */ }
    if (Array.isArray(o)) for (const [t, id, b, lo, hi] of o) if ((t < 0 || this.t[t]) && this.cell(t)[id] >= lo && this.cell(t)[id] <= hi && this.cell(t)[id] !== b) { await this.send(t, id, b); this.cell(t)[id] = b; if (id === P.MUTE) this.mute[t] = !!b; this.recovered = true; }
    store(null);
    try { o = JSON.parse(localStorage.getItem(SOLO)); } catch { o = null; }
    if (o?.now?.every((m, i) => m === this.mute[i])) for (let i = 0; i < 6; i++) if (o.base[i] !== this.mute[i]) { await this.send(i, P.MUTE, +o.base[i]); this.mute[i] = o.base[i]; this.t[i].p[P.MUTE] = +o.base[i]; this.recovered = true; }
    this.soloKeep();
  }

  // --- panneau : boutons, touches, encodeurs simulés
  mine = 0; contacts(btn, keys) { if (btn) this.mine = PANEL_BTN.reduce((m, p, i) => btn >> i & 1 ? m | 1 << p : m, 0); return this.link.ask(C.PANEL, [0, btn & 127, btn >> 7, keys & 127, keys >> 7 & 127, keys >> 14 & 127, keys >> 21 & 127], { front: true }); }
  enc(role, s) { return this.link.ask(C.PANEL, [1, role, s & 127], { retries: 0, front: true }); }
  // tourner un potard à la place des doigts : jamais pendant qu'un bouton est tenu, le FM-1 y verrait un raccourci (EDIT + potard 1 change
  // le moteur). go() attend de son côté que ce soit fini
  spins = 0; async spin(f, ok) { for (let i = 0; i < 60 && this.nav; i++) await wait(20); if (this.nav || ok && !ok()) return; this.spins++; try { await f(); await wait(12); } finally { this.spins--; } }
  // rend faux si l'appui a traîné : au-delà de 280 ms, le FM-1 y voit un bouton tenu, et ne change pas de page
  async tap(b) { const t = performance.now(); await this.contacts(1 << b, 0); await wait(30); await this.contacts(0, 0); const ok = performance.now() - t < 260; await wait(45); return ok; }
  // effets sur tout le mix : FX tenu + touches (dans l'ordre d'appui) + les potards. xy : filtre -100..100, crush 0..100 ;
  // thr : envoi écho 0..100 ; dep : intensité 0..100, ou shi : shimmer quand une octave joue (le potard 4 change de rôle)
  master(w) { if (!this.panel) return; this.mw = w; if (!this.mrun) this.mrun = this.masterPump().catch(() => {}).finally(() => { this.mrun = null; this.me = performance.now(); }); }
  masterWant() {
    const { keys, xy, thr, dep, shi } = this.mw, last = keys.filter((k) => BUF.has(k)).pop(), harm = last === 14 || last === 16;
    return { m: keys.reduce((a, k) => a | 1 << k, 0), on: !!(keys.length || xy || thr), harm, to: [xy?.[0] || 0, xy?.[1] || 0, thr || 0, last === undefined ? 0 : harm ? shi : 100 - dep] };
  }
  async masterPump() {
    const s = this.ms ??= { down: false, m: 0, k: [0, 0, 0, 0] };
    for (;;) {
      const { m, on, harm, to } = this.masterWant();
      if (on && !s.down) { while (this.nav) await wait(20); await this.contacts(1, 0); s.down = true; await wait(25); }
      if (m !== s.m) { await this.contacts(1, m); s.m = m; await wait(on ? 6 : 25); continue; }
      if (s.down) {        // (au lâcher : ramenés à 0 d'ici, l'app sait alors toujours où ils sont)
        const i = [0, 1, 2, 3].find((i) => s.k[i] !== to[i]);
        if (i === 3 && !to[3]) { for (let n = 0; n < 2; n++) { await this.enc(EN.K1 + 3, harm ? -60 : 60); await wait(4); } s.k[3] = 0; continue; }   // (en butée : 0 à coup sûr)
        if (i !== undefined) { await this.turn(i, s.k, to[i], i ? 0 : -100, i === 3 && !harm ? -1 : 1); continue; }
      }
      if (!on && s.down) { await this.contacts(0, 0); s.down = false; await wait(30); }
      const w = this.masterWant(); if (w.m === s.m && w.on === s.down && (!s.down || w.to.every((v, i) => v === s.k[i]))) return;
    }
  }
  // l'accélération des potards fausserait un grand tour : un cran à rebours d'abord, le suivant compte alors tel quel
  async turn(i, k, to, min, sg = 1) {
    const d = to > k[i] ? 1 : -1, back = Math.max(min, Math.min(100, k[i] - d));
    await this.enc(EN.K1 + i, -d * sg); await wait(2); k[i] = back; const n = Math.max(-60, Math.min(60, to - back)); await this.enc(EN.K1 + i, n * sg); await wait(2); k[i] = back + n;
  }
  pressed = 0; async until(ok) { if (!this.follow) return true; for (let i = 0; i < 12 && !ok(); i++) await wait(15); return !!ok(); }
  // ouvre la page sur le petit écran : bouton de la famille, SELECT à fond à gauche, puis n crans
  go(fam, page) {
    if (!this.panel || !this.bpmLock || this.mrun || this.ms?.down) return; this.want = [fam, page]; if (this.nav) return;
    this.nav = true;
    (async () => {
      while (this.want) {
        const [f, p] = this.want; this.want = null;
        if (!f) { if (this.loc?.fam !== null || !this.loc) { if (!this.loc) { await this.tap(B.EDIT); await this.enc(EN.SELECT, -40); await wait(35); this.pn = 15; this.sure = true; } await this.tap(B.HOME); } this.loc = { fam: null }; continue; }
        if (!this.slip && this.loc?.fam === f && this.loc.page === p) continue;
        // le miroir renvoie l'appui que le FM-1 a vraiment reçu (pas les crans). S'il manque, on recommence
        const n = detents(f, p, this.eng); let ok = false;
        for (let i = 0; i < 6 && !ok && !(this.want && i); i++) {
          if (i) await wait(120); for (let k = 0; k < 40 && performance.now() - (this.slt || -1e4) < 150; k++) await wait(40);      // SELECT tourne encore : on attend qu'il se pose
          while (this.spins) await wait(6); this.clash = this.slip = false; this.pressed = 0; ok = await this.tap(FAM[f].btn); if (ok) ok = await this.until(() => this.pressed); if (!ok) continue;
          await this.enc(EN.SELECT, -40); await wait(35); if (n) { await this.enc(EN.SELECT, n); await wait(35); } if (this.clash) ok = false;
        }
        this.at({ fam: f, page: p }, ok); if (p.w && this.wins.get(p)) { this.wins.set(p, 0); this.emit("win"); } if (!ok) this.hr = null; this.opened = p.n; if (p.fm) await this.opSync();
      }
    })().catch(() => { this.loc = null; }).finally(() => setTimeout(() => { this.nav = false; this.nt = performance.now(); if (this.slip && !this.want && this.loc?.page) this.want = [this.loc.fam, this.loc.page]; if (this.want) this.go(...this.want); }, 80));
  }
  // --- suivi des boutons du FM-1 (les enregistrements T et K du miroir d'écran)
  async setFollow(on) { if (!this.panel || on === this.follow || this.castFails > 3) return; this.follow = on; await this.link.ask(C.CAST, [on ? 1 : 0]).catch(() => {}); }
  cast(a) {
    if (a.length === 1) { this.castFails++; this.sure = false; this.follow = false; if (this.castFails <= 3) setTimeout(() => this.wantFollow && this.setFollow(true), 500); return; }
    const ty = u32(a, 6) >>> 24, w = u32(a, 11), s = u32(a, 16) | 0;
    const fx = this.mrun || this.ms?.down || performance.now() - (this.me || -1e4) < 150;      // les effets de Punch FX passent par le bouton FX : ni page, ni réglage
    if (ty === 75) { if (fx) return; const r = w & 255; if (this.lb) { this.layer1 = true; if (this.nav) this.clash = true; }      // bouton + potard : une couche, le FM-1 ne change pas de page
      if (this.eu) { const k = r - EN.K1; if (k >= 0 && k < 4) { this.euKnob(k, s); this.emit("knob", { k }); } return; } if (r === EN.PRESETS && this.onStep() && !this.nav) this.hop ? this.hopMoved(s) : this.stepMoved(s); if (this.loc?.page?.fm && !this.nav) { if (r === EN.PRESETS && performance.now() > (this.ours || 0)) this.opSet(this.fop + s); else if (r >= EN.K1) { this.fkt = performance.now(); this.fmLater(); } } if (r === EN.K1 + 1 || r === EN.K1 + 2) this.hk = performance.now(); if (r === EN.K1 && !this.nav && performance.now() > (this.ours || 0)) this.picked(s); if (r === EN.PRESETS && this.loc?.page?.n === 20 && !this.nav && performance.now() > (this.ours || 0)) this.picked(Math.sign(s), r); if (r >= EN.K1 && r < 7 && this.loc?.page?.n === 20 && !this.nav) this.kitLater(); if (r !== EN.SELECT && !this.nav && !this.mrun) this.hist.knob(); if (r >= EN.K1 && r < 7) { this.kt = performance.now(); this.emit("knob", { k: r - EN.K1 }); } else if (r === EN.SELECT) { if (!this.nav) this.stepped(s); else if (!this.mrun) { this.clash = this.slip = true; this.slt = performance.now(); } } }
    if (ty === 67) return this.check(u32(a, 11));
    if (ty !== 84) return;
    const now = performance.now(), b = w & 0x3FFF, up = (this.lb || 0) & ~b, dn = b & ~(this.lb || 0); this.lb = b;
    const k = s & 0x7FFFFFF, kn = k & ~(this.lk || 0); this.lk = k; if (kn && !b && !fx && !this.nav && this.kind() === "glane") this.gridKeys(kn); if (kn && !b && !fx) { this.ktime = performance.now(); this.struck(); clearTimeout(this.kl); this.kl = setTimeout(() => { if (this.kind() === "lane" && this.loc.page.n >= 20 && this.ktime > 0 && !this.nav) this.laneAbs(); }, 150); }
    // FX tenu sur le FM-1 (sa couche d'effets) : l'écran Punch FX le temps qu'il est tenu, et les touches enfoncées
    const fxb = 1 << PANEL_BTN[B.FX]; if (dn & fxb && b === fxb && !fx && !this.nav) { clearTimeout(this.fxt); this.fxt = setTimeout(() => { if (!this.nav && !this.mrun && !this.gone) { this.fxh = true; this.emit("fxhold", { on: true, keys: this.lk }); } }, 290); }
    if (!(b & fxb)) { clearTimeout(this.fxt); if (this.fxh) { this.fxh = false; this.emit("fxhold", { on: false, keys: 0 }); } } else if (this.fxh && !fx) this.emit("fxhold", { on: true, keys: k });
    // les outils de SEQ tenu, joués sur le FM-1 : l'écran les suit aussi
    const eu = this.eu, seq = b >> PANEL_BTN[B.SEQ] & 1, wk = WHITE.findIndex((n) => kn >> n & 1), bk = BLACK.findIndex((n) => kn >> n & 1);
    if (eu && dn & (1 << PANEL_BTN[B.OCTUP] | 1 << PANEL_BTN[B.OCTDN])) { this.dt = now; return this.euEnd(); }
    if (eu?.hand && !seq) { this.dt = 0; return this.euEnd(); }
    if (seq && !fx && kn && (!this.nav || eu)) {
      if (eu && bk >= 0 && eu.lane !== undefined) { eu.lane = this.glane = bk; this.euShow(); this.euRead(); }
      else if (eu && wk === EUCLID) return this.euEnd();
      else if (!eu) { if (bk >= 0 && isDrum(this.t[this.sel].eng)) this.glane = bk; if (wk === EUCLID) this.euHand(); else if (wk >= 0) { clearTimeout(this.tt); this.tt = setTimeout(() => this.reread().catch(() => {}), 120); } }
    }
    if (dn) { this.dt = now; if (!this.nav) this.opened = null; }
    if (up && this.nav && !this.mrun) { if (up & ~this.mine) this.clash = true; else this.pressed++; }      // un doigt sur le FM-1 pendant que l'app change de page : à vérifier
    const lay = this.layer1; if (!b) this.layer1 = false; if (!up || this.nav || fx || lay || now - this.dt > 280 || b) return;      // tenu : une couche, pas une page
    const lab = PANEL_BTN.findIndex((m) => up >> m & 1);
    if (lab === B.HOME) { const again = this.loc?.fam === null; this.loc = { fam: null }; return this.emit("goto", { fam: null, again }); }      // déjà là : le petit écran passe aussi à son autre vue
    const f = Object.keys(FAM).find((k) => FAM[k].btn === lab);
    if (!f) { if (lab === B.SAVE) { this.loc = { fam: "?" }; this.sure = false; this.emit("save"); } return; }
    const v = vis(f, this.eng); if (!v.length) return;
    const same = this.loc?.fam === f, old = this.lastPage?.[f], p = same ? this.after(v) : v.includes(old) ? old : v[0];
    this.pf = f; this.pt0 = now; this.at({ fam: f, page: p }, this.hr !== null && (same ? this.sure : !!old && old === p)); this.emit("goto", this.loc); if (p.fm) this.opSync();
  }
  // la page où l'on est. sure : certaine (l'app l'a ouverte, ou le FM-1 l'a confirmée), et pas seulement déduite
  sure = false; pn = -1; wins = new Map(); at(l, sure) { this.loc = l; this.sure = sure; this.pn = l.page.n; (this.lastPage ??= {})[l.fam] = l.page; if (l.page.fm) this.fw[l.page.n] = l.page.win; }
  // le bouton de la famille passe à la page suivante : une page à fenêtres se rouvre sur celle qu'on y avait laissée
  after(v) { const n = this.loc.page.n; let i = v.indexOf(this.loc.page); do i = (i + 1) % v.length; while (v[i].n === n && v.some((p) => p.n !== n)); return this.winOf(v[i]); }
  winOf(p) { return p.fm ? FAM.EDIT.pages.find((q) => q.n === p.n && q.win === this.fw[p.n]) : p; }
  // un potard vient de changer le réglage x : la page du FM-1 est forcément la sienne (rattrape un cran de SELECT manqué)
  turned(fam, x) {
    const l = FAM[fam].pages, has = (p) => idsOf(p, this).includes(x), i = this.loc?.page && has(this.loc.page) ? l.indexOf(this.loc.page) : l.findIndex(has); if (i < 0 || this.nav || performance.now() - (this.kt || -1e4) > 150 || performance.now() - (this.st || -1e4) < 400) return -1;
    if (l[i] !== this.loc?.page) { this.hr = null; this.at({ fam, page: l[i] }, false); } return i;
  }
  stepped(s) {
    let past = false; this.st = performance.now(); this.opened = null;
    const f = this.loc?.fam; if (!f || !FAM[f]) return; const v = vis(f, this.eng), d = Math.sign(s); let i = v.indexOf(this.loc.page);
    for (let n = Math.abs(s); n; n--) {                 // une page à fenêtres les fait défiler avant de laisser la place
      const w = (this.wins.get(v[i]) || 0) + d; if (v[i]?.w && w >= 0 && w < v[i].w) { this.wins.set(v[i], w); this.emit("win"); continue; }
      if (!v[i + d]) { past = true; break; } i += d; if (v[i].w) this.wins.set(v[i], d > 0 ? 0 : v[i].w - 1);
    }
    if (v[i] !== this.loc.page && v[i]) { this.at({ fam: f, page: v[i] }, this.sure && this.hr !== null); this.emit("goto", this.loc); if (v[i].fm) this.opSync(); }
    if (past) this.emit("past", { f, d });
  }

  // la fenêtre w de la page p, au doigt : SELECT tourne d'autant
  winTo(p, w) { const d = w - (this.wins.get(p) || 0); if (!d || !this.panel || this.nav || this.loc?.page !== p) return; this.wins.set(p, w); this.spin(() => this.enc(EN.SELECT, d)).catch(() => {}); this.emit("win"); }
  // --- le kit de DRUM-X, un pour tout le projet. Le FM-1 n'annonce pas ses changements : relu après un potard
  kit = null; ka = -1e4; kq = null;
  async readKit() { const l = []; for (let i = 0; i < 8; i++) l.push([...await this.link.ask(74, [i], { key: "kit" + i })].slice(0, 16)); this.kit = l; this.emit("kit"); }
  kitPut(i, v) { const l = this.lane, k = this.kit?.[l]; if (!k) return; const d = KDSC[i]; k[i] = Math.max(d.min, Math.min(d.max, Math.round(v))); this.ka = performance.now(); this.emit("kit"); return this.link.ask(75, k, { key: "kitp" + l }).catch(() => {}); }
  kitLater() { this.kq ||= setTimeout(async () => { this.kq = null; if (performance.now() - this.ka < 300 || !this.kit) return; const l = this.lane; try { this.kit[l] = [...await this.link.ask(74, [l], { key: "kit" + l })].slice(0, 16); this.emit("kit"); } catch { /* câble */ } }, 60); }
  // --- SLICES : la tranche que tient le potard 1 (la dernière place est END). slN : combien il y en a, dit par le dessin
  slice = 0; slN = 16; slSet(v) { v = Math.max(0, Math.min(this.slN, v)); if (v !== this.slice) { this.slice = v; this.emit("slice"); } }
  async sliceTo(v) { this.slSet(v); if (!this.panel || this.nav || this.loc?.page?.n !== 22) return; await this.spin(async () => { await this.enc(EN.K1, -40); await wait(6); if (this.slice) await this.enc(EN.K1, this.slice); }, () => this.loc?.page?.n === 22).catch(() => {}); }

  // --- la page, confirmée par le FM-1. Une fois par seconde, le miroir d'écran envoie une empreinte (cast.c cast_hash) :
  // (piste | page << 4 | accueil << 12 | menu << 14 | couche << 16 | pas << 24) * 31^7 + le reste, qui ne dépend que de la
  // musique. Tant qu'elle n'a pas changé, la différence avec une empreinte prise sur une page connue donne la page exacte.
  // changer de piste remet le curseur du FM-1 au pas 1 (ui.c track_select)
  toTrack(t) { if (t !== this.sel) { this.sel = t; this.cur = 0; this.hr = null; } }
  hr = null; cur = 0;                         // hr : ce reste. cur : le pas choisi sur le FM-1 (NOTES, FEEL)
  check(h) {
    if (this.nav || this.mrun || this.ms?.down || this.tooling || !/2\.8/.test(this.version)) return; const now = performance.now(), idle = now - Math.max(this.nt || 0, this.dt || 0, this.st || 0, this.kt || 0, this.kt2 || 0);
    if (idle < 350) return;      // une empreinte prise juste avant un geste montre encore l'ancienne page
    if (this.hr !== null) {
      const x = Math.imul(h - this.hr | 0, INV) >>> 0, n = x >>> 4 & 255, home = x >>> 12 & 3, menu = x >>> 14 & 3, layer = x >>> 16 & 255;
      if ((x & 15) === this.sel && n < NPAGES && home < 2 && menu < 3 && layer < 16 && x >>> 24 < 64) {
        if (x >>> 24 >= Math.max(1, this.t[this.sel].p[P.SLEN])) this.hr = null; else if (!menu && !layer) this.truth(n, !!home, x >>> 24);
        return;
      }
    }
    // plus de référence, et une page seulement déduite : la rouvrir met les deux écrans d'accord
    if (!this.sure && this.loc?.page && idle > 900 && this.follow) { this.hr = null; const l = this.loc; this.loc = { fam: "?" }; return this.go(l.fam, l.page); }
    this.hr = null; if (!this.sure || this.pn < 0 || !this.loc || this.loc.fam === "?" || this.loc.page && !vis(this.loc.fam, this.eng).includes(this.loc.page) || now - Math.max(this.dt || 0, this.st || 0, this.kt || 0, this.kt2 || 0) < 400) return;
    this.hr = h - Math.imul(this.sel | this.pn << 4 | (this.loc.fam === null) << 12 | this.cur << 24, M7) | 0;
  }
  truth(n, home, cur) {
    const l = pageNo(n); if (l && !home && !vis(l.fam, this.eng).includes(l.page)) { this.hr = null; this.sure = false; return; }
    // de même pour la page que l'app vient d'ouvrir : si l'empreinte dit autre chose, on repart de zéro
    const o = this.opened; this.opened = null; if (o != null && this.loc?.page?.n === o && (home || n !== o)) { this.hr = null; this.sure = false; return; }
    // le bouton qu'on vient d'enfoncer sur le FM-1 dit la famille à coup sûr : une empreinte qui la contredit part d'une mauvaise référence
    if (this.pf && this.pf === this.loc?.fam && (home || l?.fam !== this.pf) && performance.now() - this.pt0 < 2500) { this.hr = null; this.sure = false; this.pf = null; return; } this.pf = null;
    this.checked = (this.checked || 0) + 1; this.sure = true; this.pn = n;
    if (cur !== this.cur) { this.cur = cur; this.emit("cursor", cur); }
    if (home) { if (this.loc?.fam === null) return; this.loc = { fam: null }; return this.emit("goto", this.loc); }
    if (!l) { this.loc = { fam: "?" }; return; }
    if (this.loc?.page?.n === n) return; l.page = this.winOf(l.page); this.at(l, true); this.emit("goto", l); if (l.page.fm) this.opSync();
  }

  // --- le pas choisi sur NOTES et FEEL (potard PRESETS), dans les deux sens
  onStep() { const n = this.loc?.page?.n; return n === 42 || n === 43; }
  // le pas i ne fait que prolonger une note (ui.c step_tie, sauf tie_alone) ; first(i) : le pas où elle commence
  goesOn(i) {
    const S = this.steps[this.sel], n = Math.max(1, this.t[this.sel].p[P.SLEN]), s = S[i]; if (!s) return false;
    if (s.time === 0) return s.notes.length > 0 && !s.hit && (s.more[5] || 0) === (1 << s.notes.length) - 1; if (s.time !== 1) return false;
    let k = i, m = 0; while (m++ < n && S[k]?.time === 1) k = (k + n - 1) % n; return S[k]?.time === 0 && (S[k].notes.length > 0 || S[k].hit > 0);
  }
  first(i) { while (i > 0 && this.goesOn(i)) i--; return i; }
  // la règle du FM-1 (ui_input.c cursor_turn) : on s'arrête au début d'une note, ou après sa fin
  stepMoved(s) {
    const n = Math.max(1, this.t[this.sel].p[P.SLEN]); let c = ((this.cur + s) % n + n) % n;
    if (this.goesOn(c)) { if (s < 0) c = this.first(c); else { while (c < n && this.goesOn(c)) c++; c %= n; } }
    if (c !== this.cur) { this.cur = c; this.emit("cursor", c); }
  }
  // de note en note : le FM-1 a déjà avancé d'un pas, l'app l'emmène jusqu'à la note suivante. Sur une batterie, les coups de la voie choisie
  hop = false; ht = [0, -1e4];
  hopMoved(s) {
    const S = this.steps[this.sel], L = Math.max(1, this.t[this.sel].p[P.SLEN]), kit = isDrum(this.t[this.sel].eng), now = performance.now(), all = [], own = [];
    for (let i = 0; i < L; i++) { const x = S[i]; if (!x || x.time || !(x.notes.length || x.hit)) continue; all.push(i); if (x.hit >> this.glane & 1 || x.notes.some((n) => laneOf(n) === this.glane)) own.push(i); }
    const l = kit && own.length ? own : all; if (!l.length) return this.stepMoved(s);
    let c = now - this.ht[1] < 500 ? this.ht[0] : this.cur; for (let k = Math.abs(s); k; k--) c = s > 0 ? l.find((i) => i > c) ?? l[0] : l.findLast((i) => i < c) ?? l.at(-1);
    const e = this.emit; this.emit = () => {}; try { this.stepMoved(s); } finally { this.emit = e; } this.ht = [c, now]; this.cursorTo(c); this.emit("cursor", c);
  }
  stepSeen(i) { this.seen ??= new Set(); this.seen.add(i); clearTimeout(this.seenT); this.seenT = setTimeout(() => { const l = this.seen; this.seen = null; if (this.onStep() && performance.now() - (this.kt || -1e4) < 400 && !l.has(this.cur)) { this.cur = Math.min(...l); this.hr = null; this.emit("cursor", this.cur); } }, 60); }
  // met le FM-1 sur le pas i. Il ne renvoie rien pour un tour demandé d'ici : cur suit tout de suite. Rend le pas choisi
  cursorTo(i) { i = this.first(i); this.cw = { i, t: this.sel }; if (!this.crun) this.crun = this.cursorRun().catch(() => {}).finally(() => { this.crun = null; }); return i; }
  async cursorRun() {
    while (this.cw) {
      for (let k = 0; k < 60 && (this.nav || !this.onStep() || !this.sure); k++) await wait(30);
      const { i, t } = this.cw; this.cw = null; if (!this.panel || !this.sure || !this.onStep() || this.nav || t !== this.sel || i === this.cur) continue;
      const d = i - this.cur; this.cur = i; this.hr = null; this.kt2 = performance.now(); await this.enc(EN.PRESETS, d);
    }
  }

  // --- la voie (Voies, Mix voies) et la liaison (MOD) que le potard 1 choisit
  // glane : la voie de la grille (NOTES). Sur DRUM, c'est la même que celle de LANES
  lane = 0; route = 0; glane = 0; gsure = false;
  kind() { const n = this.loc?.page?.n; return n === 42 && [10, 14].includes(this.t[this.sel].eng) ? "glane" : n === 4 ? "route" : n === 19 || n === 20 || n === 21 ? "lane" : null; }
  // sur SOUND, la voie est au potard PRESETS ; le potard 1 y règle le son
  picked(s, r = EN.K1) { const n = this.loc?.page?.n, k = this.kind(); if (n === 22) return this.slSet(this.slice + s); if ((n === 20) !== (r === EN.PRESETS)) return; if (k) this.pickSet(k, k === "lane" ? this.lane + s : this[k] + Math.sign(s)); }
  pickSet(k, v) { v = Math.max(0, Math.min(k === "route" ? ROUTES.length - 1 : 7, v)); if (v !== this[k]) { this[k] = v; const o = k === "lane" ? "glane" : "lane"; if (k !== "route" && this.t[this.sel].eng === 10) this[o] = v; this.emit(k === "glane" ? "glane" : "page"); } }
  // le FM-1 change un réglage d'une autre voie ou liaison que celle affichée : c'est la sienne qui compte
  pickSeen(x) {
    const k = this.kind(); if (!k || k === "glane" || idsOf(this.loc.page, this).includes(x)) return;
    if (k === "lane") { const a = Object.values(LANE).find((a) => x >= a && x < a + 8); if (a) this.pickSet(k, x - a); } else { const r = ROUTES.findIndex((r) => r.length > 1 ? r[2] === x : x >= r[0] && x < r[0] + 3); if (r >= 0) this.pickSet(k, r); }
  }
  // les touches du clavier sur la grille d'une batterie (ui_input.c grid_keys) : noires, la voie puis les pages ; blanches, le pas
  gridKeys(m) {
    let w = 0, n = 0; const L = Math.max(1, this.t[this.sel].p[P.SLEN]), to = (c) => { if (c < L && c !== this.cur) { this.cur = c; this.hr = null; this.emit("cursor", c); } };
    for (let i = 0; i < 27; i++) {
      const black = 0x54A >> (i + 5) % 12 & 1, p = black ? n++ : w++; if (!(m >> i & 1)) continue;
      if (!black) to((this.cur >> 4) * 16 + p); else if (p < 8) { this.gsure = true; this.pickSet("glane", p); }
      else if (p > 8) { const q = Math.ceil(L / 16); if (q > 1) to(Math.min(L - 1, ((this.cur >> 4) + (p === 10 ? 1 : q - 1)) % q * 16 + this.cur % 16)); }
    }
  }
  // la voie du FM-1 est inconnue en arrivant : la mettre une fois sur celle du téléphone
  laneSync() { if (!this.gsure && this.sure && !this.nav && this.kind() === "glane") this.pickTo("glane", this.glane).catch(() => {}); }
  // la voie de Voies et Mix voies : toujours repartir de la première, le FM-1 a pu en changer sans le dire (touche jouée, grille)
  lsure = {}; lwant = false; note = [-1, -1e4]; ktime = -1e4;
  async laneAbs() {
    this.lwant = true; if (this.lrunning) return; this.lrunning = true;
    try { while (this.lwant && !this.gone) { this.lwant = false; await wait(0); for (let i = 0; i < 40 && (this.nav || !this.sure); i++) await wait(30); if (this.nav || !this.sure || this.kind() !== "lane" || !this.panel) break; const v = this.lane; this.ours = performance.now() + 400; await this.spin(async () => { if (this.loc?.page?.n === 20) { for (let i = 0; i < 7; i++) { await this.enc(EN.PRESETS, -1); await wait(6); } for (let i = 0; i < v; i++) { await this.enc(EN.PRESETS, 1); await wait(6); } } else { await this.enc(EN.K1, -8); await wait(6); if (v) await this.enc(EN.K1, v); } }, () => this.kind() === "lane"); if (this.kind() !== "lane") break; this.lsure[this.t[this.sel].eng] = true; await wait(30); } } catch { /* câble */ } finally { this.lrunning = false; }
  }
  laneOnce() { if (this.kind() === "lane" && !this.lsure[this.t[this.sel].eng]) this.laneAbs(); }
  // une touche du clavier choisit la voie qu'elle joue, si le FM-1 envoie ses notes en MIDI. Mix voies le fait seul, Voies non.
  // Sans ces notes, l'app ne sait pas laquelle : elle remet alors le FM-1 sur la voie affichée, pour que les potards ne la quittent pas
  // l'arpège tel qu'il sonne (NOTES OUT ALL : la piste n sur le canal n) ; un silence, et c'est un nouvel accord
  heard = Array.from({ length: 6 }, () => ({ g: [], at: 0, known: null }));
  rung = Array.from({ length: 6 }, () => ({ at: -1e4, ns: [] }));      // les dernières notes sorties ensemble, un accord égrené compris
  hear(t, n) {
    const h = this.heard[t], now = performance.now(); if (h) { const s = this.rung[t]; if (now - s.at > 130) s.ns = [n]; else if (!s.ns.includes(n)) s.ns.push(n); s.at = now; this.last = n; this.emit("rung", t); }
    if (!h || !this.t[t]?.p[P.AMODE]) return; if (this.playing && this.steps[t][this.head[t]]?.time === 0 && this.steps[t][this.head[t]].notes.includes(n)) return;
    const per = [24, 12, 6, 3, 8, 4, 48, 96, 192, 384][this.t[t].p[P.ARATE]] / 24 * 60000 / this.g[0]; if (now - h.at < 12 && h.g.length) { if (!h.g.at(-1).includes(n)) h.g.at(-1).push(n); } else { if (now - h.at > Math.max(1200, per * 4)) { h.g = []; h.known = null; } h.g.push([n]); if (h.g.length > 72) h.g.shift(); }
    h.at = now; this.emit("heard", { t, n });
  }
  struck() { const now = performance.now(); if (this.loc?.page?.n === 22 && !this.nav && now - this.note[1] < 120 && now - this.ktime < 120) { const n = this.slN || 1, p = this.t[this.sel].p, j = (this.note[0] - 60 - p[P.ROOT] + p[this.pe + 2]) % n; this.ktime = -1e4; return this.slSet(j < 0 ? j + n : j); } if (this.nav || this.kind() !== "lane" || now - this.note[1] > 120 || now - this.ktime > 120) return; const l = laneOf(this.note[0]); this.ktime = -1e4; if (l === this.lane) return; this.pickSet("lane", l); if (this.loc.page.n === 19) this.laneAbs(); }
  async pickTo(k, v) {
    let d = v - this[k]; const on = this.panel && this.sure && this.kind() === k && !this.nav; this.pickSet(k, v); if (k === "lane") return on ? this.laneAbs() : void (this.lsure[this.t[this.sel].eng] = false); if (k === "glane" && !on) this.gsure = false; if (!on || !d && (k !== "glane" || this.gsure)) return;
    // la page a pu changer entre deux crans : le potard 1 y règle autre chose (LENGTH sur Pattern), s'arrêter là
    const t = this.sel, still = () => this.kind() === k && this.sel === t, one = (n) => this.spin(() => { this.ours = performance.now() + 250; return this.enc(EN.K1, n); }, still).catch(() => {}), left = () => { if (still()) return false; if (k === "glane") this.gsure = false; return true; };
    if (k === "glane" && !this.gsure) { this.gsure = true; for (let i = 0; i < 7; i++) { await one(-1); await wait(20); if (left()) return; } d = v; }      // sa voie de départ est inconnue : repartir de la première
    for (; d; d -= Math.sign(d)) { await one(Math.sign(d)); await wait(30); if (left()) return; }
  }
}
