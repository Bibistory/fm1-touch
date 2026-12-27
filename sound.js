// SPDX-License-Identifier: GPL-3.0-only
// Main : le son de la piste. Le type (moteur) en grand, son preset dessous (sur le FM-1, le potard PRESETS les parcourt tous).
// Une flèche passe au voisin, le nom ouvre la liste. S.open : la liste ouverte ("eng", "pre" ou null), gardée d'un son à l'autre.
import { icon } from "./skiff.js";
export function buildSound(p, { dev, el, say, S }) {
  const B = el("div", "snd"), row = (cls, n, hint) => {
    const r = el("div", "sr " + cls, `<button aria-label="${n} précédent">◀</button><button class="sn"><span></span><small>${hint}</small></button><button aria-label="${n} suivant">▶</button>`), [dn, nm, up] = r.children; B.append(r); return { dn, nm, up };
  };
  const T = row("ty", "Type", "type"), N = row("pr", "Preset", "potard PRESETS"); p.append(B);
  const engs = () => dev.engList(dev.sel), pres = () => { const s = dev.sound(); return dev.presets(s.eng); };
  const at = () => { const s = dev.sound(); return pres().findIndex((q) => q.slot === s.slot && (s.slot !== undefined || q.preset === s.preset)); };
  const load = (w) => dev.pickSound(w).then((m) => { if (m) say(m); }, () => {});
  const eng = (d) => { const l = engs(), i = l.indexOf(dev.sound().eng); load({ eng: l[(i + d + l.length) % l.length], preset: 0 }); };
  const pre = (d) => { const l = pres(), i = at(); if (l.length) load(l[i < 0 ? 0 : (i + d + l.length) % l.length]); };
  T.dn.onclick = () => eng(-1); T.up.onclick = () => eng(1); N.dn.onclick = () => pre(-1); N.up.onclick = () => pre(1);
  let over = null, sig = "";
  const list = () => {
    over?.remove(); over = null; if (!S.open) return; over = el("div", "over sl", '<div class="sh"><button>Type</button><button>Preset</button><b></b><button>Fermer</button></div><div class="sg"></div>');
    const [a, b, t, x] = over.firstChild.children, g = over.lastChild, s = dev.sound(), go = (o) => { S.open = o; S.top = 0; list(); };
    a.setAttribute("aria-pressed", S.open === "eng"); b.setAttribute("aria-pressed", S.open === "pre"); a.onclick = () => go("eng"); b.onclick = () => go("pre"); x.onclick = () => go(null);
    t.textContent = S.open === "eng" ? "Choisis un type" : dev.engines[s.eng];
    if (S.open === "eng") for (const e of engs()) { const q = el("button", "", `${icon(e)}<span></span>`); q.lastChild.textContent = dev.engines[e]; q.setAttribute("aria-pressed", e === s.eng); q.onclick = () => { S.open = "pre"; S.top = 0; load({ eng: e, preset: 0 }); }; g.append(q); }
    else { const i = at(); pres().forEach((w, k) => { const q = el("button", w.slot === undefined ? "" : "my"); q.textContent = w.name; q.setAttribute("aria-pressed", k === i); q.onclick = () => load(w); g.append(q); }); }
    p.append(over); g.scrollTop = S.top || 0; g.onscroll = () => { S.top = g.scrollTop; };
  };
  const sync = () => {
    const s = dev.sound(), l = pres(), i = at(); T.nm.firstChild.innerHTML = icon(s.eng) + "<b></b>"; T.nm.querySelector("b").textContent = dev.engines[s.eng];
    N.nm.firstChild.textContent = l[i]?.name ?? "…"; N.nm.lastChild.textContent = l.length ? `${i + 1} / ${l.length} · potard PRESETS` : "potard PRESETS";
    const k = JSON.stringify([S.open, s, l.length, dev.sel]); if (k !== sig) { sig = k; list(); }
  };
  const show = (o) => { S.open = S.open === o ? null : o; S.top = 0; sync(); if (o === "pre") dev.readUser().then(sync, () => {}); };
  T.nm.onclick = () => show("eng"); N.nm.onclick = () => show("pre"); sync(); return sync;
}
