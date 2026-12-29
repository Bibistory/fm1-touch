// SPDX-License-Identifier: GPL-3.0-only
// Le son de la piste, dans la barre du haut, visible partout : le moteur, et dessous son preset (sur le FM-1, le potard PRESETS les parcourt tous).
// Toucher ouvre la liste par-dessus l'écran en cours ; les types à gauche, les presets du type à droite. S.open : la liste est ouverte.
import { P, icon, isDrum, show as text } from "./skiff.js";
// majeur et mineur en toutes lettres, les autres gammes sous leur nom du FM-1
const long = (n) => globalThis.FM1_FACE ? n : ({ MAJ: "majeur", MIN: "mineur" })[n] || n;
export function buildSound(B, { dev, el, say, S, host, view, closed }) {
  B.innerHTML = "<span></span><b></b><em></em>"; const [T, N, K] = B.children;
  const engs = () => dev.engList(dev.sel), pres = () => { const s = dev.sound(); return dev.presets(s.eng); };
  const at = () => { const s = dev.sound(); return pres().findIndex((q) => q.slot === s.slot && (s.slot !== undefined || q.preset === (dev.names[s.eng] || []).indexOf(dev.names[s.eng]?.[s.preset]))); };
  const load = (w) => dev.pickSound(w).then((m) => { if (m) say(m); }, () => {});
  const pre = (d) => { const l = pres(), i = at(); if (l.length) load(l[i < 0 ? 0 : (i + d + l.length) % l.length]); };
  let over = null, sig = "";
  const list = () => {
    const was = over; over?.remove(); over = null; if (!S.open) { if (was) closed?.(); return; } const s = dev.sound(), i = at(); let g, cur = null, ready;
    if (view) ({ over, g, cur, ready } = view({ dev, el, s, i, engs, pres, load, pre, close: () => { S.open = null; sync(); } })); else { over = el("div", "over sl", '<div class="ty"></div><div class="sh"><b></b><button class="pd" aria-label="Preset précédent">◀</button><button class="pd" aria-label="Preset suivant">▶</button><button>Fermer</button></div><div class="sg"></div>');
    const [Y, H] = over.children, [t, dn, up, x] = H.children; g = over.children[2];
    x.onclick = () => { S.open = null; list(); }; dn.onclick = () => pre(-1); up.onclick = () => pre(1); t.textContent = dev.engines[s.eng];
    // toucher le type déjà choisi ne recharge rien : on garderait son nom mais on perdrait son preset
    for (const e of engs()) { const q = el("button", "", `${icon(e)}<span></span>`); q.lastChild.textContent = dev.engines[e]; q.setAttribute("aria-pressed", e === s.eng); q.onclick = () => { if (e !== dev.sound().eng) load({ eng: e, preset: 0 }); }; Y.append(q); }
    pres().forEach((w, k) => { const q = el("button", w.slot === undefined ? "" : "my"); q.textContent = w.name; q.setAttribute("aria-pressed", k === i); if (k === i) cur = q; q.onclick = () => load(w); g.append(q); }); }
    over.style.setProperty("--c", B.style.getPropertyValue("--c")); host().append(over); ready?.(); g.scrollTop = S.eng === s.eng ? S.top || 0 : 0; S.eng = s.eng; if (cur && (cur.offsetTop < g.scrollTop || cur.offsetTop + cur.offsetHeight > g.scrollTop + g.clientHeight)) g.scrollTop = cur.offsetTop - g.clientHeight / 2 + cur.offsetHeight / 2; S.top = g.scrollTop; g.onscroll = () => { S.top = g.scrollTop; };
  };
  const sync = () => {
    const s = dev.sound(), l = pres(), i = at(), n = l[i]?.name ?? "…"; T.innerHTML = icon(s.eng) + "<i></i>"; T.lastChild.textContent = `${dev.sel + 1} ${dev.engines[s.eng]}`; N.textContent = n;
    const p = dev.t[dev.sel].p, g = isDrum(s.eng) || !p[P.SCALE] ? "" : `${text(dev.dsc(P.ROOT), p[P.ROOT])[0]} ${long(dev.dsc(P.SCALE).names[p[P.SCALE]])}`; K.textContent = g; K.hidden = !g;
    B.setAttribute("aria-label", `Son de la piste ${dev.sel + 1} : ${dev.engines[s.eng]}, ${n}${g && ", gamme " + g}`);
    const k = JSON.stringify([S.open, s, l.length, dev.sel]); if (k !== sig || S.open && over?.parentNode !== host()) { sig = k; list(); }
  };
  const show = () => { S.open = !S.open; S.eng = null; sync(); if (S.open) dev.readUser().then(sync, () => {}); };
  B.onclick = show; sync(); return sync;
}
