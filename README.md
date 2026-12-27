# FM-1 tactile

Écran tactile pour le synthé M-VAVE FM-1 sous firmware Skiff 2.7 ou plus. Téléphone en paysage, Chrome sur Android, USB-C.

- **Home** : les quatre réglages alignés sur les potards 1 à 4. La page suit celle du FM-1, dans les deux sens.
- **Séq** : Pas (les six pistes, ou les notes de l'une), Notes (hauteur, départ, longueur, force, chance, condition, répétition, décalage), Motif (longueur, division, swing, sens, outils, Euclide), Auto (automation au doigt), Morceau (cases, scènes).
- **Home > Effets et Accords** : même présentation que l'Arp, avec la barre des pages dans l'ordre de SELECT et un interrupteur par page.
- **Arp** : les deux pages du FM-1, une ligne chacune sous les quatre potards ; le cadre suit SELECT.
- **Mix** : les pages du bouton GLO. Mixer (volume, pan, reverb, muet et solo des six pistes), Delay, Reverb, Chorus, Global (tempo, swing).
- **Annuler / rétablir** : 50 gestes, au doigt comme aux potards, outils et prises compris. Pas les effets tenus, les coupures, les sons chargés ni les listes de Morceau.
- **REC et métronome** dans Séq. À l'arrêt, REC lance le décompte de Skiff (une mesure).
- **Jeu** : six pistes, trois effets tenus par piste, effets sur tout le mix. Les réglages d'origine reviennent au lâcher.
- **Démo sans synthé** : le firmware Skiff compilé en WebAssembly (`demo/`).

Pages statiques, sans construction : servir le dossier en HTTPS. `demo/build.sh <clone de skiff>` refait `demo.wasm`.

Licence GPL-3.0-only. La démo et les tables viennent de [Skiff](https://github.com/illuminus5/skiff) (commit 8df2d05), GPL-3.0. Police Barlow Condensed, OFL.
