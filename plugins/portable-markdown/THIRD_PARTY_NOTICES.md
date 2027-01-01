# Notices tierces

## pmd-web

Le code de `vendor/pmd.js` provient de [portable-markdown/pmd-web](https://github.com/portable-markdown/pmd-web). Il est adapté dans `main.js` pour supprimer les exports de modules ES et exposer le moteur au chargeur CommonJS de Noteriv.

License : MIT. Copyright (c) 2026 Gianluca Esposito.

Le texte complet figure dans `vendor/LICENSE-pmd-web.txt` et dans un commentaire de `main.js`, car Noteriv ne télécharge pas les fichiers de notices séparés.

## pmd-rs et pmd.wasm

Le moteur WebAssembly compilé par `build-pmd-wasm.sh` provient de [portable-markdown/pmd-rs](https://github.com/portable-markdown/pmd-rs), via le sous-module de `pmd-web`.

License : MIT. Copyright (c) 2026 Gianluca Esposito.

Le texte complet figure dans `vendor/LICENSE-pmd-rs.txt` et dans un commentaire de `main.js`, car Noteriv ne télécharge pas les fichiers de notices séparés.

## Spécification Portable Markdown

La structure et les exemples de test s’appuient sur [portable-markdown/spec](https://github.com/portable-markdown/spec), publié sous licence MIT. Le fichier `tests/minimal.pmd` est l’exemple minimal officiel.

## Newsreader

Les huit faces statiques Newsreader 16 pt (400, 500, 600 et 700, normales et italiques) proviennent de [`productiontype/Newsreader`](https://github.com/productiontype/Newsreader), commit `cfcb4f7af0e52c25e8df2a2431814c8e5fe2e155`, dossier `fonts/static/ttf`.

Copyright 2020 The Newsreader Project Authors (https://github.com/productiontype/Newsreader). Ces polices sont distribuées sous **SIL Open Font License 1.1**. Le texte complet figure dans `vendor/fonts/OFL-Newsreader.txt` et dans `main.js` lorsqu’elles sont intégrées.

## Cabin

Les huit faces statiques Cabin (400, 500, 600 et 700, normales et italiques) proviennent de [`impallari/Cabin`](https://github.com/impallari/Cabin), commit `70efa8c3179359cc50b01ca184fec8a694156140`, dossier `fonts/TTF`.

Copyright 2018 The Cabin Project Authors (https://github.com/impallari/Cabin.git). Ces polices sont distribuées sous **SIL Open Font License 1.1**. Le texte complet figure dans `vendor/fonts/OFL-Cabin.txt` et dans `main.js` lorsqu’elles sont intégrées.

## Noto Sans Mono

La face statique `notosansmono-regular.ttf` provient du fichier `mono-regular.ttf` du répertoire [`crates/pmd-compile/fonts`](https://github.com/portable-markdown/pmd-rs/tree/main/crates/pmd-compile/fonts) de `pmd-rs`.

Copyright 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic). Cette police est distribuée sous **SIL Open Font License 1.1**. Le texte complet figure dans `vendor/fonts/OFL.txt` et dans `main.js` lorsqu’elle est intégrée.

## Noto Sans Math, donneur de glyphes

Les glyphes absents des 17 faces sont complétés depuis **Noto Sans Math Regular**, fichier statique épinglé de [`google/fonts`](https://github.com/google/fonts), commit `d50d12f162efc7bde4ce60f64b03949c56c9f317`, chemin `ofl/notosansmath/NotoSansMath-Regular.ttf`, empreinte Git Blob `7e505c9bad286732f4d6daf0165e6b6cbbe57079`.

Copyright 2022 The Noto Project Authors (https://github.com/notofonts/math). Cette police est distribuée sous **SIL Open Font License 1.1**. Le texte complet, épinglé à la même révision avec empreinte Git Blob `8d0233915288c80e1d1ca9e164a76bdcae2ddc45`, figure dans `vendor/fonts/OFL-NotoSansMath.txt` et dans `main.js` lorsque les polices sont intégrées.

## Versions modifiées des 17 faces

`scripts/augment-fonts.py` copie les contours manquants des blocs grec, symboles de type lettre, flèches (U+2190–U+21FF), opérateurs mathématiques, symboles techniques, formes géométriques, symboles divers et dingbats. Il les met à l’échelle de chaque face, les ajoute en fin de police et préserve tous les glyphes et mappings existants. Dans Noto Sans Mono, les ajouts conservent la chasse fixe de 600 unités et sont centrés sans débordement. Le donneur n’est pas embarqué comme une 18e face et aucun repli système n’est nécessaire.

Ces fichiers sont donc des **versions modifiées** de Newsreader, Cabin et Noto Sans Mono contenant des glyphes Noto Sans Math. Une notice de modification et d’attribution est ajoutée dans leurs métadonnées (name ID 10), sans altérer les notices de copyright ou de licence d’origine. Aucune des licences sources ne déclare de nom de police réservé après sa notice de copyright.

Le script de build copie ou télécharge les 17 faces et le donneur, exécute `scripts/augment-fonts.py`, puis `build.js` incorpore les 17 faces en Base64 dans `main.js` avec les quatre licences OFL. Les documents PMD générés avec cette mise en page contiennent le style et les polices nécessaires à leur restitution autonome. Conformément à l’OFL, ces licences des polices ne s’appliquent pas aux documents créés avec elles.

Les autres polices éventuellement incorporées dans des documents PMD par leurs auteurs conservent leurs propres licences.
