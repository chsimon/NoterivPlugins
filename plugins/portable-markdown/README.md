# Portable Markdown for Noteriv

Edit **Portable Markdown (PMD)** files in Noteriv, render ` ```pmd ` fenced code blocks as SVG pages, and export PDF offline with the official PMD WebAssembly engine.

## Features

- Render complete PMD documents inside ` ```pmd ` code blocks as full-width SVG pages in live preview, reading mode, and split view.
- Choose the main sidebar panel in **Settings > Portable Markdown**:
  - **Panneau épuré**, the default, titled **PORTABLE MARKDOWN**, with **Rafraîchir** and **Export PDF**. Opening it automatically converts the current note to a temporary PMD and opens the adjacent **Aperçu PMD**.
  - **Panneau détaillé**, with the full PMD editor, conversion, validation, layout, **Vignette d'aperçu** and export controls.
- Keep the resizable **Aperçu PMD** between the central editor panes and the main panel. A single ribbon icon opens both together, and closing either one closes both.
- Work only on the current note in compact mode. The active PMD is temporary, is never edited manually, and no intermediate `.pmd` file is written.
- Choose a style directory inside or outside the vault, then choose a `.css` or raw-CSS `.md` file for code-block previews and automatic compact-panel conversion.
- Export PDF from the compact panel's current **Aperçu PMD** or from the detailed panel.
- Find `.pmd`, `.css`, and `.md` files recursively, with no arbitrary 1,000-entry cutoff.
- Create, edit, and save PMD documents in the detailed panel.
- Apply a local `.css` or raw-CSS `.md` file to the current document's `%PMD:style` section without changing its body, metadata, assets, or layout section.
- Keep unsaved detailed-panel drafts when closing the panel, switching files, creating a new document, or converting a note.
- Read a detailed-panel file again before overwriting it and ask for confirmation if it changed elsewhere.
- Check the PMD 0.1 container locally and validate documents with the official `pmd.wasm` engine.
- Preview generated SVG pages in the **Vignette d'aperçu** or in the adjacent resizable **Aperçu PMD**, export PDF, record layout, and recalculate formulas in the detailed panel.
- Convert the current Markdown note to PMD using `api.app.currentFile` at click time, and extract a PMD body to Markdown.
- Preserve fenced code blocks, indented code, and inline code during conversion.
- Embed local textual SVG images as UTF-8 assets.
- Use the built-in monochrome Tiemessen style and 17 static Newsreader, Cabin, and Noto Sans Mono font faces in full builds, completed with arrows, Greek, mathematical operators, and common symbols from Noto Sans Math, with four OFL licenses.
- Restore the embedded engine after importing a replacement.
- Follow the active Noteriv theme, with the SVG panel and command icon.

## Requirements

- Noteriv desktop v4.10.0 or newer.
- A `main.js` built with the official engine and fonts is recommended. Importing only `pmd.wasm` enables validation but does not provide the official fonts and default layout.
- The compact panel, automatic adjacent preview, and directory style selector are desktop features. Mobile has a reduced plugin sandbox and is not the target of version 0.5.10.

## Installation

1. Copy the `portable-markdown` folder into `VAULT/.noteriv/plugins/`.
2. Ensure `portable-markdown` is listed in `.noteriv/plugin-config.json`, preserving the other entries.
3. Restart Noteriv.
4. Open **Settings > Ecosystem > Plugins** and enable **Portable Markdown** if needed.
5. Open **PORTABLE MARKDOWN** (the compact panel) or select **Panneau détaillé** in **Settings > Portable Markdown**.

Noteriv downloads only `manifest.json` and `main.js` for community plugins. The full MIT notices for `pmd-web` and `pmd-rs` are therefore embedded as comments in `main.js`. The four SIL Open Font License texts for Newsreader, Cabin, Noto Sans Mono, and the Noto Sans Math glyph donor are also embedded when the fonts are included.

## Usage

### Choose the panel and default style

**Settings > Portable Markdown** provides, in this order:

- **Panneau latéral** as the first setting: **Panneau épuré (défaut)** or **Panneau détaillé**.
- **Répertoire des styles**, using the desktop directory picker. The directory can be inside or outside the vault.
- **Style par défaut**, populated from the `.css` and `.md` files in the chosen directory, or **Style du document, sinon Tiemessen monochrome (intégré)** when the field is empty.
- The existing default language and offline engine controls.

Style priority is: an explicitly selected style, then the PMD document's own style, then the built-in Tiemessen style for Markdown conversions and PMD documents without a style. Temporary previews automatically add any missing embedded Tiemessen fonts referenced by the selected CSS while preserving the CSS and the document's other sections.

A `.md` style file must contain **only raw UTF-8 CSS**, without Markdown prose, headings, or code fences. This lets a Noteriv note serve as the shared default style for the compact panel and code-block previews. The style note itself is never changed.

Noteriv does not retain access to an arbitrary external directory after a restart. The selected directory style is therefore validated and its content is copied into the plugin configuration, up to the existing 2 MB limit, so it remains available offline. Reselect the directory and style after editing that file. Older configurations containing only a vault-relative `defaultStyle` path remain compatible and are still reread from the vault on each use.

Saving a changed panel mode or default style replaces the single sidebar registration and immediately remounts an open panel with the new settings. The adjacent preview is recreated with it. In compact mode, this automatically reconverts the current note and refreshes **Aperçu PMD**. Code-block previews use the default style when they are rendered again.

### Preview PMD inside a note

1. Put a complete PMD document in a fenced code block with the `pmd` language:

   ````markdown
   ```pmd
   %PMD-0.1
   %PMD:meta
   title: Example
   %PMD:body
   # Example

   Text.
   %PMD:end
   ```
   ````

   Additional fence information after `pmd`, such as `` ```pmd titre="Demo" ``, is accepted just as it is by Noteriv's code-block registry.

2. In live preview, reading mode, or split view, the block renders as official SVG pages with a status line for the title, page count, and applied style.
3. Edit the source beside the rendered pages in split view. Noteriv can call the processor again when the block changes or re-enters the viewport.
4. Invalid blocks show their structural or engine problems inline.

The processor affects editor rendering only. Noteriv's separate export and publish pipeline does not run plugin code-block processors.

### Use the compact panel

Opening **PORTABLE MARKDOWN** (the compact panel) immediately reads the note returned by `api.app.currentFile` and its live editor content. Its help reads **Conversion automatique de la note courante**.

- A current `.pmd` document is used directly. A Markdown note is converted to PMD in memory.
- The default `.css` or raw-CSS `.md` style from Settings is applied to this temporary copy. If the official engine reports a stale layout, it is recalculated in memory.
- The single ribbon icon opens the compact panel and **Aperçu PMD** together. The preview sits between the central editor panes and the compact panel. No intermediate document, `.pmd` file, or editor panel is created.
- **Rafraîchir** reads the currently active note again, reconverts it if needed, and replaces **Aperçu PMD**.
- **Export PDF** exports the PDF corresponding to the current **Aperçu PMD**, proposing the note's folder and filename by default. After changing the note, use **Rafraîchir** before exporting.
- Closing or replacing the compact panel closes its **Aperçu PMD**. The preview's **×** button closes both panels as well.

The source note, the style note, and existing `.pmd` files are never modified by this automatic workflow.

### Export PDF from either panel

Use **Export PDF** in **PORTABLE MARKDOWN** to export the current **Aperçu PMD** through the desktop save dialog when available, with a browser download as fallback. Noteriv's standard save dialog uses a Markdown filter: if macOS returns `name.pdf.md`, the plugin corrects it to `name.pdf` instead of producing `name.pdf.md.pdf`. The `pdf-suffix-r2` correction also repairs an already doubled `name.pdf.md.pdf`, while preserving an exact `name.pdf` and ordinary dotted filenames. When that correction changes a path outside the vault, a second native dialog titled **Confirmez le dossier pour autoriser l’écriture du PDF** asks you to select the destination folder, because Noteriv only grants write access to the exact path returned by the first dialog. Selecting the folder authorizes the corrected PDF; cancelling writes nothing. An exact `.pdf` path and targets inside the vault do not require this second dialog. Use **Exporter PDF** in **Panneau détaillé** to export the detailed document through a browser download. PDF export itself never writes an intermediate `.pmd` file.

### Verify or repair the installed `main.js`

A source archive does not prove that Noteriv loaded the corrected file. Check the actual installed file, replacing the example path with your vault path:

```bash
node scripts/verify-pdf-export.js "/Users/simon/VAULT/.noteriv/plugins/portable-markdown/main.js"
```

The checker evaluates the installed JavaScript and requires the `pdf-suffix-r2` marker. It tests vault and outside-vault suffix normalization with a simulated Noteriv bridge; this is not a real macOS/Noteriv validation. If the marker is absent, apply the backup-first patch to that same installed file:

```bash
node scripts/apply-pdf-export-fix.js "/Users/simon/VAULT/.noteriv/plugins/portable-markdown/main.js"
```

The patch replaces only the PDF export block and its visible fix marker. It verifies the patched temporary file before installation, creates a `.before-pdf-suffix-r2` backup, and checks that the embedded Wasm, style, and font declarations remain byte-for-byte unchanged. It does not require rebuilding or replacing the embedded engine. Disable and re-enable Portable Markdown in Noteriv, or restart Noteriv, then run the verification command again. If Noteriv still behaves like the old version, the verification identifies a stale or wrong installed `main.js` instead of silently accepting it.

### Use the detailed panel

The detailed panel keeps the full workflow:

1. Convert a Markdown note or choose an existing `.pmd` file.
2. Edit the source, apply a local `.css` or raw-CSS `.md` file, validate, record layout, or recalculate formulas.
3. Click **Enregistrer** to write the `.pmd` file.
4. Use **Vignette d'aperçu** for the inline preview, **Aperçu PMD** for the adjacent SVG panel, **Exporter PDF**, or **Extraire en .md**.

**Aperçu PMD** is created as an adjacent panel between the central editor panes and the detailed panel, which remains open to its right. Only the main panel is registered with Noteriv, so there is one ribbon icon rather than two. The preview contains every generated SVG page with vertical scrolling. Drag the panel's left edge to resize it, double-click that edge to reset its width, or focus the separator and use the left and right arrow keys. Clicking the main ribbon icon or either panel's **×** button closes both. It uses independent image URLs and does not change the **Vignette d'aperçu**, the PMD source, or any vault file.

Unsaved panel text is kept in memory and can be restored after closing the panel, switching files, clicking **Nouveau**, or converting a note. Drafts last for the current application session, not across a full application restart.

Before overwriting the loaded file, the plugin reads it again. If it changed or disappeared elsewhere, the panel asks for confirmation. Cancelling preserves the draft.

### Style file limits

Vault, local, and directory-selected `.css` and `.md` style files must be UTF-8 and no larger than 2 MB. A `.md` style file contains raw CSS only, not a fenced code block or a Markdown document with embedded CSS. CSS lines cannot start with `%PMD:`, which prevents accidental injection of PMD sections. In temporary previews, every `url(asset:...)` reference must match an asset already present in the document or one of the embedded Tiemessen fonts, which are added automatically when missing. Other missing assets are reported before the official engine runs. Manually applying a style in the detailed panel still requires every referenced asset to be present.

### Embedded symbols and glyphs

All 17 faces include the complete arrows block U+2190–U+21FF (`←`, `→`, `↔`, `⇐`, `⇒`, `⇔`, etc.), the mathematical operators block U+2200–U+22FF, and the Noto Sans Math glyphs available in the Greek, letterlike, technical, geometric, miscellaneous-symbol, and dingbat blocks. Existing glyphs are never replaced. The additions are merged into each static face, so bold and italic text does not depend on a system fallback or on PMD synthesizing a missing face. Noto Sans Mono keeps a fixed advance width for the added symbols.

This expands coverage but does not make the fonts complete Unicode fonts: unsupported emoji, writing systems, and a few dingbats can still produce a compatibility warning or a `missing-glyph` error.

## Offline behavior and engine selection

The plugin does not download anything during normal use. The official engine is either embedded in `main.js` or imported in **Settings > Portable Markdown**, then stored in the vault.

An explicitly imported engine remains preferred until you click **Réutiliser le moteur intégré**. That button removes the imported cache and restores the engine shipped with the current plugin, allowing later plugin updates to use their own embedded engine.

## Conversion limits

The JavaScript converter is intentionally simpler than `pmd compile`:

- Frontmatter support is a YAML subset. Short flow lists such as `tags: [a, b]` become repeated `keyword` entries.
- An invalid date such as `2026-12-26 10:30` is omitted with a warning instead of failing the whole conversion. Use an ISO value such as `2026-12-26T10:30:00+01:00`.
- Wiki links become plain text outside code.
- Fenced code blocks, indented code, and inline code spans are left unchanged.
- Remote images become links.
- Only local textual SVG files are embedded automatically. Use `pmd compile` for PNG, JPEG, and other binary assets.
- HTML is escaped and tables receive their required outer pipes outside code.
- Markdown extraction recovers UTF-8 SVG assets, not Base64 binary assets.
- Emoji, footnotes, and writing systems outside the embedded coverage trigger compatibility warnings because the fonts may not contain the required glyphs. Greek and the documented symbol blocks are now covered.

PMD 0.1 is still a draft and layout is proposed for PMD 0.2. The format may evolve.

## Development

The repository includes the build script, template, official adapter, tests, and package metadata:

```sh
node build.js
node --check main.js
node --test tests/test.js
```

The Node suite contains 67 tests. Without `pmd.wasm`, the four real-engine tests are explicitly skipped, leaving 63 passing tests. A full build should run all 67 tests, including official engine validation, SVG generation, stale-layout detection, default-style code-block rendering, automatic compact-panel conversion and **Aperçu PMD** opening, compact-panel PDF export, macOS `.pdf.md` suffix correction in and outside the vault, repair of an existing `.pdf.md.pdf` suffix, destination-folder authorization, single-icon panel coupling, refresh after a note change, panel remounting, adjacent SVG panel viewing and resizing, directory and legacy-vault style selection, embedded-font injection, arrow and symbol coverage, and confirmation that no intermediate file is written.

To compile the official engine and fonts, run `./build-pmd-wasm.sh` with Git, Node.js, rustup, curl, Python 3 with `fontTools`, and network access available. The script fetches the pinned Noto Sans Math donor and runs `scripts/augment-fonts.py`, which verifies every modified font, preserves existing mappings, and is idempotent. See `build-pmd-wasm.sh` for the pinned font versions and official build steps. Run `node build.js` again after changing `src/main.template.js` and before publishing `main.js`. A local build without `pmd.wasm` is only for tests and must not be published as a complete plugin.

## Third-party notices

See `THIRD_PARTY_NOTICES.md` for details. The complete MIT texts for `pmd-web` and `pmd-rs` are also embedded in `main.js`. The four SIL Open Font License texts are embedded with the 17 faces, including the license of the Noto Sans Math glyph donor.

## Sources

- [Portable Markdown](https://portablemarkdown.com)
- [PMD specification](https://github.com/portable-markdown/spec)
- [Reference implementation](https://github.com/portable-markdown/pmd-rs)
- [Web viewer](https://github.com/portable-markdown/pmd-web)
- [Noteriv](https://github.com/thejacedev/Noteriv)

