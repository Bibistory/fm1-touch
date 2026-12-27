# FM-1 tactile

Écran tactile pour le synthé M-VAVE FM-1 sous firmware Skiff 2.7 ou plus. Téléphone en paysage, Chrome sur Android, USB-C.

- **Home > Main** : le type de son et son preset en haut (sons de l'utilisateur compris), le récap des six pistes avec volume, muet et solo, puis les quatre réglages alignés sur les potards 1 à 4. La page suit celle du FM-1, dans les deux sens.
- **Une couleur par potard**, la même sur toutes les pages : 1 violet, 2 rose, 3 jaune, 4 orange (`--k1` à `--k4` dans `style.css`). Les pistes ont des couleurs froides, le bouton d'effacement et REC restent rouges.
- **Suivi des pages** : l'app compte les crans de SELECT, puis vérifie chaque seconde la page exacte avec l'empreinte que Skiff 2.8 envoie avec son miroir d'écran (`check` dans `device.js`).
- **Home > Moteur** : les pages du bouton EDIT, dont Voix, et les voies des batteries. OPERATOR, ALL OPS, SOUND, SLICES et SAMPLES sont suivies, mais leurs valeurs se lisent sur le FM-1.
- **Home > Env et LFO** : deux pages à la fois. Les deux courbes d'enveloppe ; la forme du LFO sur deux secondes et ses destinations.
- **Séq** : Pas (les six pistes, ou les notes de l'une ; Effacer une voix, une piste ou tout), Notes (hauteur, départ, longueur, force, chance, condition, répétition, décalage), Motif (longueur, division, swing, sens, outils, Euclide), Auto (automation au doigt), Morceau (cases, scènes).
- **Home > FX et Chords** : même présentation que l'Arp, avec la barre des pages dans l'ordre de SELECT et un interrupteur par page.
- **Arp** : les deux pages du FM-1, une ligne chacune sous les quatre potards ; le cadre suit SELECT.
- **Mix** : les pages du bouton GLO. Mixer (volume, pan, reverb, muet et solo des six pistes), Delay, Reverb, Chorus, Global (tempo, swing).
- **Annuler / rétablir** : 50 gestes, au doigt comme aux potards, outils, prises et sons chargés compris. Pas les effets tenus, les coupures ni les listes de Morceau.
- **REC et métronome** dans Séq. À l'arrêt, REC lance le décompte de Skiff (une mesure).
- **Jeu** : six pistes, trois effets tenus par piste, effets sur tout le mix. Les réglages d'origine reviennent au lâcher.
- **Démo sans synthé** : le firmware Skiff compilé en WebAssembly (`demo/`).

Pages statiques, sans construction : servir le dossier en HTTPS. `demo/build.sh <clone de skiff>` refait `demo.wasm`.

Licence GPL-3.0-only. La démo et les tables viennent de [Skiff](https://github.com/illuminus5/skiff) (commit 8df2d05), GPL-3.0. Police Barlow Condensed, OFL.
