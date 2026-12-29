# Cahier des charges : un écran de contrôle pour tous les firmwares du FM-1

Point de départ d'une nouvelle session. Ce document se suffit : il dit le but, ce qui a été vérifié, ce qui ne l'a pas
été, quoi construire et dans quel ordre. État des sources : 29 décembre 2026.

## 1. Le but

On branche le FM-1 en USB au téléphone. L'app reconnaît le firmware et montre en grand ce qu'on voit mal sur l'écran du
synthé, réglable au doigt. Elle le fait sans page dessinée exprès pour chaque firmware : un réglage d'un type donné a
toujours le même dessin.

Moins fin que la version 2.1 faite pour Skiff, c'est accepté. Une info fausse ne l'est pas : mieux vaut un réglage
affiché en chiffres simples qu'un joli dessin qui ment.

**Hors du projet** : installer ou mettre à jour un firmware, modifier un firmware, remplacer la version 2.1 pour Skiff.

## 2. Ce qui est possible

Aucun protocole commun à tous les firmwares n'a été trouvé. Il y a cinq niveaux ; l'app prend le meilleur que l'appareil
sait donner.

| Niveau | Ce que le firmware donne | Ce que l'app montre | Vu dans |
| --- | --- | --- | --- |
| A. Miroir | chaque pixel dessiné, et des touches à distance | l'écran exact en grand, avec potards et boutons au doigt | Optimist (selon la compilation) |
| B. Rejeu | ce que le synthé reçoit, à rejouer dans une copie web du même firmware | l'écran exact, même redessiné en haute définition | Skiff |
| C. Descripteurs | nom, type, bornes, unité et valeur de chaque réglage | des pages générées, dans le style de la 2.1 | Felucca, Skiff, sans doute une partie de leurs dérivés |
| D. Identité seule | un nom et une version | le nom, un clavier, et l'explication de ce qui manque | ChoralRoot |
| E. Rien | des notes MIDI | un clavier et les notes reçues | firmware sans réponse connue |

« Automatiquement pour n'importe quel firmware » n'est donc vrai que pour A et C. B demande une copie web de la version
exacte. En D et E l'écran du synthé n'est pas lisible par USB, et aucune app n'y changera rien.

## 3. Les firmwares

**Code lu pour ce document**

| Firmware | Dépôt | Constat |
| --- | --- | --- |
| Skiff 2.8 | `illuminus5/skiff` | C complet, B (commandes 83 CAST et 84 PANEL, annoncées par la balise INFO `59`) |
| Felucca 1.8.6 | `hugelton/Felucca` | C. Ni miroir ni touches à distance. Son auteur le dit en fin de vie, remplacé par Fune |
| Optimist | `w0ts/optimist` | A (commandes 106 MIRROR et 108 PANEL), C dans une forme différente, et 52 PAGES qui donne la liste des pages |
| ChoralRoot | `Quixotic7/ChoralRootFM1` | D : INFO répond avec 0 moteur et 0 paramètre ; le reste sert à la sauvegarde |

**Repérés, code non lu** : ne rien supposer.

| Firmware | Dépôt | À vérifier |
| --- | --- | --- |
| fm1-base | `tidelands/fm1-base` | **En premier.** Une base pour d'autres firmwares. D'après la doc d'Optimist, elle a son miroir (version 3), un rapport des touches et des lumières (0x53), et des « companion services » : capacités 0x60, fichiers 0x61, réglages 0x62. Lire `docs/COMPANION.md` et `device/mirror.c` |
| FIZZ | `Quixotic7/FIZZ` | utilise des bibliothèques de fm1-base d'après ChoralRoot : a-t-il son miroir ? |
| X0X | `charlesvestal/fm1-x0x` | dérivé de Felucca : INFO et DESC répondent-ils ? |
| Fune | `hugelton/Fune` | successeur de Felucca, annoncé incompatible |
| JIANT, Jangada, Clipper, Hortator, CoralFlower, Stallion | voir l'annuaire | dérivés de Felucca d'après leur description |
| Officiel V15, V16 | `m-vave/fm1_open` | ce qu'il accepte et répond en SysEx |

Annuaire de la communauté : `aroum/fm1-custom-fw`.

**À regarder avant de coder : RemoteFM1** (remotefm1.com). Cette app gratuite pour iPhone, iPad et Mac dit déjà
refléter l'écran, les commandes et les lumières d'un FM-1 en USB ou Bluetooth, et le site fait tourner des firmwares
sans synthé. À établir : quels firmwares, par quel protocole, et si son site marche sur Android. Si elle couvre le
besoin, le dire et ne garder du projet que ce qu'elle ne fait pas.

## 4. Les règles de sécurité

Les numéros de commande ne veulent **pas** dire la même chose partout. Relevé dans les sources :

| Commande | Skiff | Felucca | ChoralRoot | Optimist |
| --- | --- | --- | --- | --- |
| 72 | lit un réglage du menu | lit un réglage du menu | **redémarre le synthé** | non documentée |
| 74 | lit un kit | commence à écrire une banque FM6 | **éteint l'écran** (avec 0) | non documentée |
| 65 | liste la sauvegarde | liste la sauvegarde | liste la sauvegarde | macros |

1. **La seule première question est INFO (1).** Rien d'autre avant d'avoir identifié le firmware avec certitude.
2. Une commande ne part que si la fiche de ce firmware la contient **et** si INFO annonce ce qu'il faut. Pas de balayage
   de numéros pour « voir ce qui répond ».
3. Jamais, sur aucun firmware : mise à jour (`F0 22 24 35…`, `00 59` hors 0x60 à 0x62), effacement, redémarrage,
   restauration, envoi de samples.
4. Firmware inconnu : lecture seule. S'il se dit de la famille Felucca et que ses descripteurs passent le contrôle de la
   section 6, les réglages s'ouvrent après un avertissement clair. Enregistrer reste impossible.
5. Une seule demande à la fois, attendre la réponse.
6. Aucune donnée envoyée hors du téléphone.

## 5. Le protocole de la famille Felucca

Transport : Web MIDI avec SysEx (`requestMIDIAccess({ sysex: true })`), Chrome ou Edge, page en https. Pas de Web MIDI
sur iPhone et iPad.

Trame : `F0 7D 46 4C <commande> <octets sur 7 bits> F7`. La réponse porte la même commande. Valeur `v14` : deux octets,
poids faible d'abord, valeur + 8192. Texte : ASCII fini par 0.

| Commande | Rôle | Skiff et Felucca |
| --- | --- | --- |
| 1 INFO | identité, capacités | version, nombre de moteurs, P_COUNT, G_COUNT, NSTEP, P_E0, noms des moteurs, nombre de pistes, lignes de chaîne, puis balises `id, longueur, octets` |
| 2 GET, 3 SET | une valeur | portée, id (, valeur) |
| 4 DUMP | tout d'un coup | moteur, preset, puis toutes les valeurs |
| 5 DESC | **la clé du niveau C** | portée, id, fmt, min, max, défaut, nom, unité, et les noms des choix d'une liste |
| 10 NAMES | presets et titres des deux pages du moteur | |
| 22 WATCH | le synthé prévient quand une valeur change | pousse 23 CHANGED, 24 RELOAD, 26 |
| 25 PING | présence | |
| 27, 29, 31, 32 | les pistes | choisir, lire, régler, être prévenu |

Pièges relevés :

- **Optimist code les ids sur deux octets**, et INFO aussi ; les autres sur un. Son INFO commence par « FELUCCA » :
  c'est la balise 66 qui le reconnaît. Skiff passe par la portée 2 pour les ids à partir de 128 (balise `49`).
- **Les types ont dérivé** : `fmt` 0 à 13 sont communs à Skiff et Optimist, mais 14 est un demi-ton fin chez Skiff et un
  swing chez Optimist ; 15 est la forme d'un filtre chez l'un, un passe-bas/passe-haut chez l'autre. La table des
  types appartient à chaque fiche.
- **Les 8 réglages du moteur changent de sens avec le moteur** : relire DESC de `P_E0` à `P_E0 + 7` à chaque changement.
- **Un nom de liste répété est un ancien choix** : ne montrer que l'original.
- **La page affichée n'est dite nulle part** par Felucca. Skiff non plus : la 2.1 la suit par déduction, d'où
  plusieurs bugs corrigés. Voir la section 7 pour s'en passer.

Reconnaître : nom du port (indice seulement, Android le change parfois), puis INFO : texte de version, nombre de
paramètres, balises. Garder aussi un résumé des descripteurs pour savoir si la fiche connue correspond encore.

**Miroir d'Optimist (106).** Demander l'image complète, relancer au moins chaque seconde (il s'arrête au bout de trois),
appliquer les rectangles reçus à une image de 240 × 240. La version du format est dans la balise `65` ; une autre
version que celle qu'on sait lire est refusée. Description : `site/EDITOR_PROTOCOL.md`. Décodeurs à porter :
`tests/mirror_dec.h`, `ios/OptimistMirror/Sources/MirrorDecoder.swift`. Captures pour les tests :
`ios/OptimistMirror/Tests/Fixtures/*.sysex`.

**Rejeu de Skiff (83).** Description : `web/EDITOR_PROTOCOL.md`, « Cast ». Copie : `web/emu/cast_follow.c`. Elle doit être
de la même version que le synthé, et se compile avec emscripten.

## 6. Le jeu de dessins

Entrée : un descripteur. Sortie : un seul dessin, toujours le même. Règles, dans l'ordre :

| Descripteur | Dessin |
| --- | --- |
| liste de 2 choix, ou marche/arrêt | deux pavés pleins, le choisi en couleur |
| liste de 3 ou 4 choix courts | pavés |
| liste plus longue | défilement vertical, le choisi au centre, un appui ouvre la liste entière |
| minimum négatif, maximum positif | colonne qui part du milieu, zéro marqué |
| pourcentage, niveau | colonne remplie depuis le bas |
| temps, fréquence | colonne, valeur lisible et unité |
| demi-tons, octaves | colonne à crans, repères à 0, ±7, ±12 |
| nombre de pas | cases à compter, ou colonne si plus de 16 |
| type inconnu | colonne neutre, nombre brut, aucune unité inventée |

Dessins de groupe, **seulement si les noms et les types concordent** : ATTACK DECAY SUSTAIN RELEASE donne une enveloppe ;
CUTOFF et RES une courbe de filtre schématique ; RATE et DEPTH d'un LFO une onde. Au moindre doute, quatre colonnes.
Jamais de forme d'onde ni de niveau sonore : l'app ne reçoit pas le son.

Contrôle d'un descripteur avant usage : min < max, défaut et valeur entre les deux, nom imprimable, autant de noms que de
choix. Sinon, dessin neutre.

Style repris de la 2.1 (`v2/style.css`) : fond noir, quatre colonnes au-dessus des quatre potards, violet `#a97cff`, rose
`#ff5fae`, jaune `#ffd21f`, orange `#ff7a1a`, texte `#f6f4ec`, Mona Sans étroite. Un aplat de couleur est une valeur ou
un choix ; un rond est ce qui joue. Pas de cadres, pas de phrases d'explication dans l'interface, pas d'effets lumineux
sur de grandes surfaces.

## 7. L'écran

Téléphone en paysage, environ 915 × 412, vérifié aussi à 780 × 350. Coins arrondis : rien d'important au bord.

- **Loupe (A et B)** : l'écran du synthé aussi grand que possible, pixels nets, et autour les quatre potards, SELECT,
  ALGORITHM, PRESETS et les boutons.
- **Réglages (C)** : pistes à gauche, quatre colonnes au centre, sous-menus en bas, pages principales en haut.
- **Suivi (C)** : quand un potard bouge sur le synthé, le réglage reçu par CHANGED passe en grand, avec les trois autres
  de sa page. Ça suit le geste sans avoir à deviner la page affichée. Un bouton fige l'écran.
- **Sinon (D, E)** : dire en une phrase ce que ce firmware ne permet pas, et montrer ce qui marche.

D'où viennent les pages en C : la commande 52 PAGES quand elle existe (Optimist), sinon la fiche du firmware, sinon des
groupes de quatre dans l'ordre des ids. Le dernier cas est utilisable, pas joli : le dire à l'écran.

## 8. Construction

Dans ce dépôt, dossier `tous/`, pour une adresse à part : `https://bibistory.github.io/fm1-touch/tous/`. Modules
JavaScript sans compilation, comme le reste. Ne pas modifier le comportement des versions 1.46 et 2.1.

| Fichier | Rôle |
| --- | --- |
| `tous/lien.js` | port, une demande à la fois, pushes. Partir de `midi.js` (`Link`, `ports`) |
| `tous/reconnaitre.js` | INFO, balises, choix de la fiche et du niveau |
| `tous/fiches/*.js` | une fiche par firmware : codage des ids, commandes permises, table des types, pages |
| `tous/modele.js` | la forme commune : pistes, pages, réglages, valeurs. L'écran ne connaît que ça |
| `tous/dessins.js` | la table de la section 6. Partir de `v2/kit.js` |
| `tous/miroir.js` | décodeur du miroir et touches à distance |
| `tous/faux/*.js` | faux synthés qui répondent comme chaque firmware, pour tester sans matériel |

Ajouter un firmware de la famille Felucca doit se faire en écrivant une fiche, sans toucher à l'écran.

Licence : ce dépôt est en GPL-3.0, comme les quatre firmwares lus. fm1-base est annoncé en MPL-2.0 : vérifier fichier
par fichier avant de reprendre du code, et garder les mentions d'auteur.

## 9. Les étapes

Chacune se termine par quelque chose d'essayable.

1. **Enquête courte.** Lire fm1-base, FIZZ, X0X, Fune et le firmware officiel ; situer RemoteFM1. Compléter les tableaux des
   sections 2 et 3. Décision : continuer, ou s'appuyer sur l'existant.
2. **Reconnaître.** Une page qui affiche firmware, version et niveau, plus un bouton qui copie le rapport. C'est
   l'outil qui servira à tester sur le vrai synthé, firmware par firmware.
3. **Réglages générés** pour Felucca et Skiff, avec le suivi du potard touché.
4. **Loupe** pour Optimist, puis pour fm1-base si l'enquête le confirme.
5. **Un firmware jamais vu** de la famille Felucca, sans fiche : il doit être utilisable.
6. Rejeu de Skiff, seulement si la 2.1 ne suffit pas.

## 10. C'est réussi quand

- Avec chaque faux synthé, le bon firmware et le bon niveau sont reconnus, et le journal ne contient **aucune** commande
  hors de sa fiche. Un test automatique le vérifie.
- Sur un firmware inconnu, seule INFO part avant l'accord de la personne.
- Chaque réglage de Felucca et de Skiff a un dessin ; aucun ne sort de son cadre aux deux tailles.
- Un potard tourné sur le synthé apparaît en grand en moins de 200 ms en démo, et un réglage au doigt revient confirmé par la
  valeur que le synthé renvoie.
- Le décodeur du miroir redonne la bonne image sur les captures d'Optimist.
- Débrancher puis rebrancher, même avec un autre firmware, ne demande pas de recharger la page.
- Ce qui n'a pas été essayé sur un vrai FM-1 est dit clairement.

## 11. Les accès

- **Écriture** : seulement `bibistory/fm1-touch`. GitHub Pages publie la branche `main`.
- **Lecture** : les dépôts publics de la section 3. Aucun mot de passe ni clé n'est nécessaire.
- **Le synthé** n'est pas joignable depuis une session dans le cloud : prévoir un essai à la main à la fin des étapes 2, 3
  et 4. Essayer un autre firmware oblige à l'installer sur le FM-1, donc à **sauvegarder ses morceaux avant**.
- Un firmware à la fois : commencer par celui qui est déjà installé.

À lire dans ce dépôt : `README.md`, `midi.js`, `device.js` (relire après un changement, ne rien envoyer pendant qu'un
bouton est tenu), `skiff.js` (exemple de fiche complète), `v2/kit.js` et `v2/style.css`.
