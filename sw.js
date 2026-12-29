// SPDX-License-Identifier: GPL-3.0-only
// À augmenter à chaque envoi. no-cache : sans lui, le navigateur ressert dix minutes les anciens fichiers.
// Réseau d'abord (la dernière version), copie locale sans réseau.
const N = "fm1-75", A = ["./", "index.html", "style.css", "app.js", "seq.js", "pat.js", "pop.js", "arpview.js", "deck.js", "sound.js", "home.js", "orbit.js", "accueil.webp", "icons.js", "hist.js", "device.js", "midi.js", "skiff.js", "fm6.js", "fm.js", "viz.js", "save.js", "lib.js", "combo.js", "live.js", "pads.js", "reset.js", "tables.js", "manifest.webmanifest", "icon-192.png", "BarlowCondensed-Medium.ttf", "BarlowCondensed-Bold.ttf", "v2/", "v2/index.html", "v2/style.css", "v2/app.js", "v2/relief.js", "v2/relief.css", "v2/kit.js", "v2/deck.js", "v2/home.js", "v2/mix.js", "v2/wave.js", "v2/twin.js", "v2/engviz.js", "v2/sons.js", "demo/demo.wasm", "v2/MonaSans.woff2"];
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(N).then((c) => c.addAll(A.map((u) => new Request(u, { cache: "reload" }))))); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith("fm1-") && x !== N).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then((r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(N).then((k) => k.put(e.request, c))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
