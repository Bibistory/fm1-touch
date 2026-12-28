// SPDX-License-Identifier: GPL-3.0-only
// Les pictos des outils : un trait, pas de remplissage, lisibles à 20 px
const D = {
  home: "M3.500 11.500L12 4l8.500 7.500M6 9.500V20h12V9.500M10 20v-6h4v6",
  hop: "M3 18v-3M21 18v-3M3 11c3-7 15-7 18 0M17.500 9.500l3.500 1.500 1-4M9 18h.01M15 18h.01", steps: "M3 17h3M8 17h3M13 17h3M18 17h3M4 9h15M15.500 5.500L19 9l-3.500 3.500",
  bar: "M4 4v16M20 4v16M8.500 9v6M12 9v6M15.500 9v6", note: "M9 18.500V5l9-1.500V16M9 18.500a2.700 2.300 0 1 1-5.400 0 2.700 2.300 0 0 1 5.400 0M18 16a2.700 2.300 0 1 1-5.400 0 2.700 2.300 0 0 1 5.400 0", bolt: "M13 2.500L5 13.500h6l-1 8 8-11h-6z",
  pad: "M4 4h16v16H4zM12 4v16M4 14h16", sliders: "M6 4v16M12 4v16M18 4v16M3.500 14h5M9.500 8h5M15.500 16h5",
  on: "M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11", off: "M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5",
  bin: "M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13M10 11v5M14 11v5", gum: "M9 19.5h11M4.5 14.5l9-9 6 6-8 8H9zM9 10l6 6", power: "M12 3.5v8M7 6.5a8 8 0 1 0 10 0",
  one: "M3 19.5h18M12 19.5v-13M9.5 6.5h5", held: "M3 17h5v-6h6V6h7", zoom: "M10.5 4a6.500 6.500 0 1 0 .01 0M15.500 15.500L21 21M8 10.500h5M10.500 8v5", six: "M4 5h16M4 8h16M4 11h16M4 14h16M4 17h16M4 20h16",
  follow: "M3 12h12M11 7l5 5-5 5M20 5v14", ok: "M4 12.5l5.500 5.500L20 6.500", edit: "M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z", loop: "M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3",
  x2: "M3 6h7v12H3zM14 6h7v12h-7zM5.500 14h2M16.500 14h2", half: "M3 6h8v12H3zM14 6h7M14 18h7M21 6v12", rev: "M12 3v18M9 7l-6 5 6 5zM15 7l6 5-6 5z",
  dice: "M4 4h16v16H4zM8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01", vary: "M3 8c4 0 4 8 9 8s5-8 9-8M3 16c2 0 3-1.500 4-3M14 10c1 3 3 6 7 6", beat: "M4 20V9M9.300 20V5M14.700 20v-8M20 20V7",
  chord: "M4 6.500h16M4 12h16M4 17.500h16M8.500 6.500h.01M8.500 12h.01M8.500 17.500h.01", arp: "M3 18h4M7.500 13.500h4M12 9h4M16.500 4.500h4", euclid: "M12 3.500a8.500 8.500 0 1 0 .01 0M12 3.500l7 13.500H5z", fill: "M3 8h4v8H3zM10 8h4v8h-4zM17 8h4v8h-4zM5 8v8M12 8v8M19 8v8", left: "M15 4l-8 8 8 8", right: "M9 4l8 8-8 8",
  disk: "M4 4h12.500L20 7.500V20H4zM8 4v5h7V4M8 20v-6h8v6",
  new: "M6 3h8l4 4v14H6zM12 10v7M8.500 13.500h7", file: "M12 4v11M7 10.500l5 5 5-5M4 20h16", out: "M12 16V4M7 9l5-5 5 5M4 20h16", bin: "M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13",
  back2: "M5 5v5h5M5.500 10a7.500 7.500 0 1 1-1 5",
  // Punch FX
  filtre: "M3 8h8c4 0 5 3 6 9M3 20h18", haut: "M21 8h-8c-4 0-5 3-6 9M3 20h18", crush: "M3 17h4v-5h4V7h4v5h3v5h3", disto: "M2.500 12H4L5.500 6h5l3 12h5l1.500-6h1.500", echo: "M4 4v16M9.500 8v12M15 12v8M20 16v4", reverb: "M4 4v16M4 6c4 9 9 13 17 14M9 4c2 6 6 10 12 11",
  stutter: "M4 5v14M8 5v14M12 5v14M17 9v6M21 9v6", gate: "M2.500 18V7h5v11h5V7h5v11h4", mute: "M4 9.500h3.500L12 5.500v13l-4.500-4H4zM16 9.500l5 5M21 9.500l-5 5",
  r8: "M5 12a7 7 0 1 1 2.500 5.400M4 20l3.300-2.700L4 14.500M12 9v6", r16: "M5 12a7 7 0 1 1 2.500 5.400M4 20l3.300-2.700L4 14.500M10.500 9v6M14 9v6", r32: "M5 12a7 7 0 1 1 2.500 5.400M4 20l3.300-2.700L4 14.500M9 9v6M12 9v6M15 9v6",
  rvs: "M12 5l-8 7 8 7zM21 5l-8 7 8 7z", tape: "M2.500 7c3 0 3 10 6 10s3-7 6-7 3 4 7 4", freeze: "M12 2.500v19M3.800 7.200l16.400 9.600M20.200 7.200L3.800 16.800M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500", flang: "M2.500 10c3-6 6-6 9.500 0s6.500 6 9.500 0M2.500 16c3-6 6-6 9.500 0s6.500 6 9.500 0",
  vinyl: "M12 3a9 9 0 1 0 .01 0M12 9.500a2.500 2.500 0 1 0 .01 0M6.500 12A5.500 5.500 0 0 1 12 6.500", dub: "M4 12h.01M8 9a4.500 4.500 0 0 1 0 6M12 6.500a8.500 8.500 0 0 1 0 11M16 4a12.500 12.500 0 0 1 0 16", od: "M12 4v15M6 13l6 6 6-6", ou: "M12 20V5M6 11l6-6 6 6", lock: "M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3", send: "M3 5v14M8 8v8M12 12h9M17 8l4 4-4 4",
  fwd: "M4 12h15M14 7l5 5-5 5", back: "M20 12H5M10 7l-5 5 5 5", ping: "M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4",
};
export const ico = (n) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${D[n]}"/></svg>`;
// un bouton de la ligne des sous-menus : picto, et son nom dessous
export const ib = (n, t) => `${ico(n)}<span>${t}</span>`;
