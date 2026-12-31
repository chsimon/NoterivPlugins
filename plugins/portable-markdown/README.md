# Portable Markdown for Noteriv

Edit **Portable Markdown (PMD)** files in Noteriv, render ` ```pmd ` fenced code blocks as SVG pages, and export PDF offline with the official PMD WebAssembly engine.

## Features

- Render complete PMD documents inside ` ```pmd ` code blocks as full-width SVG pages in live preview, reading mode, and split view.
- Switch between two sidebar panels in **Settings > Portable Markdown**:
  - **Panneau épuré**, the default, with only a vault style selector (`.css` or raw-CSS `.md`), **Rafraîchir**, and **Sauvegarder**.
  - **Panneau détaillé**, with the full PMD editor, conversion, validation, layout, sidebar preview and an adjacent, resizable SVG preview panel, and export controls.
- Work only on the current note in compact mode. The active PMD is temporary and is never edited manually in the panel.
- Choose a default vault style file (`.css` or `.md` containing raw CSS) for code-block previews and the compact panel.
- Export the active temporary PMD as PDF to a user-chosen location. The save dialog defaults to the current note's folder in the vault.
- Find `.pmd`, `.css`, and `.md` files recursively, with no arbitrary 1,000-entry cutoff.
- Create, edit, and save PMD documents in the detailed panel.
- Apply a local `.css` or raw-CSS `.md` file to the current document's `%PMD:style` section without changing its body, metadata, assets, or layout section.
- Keep unsaved detailed-panel drafts when closing the panel, switching files, creating a new document, or converting a note.
- Read a detailed-panel file again before overwriting it and ask for confirmation if it changed elsewhere.
- Check the PMD 0.1 container locally and validate documents with the official `pmd.wasm` engine.
- Preview generated SVG pages in the sidebar or in a second, adjacent resizable panel, export PDF, record layout, and recalculate formulas in the detailed panel.
- Convert the current Markdown note to PMD using `api.app.currentFile` at click time, and extract a PMD body to Markdown.
- Preserve fenced code blocks, indented code, and inline code during conversion.
- Embed local textual SVG images as UTF-8 assets.
- Use the official style and five Noto fonts in full builds.
- Restore the embedded engine after importing a replacement.
- Follow the active Noteriv theme, with the SVG panel and command icon.

## Requirements

- Noteriv desktop v4.10.0 or newer.
- A `main.js` built with the official engine and fonts is recommended. Importing only `pmd.wasm` enables validation but does not provide the official fonts and default layout.
- The compact panel, vault style selector, and native PDF save dialog are desktop features. Mobile has a reduced plugin sandbox and is not the target of version 0.5.4.

## Installation

1. Copy the `portable-markdown` folder into `VAULT/.noteriv/plugins/`.
2. Ensure `portable-markdown` is listed in `.noteriv/plugin-config.json`, preserving the other entries.
3. Restart Noteriv.
4. Open **Settings > Ecosystem > Plugins** and enable **Portable Markdown** if needed.
5. Open **Panneau épuré** or select **Panneau détaillé** in **Settings > Portable Markdown**.

Noteriv downloads only `manifest.json` and `main.js` for community plugins. The full MIT notices for `pmd-web` and `pmd-rs` are therefore embedded as comments in `main.js`. The Noto SIL Open Font License is also embedded when the fonts are included.

## Usage

### Choose the panel and default style

**Settings > Portable Markdown** provides:

- **Panneau latéral**: **Panneau épuré** by default, or **Panneau détaillé**.
- **Style CSS par défaut**: a `.css` or `.md` file from the vault, or **Style propre à chaque document PMD** when the field is empty.
- The existing default language and offline engine controls.

A `.md` style file must contain **only raw UTF-8 CSS**, without Markdown prose, headings, or code fences. This lets a Noteriv note serve as the shared default style for the compact panel and code-block previews. The style note itself is never changed.

Saving a changed panel mode or default style replaces the sidebar registration and immediately remounts an open panel with the new settings. The saved `.css` or `.md` path is reloaded on the next plugin start. Existing code-block previews can then be updated with **Rafraîchir**.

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

The compact panel reads the note returned by `api.app.currentFile` at action time. If that main note has no PMD but a clicked or rendered PMD block remains visible in split view, it uses that block's note, identified by Noteriv's `data-note-path`. Detached blocks never make it fall back to a previously open note.

- The active PMD is the current `.pmd` document itself, or a ` ```pmd ` block in the current or active split Markdown note.
- With several blocks, the active block is the last one clicked or rendered; otherwise the first block is used.
- The CSS selector lists vault `.css` and raw-CSS `.md` files recursively. The initial value is the default style from Settings.
- **Rafraîchir** re-reads the current note, or uses the latest rendered sources in the active split note, and updates only that note's rendered code-block previews with the selected CSS.
- **Sauvegarder** prepares a fresh temporary PMD from the active block and the selected CSS, then exports its PDF.

The selected CSS replaces `%PMD:style` at render or export time only. If the official engine reports a stale layout, the layout is recalculated in memory. The note, its code blocks, and any `.pmd` files are not modified. No temporary `.pmd` file is written to the vault.

### Save the PDF

On desktop, **Sauvegarder** opens Noteriv's native save dialog. The proposed path is:

```text
VAULT/<current-note-folder>/<current-note-name>.pdf
```

Choose another filename or location if needed, then confirm. The `.pdf` extension is added when missing. Cancelling writes nothing. The selected path is granted by Noteriv's save dialog before the binary PDF is written.

If the native dialog or binary writer is unavailable, the plugin falls back to a browser PDF download. In that fallback, the browser controls the actual download folder.

### Use the detailed panel

The detailed panel keeps the full workflow:

1. Convert a Markdown note or choose an existing `.pmd` file.
2. Edit the source, apply a local `.css` or raw-CSS `.md` file, validate, record layout, or recalculate formulas.
3. Click **Enregistrer** to write the `.pmd` file.
4. Use **Aperçu latéral** for the existing sidebar preview, **Grand aperçu** for the adjacent SVG panel, **Exporter PDF**, or **Extraire en .md**.

**Grand aperçu** opens a second Noteriv plugin panel beside the detailed panel, which remains open. It contains every generated SVG page with vertical scrolling. Drag the panel's left edge to resize it, double-click that edge to reset its width, or focus the separator and use the left and right arrow keys. Close it with the panel's **×** button or its ribbon button. It uses independent image URLs and does not change the sidebar preview, the PMD source, or any vault file.

Unsaved panel text is kept in memory and can be restored after closing the panel, switching files, clicking **Nouveau**, or converting a note. Drafts last for the current application session, not across a full application restart.

Before overwriting the loaded file, the plugin reads it again. If it changed or disappeared elsewhere, the panel asks for confirmation. Cancelling preserves the draft.

### Style file limits

Vault and local `.css` and `.md` style files must be UTF-8 and no larger than 2 MB. A `.md` style file contains raw CSS only, not a fenced code block or a Markdown document with embedded CSS. CSS lines cannot start with `%PMD:`, which prevents accidental injection of PMD sections. Every `url(asset:...)` reference must match an asset already present in the document. Choosing a style file does not import font files automatically.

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
- Emoji, footnotes, and non-Latin text trigger compatibility warnings because the embedded font subsets may not contain the required glyphs.

PMD 0.1 is still a draft and layout is proposed for PMD 0.2. The format may evolve.

## Development

The repository includes the build script, template, official adapter, tests, and package metadata:

```sh
node build.js
node --check main.js
node --test tests/test.js
```

The suite contains 47 tests. Without `pmd.wasm` and all five fonts, the three real-engine tests are explicitly skipped. A full build should run all 47 tests, including official engine validation, SVG generation, stale-layout detection, default-style code-block rendering, panel remounting, split-view refresh, adjacent SVG panel viewing and resizing, and confirmation that the note remains unchanged.

To compile the official engine and fonts, run `./build-pmd-wasm.sh` with Git, Node.js, rustup, and network access available. See `build-pmd-wasm.sh` for the pinned official build steps. Run `node build.js` again after changing `src/main.template.js` and before publishing `main.js`.

## Third-party notices

See `THIRD_PARTY_NOTICES.md` for details. The complete MIT texts for `pmd-web` and `pmd-rs` are also embedded in `main.js`, and the SIL Open Font License is embedded when the Noto fonts are included.

## Sources

- [Portable Markdown](https://portablemarkdown.com)
- [PMD specification](https://github.com/portable-markdown/spec)
- [Reference implementation](https://github.com/portable-markdown/pmd-rs)
- [Web viewer](https://github.com/portable-markdown/pmd-web)
- [Noteriv](https://github.com/thejacedev/Noteriv)

