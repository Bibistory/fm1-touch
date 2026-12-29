// SPDX-License-Identifier: GPL-3.0-only
// La liaison : celle de midi.js, avec un verrou. Une commande hors de la liste permise ne part pas, et tout envoi est noté.
import { Link } from "../midi.js";

export function paires(access) {
  const outs = [...access.outputs.values()].filter((o) => o.state !== "disconnected"), r = [];
  for (const i of access.inputs.values()) { const o = outs.find((x) => x.name === i.name); if (o && i.state !== "disconnected") r.push([i, o]); }
  const n = (p) => /fm-?1|felucca|fmini|obervave|coral/i.test(p[0].name || "") ? 0 : 1; return r.sort((a, b) => n(a) - n(b));
}

const INFO = 1;
export class Lien extends Link {
  constructor(i, o, on) {
    const journal = [], out = { name: o.name, send: (d) => { journal.push(Array.from(d)); if (journal.length > 4000) journal.splice(0, 1000); o.send(d); } };
    super(i, out, { push() {}, ...on }); this.journal = journal; this.permis = new Set([INFO]); this.brut = null;
    const f = i.onmidimessage; i.onmidimessage = (e) => { if (this.brut?.(e.data)) return; f(e); };
  }
  ask(cmd, args, o) { return this.permis.has(cmd) ? super.ask(cmd, args, o) : Promise.reject(new Error(`commande ${cmd} hors de la fiche`)); }
  // une question d'une autre famille : octets entre F0 et F7, et le début attendu de la réponse
  hello(octets, debut, timeout = 500) {
    return new Promise((ok) => {
      const fin = (v) => { clearTimeout(tm); this.brut = null; ok(v); }, tm = setTimeout(() => fin(null), timeout);
      this.brut = (d) => { if (d[0] !== 0xF0 || !debut.every((b, k) => d[k + 1] === b)) return false; fin(d.subarray(1 + debut.length, d.length - 1)); return true; };
      this.output.send([0xF0, ...octets, 0xF7]);
    });
  }
  cc(canal, n, v) { this.output.send([0xB0 | canal & 15, n & 127, v & 127]); }
}
