# FM-1 tactile

Écran tactile pour le synthé M-VAVE FM-1 sous firmware Skiff 2.7 ou plus. Téléphone en paysage, Chrome sur Android, USB-C.

- **Barre du haut** : Home, Arp, Séq et Mix ; annuler, rétablir, lecture, REC, métronome ; le moteur et le preset de la piste (toucher ouvre les types à gauche et leurs presets à droite) et la gamme choisie.
- **Colonnes de gauche** : au même endroit sur tous les écrans. Un rail FX, Scale, Env, LFO, Engine, puis les six pistes, puis leur haut-parleur (absent de Mix). Punch FX et le moment des coupures sont au-dessus. La ligne des sous-menus commence au bord du bloc central.
- **Home** : le récap des six pistes avec volume, solo et Reset (ce qui a changé sur la piste, à enlever un par un, ou d'un coup : le son, tous les réglages, ou tout avec les notes ; une seule annulation ramène tout). Les quatre réglages des potards 1 à 4 sont au-dessus.
- **Une couleur par potard**, la même sur toutes les pages : 1 violet, 2 rose, 3 jaune, 4 orange (`--k1` à `--k4` dans `style.css`). Les pistes ont des couleurs froides, le bouton d'effacement et REC restent rouges.
- **Suivi des pages** : l'app compte les crans de SELECT, puis vérifie chaque seconde la page exacte avec l'empreinte que Skiff 2.8 envoie avec son miroir d'écran (`check` dans `device.js`).
- **Engine** : les pages du bouton EDIT, dont Voix, et les voies des batteries. Sur FM6, OPERATOR et ALL OPS sont là en entier : schéma de l'algorithme, six opérateurs à toucher (PRESETS sur le FM-1), courbes calculées comme le moteur les joue, et une ligne encadrée par fenêtre de SELECT. SOUND, SLICES et SAMPLES sont suivies, mais leurs valeurs se lisent sur le FM-1.
- **Env et LFO** : deux pages à la fois. Les deux courbes d'enveloppe, et dans chaque onglet ce qu'elle bouge ; la forme du LFO sur deux secondes et ses destinations.
- **Séq** : les cinq pages du bouton SEQ, dans l'ordre du FM-1. Notes (toutes les voies d'une batterie, ou les notes d'un synthé, sur 16 pas, avec les quatre réglages des potards ; taper pose une note, ou choisit celle qui est là, et un second appui la retire ; glisser déplace ; « Pas / Notes » fait aller PRESETS de pas en pas ou de note en note ; un motif long se lit par pages de 16 pas, une carte montre leurs notes et « Suivre » les tourne en lecture ; les accords sont nommés, un synthé montre tous ses demi-tons (tirer le clavier de haut en bas défile, « Zoom » agrandit les lignes) ; « 6 pistes » montre tout le monde), Feel (chance, condition, ratchet, nudge, type ; même écran que Notes, le cadre clair change de ligne avec SELECT), Pattern (longueur, division, swing, gate, sens, outils), Auto (automation), Song (l'ordre des motifs et les scènes).
- **Auto** (page 4 de Séq) : les réglages par famille, « En cours » pour ceux qui ont une courbe, et la carte des pages comme dans Notes.
- **Arpège** (Pattern, sur un synthé) : écrit les accords du motif note par note (sens, pas par note, octaves, enchaîné ou tenu). Le calcul est dans l'app (`arpeggio` dans `pat.js`), Skiff ne fait passer que les touches dans son arpégiateur.
- **FX, Scale, Env et LFO** : même présentation que l'Arp, avec la barre des pages dans l'ordre de SELECT et un interrupteur par page.
- **Arp** : les deux pages du FM-1, une ligne chacune sous les quatre potards ; le cadre suit SELECT.
- **Mix** : les pages du bouton GLO. Mixer (volume, pan, reverb, filtre, muet et solo des six pistes ; le filtre est l'INSERT de Skiff en FILTR, passe-bas à gauche, passe-haut à droite), puis Delay avec Reverb, et Chorus avec Global (tempo, swing) : à gauche le dessin de la page que SELECT encadre, à droite les quatre potards.
- **Annuler / rétablir** : 50 gestes, au doigt comme aux potards, outils, prises et sons chargés compris. Pas les effets tenus, les coupures ni les listes de Song.
- **REC et métronome** : dans la barre. À l'arrêt, REC lance le décompte de Skiff (une mesure).
- **Punch FX** : six pistes, trois effets tenus par piste, effets sur tout le mix. Les réglages d'origine reviennent au lâcher. Un second appui sur Punch FX revient à la page où est le FM-1.
- **Démo sans synthé** : le firmware Skiff compilé en WebAssembly (`demo/`).

## Version 2.1, l'autre style

Dans `v2/` : le même moteur, un autre écran. On passe de l'une à l'autre à la connexion ou dans Save, et la connexion reprend toute seule. Sons, morceaux et combos gardés sur le téléphone sont communs.

- Un aplat est une valeur ou un choix, un rond ou une gélule est ce qui joue. Fond noir pur, ni cadre ni case grise.
- **À gauche** : les six pistes ; le numéro choisit, le rond coupe ; « ↳5 » signale une piste qui suit la 5 (Scale, Follow). **En haut** : Home (la maison), les écrans dans l'ordre des boutons du FM-1, Punch FX (l'éclair, à part parce qu'il n'existe que sur l'écran), métronome, annuler, rétablir, Save, le son et sa gamme. **En bas** : lecture et REC sous les pistes, puis les sous-menus, tous de la même largeur, du bloc central au bord droit ; sur Home, les quatre réglages des potards. Les quatre réglages tombent au même endroit sur Home, FX, Scale, Env, LFO, Engine, Arp et Mix : au-dessus des potards. Le coin en haut à gauche reste vide. FX tenu sur le FM-1 affiche Punch FX le temps qu'il est tenu. **Scale, Gamme, Accords** met CHORD sur DIA3 et QUANTIZE sur WHITE : chaque touche blanche joue l'accord de la gamme, C le premier. **Relief** (`v2/relief.js`, `v2/relief.css`) dessine sur chaque coup de la grille son accent, sa vélocité, son NUDGE, son RATCHET et sa CHANCE. Sous les colonnes des effets, **This track** ou **Full song** dit ce que chaque réglage touche (`reach`, dans `v2/kit.js`). **Engine** dessine la forme du son : `v2/twin.js` fait tourner à part le vrai firmware (`demo/demo.wasm`), muet, avec les réglages et les notes de la piste ; aucun son n'est capté. Ce dessin reste là où le FM-1 montre son oscilloscope ; ailleurs, `v2/engviz.js` redessine ce que sa page affiche (oscillateurs et filtre d'ANALOG, tirettes de WHEEL, sample, tranches, voix, voies, feuille de DRUM-X). Les pages vont deux par deux : la moitié vive est celle des potards, l'autre se règle au doigt. **Chorus** suit Duck dans FX et ouvre la page de GLO sur le FM-1.
- **Une page du FM-1 à la fois** : le dessin à gauche, ses quatre potards en colonnes à droite. Tirer règle, toucher va à l'endroit touché, aimanté aux repères.
- **Arp** : ses deux pages ensemble ; les potards tiennent celle en couleur, la grise se règle au doigt sans changer de page.
- **Home** : les motifs des six pistes en partition. Toucher une portée la choisit, une seconde fois ouvre ses notes.
- `kit.js` les réglages en aplats, `deck.js` les pages du son, `home.js`, `mix.js`, `app.js` le reste. Police Mona Sans, OFL (`OFL-MonaSans.txt`).

Pages statiques, sans construction : servir le dossier en HTTPS. `demo/build.sh <clone de skiff>` refait `demo.wasm`.

Licence GPL-3.0-only. La démo et les tables viennent de [Skiff](https://github.com/illuminus5/skiff) (commit 8df2d05), GPL-3.0. Police Barlow Condensed, OFL.
