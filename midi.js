// SPDX-License-Identifier: GPL-3.0-only
// Liaison SysEx avec Skiff (protocole : web/EDITOR_PROTOCOL.md de illuminus5/skiff).
// Règle du firmware : une seule demande à la fois, la suivante part après la réponse.
export const C = { INFO: 1, SET: 3, PRESET: 8, NAMES: 10, UPLIST: 16, UPGET: 17, UPSTORE: 19, UPLOAD: 20, UPERASE: 21, PROJECT: 9, PROJ: 77, BKLIST: 65, BKGET: 66, BKPUT: 67, DUMP: 4, DESC: 5, WATCH: 22, CHANGED: 23, RELOAD: 24, PING: 25, STEP: 26, TRACK: 27, TDUMP: 29,
  TSTEP: 30, TPARAM: 31, TCHANGED: 32, MOTION: 64, MDESC: 72, MSET: 73, TRANSPORT: 76, POOL: 78, PERFORM: 80, LIST: 82, CAST: 83, FMGET: 68, FMPUT: 69, PANEL: 84 };
const PUSH = new Set([C.CHANGED, C.RELOAD, C.STEP, C.TCHANGED]);
export const v14 = (v) => { const u = Math.max(-8192, Math.min(8191, Math.round(v))) + 8192; return [u & 127, u >> 7]; };
export const rd = (a, i) => (a[i] | a[i + 1] << 7) - 8192;
export const u32 = (a, i) => (a[i] | a[i + 1] << 7 | a[i + 2] << 14 | a[i + 3] << 21 | (a[i + 4] & 15) << 28) >>> 0;
export function str(a, i) { let s = ""; while (i < a.length && a[i]) s += String.fromCharCode(a[i++]); return [s, i + 1]; }

const PORT = /fm-1|felucca|composite|sinco|usb-midi/i;
export function ports(access) {
  const outs = [...access.outputs.values()], r = [];
  for (const i of access.inputs.values()) {
    const o = outs.find((x) => x.name === i.name && x.state !== "disconnected");
    if (o && i.state !== "disconnected") r.push([i, o]);
  }
  const known = r.filter(([i]) => PORT.test(i.name || ""));
  return known.length ? known.sort((a, b) => /felucca/i.test(b[0].name) - /felucca/i.test(a[0].name)) : r;   // (Android renomme parfois)
}

export class Link {
  constructor(input, output, on) {
    Object.assign(this, { input, output, on, q: [], cur: null, closed: false, rtt: 0, lost: 0, last: 0 });
    input.onmidimessage = (e) => this.receive(e.data);
  }
  // key : une demande en attente de même clé est remplacée (la dernière position du doigt gagne)
  ask(cmd, args = [], { key, front, timeout = 400, retries = 1 } = {}) {
    if (this.closed) return Promise.reject(new Error("closed"));
    if (key) { const o = this.q.find((x) => x.key === key); if (o) { o.args = args; return o.p; } }
    const it = { cmd, args, key, timeout, retries };
    it.p = new Promise((a, b) => { it.ok = a; it.ko = b; });
    it.front = !!front; if (front) { const i = this.q.findIndex((x) => !x.front); this.q.splice(i < 0 ? this.q.length : i, 0, it); } else this.q.push(it);      // les pressées gardent leur ordre
    this.pump();
    return it.p;
  }
  pump() { if (!this.cur && !this.closed && this.q.length) { this.cur = this.q.shift(); this.fire(); } }
  fire() {
    const c = this.cur;
    c.t = this.last = performance.now();
    try { this.output.send([0xF0, 0x7D, 0x46, 0x4C, c.cmd, ...c.args, 0xF7]); } catch (e) { return this.done(null, e); }
    c.tm = setTimeout(() => {
      if (this.cur !== c) return;
      this.lost++;
      if (c.retries-- > 0) this.fire(); else this.done(null, new Error("sans réponse (" + c.cmd + ")"));
    }, c.timeout);
  }
  done(v, err) {
    const c = this.cur;
    if (!c) return;
    clearTimeout(c.tm); this.cur = null;
    if (err) c.ko(err); else { this.rtt = this.rtt * .9 + (performance.now() - c.t) * .1; c.ok(v); }
    this.pump();
  }
  receive(d) {
    if (d.length === 1 && d[0] >= 0xF8) return this.on.clock?.(d[0]); if (d[0] >> 4 === 9 && d[2]) return this.on.note?.(d[1], d[0] & 15, d[2]); if (d[0] >> 4 === 8 || d[0] >> 4 === 9) return this.on.off?.(d[1], d[0] & 15);
    if (d.length < 6 || d[0] !== 0xF0 || d[1] !== 0x7D || d[2] !== 0x46 || d[3] !== 0x4C) return;
    const cmd = d[4], a = d.subarray(5, d.length - 1), c = this.cur;
    if (cmd === C.CAST && (a.length === 21 || (a.length === 1 && a[0] === 127))) return this.on.cast?.(a);
    if (PUSH.has(cmd)) return this.on.push(cmd, a);
    if (!c || c.cmd !== cmd) return;
    if ([C.DESC, C.TSTEP, C.TPARAM, C.TDUMP, C.MDESC, C.SET].includes(cmd) && c.args.slice(0, cmd === C.TDUMP || cmd === C.MDESC ? 1 : 2).some((x, i) => a[i] !== x)) return;
    this.done(a);
  }
  close() {
    this.closed = true; this.input.onmidimessage = null;
    const all = [this.cur, ...this.q].filter(Boolean); if (this.cur) clearTimeout(this.cur.tm);
    this.cur = null; this.q = []; all.forEach((x) => x.ko(new Error("closed")));
  }
}
