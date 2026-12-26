# FM-1 tactile

Écran tactile pour le synthé M-VAVE FM-1 sous firmware Skiff 2.7 ou plus. Téléphone en paysage, Chrome sur Android, USB-C.

- **Son** : les quatre réglages alignés sur les potards 1 à 4. La page suit celle du FM-1, dans les deux sens.
- **Séq** : les pas des six pistes au doigt, ou les notes de la piste ouverte.
- **Mix** : volume, pan, reverb, muet et solo des six pistes.
- **Jeu** : six pistes, trois effets tenus par piste, effets sur tout le mix. Les réglages d'origine reviennent au lâcher.
- **Démo sans synthé** : le firmware Skiff compilé en WebAssembly (`demo/`).

Pages statiques, sans construction : servir le dossier en HTTPS. `demo/build.sh <clone de skiff>` refait `demo.wasm`.

Licence GPL-3.0-only. La démo et les tables viennent de [Skiff](https://github.com/illuminus5/skiff) (commit 8df2d05), GPL-3.0. Police Barlow Condensed, OFL.
