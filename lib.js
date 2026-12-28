// SPDX-License-Identifier: GPL-3.0-only
// La bibliothèque du téléphone : un morceau entier, notes comprises, figé hors du FM-1.
// Le morceau en cours est l'objet 0 de la sauvegarde de Skiff (« SKF4 »), ses motifs sont dans les objets 16 à 31, quatre par objet.
// À l'ouverture, les motifs vont dans des places libres du FM-1 et la liste du morceau est réécrite pour les suivre :
// les quatre projets et leurs notes ne bougent pas. Protocole et codage d'après web/fm1backup.js (Skiff, Copyright (C) 2026 Leo Kuroshita, GPL-3.0-only).
import { C } from "./midi.js";
const SONG = 2560, ENT = 10, NENT = 96, NAME = SONG - 16, REC = 888, PER = 4, CH = 256, FORMAT = "fm1-tactile-morceau";
const u5 = (n) => Array.from({ length: 5 }, (_, i) => n >>> i * 7 & (i === 4 ? 15 : 127)), r5 = (a, o) => (a[o] | a[o + 1] << 7 | a[o + 2] << 14 | a[o + 3] << 21 | a[o + 4] << 28) >>> 0;
const pack = (b) => { const a = []; for (let o = 0; o < b.length; o += 7) { const c = b.subarray(o, o + 7); a.push(c.reduce((m, x, i) => m | x >>> 7 << i, 0), ...Array.from(c, (x) => x & 127)); } return a; };
const unpack = (a, n) => { const b = new Uint8Array(n); let i = 0, j = 0; while (j < n) { const m = a[i++]; for (let k = 0; k < 7 && j < n; k++) b[j++] = a[i++] | (m >> k & 1) << 7; } if (i !== a.length) throw new Error("taille"); return b; };
const crc = (b) => { let c = -1; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } return ~c >>> 0; };
const fnv = (b) => { let s = 0x811C9DC5; for (const x of b) s = Math.imul(s ^ x, 16777619); return s >>> 0; };
const u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
const goodSong = (b) => b.length === SONG && u32(b, 0) === 0x534B4634 && u32(b, 4) === SONG && b[8] === 1 && u32(b, SONG - 4) === fnv(b.subarray(0, SONG - 4));
const refs = (b) => [...new Set(Array.from({ length: NENT }, (_, i) => b[ENT + 4 * i]).filter((x) => x >= 1 && x <= 64).map((x) => x - 1))];
const same = (a, b) => a.every((x, i) => x === b[i]);
export const nameOf = (b) => String.fromCharCode(...b.subarray(NAME, NAME + 12)).replace(/\0.*/s, "").trim();

async function list(dev) {
  await dev.halt(); const a = await dev.link.ask(C.BKLIST, [], { timeout: 4000 }); if (a[1]) throw new Error("liste " + a[1]);
  const m = new Map(); for (let i = 0; i < a[2]; i++) { const p = 3 + 11 * i; m.set(a[p], { len: r5(a, p + 1), crc: r5(a, p + 6) }); } return m;
}
async function read(dev, m, id) {
  const o = m.get(id), b = new Uint8Array(o?.len || 0);
  for (let i = 0; i < b.length; i += CH) { const n = Math.min(CH, b.length - i), a = await dev.link.ask(C.BKGET, [id, ...u5(i), n & 127, n >> 7], { timeout: 1500 }); if (a[0] !== id || a[1] || r5(a, 2) !== i) throw new Error("lecture " + a[1]); b.set(unpack(a.slice(9), n), i); }
  if (b.length && crc(b) !== o.crc) throw new Error("contrôle"); return b;
}
async function write(dev, id, b) {
  const put = async (x) => { const a = await dev.link.ask(C.BKPUT, x, { timeout: 6000, retries: 0 }); if (a[2]) throw new Error("écriture " + a[2]); };
  await put([0, id, ...u5(b.length), ...u5(crc(b))]);
  try { for (let i = 0; i < b.length; i += CH) await put([1, id, ...u5(i), ...pack(b.subarray(i, i + CH))]); await put([2, id]); } catch (e) { await dev.link.ask(C.BKPUT, [3, id]).catch(() => {}); throw e; }
}
// le FM-1 -> une copie
export async function take(dev, name) {
  dev.hist.busy = true;
  try {
    const m = await list(dev), song = await read(dev, m, 0); if (!goodSong(song)) throw new Error("format");
    const ch = new Map(), pats = []; for (const id of refs(song)) { const c = id >> 2; if (!ch.has(c)) ch.set(c, await read(dev, m, 16 + c)); const b = ch.get(c); pats.push([id, b.length ? b.slice((id & 3) * REC, (id & 3) * REC + REC) : new Uint8Array(REC)]); }
    return { name: name || nameOf(song), date: Date.now(), song, pats };
  } finally { dev.hist.busy = false; }
}
// une copie -> le FM-1. Rend le nombre de places qui manquent (0 : ouvert)
export async function give(dev, r) {
  if (!check(r)) throw new Error("copie abîmée"); dev.hist.busy = true; dev.wrote++;
  try {
    const m = await list(dev), ch = [], to = new Map(), need = [], dirty = new Set(), at = (id) => ch[id >> 2].subarray((id & 3) * REC, (id & 3) * REC + REC);
    for (let c = 0; c < 16; c++) { const b = await read(dev, m, 16 + c); ch.push(b.length ? b : new Uint8Array(REC * PER)); }
    const all = Array.from({ length: 64 }, (_, i) => i), free = all.filter((i) => !at(i)[0]);
    for (const [id, b] of r.pats) { if (!b[0]) { to.set(id, -1); continue; } const k = all.find((i) => at(i)[0] && same(b, at(i))); k === undefined ? need.push([id, b]) : to.set(id, k); }
    // un motif identique, déjà là, sert tel quel s'il n'est à personne d'autre ; sinon les notes du projet voisin suivraient les nôtres
    const own = new Set(); for (let s = 2; s < 6; s++) { const b = await read(dev, m, s); if (b.length === SONG) refs(b).forEach((i) => own.add(i)); }
    for (const [id, k] of [...to]) if (k >= 0 && own.has(k)) { to.delete(id); need.push([id, r.pats.find((p) => p[0] === id)[1]]); }
    if (need.length > free.length) return need.length - free.length;
    for (const [id, b] of need) { const k = free.shift(); at(k).set(b); to.set(id, k); dirty.add(k >> 2); }
    const song = r.song.slice(); for (let i = 0; i < NENT; i++) { const o = ENT + 4 * i, x = song[o]; if (x >= 1 && x <= 64) { const k = to.get(x - 1); if (k < 0) song.fill(0, o, o + 4); else song[o] = k + 1; } }
    song.fill(0, NAME, NAME + 12); [...r.name.slice(0, 12)].forEach((c, i) => { song[NAME + i] = c.charCodeAt(0) & 127; }); const h = fnv(song.subarray(0, SONG - 4)); for (let i = 0; i < 4; i++) song[SONG - 4 + i] = h >>> 8 * i;
    for (const c of dirty) await write(dev, 16 + c, ch[c]); await write(dev, 0, song);
  } finally { dev.hist.busy = false; }
  await new Promise((ok) => setTimeout(ok, 250)); await dev.projRead(); await dev.fresh(); return 0;
}
export const check = (r) => !!r && typeof r.name === "string" && r.song instanceof Uint8Array && goodSong(r.song) && Array.isArray(r.pats) && r.pats.every(([i, b]) => i >= 0 && i < 64 && b instanceof Uint8Array && b.length === REC) && refs(r.song).every((i) => r.pats.some((p) => p[0] === i));

// --- le rangement : IndexedDB, et des fichiers pour les mettre à l'abri
const open = () => new Promise((ok, ko) => { const q = indexedDB.open("fm1-morceaux", 1); q.onupgradeneeded = () => q.result.createObjectStore("m", { keyPath: "id", autoIncrement: true }); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
const tx = async (mode, f) => { const d = await open(); try { return await new Promise((ok, ko) => { const t = d.transaction("m", mode), q = f(t.objectStore("m")); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => ko(t.error); }); } finally { d.close(); } };
export const all = () => tx("readonly", (s) => s.getAll()).then((l) => l.sort((a, b) => b.date - a.date));
export const keep = (r) => { navigator.storage?.persist?.().catch(() => {}); return tx("readwrite", (s) => s.put(r)); };
export const drop = (id) => tx("readwrite", (s) => s.delete(id));
const b64 = (b) => { let s = ""; for (const x of b) s += String.fromCharCode(x); return btoa(s); }, un = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const toFile = (r) => JSON.stringify({ format: FORMAT, version: 1, name: r.name, date: r.date, song: b64(r.song), pats: r.pats.map(([i, b]) => [i, b64(b)]) });
export function fromFile(t) { const o = JSON.parse(t); if (o.format !== FORMAT || o.version !== 1) throw new Error("format"); const r = { name: String(o.name).replace(/[^\x20-\x7e]/g, "").slice(0, 12), date: +o.date || Date.now(), song: un(o.song), pats: o.pats.map(([i, s]) => [i, un(s)]) }; if (!check(r)) throw new Error("abîmé"); return r; }
