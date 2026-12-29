# Cahier des charges : un écran de contrôle pour tous les firmwares du FM-1

Point de départ d'une nouvelle session. Ce document se suffit : il dit le but, ce qui a été vérifié, ce qui ne l'a pas
été, quoi construire et dans quel ordre. État des sources : 29 décembre 2026.

**Étape 1 (enquête) faite le 29 décembre 2026.** Les sections 2, 3 et 3 bis en donnent le résultat. Rien n'a été essayé sur un vrai
FM-1 : « vérifié » veut dire lu dans le code. 
**Étapes 2 et 3 codées le même jour**, après l'accord de Michael (réglages d'abord, écran recopié mis de côté) : dossier `tous/`, test `tests/tous.mjs`,
constats en section 3 ter. Essayées seulement sur des firmwares simulés.

## 1. Le but

On branche le FM-1 en USB au téléphone. L'app reconnaît le firmware et montre en grand ce qu'on voit mal sur l'écran du
synthé, réglable au doigt. Elle le fait sans page dessinée exprès pour chaque firmware : un réglage d'un type donné a
toujours le même dessin.

**Précisé par Michael le 29 décembre.** Un écran recopié en plus gros, avec ses boutons autour, ne sert pas à grand-chose. Ce qui
compte : montrer les fonctions cachées et rendre tactiles celles qui sont pénibles aux petits boutons. La référence est l'app
Skiff de ce dépôt : les fonctions qu'elle sait déjà dessiner doivent être repérées et affichées toutes seules ailleurs. Le
niveau C passe donc avant le miroir (A et B).

Moins fin que la version 2.1 faite pour Skiff, c'est accepté. Une info fausse ne l'est pas : mieux vaut un réglage
affiché en chiffres simples qu'un joli dessin qui ment.

**Hors du projet** : installer ou mettre à jour un firmware, modifier un firmware, remplacer la version 2.1 pour Skiff.

## 2. Ce qui est possible

Aucun protocole commun à tous les firmwares n'a été trouvé. Il y a cinq niveaux ; l'app prend le meilleur que l'appareil
sait donner.

| Niveau | Ce que le firmware donne | Ce que l'app montre | Vu dans |
| --- | --- | --- | --- |
| A. Miroir | chaque pixel dessiné, et des touches à distance | l'écran exact en grand, avec potards et boutons au doigt | Optimist (selon la compilation) ; les firmwares fm1-base compilés avec `mirror = true` (41 dépôts trouvés, dont Polly et Boardwalk) |
| B. Rejeu | ce que le synthé reçoit, à rejouer dans une copie web du même firmware | l'écran exact, même redessiné en haute définition | Skiff ; prévu par le miroir version 5 de fm1-base (mode évènements), si le firmware fournit son état |
| C. Descripteurs | nom, type, bornes, unité et valeur de chaque réglage | des pages générées, dans le style de la 2.1 | la famille Felucca : 196 dépôts trouvés, dont Skiff, SLOOP, Melodee, Saadet, JIANT, Jangada, Hortator, Stallion. Par fm1-base (0x62) : 2 dépôts seulement |
| D. Identité seule | un nom et une version, parfois des fichiers | le nom, un clavier, et l'explication de ce qui manque | ChoralRoot, X0X, FIZZ, FM1 Open ; les firmwares fm1-base avec `companion = true` sans réglages déclarés |
| E. Rien | des notes MIDI | un clavier et les notes reçues | Fune par MIDI (il ignore le SysEx) ; firmware sans réponse connue |

Comment ces nombres ont été obtenus : l'annuaire renvoie à 932 dépôts GitHub, 921 ont pu être ouverts. Une recherche automatique
y a cherché l'éditeur Felucca (`editor.c` avec DESC et WATCH) et les options `mirror` et `companion` de `fm1.toml`. Ce sont des
dépôts, copies comprises, pas autant de firmwares différents ; et une option peut être changée au moment de compiler.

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
| fm1-base (`7bc43d4`) | `tidelands/fm1-base` | Une base, pas un firmware à jouer. Miroir version 5 (0x50 à 0x57) et services « companion » : capacités 0x60, fichiers 0x61, réglages 0x62. **Les deux sont coupés sauf demande de l'auteur**, et les réglages demandent en plus une table écrite par lui (`APP_PARAMS`) |
| FIZZ (`7647770`) | `Quixotic7/FIZZ` | D. Construit sur fm1-base avec `mirror = false`, sans `companion`. Son SysEx (`F0 7D 46 5A`) donne l'identité et range des sons ; pas de liste de réglages |
| X0X (`ce13c53`) | `charlesvestal/fm1-x0x` | D. INFO répond « X0X version » avec 0 moteur et 0 paramètre ; ni DESC ni WATCH. **Sa doc `web/EDITOR_PROTOCOL.md` décrit encore tout Felucca : ne pas s'y fier, c'est `editor.c` qui dit vrai** |
| Fune (`b8e8187`) | `hugelton/Fune` | E par MIDI : le SysEx reçu est sauté. Autre voie : une console série USB (`fm1_console.c`) qui lie le synthé à sa propre web app, déjà tactile et avec une version téléphone |
| Officiel ouvert, V14 (`b108106`) | `m-vave/fm1_open` | D. Protocole `F0 7D 46 4D 02` : projets, sons, samples, voix DX7. Pas de réglage un par un, pas de miroir. Un projet entier peut se lire et se réécrire |

**Vu par la recherche automatique, code non lu en entier**

| Firmware | Constat |
| --- | --- |
| SLOOP, Melodee, Saadet, JIANT, Jangada, Hortator, Stallion, Freitakt et le reste des 196 dépôts de la famille | C probable : leur `editor.c` a INFO, DESC et WATCH. À confirmer firmware par firmware |
| Tribe, RocketOS, X0X-RMX, Fomnium et autres dérivés de X0X | sans doute D, comme X0X |
| Polly, Boardwalk, Echofield, FM-Fam et 37 autres | A probable (`mirror = true`) |
| FM-1 Again (`PolarPatch/FM-1-Again`) et `nullwave-cc/fm1` | C par fm1-base : les deux seuls trouvés avec une table de réglages |
| LOOM-8 | miroir coupé depuis la 0.19 |

**Pas vérifié** : Clipper (pas de dépôt de code trouvé dans l'annuaire), les firmwares officiels V15 et V16 (fermés, et `fm1_open` n'est pas
leur code), les 11 dépôts qui n'ont pas pu être ouverts.

**À lire ensuite**, dans l'ordre d'utilité pour le niveau C : `isod89/sloop-fm1` (base de toute une branche de dérivés),
`keremimo/melodee` et `keremimo/saadet`, `juanjiant-bit/JIANT`, `zednaked/jangada`, `DeadActive/hortator`,
`EberonLtd/stallion-fm1`. Pour reconnaître et relier : `charlesvestal/fm1-reader` (`PROTOCOL.md`),
`hugelton/felucca-bsp` (`chip/ota.c`). Annuaire : `aroum/fm1-custom-fw`.

## 3 bis. RemoteFM1, et ce que l'app Skiff permet déjà

### RemoteFM1

Lu dans `Quixotic7/RemoteFM1` (`44a1ae0`, le code du site compris), `RemoteFM1Android` (`d4b3166`), `RemoteFM1IOS` et `RemoteFM1FW`.

**Vérifié**

- Il marche à l'envers de ce projet. C'est un firmware à installer sur le FM-1, à la place du sien. Le firmware à jouer tourne sur le
  téléphone ou l'ordinateur, qui calcule aussi le son ; le FM-1 lui sert d'écran, de touches et de potards.
- Il ne lit donc pas un FM-1 qui tourne sous Skiff, Felucca ou autre : il le cherche par son propre HELLO et propose sinon
  d'installer RemoteFM1.
- Firmwares : le site en annonce environ 160, dont plus de 70 compilés pour lui (`.rfm1`), le reste émulé. Skiff est au
  catalogue. Le firmware officiel ne peut pas y tourner.
- Protocole : SysEx `F0 7D 52 46`, l'écran envoyé au FM-1 par tuiles de 16 × 16, les touches en MIDI ordinaire. USB, Bluetooth,
  et WebUSB dans Chrome.
- Aucun réglage n'est décrit à l'app : elle ne connaît que des pixels et des boutons. Elle ne peut pas montrer une fonction cachée.
- Android : une app officielle existe, hors Play Store (APK, Android 10, arm64). Des articles disent le contraire ; le dépôt fait foi.
- Le site n'exclut pas Android dans son code, prévoit un téléphone couché, et passe par Web MIDI, que Chrome Android possède.

**Supposé** : que le site marche bien sur Android avec un FM-1 branché. Aucun essai n'est écrit dans ses documents, et
remotefm1.com n'a pas été ouvert pendant l'enquête (réseau bloqué) : seul son code source a été lu.

**Essayé par Michael** (29 décembre) : l'écran du firmware en un peu plus gros, avec les boutons autour ; pas de fonction cachée rendue
accessible, pas de réglage tactile. Le code dit la même chose.

### Les fonctions de l'app Skiff, reconnues ailleurs

Mesuré dans le code : les tables de réglages (`params.c`) de 193 des 196 dépôts de la famille Felucca, lues par un script
qui cherche des suites de noms **et** de types. 158 ont au moins 9 des 11 groupes ci-dessous. La numérotation des types 0 à 13
est la même dans 123 des 125 dépôts où elle a pu être lue ; au-delà de 13 elle diverge.

| Fonction | Ce que l'app Skiff montre déjà | Reconnue à | Dépôts sur 193 |
| --- | --- | --- | --- |
| Enveloppe | la courbe, 4 colonnes | ATK DEC SUS REL (ou noms entiers), temps temps % temps | 190 |
| LFO | la forme de l'onde, vitesse | RATE en Hz puis WAVE en liste | 190 |
| Gamme | tonique, gamme, clavier teinté | ROOT en note puis SCL en liste | 188 |
| Voix | poly, mono, legato, glide | VCE en liste puis GLD en temps | 188 |
| Arpège | mode, vitesse, octaves, gate | MODE RATE OCT GATE | 184 |
| Reverb | premières réflexions et queue | SIZE puis DAMP | 173 |
| Départs d'effets | ce que chacun ajoute au coup | DST CHO DLY REV | 170 |
| Slicer | le motif qui coupe le son | SLCR PAT RATE DEPTH | 165 |
| Delay | les échos dans le temps | TIME FDBK COLR MIX | 156 |
| Motif | longueur, division, swing, gate | LEN DIV SWG GATE | 150 |
| Insert | l'effet et ses 3 réglages | type en liste, A B C, MIX | 134 |

Ces nombres disent que les noms sont là, pas que le dessin est juste : une liste de formes d'onde ou une échelle de temps peut
avoir changé. La matrice de modulation existe dans Felucca, mais le script n'a pas su la compter.

| Pièce | Peut servir ailleurs ? |
| --- | --- |
| `v2/kit.js` : colonnes, pavés, listes, gestes | oui, déjà dessiné d'après le type et les bornes ; seul l'affichage des valeurs vient de `skiff.js` |
| dessins de `viz.js`, `v2/deck.js` | oui, une fois séparés des numéros de réglage de Skiff, qui y sont écrits en dur |
| `skiff.js` : pages, moteurs, ids | non, à remplacer par la reconnaissance ci-dessus |
| grille de notes | en partie : lire et écrire un pas existe dans Felucca (6, 7, 30), mais le format d'un pas a changé dans Skiff. Par fiche |
| pages propres aux moteurs (FM6, kits, tranches) | non. Les 8 réglages du moteur passent en colonnes, avec les noms et titres que donne le synthé |
| Punch FX, suivi exact des pages, Song, automation | non, propres à Skiff. Par fiche |

### Recommandation : continuer, en changeant l'ordre

RemoteFM1 ne suffit pas : il fait autre chose. Mais il rend la Loupe (niveaux A et B) peu utile. Le projet garde tout son intérêt sur le
niveau C, et l'app Skiff en a déjà les dessins. Proposition : étape 2 (reconnaître), puis étape 3 avec les 11 groupes ci-dessus, essayée
sur Felucca et SLOOP en plus de Skiff ; étape 5 ensuite ; étapes 4 et 6 mises de côté.

Limite à accepter : X0X, FIZZ, ChoralRoot, Fune et la plupart des firmwares bâtis sur fm1-base ne décrivent pas leurs réglages. Pour eux il
n'y aura pas d'écran automatique, sauf si leur auteur ajoute la table `APP_PARAMS`.

## 3 ter. Quatre firmwares lus de près (29 décembre 2026)

| Firmware | Source lue | Ce qu'il permet |
| --- | --- | --- |
| SLOOP 2.8.5 | `isod89/sloop-fm1` | C. Décrit tout. 4 pistes, la 4e est la batterie (son numéro de moteur est le nombre de moteurs). Types 14 (swing) et 15 (passe-bas / passe-haut) à lui |
| FMini-1 2.6.9 | `ruppert/fmini-1` | C, avec une fiche. Se dit « FELUCCA v1.6.1 » : la balise `47` et le moteur FMINI le reconnaissent. Beaucoup de descripteurs sont des restes de Felucca que rien ne lit ; on suit donc les pages de son écran. Ondes, gammes de fréquence, mélangeur et interrupteurs passent par 82 (lire) et 83 (écrire). Ne jamais envoyer 85 à 88 |
| OberVave 4.0 | `zvenson/obervave` | Ni descripteurs ni protocole Felucca. Accepte chaque réglage en MIDI (CC), sans dire ses valeurs : « ? » jusqu'au premier geste. Il ne répond ni à INFO ni au lecteur d'écran ; sa propre question (`F0 7D 4F 42 00 F7`, lecture seule) ne part que si la personne dit que c'est lui |
| CoralFlower | `FicusFicusov/CoralFlower` | D. INFO répond, mais annonce 0 moteur et 0 réglage. Son dépôt garde un `editor.c` qu'il ne compile pas |

CoralFlower montre la limite du compte de 196 dépôts : un `editor.c` présent n'est pas toujours utilisé. Ce compte est un maximum.

Les groupes de fonctions se reconnaissent au nom **et** au type (`tous/groupes.js`) : tous ceux de SLOOP, Felucca et Skiff se forment sans page écrite
pour eux. Skiff écrit ses noms en entier, les autres en abrégé : une table de synonymes suffit. Ce qui n'a pas de groupe va dans « Autres ».
Les réglages communs non reconnus (canaux MIDI, synchro) et les actions (LOAD, SAVE, INIT) ne sont jamais montrés ni envoyés.

Reste à faire : essayer sur un vrai FM-1, firmware par firmware.

## 4. Les règles de sécurité

Les numéros de commande ne veulent **pas** dire la même chose partout. Relevé dans les sources :

| Commande | Skiff | Felucca | ChoralRoot | Optimist |
| --- | --- | --- | --- | --- |
| 72 | lit un réglage du menu | lit un réglage du menu | **redémarre le synthé** | non documentée |
| 74 | lit un kit | commence à écrire une banque FM6 | **éteint l'écran** (avec 0) | non documentée |
| 65 | liste la sauvegarde | liste la sauvegarde | liste la sauvegarde | macros |

X0X et ses dérivés ont encore d'autres sens au-delà de 32 (40 et 41 y sont des commandes de mise au point, selon la compilation).

1. **La seule première question est INFO (1).** Rien d'autre avant d'avoir identifié le firmware avec certitude. Les firmwares fm1-base
   n'y répondent pas forcément. Seconde question à ajouter, après un silence : le HELLO du lecteur d'écran, `F0 7D 53 52 01 01 F7`. D'après
   fm1-base, il est fait pour être envoyé à n'importe quel port et donne nom et version. Les capacités (0x60) ne partent qu'ensuite.
2. Une commande ne part que si la fiche de ce firmware la contient **et** si INFO annonce ce qu'il faut. Pas de balayage
   de numéros pour « voir ce qui répond ».
3. Jamais, sur aucun firmware : mise à jour (`F0 22 24 35…`, `00 59` hors 0x60 et 0x62, et hors 0x50 et 0x54 si le miroir
   est un jour fait), effacement, redémarrage, restauration, envoi de samples.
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
| `tous/fiches.js` | une fiche par firmware : codage des ids, commandes permises, table des types, pages |
| `tous/modele.js` | la forme commune : pistes, pages, réglages, valeurs. L'écran ne connaît que ça |
| `tous/dessins.js` | la table de la section 6. Partir de `v2/kit.js` |
| `tous/miroir.js` | décodeur du miroir et touches à distance |
| `tous/groupes.js` | reconnaître les groupes de fonctions |
| `tous/faux/` | faux synthés qui répondent comme chaque firmware, pour tester sans matériel |

Ajouter un firmware de la famille Felucca doit se faire en écrivant une fiche, sans toucher à l'écran.

Licence : ce dépôt est en GPL-3.0, comme les quatre firmwares lus. fm1-base est annoncé en MPL-2.0 : vérifier fichier
par fichier avant de reprendre du code, et garder les mentions d'auteur.

## 9. Les étapes

Chacune se termine par quelque chose d'essayable.

1. **Enquête courte (faite, voir 3 et 3 bis).** Lire fm1-base, FIZZ, X0X, Fune et le firmware officiel ; situer RemoteFM1. Compléter les tableaux des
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
- Sur un firmware inconnu, seuls INFO puis le HELLO du lecteur d'écran partent avant l'accord de la personne.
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
