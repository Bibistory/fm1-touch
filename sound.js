// SPDX-License-Identifier: GPL-3.0-only
// Le son de la piste, dans la barre du haut, visible partout : le moteur, et dessous son preset (sur le FM-1, le potard PRESETS les parcourt tous).
// Toucher ouvre la liste par-dessus l'écran en cours ; ses flèches passent au preset voisin. S.open : la liste ouverte ("eng", "pre" ou null).
import { icon } from "./skiff.js";
export function buildSound(B, { dev, el, say, S, host }) {
  B.innerHTML = "<span></span><b></b>"; const [T, N] = B.children;
  const engs = () => dev.engList(dev.sel), pres = () => { const s = dev.sound(); return dev.presets(s.eng); };
  const at = () => { const s = dev.sound(); return pres().findIndex((q) => q.slot === s.slot && (s.slot !== undefined || q.preset === s.preset)); };
  const load = (w) => dev.pickSound(w).then((m) => { if (m) say(m); }, () => {});
  const pre = (d) => { const l = pres(), i = at(); if (l.length) load(l[i < 0 ? 0 : (i + d + l.length) % l.length]); };
  let over = null, sig = "";
  const list = () => {
    over?.remove(); over = null; if (!S.open) return; over = el("div", "over sl", '<div class="sh"><button>Type</button><button>Preset</button><b></b><button class="pd" aria-label="Preset précédent">◀</button><button class="pd" aria-label="Preset suivant">▶</button><button>Fermer</button></div><div class="sg"></div>');
    const [a, b, t, dn, up, x] = over.firstChild.children, g = over.lastChild, s = dev.sound(), go = (o) => { S.open = o; S.top = 0; list(); };
    a.setAttribute("aria-pressed", S.open === "eng"); b.setAttribute("aria-pressed", S.open === "pre"); a.onclick = () => go("eng"); b.onclick = () => go("pre"); x.onclick = () => go(null); dn.onclick = () => pre(-1); up.onclick = () => pre(1);
    t.textContent = S.open === "eng" ? "Choisis un type" : dev.engines[s.eng];
    if (S.open === "eng") for (const e of engs()) { const q = el("button", "", `${icon(e)}<span></span>`); q.lastChild.textContent = dev.engines[e]; q.setAttribute("aria-pressed", e === s.eng); q.onclick = () => { S.open = "pre"; S.top = 0; load({ eng: e, preset: 0 }); }; g.append(q); }
    else { const i = at(); pres().forEach((w, k) => { const q = el("button", w.slot === undefined ? "" : "my"); q.textContent = w.name; q.setAttribute("aria-pressed", k === i); q.onclick = () => load(w); g.append(q); }); }
    over.style.setProperty("--c", B.style.getPropertyValue("--c")); host().append(over); g.scrollTop = S.top || 0; g.onscroll = () => { S.top = g.scrollTop; };
  };
  const sync = () => {
    const s = dev.sound(), l = pres(), i = at(), n = l[i]?.name ?? "…"; T.innerHTML = icon(s.eng) + "<i></i>"; T.lastChild.textContent = `${dev.sel + 1} ${dev.engines[s.eng]}`; N.textContent = n;
    B.setAttribute("aria-label", `Son de la piste ${dev.sel + 1} : ${dev.engines[s.eng]}, ${n}`);
    const k = JSON.stringify([S.open, s, l.length, dev.sel]); if (k !== sig || S.open && over?.parentNode !== host()) { sig = k; list(); }
  };
  const show = (o) => { S.open = S.open === o ? null : o; S.top = 0; sync(); if (o === "pre") dev.readUser().then(sync, () => {}); };
  B.onclick = () => show("pre"); sync(); return sync;
}
