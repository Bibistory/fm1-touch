// SPDX-License-Identifier: GPL-3.0-only
// Punch FX, onglet Combos : un bouton tenu change plusieurs pistes d'un coup, et rend tout au lâcher.
// Un combo : { n : son nom, t : par piste, { fx : ses effets, v : les voix de batterie coupées, un bit chacune } }
import { FX, LANE, P, isDrum } from "./skiff.js";
import { ib, ico } from "./icons.js";
const KEY = "fm1-combos", N = 6;
const LIST = [["mute", "Couper"], ["filtre", "Passe-bas"], ["haut", "Passe-haut"], ["crush", "Bitcrush"], ["disto", "Disto"], ["echo", "Écho"], ["reverb", "Reverb"], ["stutter", "Stutter"], ["gate", "Gate"]];
const ONE = [["filtre", "haut", "crush"], ["stutter", "gate"]];          // ceux qui se partagent une même place sur la piste
const VOX = ["Kick", "Snare", "Clap", "Hat f.", "Hat o.", "Tom", "Rim", "Bell"];
export const none = () => ({ fx: [], v: 0 }), empty = (c) => !c || !c.t.some((x) => x.fx.length || x.v);
let all = null; export const st = { tab: 0, mod: false, ed: -1, vox: -1 };

// les premiers combos, d'après les pistes telles qu'elles sont : batteries d'un côté, le reste de l'autre
function first(dev) {
  const d = dev.t.map((t) => isDrum(t.eng)), mk = (n, dr, sy) => ({ n, t: d.map((x, i) => ({ ...none(), ...(x ? dr : typeof sy === "function" ? sy(i) : sy) })) });
  return [mk("Sans basses", { v: 1 }, (i) => i === 1 ? { fx: ["mute"] } : {}), mk("Sous l'eau", { fx: ["filtre"] }, { fx: ["filtre"] }), mk("Batterie seule", {}, { fx: ["mute"] }), mk("Tout en écho", { fx: ["mute"] }, { fx: ["echo"] }), mk("Montée", { fx: ["haut"] }, { fx: ["haut", "reverb"] }), mk("Hachoir", { fx: ["stutter"] }, { fx: ["gate"] })];
}
export const good = (a) => Array.isArray(a) && a.length >= N && a.length <= 8 && a.every((c) => c === null || typeof c?.n === "string" && c.t?.length === 6 && c.t.every((x) => Array.isArray(x.fx) && x.fx.every((f) => LIST.some((l) => l[0] === f)) && Number.isInteger(x.v)));
const load = (dev) => { if (all) return; try { const a = JSON.parse(localStorage.getItem(KEY)); if (good(a)) all = a; } catch { /* rien d'enregistré */ }
  // de huit cases à six : les vides partent, puis les combos d'origine jamais retouchés ; ceux à soi restent tous
  if (all?.length > N) { const o = JSON.stringify, d = first(dev); for (let k = all.length - 1; k >= 0 && all.length > N; k--) if (!all[k]) all.splice(k, 1); for (let k = all.length - 1; k >= 0 && all.length > N; k--) if (d.some((c) => c.n === all[k].n && o(c.t) === o(all[k].t))) all.splice(k, 1); }
  all ??= first(dev); };
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* mode privé */ } };

// ce que le combo règle sur une piste, à la dose a. Une piste qui n'est plus une batterie ignore les voix
export const list = (x) => (a, b, en) => [...x.fx.filter((n) => n !== "mute").flatMap((n) => FX[n].f(a, b, en)), ...(isDrum(en.id) ? VOX.flatMap((_, k) => x.v >> k & 1 ? [[LANE.lvl + k, 0]] : []) : []), ...(x.fx.includes("mute") ? [[P.MUTE, 1]] : [])];
const word = (x, drum) => { const v = drum ? VOX.filter((_, k) => x.v >> k & 1) : []; return x.fx.includes("mute") || !v.length ? "Couper" : v.length === 1 ? v[0] : `${v.length} voix`; };

export function buildCombos(Q, J, { dev, el, hold, say, COL, redo }) {
  load(dev); const offs = [];
  const G = el("div", "cbs"), S = el("div", "cw"); S.append(G); Q.append(S);
  all.forEach((c, k) => {
    const b = el("div", "t cb" + (empty(c) ? " nil2" : ""), "<b></b><span></span>"); b.setAttribute("role", "button"); b.children[0].textContent = empty(c) ? "+ Nouveau" : c.n; G.append(b);
    if (!empty(c)) b.children[1].innerHTML = c.t.map((x, i) => x.fx.length || x.v ? `<i style="--c:${COL[i]}">${ico(x.fx.find((f) => f !== "mute") || "mute")}</i>` : "<i class=\"no\"></i>").join("");
    if (st.mod || empty(c)) { b.onclick = () => { st.ed = k; st.vox = -1; redo(); }; return; }
    const name = "combo" + k; offs.push(hold(b, (a) => c.t.forEach((x, i) => { if (x.fx.length || x.v) dev.fx(i, name, a, list(x)); }), () => c.t.forEach((_, i) => dev.fxOff(i, name)), true));
  });
  if (st.ed >= 0) edit(J, all, st.ed, { dev, el, COL, word: "Combo", done: (c, k) => { all[k] = empty(c) ? null : c; keep(); if (!all[k]) say("Combo vide : la case est libre."); }, redo });
  return () => offs.forEach((f) => f());
}
// l'éditeur : une ligne par piste, en face de son bouton
export function edit(J, arr, k, { dev, el, COL, word: W, done: end, redo }) {
  const c = arr[k] ? structuredClone(arr[k]) : { n: `${W} ${k + 1}`, t: Array.from({ length: 6 }, none) }, Z = el("div", "ced"), H = el("form", "svn"), i = el("input"), R = el("div", "cr"); J.append(Z); Z.append(H, R);
  i.maxLength = 16; i.value = c.n; i.autocomplete = "off"; i.spellcheck = false; i.enterKeyHint = "done"; i.setAttribute("aria-label", "Nom"); H.append(i);
  const bt = (n, cl, f) => { const b = el("button", cl, n); b.type = "button"; b.onclick = f; H.append(b); }, out = () => { st.ed = -1; redo(); };
  const done = () => { c.n = i.value.trim() || `${W} ${k + 1}`; st.mod = false; end(c, k); out(); };
  bt("Vider", "", () => { c.t = c.t.map(none); st.vox = -1; draw(); }); bt("Annuler", "", out); bt("Enregistrer", "ok", done); H.onsubmit = (e) => { e.preventDefault(); i.blur(); };
  const draw = () => {
    R.innerHTML = ""; c.t.forEach((x, t) => {
      const r = el("div", "cl"), drum = isDrum(dev.t[t].eng); r.style.setProperty("--c", COL[t]); R.append(r);
      const put = (n, on, f, pic) => { const b = el("button", "", pic ? ib(pic, n) : n); b.setAttribute("aria-pressed", on); b.onclick = () => { f(); draw(); }; r.append(b); };
      if (st.vox === t) {
        put("Tout", x.fx.includes("mute"), () => { const on = x.fx.includes("mute"); x.fx = x.fx.filter((q) => q !== "mute"); x.v = 0; if (!on) x.fx.push("mute"); });
        VOX.forEach((n, q) => put(n, !!(x.v >> q & 1), () => { x.v ^= 1 << q; x.fx = x.fx.filter((z) => z !== "mute"); })); put("OK", false, () => { st.vox = -1; }); r.lastChild.classList.add("ok"); return;
      }
      for (const [f, n] of LIST) if (f === "mute" && drum) put(word(x, true) + " ▸", x.fx.includes(f) || !!x.v, () => { st.vox = t; }, f);
        else put(n, x.fx.includes(f), () => { const on = x.fx.includes(f), g = ONE.find((l) => l.includes(f)) || [f]; x.fx = x.fx.filter((q) => !g.includes(q)); if (!on) x.fx.push(f); }, f);
    });
  }; draw();
}
// la ligne au-dessus : les pistes une par une, les combos, ou les parties du morceau
export function comboBar(Q, { el, redo }) {
  const B = el("div", "tabs jt"); ["Par piste", "Combos", "Live"].forEach((n, i) => { const b = el("button", "", n); b.setAttribute("aria-pressed", st.tab === i); b.onclick = () => { st.tab = i; st.mod = false; st.ed = -1; redo(); }; B.append(b); });
  if (st.tab) { const b = el("button", "md", ib("edit", "Modifier")); b.setAttribute("aria-pressed", st.mod); b.onclick = () => { st.mod = !st.mod; redo(); }; B.append(b); } Q.append(B);
}
