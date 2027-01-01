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

Les six faces statiques Cabin (400, 500 et 600, normales et italiques) proviennent de [`impallari/Cabin`](https://github.com/impallari/Cabin), commit `70efa8c3179359cc50b01ca184fec8a694156140`, dossier `fonts/TTF`.

Copyright 2018 The Cabin Project Authors (https://github.com/impallari/Cabin.git). Ces polices sont distribuées sous **SIL Open Font License 1.1**. Le texte complet figure dans `vendor/fonts/OFL-Cabin.txt` et dans `main.js` lorsqu’elles sont intégrées.

## Noto Sans Mono

La face statique `notosansmono-regular.ttf` provient du fichier `mono-regular.ttf` du répertoire [`crates/pmd-compile/fonts`](https://github.com/portable-markdown/pmd-rs/tree/main/crates/pmd-compile/fonts) de `pmd-rs`.

Copyright 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic). Cette police est distribuée sous **SIL Open Font License 1.1**. Le texte complet figure dans `vendor/fonts/OFL.txt` et dans `main.js` lorsqu’elle est intégrée.

Le script de build copie ou télécharge ces 15 fichiers, puis `build.js` les incorpore en Base64 dans `main.js` avec les trois licences. Les documents PMD générés avec cette mise en page contiennent le style et les polices nécessaires à leur restitution autonome. Conformément à l’OFL, ces licences des polices ne s’appliquent pas aux documents créés avec elles.

Les autres polices éventuellement incorporées dans des documents PMD par leurs auteurs conservent leurs propres licences.
