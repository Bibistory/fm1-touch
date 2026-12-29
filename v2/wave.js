// SPDX-License-Identifier: GPL-3.0-only
// Engine, à gauche des potards : la forme du son de la piste, calculée par twin.js. Vive quand une note sonne, estompée au repos.
// Une batterie montre le coup entier, de l'attaque à la fin ; un synthé, quelques périodes de l'onde.
import { COL, E, LNOTE, P, engOf, isKit, laneOf } from "../skiff.js";
import { pack } from "../fm6.js";
const NN = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], LANES = ["Kick", "Snare", "Clap", "Cl hat", "Op hat", "Tom", "Rim", "Bell"], mats = new Map(), lastN = [], down = new Set();
let want = null, W = null, dev, box, cv, cap, sub, raf = 0, img = null, tmr = 0, lane = false, was = "", quiet = true;
const live = () => !!cv?.isConnected, kitOf = () => isKit(dev.t[dev.sel].eng), name = (n) => NN[n % 12] + (Math.floor(n / 12) - 1);
const send = (m) => { W ??= start(); W?.postMessage(m); };
function start() { try { const k = new Worker(new URL("./twin.js", import.meta.url), { type: "module" }); k.onmessage = ({ data }) => { if (data.mat) { mats.set(data.mat, data); if (data.mat === want?.[0]) want[1](data); return; } if (!live() || data.id !== key()) return; img = data; raf ||= requestAnimationFrame(draw); }; k.onerror = () => { if (live()) sub.textContent = "indisponible"; }; return k; } catch { return null; } }
const key = () => dev.sel + ":" + dev.t[dev.sel].eng;
const hitNote = () => lane && engOf(dev.t[dev.sel].eng).lanes ? LNOTE[dev.lane] : lastN[dev.sel] ?? 36, note = () => kitOf() ? hitNote() : lastN[dev.sel] ?? 48;
// le son de la piste vient de changer : tout renvoyer, twin.js ne reprend que ce qui diffère
export function waveSync() {
  if (!live() || tmr) return; tmr = setTimeout(() => {
    tmr = 0; if (!live()) return; const t = dev.sel, r = dev.t[t], p = r.p.slice(); send({ k: "sound", id: key(), eng: r.eng, preset: r.preset, p, hit: kitOf(), note: note(), fm: r.eng === 12 && dev.fm[t] ? [...pack(dev.fm[t])] : null, kit: r.eng === 14 ? dev.kit : null }); quiet = false; words();
  }, 30);
}
// la forme entière du sample de la piste (SAMPLE : à la dernière touche jouée ; SLICE : la boucle), mise de côté une fois calculée
const SEC = { BREAK: 2, PIANO: .75, FUNK: 1.39 };
export function material(f, d = dev) {
  dev = d; const t = d.sel, r = d.t[t], set = r.p[d.pe], nm = d.dsc(E).names[set] ?? "", n = r.eng === 13 ? 60 : lastN[t] ?? 60, k = [r.eng, set, n].join(":"); want = [k, f]; if (mats.has(k)) return f(mats.get(k));
  send({ k: "mat", key: k, eng: r.eng, preset: r.preset, p: r.p.slice(), pe: d.pe, note: n, len: SEC[nm] ?? 1 });
}
export function waveNote({ t, n, v }) {
  if (!dev) return; if (v) lastN[t] = n; if (!live()) { if (!quiet) { quiet = true; down.clear(); W?.postMessage({ k: "stop" }); } return; } if (t !== dev.sel) return;
  if (v) { lastN[t] = n; down.add(n); } else down.delete(n); send({ k: v ? "on" : "off", n, v }); words();
}
function words() {
  const e = dev.t[dev.sel].eng; cap.textContent = dev.engines[e]; const l = [...down].sort((a, b) => a - b);
  sub.textContent = kitOf() ? engOf(e).lanes ? LANES[laneOf(l.at(-1) ?? hitNote())] : "" : l.length ? l.slice(0, 4).map(name).join(" ") : name(note());
}
export function buildWave(A, d, el, byLane) {
  dev = d; lane = byLane; box = el("div", "wave", '<canvas aria-hidden="true"></canvas><b></b><small></small>'); [cv, cap, sub] = box.children; A.append(box); if (was !== key()) { was = key(); img = null; down.clear(); }
  new ResizeObserver(() => { raf ||= requestAnimationFrame(draw); }).observe(box); waveSync(); if (dev.t[dev.sel].eng === 14 && !dev.kit) dev.readKit().catch(() => {}); words();
}
function draw() {
  raf = 0; if (!live()) return; const r = cv.getBoundingClientRect(), q = devicePixelRatio || 1, w = r.width, h = r.height, x = cv.getContext("2d"), m = h / 2; if (w < 20) return; if (cv.width !== Math.round(w * q) || cv.height !== Math.round(h * q)) { cv.width = Math.round(w * q); cv.height = Math.round(h * q); }
  x.setTransform(q, 0, 0, q, 0, 0); x.clearRect(0, 0, w, h); x.fillStyle = "#ffffff38"; x.fillRect(0, m - .5, w, 1); if (!img) return; const c = COL[dev.sel], none = img.peak < .002; box.classList.toggle("none", none);
  if (none) { if (!img.live) sub.textContent = dev.eng.usr || /^USR/i.test(dev.edesc.get(0)?.names[dev.val(2000)] || "") ? "ton sample reste dans le FM-1" : "aucun son"; return; }
  x.globalAlpha = img.live ? 1 : .6; x.fillStyle = x.strokeStyle = c;
  if (img.hit) { const n = img.hit.length, H = m - 4; x.beginPath(); for (let i = 0; i < img.n; i++) x.lineTo(i / (n - 1) * w, m - Math.max(1, Math.sqrt(img.hit[i] / img.peak) * H)); for (let i = img.n - 1; i >= 0; i--) x.lineTo(i / (n - 1) * w, m + Math.max(1, Math.sqrt(img.hit[i] / img.peak) * H)); x.fill(); }
  else { let k = img.ref; for (const v of img.wave) k = Math.max(k, Math.abs(v)); const H = m - 6; x.lineWidth = 3.5; x.lineJoin = "round"; x.beginPath(); img.wave.forEach((v, i) => x.lineTo(i / (img.wave.length - 1) * w, m - v / k * H)); x.stroke(); }
  x.globalAlpha = 1;
}
