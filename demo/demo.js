// SPDX-License-Identifier: GPL-3.0-only
// Le FM-1 de démonstration derrière une fausse prise MIDI : l'app ne fait pas la différence.
export async function demoAccess() {
  const inst = await WebAssembly.compileStreaming(fetch(globalThis.FM1_WASM || new URL("demo.wasm", import.meta.url))).then((m) => {
    const imp = {}; for (const i of WebAssembly.Module.imports(m)) (imp[i.module] ??= {})[i.name] = () => 0;
    return WebAssembly.instantiate(m, imp);
  });
  const x = inst.exports; x._initialize?.(); x.demo_boot();
  const mem = () => new Uint8Array(x.memory.buffer), q = [];
  const input = { name: "Felucca", id: "demo-in", state: "connected", type: "input", onmidimessage: null };
  const output = { name: "Felucca", id: "demo-out", state: "connected", type: "output", send(d) { if (!api.unplugged) q.push(Uint8Array.from(d).subarray(1, d.length - 1)); } };
  let ac = null, at = 0, acc = [], last = performance.now(), due = 0;
  // la démo ne sort pas ses notes : les rejouer d'après ses pas, comme le ferait NOTES OUT ALL (sans l'arpège ni les accords)
  const LN = [36, 38, 39, 42, 46, 45, 37, 56], was = Array(6).fill(-1), snd = Array.from({ length: 6 }, () => []), midi = (...d) => { if (!api.unplugged) input.onmidimessage?.({ data: Uint8Array.from(d) }); };
  const notes = () => {
    const on = x.web_playing(); for (let t = 0; t < 6; t++) {
      const i = on ? x.demo_seq(t) : -1; if (i === was[t]) continue; const first = was[t] < 0; was[t] = i; if (first && i > 0) continue; if (i >= 0 && x.demo_step(t, i, 0) === 1) continue;
      for (const n of snd[t]) midi(0x80 | t, n, 0); snd[t] = []; if (i < 0 || x.demo_step(t, i, 0) || x.demo_param(t, 17) || x.demo_param(t, 40)) continue;
      const l = Array.from({ length: x.demo_step(t, i, 1) }, (_, k) => x.demo_step(t, i, 3 + k)), h = x.demo_step(t, i, 2); LN.forEach((n, k) => { if (h >> k & 1) l.push(n); }); for (const n of l) midi(0x90 | t, n, 100); snd[t] = l;
    }
  };
  const run = () => {
    const now = performance.now(); due = Math.min(due + (now - last) * 44.1, 4410); last = now;
    while (due >= 44) {
      if (q.length) { mem().set(q[0], x.demo_in()); if (x.demo_send(q[0].length)) q.shift(); }
      x.demo_run(44); due -= 44;
      if (ac) acc.push([new Float32Array(x.memory.buffer, x.web_out_l(), 44).slice(), new Float32Array(x.memory.buffer, x.web_out_r(), 44).slice()]);
      for (let r; (r = x.demo_rt());) if (!api.unplugged) input.onmidimessage?.({ data: Uint8Array.of(r) });
      notes(); const n = x.demo_out_n();
      if (n && !api.unplugged) { const o = mem().slice(x.demo_out(), x.demo_out() + n); for (let i = 0; i < n;) { const e = o.indexOf(0xF7, i) + 1; if (!e) break; input.onmidimessage?.({ data: o.subarray(i, e) }); i = e; } }
    }
    if (ac && acc.length >= 20) {
      const b = ac.createBuffer(2, acc.length * 44, 44100); acc.forEach(([l, r], i) => { b.copyToChannel(l, 0, i * 44); b.copyToChannel(r, 1, i * 44); }); acc = [];
      const s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination); if (at < ac.currentTime + .02) at = ac.currentTime + .08; s.start(at); at += b.duration;
    }
  };
  const tm = setInterval(run, 5);
  const api = { inputs: new Map([["i", input]]), outputs: new Map([["o", output]]), onstatechange: null, demo: x, unplugged: false,
    sound() { ac ??= new AudioContext({ sampleRate: 44100 }); ac.resume(); }, stop() { clearInterval(tm); ac?.close(); }, title() { const m = mem(); let i = x.demo_title(), s = ""; while (m[i]) s += String.fromCharCode(m[i++]); return s; } };
  return api;
}
