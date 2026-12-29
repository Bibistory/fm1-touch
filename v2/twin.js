// SPDX-License-Identifier: GPL-3.0-only
// Un FM-1 muet, à côté de l'app : le vrai firmware Skiff (demo/demo.wasm) avec le son de la piste choisie. On lui rejoue les notes
// que le FM-1 annonce, et on regarde la forme de ce qu'il calcule. Le son du synthé lui-même n'arrive jamais jusqu'ici.
const FS = 44100, B = 44, HIT = 150, HITS = .7, MUTED = { 0: 110, 17: 0, 27: 0, 28: 0, 34: 0, 35: 0, 36: 0, 39: 0, 40: 0, 45: 0, 81: 0, 92: 0, 135: 0 };      // volume fixe ; ni arpège, ni accords, ni envois, ni ce qui dépend du morceau
let x, eng = -1, snd = null, cur = [], fm = "", kit = "", held = new Map(), tm = 0, last = 0, t0 = 0, ref = .2, rest = null, prev = null, dirty = false, bins = null, nb = 0;
const N = FS * 2, ring = new Float32Array(N); let w = 0;
const ready = (async () => {
  const m = await WebAssembly.compileStreaming(fetch(new URL("../demo/demo.wasm", import.meta.url))), imp = {}; for (const i of WebAssembly.Module.imports(m)) (imp[i.module] ??= {})[i.name] = () => 0;
  x = (await WebAssembly.instantiate(m, imp)).exports; x._initialize?.(); x.demo_boot(); ask(27, [0]);
})();
function ask(cmd, a) { new Uint8Array(x.memory.buffer).set([0x7D, 0x46, 0x4C, cmd, ...a], x.demo_in()); for (let i = 0; i < 9 && !x.demo_send(4 + a.length); i++) x.demo_run(B); x.demo_run(B); x.demo_out_n(); }
const v14 = (v) => [v + 8192 & 127, v + 8192 >> 7];
// un bloc de son dans l'anneau ; rend sa crête
function block() { x.web_render(B); let k = 0; for (const v of new Float32Array(x.memory.buffer, x.web_out_l(), B)) { ring[w++ % N] = v; k = Math.max(k, Math.abs(v)); } return k; }
const on = (n, v) => x.web_midi(0x90, n, v), hush = () => { for (const n of held.keys()) x.web_midi(0x80, n, 0); held.clear(); x.web_midi(0xB0, 120, 0); for (let i = 0; i < 30; i++) block(); };

function load() {
  dirty = false; const s = snd;
  if (s.eng !== eng) { hush(); ask(8, [s.eng, s.preset]); eng = s.eng; cur = []; fm = kit = ""; prev = null; }
  s.p.forEach((v, i) => { v = MUTED[i] ?? v; if (cur[i] !== v) ask(31, [i & 128 ? 64 : 0, i & 127, ...v14(cur[i] = v)]); });
  if (s.fm && fm !== s.fm.join()) { fm = s.fm.join(); ask(69, [0, 0, ...s.fm]); } if (s.kit && kit !== s.kit.join()) { kit = s.kit.join(); s.kit.forEach((l) => ask(75, l)); }
}
// quelques périodes de la note la plus grave, calées sur l'image d'avant pour que l'onde ne défile pas
function shape(end, n) {
  const per = FS / (440 * 2 ** ((n - 69) / 12)), len = per * Math.max(3, Math.ceil(180 / per)), M = 256, at = (p) => { const i = Math.floor(p), f = p - i; return ring[(i + N) % N] * (1 - f) + ring[(i + 1 + N) % N] * f; };
  const take = (s, m) => Float32Array.from({ length: m }, (_, i) => at(s + i / (m - 1) * len)), s0 = end - len - per * 2 - 2; let best = s0, score = -1e9;
  for (let k = 0; k < 96; k++) { const s = s0 + k / 48 * per, c = take(s, 64); let v = 0; if (prev) for (let i = 0; i < 64; i++) v += c[i] * prev[Math.round(i / 63 * 255)]; else for (let i = 0; i < 11; i++) v += c[i] - (i ? 0 : 3 * Math.abs(c[0])); if (v > score) { score = v; best = s; } }
  return prev = take(best, M);
}
// la matière d'un sample ou d'une boucle à découper, d'un bout à l'autre, sans rien de ce que la piste lui fait
function material(m) {
  const p = m.p.slice(), e = m.pe; for (const i of [1, 4, 5, 6, 7, 13, 14, 15, 16, 25, 26, 33, 37, 38, 43, 51, 54, 57, 60, 121]) p[i] = 0; p[2] = p[3] = 127; const slc = m.eng === 13, C = 400, buf = [];
  if (slc) [0, 0, 0, 0, 0, 127, 127].forEach((v, i) => { p[e + 1 + i] = v; }); else [0, 0, 0, 127, 0, 0, 0].forEach((v, i) => { p[e + 1 + i] = v; });
  snd = { ...m, id: m.id, p, fm: null, kit: null }; load(); hush(); const grab = () => { for (let i = 0; i < B; i++) buf.push(ring[(w - B + i + N) % N]); };
  // SLICE : quatre quarts à la suite, chacun de la durée exacte ; SAMPLE : jusqu'au silence
  if (slc) for (let j = 0, q = m.len / 4 * FS; j < 4; j++) { const s = buf.length; on(60 + j, 127); while (buf.length < Math.round(q * (j + 1)) || buf.length === s) { block(); grab(); } hush(); }
  else { on(m.note, 127); let still = 0; while (buf.length < FS * 5 && still < FS * .15) { still = block() < .0015 ? still + B : 0; grab(); } hush(); buf.length = Math.max(B, buf.length - still); }
  const lo = new Float32Array(C), hi = new Float32Array(C); let peak = 0; buf.forEach((v, i) => { const c = Math.floor(i * C / buf.length); lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); peak = Math.max(peak, Math.abs(v)); });
  snd = null; postMessage({ mat: m.key, lo, hi, peak, sec: buf.length / FS });
}
const post = (o) => postMessage({ ...o, id: snd.id });
// au repos : la note est jouée d'une traite, bien plus vite qu'en vrai, et on garde le moment où elle est la plus forte
function still() {
  hush(); if (snd.hit) { strike(snd.note); while (nb < HIT) fill(block()); hush(); return post({ hit: rest = bins.slice(), n: HIT, peak: Math.max(...bins) }); }
  on(snd.note, 100); let top = 0, end = 0, e = 0; for (let i = 1; i <= 1600; i++) { e = Math.max(e, block()); if (i % 40) continue; if (e > top * 1.03) { top = e; end = w; } e = 0; if (i > 400 && w - end > FS * .25) break; }
  prev = null; rest = shape(end || w, snd.note); x.web_midi(0x80, snd.note, 0); hush(); ref = Math.max(...rest.map(Math.abs), .004); post({ wave: rest, peak: top, ref });
}
function strike(n) { bins = new Float32Array(HIT); nb = 0; t0 = w; on(n, 110); }
function fill(k) { const i = Math.floor((w - t0) / (HITS * FS) * HIT); for (; nb < i && nb < HIT; nb++) bins[nb] = k; if (i < HIT) bins[i] = Math.max(bins[i], k); }
function tick() {
  const now = performance.now(); let n = Math.min(Math.round((now - last) * FS / 1000 / B), 60), k = 0; if (n < 1) return; last = now;
  if (dirty) load(); while (n--) { const q = block(); k = Math.max(k, q); if (snd.hit && bins && nb < HIT) fill(q); }
  if (snd.hit) { post({ hit: bins, n: Math.min(HIT, nb + 1), live: 1, peak: Math.max(...bins) }); if (nb >= HIT) halt(); return; }
  const low = Math.min(...(held.size ? held.keys() : [snd.low ?? snd.note])); snd.low = low; if (!held.size && k < .002) { halt(); prev = null; return still(); }
  const o = shape(w, low); post({ wave: o, ref, peak: k, live: 1 });
}
function halt() { clearInterval(tm); tm = 0; held.clear(); } const go = () => { if (!tm) { last = performance.now() - 2; tm = setInterval(tick, 16); } };
let next = null, busy = 0;
onmessage = async ({ data: m }) => {
  await ready;
  if (m.k === "sound") { next = m; if (!busy) busy = setTimeout(() => { busy = 0; const ch = !snd || snd.id !== next.id; if (ch && tm) halt(); snd = { ...next, low: snd?.low }; if (tm) { dirty = true; return; } load(); still(); }, 12); return; }
  if (m.k === "mat") { if (tm) halt(); return material(m); } if (!snd) return; if (m.k === "stop") { halt(); return hush(); }
  if (m.k === "off") { if (held.delete(m.n)) x.web_midi(0x80, m.n, 0); return; }
  if (dirty) load(); if (snd.hit) strike(m.n); else { if (!tm) hush(); held.set(m.n, 1); on(m.n, m.v); } go();
};
