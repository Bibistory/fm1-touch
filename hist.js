// SPDX-License-Identifier: GPL-3.0-only
// Annuler, rétablir. Skiff ne garde que ses outils, ses prises et ses chargements ; ici, tout ce qu'on règle ou pose, au
// doigt comme aux potards. Un geste = une entrée. Hors historique : les effets tenus du mode Jeu, les coupures, les solos.
import { E, G, P, kept } from "./skiff.js";
const MAX = 50, KNOB = 250, SAME = 900, PAT = [P.SLEN, P.SDIV, P.SSWING, P.SGATE, P.DIR];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const sig = (s) => !s || s.time === 2 || s.time === 0 && !s.notes.length && !s.hit ? "" : JSON.stringify([s.time, [...s.notes].sort(), s.hit, s.acc]);
const full = (s) => JSON.stringify([sig(s), sig(s) && [s.vel, s.flags, s.more]]), same = (o) => o.s !== undefined ? full(o.from) === full(o.to) : JSON.stringify(o.from) === JSON.stringify(o.to);
const copy = (s) => s && { ...s, notes: [...s.notes], more: [...s.more] };

export class Hist {
  past = []; next = []; busy = false; g = 0; kt = -1e4; cand = []; pass = new Map();
  constructor(dev) { this.dev = dev; }
  touch() { this.g++; }                      // un nouveau geste commence
  // op : { t, id, from, to } réglage · { t, s, from, to } pas · { t, f, from, to } patch FM6 · { t, m: [pas, id], from, to } automation · { t, on, from, to }
  add(op, key) {
    if (this.busy) return; const now = performance.now(), k = key || "g" + this.g; let e = this.past.at(-1);
    if (!e || e.k !== k || key && now - e.at > SAME) { e = { k, ops: new Map() }; this.push(e); } else this.next = [];
    e.at = now; const i = [op.t, op.id, op.s, op.m, op.on, op.f].join(), o = e.ops.get(i); if (op.id !== undefined && op.t !== undefined) op.eng = this.dev.t[op.t].eng;
    if (o) o.to = op.to; else e.ops.set(i, op); this.dev.emit("hist");
  }
  push(e) { this.past.push(e); if (this.past.length > MAX) this.past.shift(); this.next = []; this.dev.emit("hist"); }
  // un réglage changé sur le FM-1 ne compte que si un potard vient de tourner : l'automation bouge aussi les valeurs
  fromUnit(op) { const k = "k" + op.t + ":" + op.id, now = performance.now(); if (now - this.kt < KNOB) this.add(op, k); else { this.cand = this.cand.filter((c) => now - c[2] < KNOB); this.cand.push([op, k, now]); } }
  knob() { this.kt = performance.now(); for (const [op, k, at] of this.cand) if (this.kt - at < KNOB) this.add(op, k); this.cand = []; }

  // un outil ou une prise : la piste avant et après
  async snap(t) { const d = this.dev, n = d.t[t].p[P.SLEN]; for (let i = 0; i < n; i++) await d.readStep(t, i); return this.now(t); }
  now(t) { const d = this.dev; return { p: PAT.map((id) => d.t[t].p[id]), s: Array.from({ length: 64 }, (_, i) => copy(d.steps[t][i])) }; }
  commit(name, t, a, fw) {
    const b = this.now(t), e = { k: name, name, fw, t, at: 0, ops: new Map() }, put = (o) => { if (!same(o)) e.ops.set(e.ops.size, o); };
    PAT.forEach((id, i) => put({ t, id, from: a.p[i], to: b.p[i], eng: this.dev.t[t].eng })); b.s.forEach((s, i) => { if (s && a.s[i]) put({ t, s: i, from: a.s[i], to: s }); });
    if (e.ops.size) this.push(e);
  }
  // un son chargé. Les essais à la suite sur une piste ne font qu'une entrée : annuler revient au son d'avant la recherche
  sound(t, from, to) {
    if (this.busy) return; const k = "son" + t, is = (a, b) => a.eng === b.eng && a.preset === b.preset && a.slot === b.slot, e = this.past.at(-1);
    if (e?.k === k && is(e.snd.to, from)) { e.snd.to = to; this.next = []; } else if (!is(from, to) || from.p.some((v, i) => !kept(i) && v !== to.p[i]) || from.f && to.f && from.f.some((v, i) => v !== to.f[i]) || (from.m?.ev.length || 0) !== (to.m?.ev.length || 0)) this.push({ k, name: "le son", fw: true, t, at: 0, ops: new Map([[0, { t, from: 0, to: 1 }]]), snd: { from, to } });
    this.dev.emit("hist");
  }
  // les pistes armées pendant la lecture : une prise, du départ à l'arrêt. a : bits des pistes qui enregistrent
  async record(a) {
    for (let t = 0; t < 6; t++) {
      if (a >> t & 1 && !this.pass.has(t)) this.pass.set(t, await this.snap(t));
      else if (!(a >> t & 1) && this.pass.has(t)) await this.close(t);
    }
  }
  async close(t) { const a = this.pass.get(t); this.pass.delete(t); await this.dev.dumpTrack(t); await this.snap(t); this.commit("la prise", t, a); this.dev.emit("mix"); }

  get can() { return [this.past.length > 0 || this.pass.size > 0, this.next.length > 0]; }
  label(e) {
    const d = this.dev, o = [...e.ops.values()].filter((o) => !same(o)), a = o[0] || [...e.ops.values()][0], tr = new Set(o.map((x) => x.t)), on = tr.size === 1 && a.t !== undefined ? `, piste ${a.t + 1}` : "";
    if (e.name) return e.name + on; if (a.s !== undefined) return (o.length > 1 ? o.length + " pas" : "un pas") + on; if (a.m || a.on) return "automation" + on; if (a.f !== undefined) return d.fmLabel(a.f) + on;
    const x = a.t === undefined ? G + a.id : a.id >= d.pe ? E + a.id - d.pe : a.id, n = a.id >= d.pe && a.t !== d.sel ? null : d.dsc(x)?.label; return (n || "un réglage") + (o.length > 1 ? "…" : "") + on;
  }
  // dir -1 annule, 1 rétablit. Rend le texte à afficher
  async step(dir) {
    const d = this.dev; if (this.busy || d.tooling) return null; this.busy = true;
    try {
      if (dir < 0) for (const t of [...this.pass.keys()]) await this.close(t);
      const A = dir < 0 ? this.past : this.next, B = dir < 0 ? this.next : this.past; let e; do e = A.pop(); while (e && [...e.ops.values()].every(same));
      if (!e) return dir < 0 ? "Rien à annuler." : "Rien à rétablir.";
      const w = this.label(e); let done = 0;
      if (e.trk) {
        const [w0, w1] = dir < 0 ? [e.trk.to, e.trk.from] : [e.trk.from, e.trk.to]; if (d.t[e.t].eng === w0.eng && d.t[e.t].preset === w0.preset) { done = 1; await d.putTrack(e.t, w1, w0); }
      } else if (e.snd) {
        const now = d.t[e.t], w0 = dir < 0 ? e.snd.to : e.snd.from, w1 = dir < 0 ? e.snd.from : e.snd.to;
        if (now.eng === w0.eng && now.preset === w0.preset) {
          done = 1; if (dir < 0 && d.undoT === e.t && d.sel === e.t) { await d.undo(); d.user[e.t] = w1.slot; d.lt = performance.now(); await d.refresh(); d.readMotion(e.t).catch(() => {}); }
          if (d.t[e.t].eng !== w1.eng || d.t[e.t].preset !== w1.preset || !done || dir > 0 || d.sel !== e.t || w1.p.some((v, i) => !kept(i) && v !== d.t[e.t].p[i]) || w1.f && d.fm[e.t]?.some((v, i) => v !== w1.f[i])) await d.restore(e.t, w1);
        }
      } else if (dir < 0 && e.fw && d.undoT === e.t && d.sel === e.t) { await d.undo(); done = 1; }          // l'annulation de Skiff rend aussi l'automation
      else {
        const l = [...e.ops.values()].filter((o) => !same(o)); if (dir < 0) l.reverse();
        // un autre motif ou un autre son depuis : ne rien écraser
        for (const o of l) if (o.s !== undefined) { await d.readStep(o.t, o.s); o.ok = sig(d.steps[o.t][o.s]) === sig(dir < 0 ? o.to : o.from); } else if (o.f !== undefined) o.ok = d.t[o.t].eng === 12 && !!d.fm[o.t]; else o.ok = o.id === undefined || o.t === undefined || o.id < d.pe && !(o.id >= P.ITYPE && o.id <= P.IC) || d.t[o.t].eng === o.eng;
        for (const o of l) { if (!o.ok) continue; done++; const v = dir < 0 ? o.from : o.to; if (o.s !== undefined) d.putStep(o.t, o.s, copy(v)); else if (o.f !== undefined) d.fmWrite(o.t, o.f, v); else if (o.m) d.motionSet(o.t, ...o.m, v?.v ?? null, v?.k).catch(() => {}); else if (o.on) d.motionOp(o.t, [1, v]).catch(() => {}); else d.write(o.t, o.id, v); }
        await wait(60);
      }
      if (!done) return `Le son ou le motif a changé depuis : ${w}, laissé tel quel.`;
      B.push(e); return (dir < 0 ? "Annulé : " : "Rétabli : ") + w + ".";
    } finally { this.busy = false; d.emit("hist"); d.emit("mix"); }
  }
}
