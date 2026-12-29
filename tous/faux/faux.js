// SPDX-License-Identifier: GPL-3.0-only
// Essayer sans matériel : le vrai firmware, compilé pour le navigateur, derrière une fausse prise MIDI. Rien ne touche au FM-1.
// OberVave et CoralFlower n'ont pas de version compilée ici : ce sont des bouchons, qui répondent comme eux et ne font pas de son.
export const FAUX = [["sloop", "SLOOP"], ["fmini", "FMini-1"], ["obervave", "OberVave"], ["coralflower", "CoralFlower"], ["felucca", "Felucca"], ["skiff", "Skiff"]];
const RIFF = [48, 55, 60, 63, 67, 63, 60, 55, 46, 53, 58, 62, 65, 62, 58, 53];

function prise(nom, recevoir) {
  const input = { name: nom, id: "faux-in", state: "connected", type: "input", onmidimessage: null }, output = { name: nom, id: "faux-out", state: "connected", type: "output", send: (d) => recevoir(Uint8Array.from(d)) };
  return { inputs: new Map([["i", input]]), outputs: new Map([["o", output]]), onstatechange: null, faux: true, sonore: false, vers: (d) => input.onmidimessage?.({ data: Uint8Array.from(d) }), stop() {} };
}
export async function fauxAcces(id, octets) {
  if (id === "coralflower") { const a = prise("Felucca", (d) => { if (d[4] === 1 && d[2] === 0x46) setTimeout(() => a.vers([0xF0, 0x7D, 0x46, 0x4C, 1, ...txt("CoralFlower 0.9"), 0, 0, 0, 0, 0, 0, 0, 0xF7])); }); return a; }
  if (id === "obervave") { const a = prise("Felucca", (d) => { a.recu.push([...d]); if (d[0] === 0xF0 && d[2] === 0x4F && d[4] === 0) setTimeout(() => a.vers([0xF0, 0x7D, 0x4F, 0x42, 0, 1, 0, 0, ...txt("4.0"), 0xF7])); }); a.recu = []; return a; }
  if (id === "skiff") return import("../../demo/demo.js").then((d) => d.demoAccess()).then((a) => Object.assign(a, { faux: true }));
  const src = octets || await fetch(new URL(`${id}.wasm`, import.meta.url)).then((r) => { if (!r.ok) throw new Error("introuvable"); return r.arrayBuffer(); }), mod = await WebAssembly.compile(src), imp = {}; for (const i of WebAssembly.Module.imports(mod)) (imp[i.module] ??= {})[i.name] = () => 0;
  const x = (await WebAssembly.instantiate(mod, imp)).exports; x._initialize?.(); x.f_boot(); const mem = () => new Uint8Array(x.memory.buffer), file = [];
  const a = prise("Felucca", (d) => { if (d[0] === 0xF0) file.push(d.subarray(1, d.length - 1)); }); let ac = null, at = 0, tas = [], avant = performance.now(), du = 0, riff = -1, tic = 0, tenue = 0;
  const pas = () => {
    const now = performance.now(); du = Math.min(du + (now - avant) * 44.1, 4410); avant = now;
    while (du >= 44) {
      if (file.length && x.f_out_n) { const q = file[0]; mem().set(q, x.f_in()); if (x.f_send(q.length)) file.shift(); }
      const n = x.f_run(44); du -= n; if (riff >= 0 && (tic -= n) <= 0) { if (tenue) x.f_note(0, tenue, 0); tenue = RIFF[riff++ % RIFF.length]; x.f_note(0, tenue, 100); tic = 9800; }
      if (ac) tas.push([new Float32Array(x.memory.buffer, x.f_l(), n).slice(), new Float32Array(x.memory.buffer, x.f_r(), n).slice()]);
      const k = x.f_out_n(); if (k) { const o = mem().slice(x.f_out(), x.f_out() + k); for (let i = 0; i < k;) { const e = o.indexOf(0xF7, i) + 1; if (!e) break; a.vers(o.subarray(i, e)); i = e; } }
    }
    const l = tas.reduce((s, [q]) => s + q.length, 0); if (ac && l >= 880) { const b = ac.createBuffer(2, l, 44100); let i = 0; for (const [g, d] of tas) { b.copyToChannel(g, 0, i); b.copyToChannel(d, 1, i); i += g.length; } tas = []; const s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination); if (at < ac.currentTime + .02) at = ac.currentTime + .08; s.start(at); at += b.duration; }
  };
  const tm = setInterval(pas, 5);
  return Object.assign(a, { x, sonore: true, jouer(on) { if (on) { ac ??= new AudioContext({ sampleRate: 44100 }); ac.resume(); riff = 0; tic = 0; } else { riff = -1; if (tenue) x.f_note(0, tenue, 0); tenue = 0; } }, stop() { clearInterval(tm); if (ac?.state !== "closed") ac?.close(); } });
}
const txt = (s) => [...[...s].map((c) => c.charCodeAt(0)), 0];
