"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const plugin = require("../main.js");

function createEnvironment(initialFiles = {}) {
  const files = new Map(Object.entries(initialFiles));
  const commands = new Map();
  const panels = new Map();
  const settings = new Map();
  const codeBlockProcessors = new Map();
  const notices = [];
  let editorContent = null;

  const api = {
    vault: {
      read: async (filePath) => files.has(filePath) ? files.get(filePath) : null,
      write: async (filePath, content) => { files.set(filePath, content); return true; },
      exists: async (filePath) => files.has(filePath),
      delete: async (filePath) => files.delete(filePath),
      list: async (dir = "") => {
        const found = new Map();
        const prefix = dir ? dir.replace(/\/$/, "") + "/" : "";
        for (const filePath of files.keys()) {
          if (prefix && !filePath.startsWith(prefix)) continue;
          const remainder = filePath.slice(prefix.length);
          if (!remainder) continue;
          const slash = remainder.indexOf("/");
          if (slash < 0) found.set(remainder, { path: prefix + remainder, name: remainder, isDir: false });
          else {
            const name = remainder.slice(0, slash);
            found.set(name, { path: prefix + name, name, isDir: true });
          }
        }
        return [...found.values()];
      }
    },
    ui: {
      addCommand: (command) => commands.set(command.id, command),
      removeCommand: (id) => commands.delete(id),
      addSidebarPanel: (panel) => panels.set(panel.id, panel),
      removeSidebarPanel: (id) => panels.delete(id),
      addSettingsTab: (tab) => settings.set(tab.id, tab),
      removeSettingsTab: (id) => settings.delete(id),
      addStatusBarItem: () => {},
      removeStatusBarItem: () => {},
      showNotice: (message) => notices.push(message)
    },
    events: { on: () => {}, off: () => {}, emit: () => {} },
    editor: {
      getContent: () => editorContent,
      setContent: (content) => { editorContent = content; },
      insertAtCursor: (content) => { editorContent = (editorContent || "") + content; },
      getSelection: () => "",
      replaceSelection: (content) => { editorContent = content; },
      getCursorPosition: () => ({ line: 0, ch: 0 })
    },
    markdown: {
      registerCodeBlockProcessor: (language, processor) => codeBlockProcessors.set(language, processor),
      unregisterCodeBlockProcessor: (language) => codeBlockProcessors.delete(language)
    },
    app: { version: "4.10.0", vaultPath: "/vault", currentFile: "Notes/Test.md" }
  };

  return {
    api, files, commands, panels, settings, codeBlockProcessors, notices,
    setEditorContent: (content) => { editorContent = content; }
  };
}

class FakeElement {
  constructor(tagName = "div") {
    this.tagName = tagName;
    this.children = [];
    this.listeners = Object.create(null);
    this.queries = Object.create(null);
    this.dataset = {};
    this.style = {};
    this.value = "";
    this.textContent = "";
    this.className = "";
    this.hidden = false;
    this.disabled = false;
    this.confirm = null;
    this.parentNode = null;
    this.parentElement = null;
  }
  addEventListener(type, listener) {
    (this.listeners[type] || (this.listeners[type] = [])).push(listener);
  }
  removeEventListener(type, listener) {
    this.listeners[type] = (this.listeners[type] || []).filter((candidate) => candidate !== listener);
  }
  setAttribute(name, value) { this[name] = value; }
  async emit(type) {
    for (const listener of this.listeners[type] || []) await listener({ target: this });
  }
  append(...children) {
    for (const child of children) {
      if (child && typeof child === "object") {
        child.parentNode = this;
        child.parentElement = this;
      }
      this.children.push(child);
    }
  }
  insertBefore(child, reference) {
    if (child && typeof child === "object") {
      child.parentNode = this;
      child.parentElement = this;
    }
    const index = this.children.indexOf(reference);
    if (index < 0) this.children.push(child);
    else this.children.splice(index, 0, child);
    return child;
  }
  removeChild(child) {
    this.children = this.children.filter((candidate) => candidate !== child);
    if (child && typeof child === "object") {
      child.parentNode = null;
      child.parentElement = null;
    }
    return child;
  }
  replaceChildren(...children) {
    for (const child of this.children) {
      if (child && typeof child === "object") {
        child.parentNode = null;
        child.parentElement = null;
      }
    }
    this.children = [];
    this.value = "";
    this.append(...children);
  }
  querySelector(selector) { return this.queries[selector] || null; }
  querySelectorAll() { return []; }
  hasAttribute(name) { return name === "data-confirm" && Boolean(this.confirm); }
  focus() {
    if (typeof document !== "undefined" && document) document.activeElement = this;
  }
  remove() {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter((child) => child !== this);
    this.parentNode = null;
    this.parentElement = null;
  }
  click() { return this.emit("click"); }
}

async function settlePanel() {
  for (let index = 0; index < 8; index += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

function createPanelHarness() {
  const root = new FakeElement();
  const roles = {};
  for (const name of ["files", "drafts", "convert-path", "path", "style-file", "style-file-name", "source", "status", "confirm", "confirm-message", "pages"]) {
    const tagName = name === "source" ? "textarea" : name === "style-file" || name.includes("path") ? "input" : "div";
    const element = new FakeElement(tagName);
    roles[name] = element;
    root.queries['[data-role="' + name + '"]'] = element;
  }
  roles["style-file"].files = [];
  roles.drafts.hidden = true;
  roles.confirm.hidden = true;
  roles.pages.hidden = true;
  const actions = {};
  const buttons = [];
  for (const name of ["convert", "refresh", "new", "apply-style", "save", "validate", "preview", "large-preview", "record", "recalculate", "pdf", "extract"]) {
    const button = new FakeElement("button");
    button.dataset.action = name;
    actions[name] = button;
    buttons.push(button);
  }
  const accept = new FakeElement("button");
  const cancel = new FakeElement("button");
  accept.confirm = "accept";
  cancel.confirm = "cancel";
  buttons.push(accept, cancel);
  root.queries['[data-confirm="accept"]'] = accept;
  root.queries['[data-confirm="cancel"]'] = cancel;
  root.querySelectorAll = (selector) => selector === "button" ? buttons : selector === "[data-action]" ? Object.values(actions) : [];
  const container = {
    _innerHTML: "",
    querySelector: (selector) => selector === ".nr-pmd" ? root : null
  };
  Object.defineProperty(container, "innerHTML", {
    get() { return this._innerHTML; },
    set(value) { this._innerHTML = value; }
  });
  global.document = {
    createElement: (tagName) => new FakeElement(tagName),
    body: new FakeElement("body")
  };
  return { container, root, roles, actions, accept, cancel };
}

function createCompactPanelHarness() {
  const root = new FakeElement();
  const roles = {};
  for (const name of ["status"]) {
    const element = new FakeElement("div");
    roles[name] = element;
    root.queries['[data-role="' + name + '"]'] = element;
  }
  const actions = {};
  const buttons = [];
  for (const name of ["refresh", "pdf"]) {
    const button = new FakeElement("button");
    button.dataset.action = name;
    actions[name] = button;
    buttons.push(button);
  }
  root.querySelectorAll = (selector) => selector === "button" ? buttons : selector === "[data-action]" ? Object.values(actions) : [];
  const container = {
    _innerHTML: "",
    querySelector: (selector) => selector === ".nr-pmd" ? root : null
  };
  Object.defineProperty(container, "innerHTML", {
    get() { return this._innerHTML; },
    set(value) { this._innerHTML = value; }
  });
  global.document = {
    createElement: (tagName) => new FakeElement(tagName),
    body: new FakeElement("body")
  };
  return { container, root, roles, actions };
}

function createSettingsHarness() {
  const roles = {};
  for (const name of ["engine-file", "engine-status", "language", "panel-mode", "style-directory", "style-directory-name", "default-style", "status"]) {
    const tagName = name === "engine-file" || name === "style-directory"
      ? "input"
      : name === "default-style" || name === "panel-mode" ? "select" : "div";
    const element = new FakeElement(tagName);
    roles[name] = element;
  }
  roles["engine-file"].files = [];
  roles["style-directory"].files = [];
  const actions = {};
  for (const name of ["save", "test", "restore"]) {
    const button = new FakeElement("button");
    button.dataset.action = name;
    actions[name] = button;
  }
  const container = {
    _innerHTML: "",
    querySelector(selector) {
      const role = selector.match(/^\[data-role="([^"]+)"\]$/)?.[1];
      if (role) return roles[role] || null;
      const action = selector.match(/^\[data-action="([^"]+)"\]$/)?.[1];
      return action ? actions[action] || null : null;
    }
  };
  Object.defineProperty(container, "innerHTML", {
    get() { return this._innerHTML; },
    set(value) { this._innerHTML = value; }
  });
  global.document = {
    createElement: (tagName) => new FakeElement(tagName),
    body: new FakeElement("body")
  };
  return { container, roles, actions };
}

async function loadPanelFile(target, source) {
  env.files.set(target, source);
  const harness = createPanelHarness();
  plugin._test.renderPanel(harness.container);
  await settlePanel();
  harness.roles.files.value = target;
  await harness.roles.files.emit("change");
  await settlePanel();
  return harness;
}

function localCssFile(name, content) {
  return {
    name,
    arrayBuffer: async () => new TextEncoder().encode(content).buffer
  };
}

function readFontTables(bytes) {
  const tableCount = bytes.readUInt16BE(4);
  const tables = new Map();
  for (let index = 0; index < tableCount; index += 1) {
    const record = 12 + index * 16;
    const tag = bytes.toString("ascii", record, record + 4);
    tables.set(tag, {
      offset: bytes.readUInt32BE(record + 8),
      length: bytes.readUInt32BE(record + 12)
    });
  }
  return tables;
}

function readFontCodepoints(bytes) {
  const tables = readFontTables(bytes);
  const cmap = tables.get("cmap");
  assert.ok(cmap, "table cmap absente");
  const recordCount = bytes.readUInt16BE(cmap.offset + 2);
  let subtable = null;
  for (let index = 0; index < recordCount; index += 1) {
    const record = cmap.offset + 4 + index * 8;
    const offset = cmap.offset + bytes.readUInt32BE(record + 4);
    const format = bytes.readUInt16BE(offset);
    if (format === 12 || (format === 4 && !subtable)) subtable = offset;
    if (format === 12) break;
  }
  assert.ok(subtable !== null, "cmap Unicode format 4 ou 12 absent");
  const format = bytes.readUInt16BE(subtable);
  const codepoints = new Set();
  if (format === 12) {
    const groupCount = bytes.readUInt32BE(subtable + 12);
    for (let index = 0; index < groupCount; index += 1) {
      const group = subtable + 16 + index * 12;
      const start = bytes.readUInt32BE(group);
      const end = bytes.readUInt32BE(group + 4);
      const glyph = bytes.readUInt32BE(group + 8);
      for (let codepoint = start; codepoint <= end; codepoint += 1) {
        if (glyph + codepoint - start !== 0) codepoints.add(codepoint);
      }
    }
    return codepoints;
  }
  const segmentCount = bytes.readUInt16BE(subtable + 6) / 2;
  const ends = subtable + 14;
  const starts = ends + segmentCount * 2 + 2;
  const deltas = starts + segmentCount * 2;
  const ranges = deltas + segmentCount * 2;
  for (let index = 0; index < segmentCount; index += 1) {
    const end = bytes.readUInt16BE(ends + index * 2);
    const start = bytes.readUInt16BE(starts + index * 2);
    const delta = bytes.readUInt16BE(deltas + index * 2);
    const rangeOffset = bytes.readUInt16BE(ranges + index * 2);
    for (let codepoint = start; codepoint <= end && codepoint !== 0xffff; codepoint += 1) {
      let glyph = 0;
      if (rangeOffset === 0) {
        glyph = (codepoint + delta) & 0xffff;
      } else {
        const address = ranges + index * 2 + rangeOffset + (codepoint - start) * 2;
        glyph = bytes.readUInt16BE(address);
        if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
      }
      if (glyph !== 0) codepoints.add(codepoint);
    }
  }
  return codepoints;
}

let env;

test.beforeEach(async () => {
  // Les anciens tests du panneau complet restent explicites ; des tests dédiés
  // vérifient séparément que le panneau épuré est bien le défaut.
  env = createEnvironment({
    ".noteriv/plugins/portable-markdown/config.json": JSON.stringify({
      defaultLanguage: "fr",
      panelMode: "detailed",
      defaultStyle: ""
    })
  });
  await plugin.onLoad(env.api);
  plugin._test.resetDrafts();
});

test.afterEach(() => {
  plugin.onUnload();
  delete global.document;
  delete global.window;
});

test("le fichier PMD minimal officiel est structurellement valide", () => {
  const minimal = fs.readFileSync(path.join(__dirname, "minimal.pmd"), "utf8");
  const result = plugin._test.parsePmd(minimal);
  assert.equal(result.valid, true, JSON.stringify(result.problems));
  assert.equal(result.meta[0].value, "Hello");
  assert.match(result.body, /A single paragraph\./);
});

test("le contrôle local refuse CR, BOM, marqueurs inconnus et fin absente", () => {
  const minimal = fs.readFileSync(path.join(__dirname, "minimal.pmd"), "utf8");
  assert.equal(plugin._test.parsePmd(minimal.replace(/\n/g, "\r\n")).valid, false);
  assert.equal(plugin._test.parsePmd("\uFEFF" + minimal).valid, false);
  assert.equal(plugin._test.parsePmd(minimal.replace("%PMD:end", "%PMD:unknown")).valid, false);
  assert.equal(plugin._test.parsePmd(minimal.replace("%PMD:end\n", "")).valid, false);
});

test("le style CSS remplace ou insère uniquement la section style", () => {
  const source = [
    "%PMD-0.1",
    "%PMD:meta",
    "title: Test",
    "%PMD:body",
    "# Titre",
    "%PMD:style",
    "body { color: red; }",
    "%PMD:asset font-1 font/ttf base64",
    "AA==",
    "%PMD:layout",
    "version: 1",
    "%PMD:end",
    ""
  ].join("\n");
  assert.equal(plugin._test.parsePmd(source).valid, true);
  const css = "\uFEFF@page { size: A5; }\r\nbody { color: blue; }\r\n";
  const revised = plugin._test.replacePmdStyle(source, css);
  assert.equal(plugin._test.parsePmd(revised).valid, true, JSON.stringify(plugin._test.parsePmd(revised).problems));
  assert.match(revised, /%PMD:style\n@page \{ size: A5; \}\nbody \{ color: blue; \}\n%PMD:asset/);
  assert.doesNotMatch(revised, /color: red|\r|\uFEFF/);
  assert.match(revised, /# Titre/);
  assert.match(revised, /%PMD:asset font-1 font\/ttf base64\nAA==/);
  assert.match(revised, /%PMD:layout\nversion: 1\n%PMD:end\n$/);

  const withoutStyle = source.replace("%PMD:style\nbody { color: red; }\n", "");
  const inserted = plugin._test.replacePmdStyle(withoutStyle, "body { color: green; }");
  assert.equal(plugin._test.parsePmd(inserted).valid, true);
  assert.ok(inserted.indexOf("%PMD:style") < inserted.indexOf("%PMD:asset"));
  assert.match(inserted, /%PMD:style\nbody \{ color: green; \}\n%PMD:asset/);
});

test("les fichiers de style .css et .md sont validés avant toute modification du document", async () => {
  const minimal = fs.readFileSync(path.join(__dirname, "minimal.pmd"), "utf8");
  assert.throws(() => plugin._test.replacePmdStyle(minimal, "%PMD:body\nTexte injecté"), /marqueur %PMD:/);
  assert.throws(() => plugin._test.replacePmdStyle(minimal, " \n"), /vide/);
  await assert.rejects(
    () => plugin._test.readStyleFile({ name: "style.txt", arrayBuffer: async () => { throw new Error("ne doit pas être lu"); } }),
    /extension \.css ou \.md/
  );
  await assert.rejects(
    () => plugin._test.readStyleFile({ name: "style.css", arrayBuffer: async () => Uint8Array.from([0xff]).buffer }),
    /UTF-8/
  );
  assert.equal(
    await plugin._test.readStyleFile(localCssFile("style.md", "body { color: navy; }\n")),
    "body { color: navy; }"
  );
});

test("les dates et langues PMD sont contrôlées", () => {
  assert.equal(plugin._test.validDateValue("2026-02-28"), true);
  assert.equal(plugin._test.validDateValue("2026-02-30"), false);
  assert.equal(plugin._test.validDateValue("2026-12-23T14:30:00+01:00"), true);
  assert.equal(plugin._test.validDateValue("2026-12-23T14:30:00"), false);
  assert.equal(plugin._test.validLanguage("fr"), true);
  assert.equal(plugin._test.validLanguage("pt-BR"), true);
  assert.equal(plugin._test.validLanguage("x"), false);
});

test("la conversion Markdown conserve les métadonnées simples et échappe les marqueurs", async () => {
  const markdown = [
    "---",
    'title: "Démonstration"',
    "authors:",
    '  - "Ada Lovelace"',
    '  - "Grace Hopper"',
    "tags:",
    "  - note",
    "  - pmd",
    "---",
    "# Démonstration",
    "",
    "Voir [[Autre note|le alias]].",
    "",
    "%PMD:ceci-est-du-texte",
    ""
  ].join("\n");
  const result = await plugin._test.markdownToPmd(markdown, "Notes/Test.md");
  assert.equal(result.validation.valid, true, JSON.stringify(result.validation.problems));
  assert.match(result.source, /title: Démonstration/);
  assert.equal((result.source.match(/^author:/gm) || []).length, 2);
  assert.equal((result.source.match(/^keyword:/gm) || []).length, 2);
  assert.match(result.source, /le alias/);
  assert.match(result.source, /\\%PMD:ceci-est-du-texte/);
});

test("les tableaux Markdown reçoivent les pipes externes exigés par PMD", () => {
  const result = plugin._test.normalizeTables("A | B\n--- | ---\n1 | 2");
  assert.equal(result, "| A | B |\n| --- | --- |\n| 1 | 2 |");
  assert.equal(plugin._test.normalizeTables("| A |\n| --- |\n| 1 |"), "| A |\n| --- |\n| 1 |");
});

test("les images distantes deviennent des liens et les images binaires locales du texte", async () => {
  const result = await plugin._test.markdownToPmd(
    "![Site](https://example.org/image.png)\n\n![Locale](image.png)",
    "Notes/Test.md"
  );
  assert.match(result.source, /\[Site\]\(https:\/\/example\.org\/image\.png\)/);
  assert.match(result.source, /\nLocale\n/);
  assert.equal(result.warnings.filter((warning) => warning.startsWith("Image ")).length, 2);
});

test("un SVG local est incorporé comme asset UTF-8 puis extrait en Markdown relatif", async () => {
  env.files.set("Notes/vector.svg", '<svg xmlns="http://www.w3.org/2000/svg"><text>Test</text></svg>\n');
  const converted = await plugin._test.markdownToPmd("# Test\n\n![Vecteur](vector.svg)", "Notes/Test.md");
  assert.equal(converted.validation.valid, true, JSON.stringify(converted.validation.problems));
  assert.match(converted.source, /%PMD:asset image-1\.svg image\/svg\+xml utf8/);
  assert.match(converted.source, /!\[Vecteur\]\(asset:image-1\.svg\)/);

  const extracted = await plugin._test.pmdToMarkdown(converted.source, "Notes/Test.pmd");
  assert.equal(extracted.validation.valid, true);
  assert.match(extracted.source, /!\[Vecteur\]\(Test-assets\/image-1\.svg\)/);
  assert.equal(extracted.assetWrites[0].path, "Notes/Test-assets/image-1.svg");
  assert.equal(extracted.assetWrites[0].link, "Test-assets/image-1.svg");
});

test("les chemins ne peuvent pas sortir du coffre", () => {
  assert.equal(plugin._test.normalizeRelativePath("Notes/../Test.md"), "Test.md");
  assert.equal(plugin._test.normalizeRelativePath("../secret"), null);
  assert.equal(plugin._test.normalizeRelativePath("/etc/passwd"), null);
  assert.equal(plugin._test.replaceExtension("Notes/Test.md", ".pmd"), "Notes/Test.pmd");
});

test("Base64 et en-tête WebAssembly sont validés", () => {
  const bytes = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
  const encoded = plugin._test.bytesToBase64(bytes);
  assert.deepEqual(plugin._test.base64ToBytes(encoded), bytes);
  assert.equal(plugin._test.assertWasm(bytes).length, 8);
  assert.throws(() => plugin._test.assertWasm(new Uint8Array([1, 2, 3, 4])), /WebAssembly/);
});

test("un module WebAssembly invalide n'est pas conservé", async () => {
  const invalid = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1]);
  await assert.rejects(() => plugin._test.importWasm(invalid.buffer));
  assert.equal(env.files.has(".noteriv/plugins/portable-markdown/pmd-wasm.base64"), false);
});

test("un moteur importé persiste dans le coffre après rechargement du plugin", async () => {
  const bytes = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
  const size = await plugin._test.importWasm(bytes.buffer);
  assert.equal(size, 8);
  assert.match(env.files.get(".noteriv/plugins/portable-markdown/pmd-wasm.base64"), /^AGFzbQ/);

  plugin.onUnload();
  await plugin.onLoad(env.api);
  const restored = await plugin._test.getWasmBytes();
  assert.equal(restored.length, bytes.length, "Le moteur rechargé ne doit pas être remplacé par le moteur intégré");
  assert.deepEqual(Array.from(restored), Array.from(bytes));
});

test("restaurer le moteur intégré gère les builds avec ou sans moteur embarqué", async () => {
  const cachePath = ".noteriv/plugins/portable-markdown/pmd-wasm.base64";
  const bytes = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
  await plugin._test.importWasm(bytes.buffer);

  if (!plugin._test.hasEmbeddedWasm()) {
    await assert.rejects(
      () => plugin._test.restoreEmbeddedWasm(),
      /ne contient pas de moteur intégré/
    );
    assert.equal(env.files.has(cachePath), true);
    const restored = await plugin._test.getWasmBytes();
    assert.deepEqual(Array.from(restored), Array.from(bytes));
    return;
  }

  const embeddedSize = await plugin._test.restoreEmbeddedWasm();
  assert.ok(embeddedSize > bytes.length);
  assert.equal(env.files.has(cachePath), false);
  const restored = await plugin._test.getWasmBytes();
  assert.equal(restored.length, embeddedSize);
});

test("Noteriv enregistre les commandes et une seule icône de panneau", async () => {
  assert.equal(env.commands.size, 4);
  assert.equal(env.panels.size, 1);
  assert.equal(env.panels.has("pmd-large-preview"), false);
  assert.equal(env.panels.get("pmd-panel").title, "Panneau détaillé");
  assert.equal(env.settings.size, 1);
  env.setEditorContent("# Ma note\n\nTexte.");
  await env.commands.get("convert-current").callback();
  await env.commands.get("convert-current").callback();
  assert.equal(env.files.has("Notes/Test.pmd"), true);
  assert.equal(env.files.has("Notes/Test-2.pmd"), true);
});

test("Noteriv conserve une seule inscription après un changement de réglages", () => {
  const expectedOrder = ["pmd-panel"];
  assert.deepEqual([...env.panels.keys()], expectedOrder);

  // Changer de mode ou de style réenregistre le panneau principal. L'aperçu
  // adjacent est recréé par son render, sans ajouter une seconde icône.
  plugin._test.registerSidebarPanel();
  assert.deepEqual([...env.panels.keys()], expectedOrder);
});

test("l’icône et les styles du panneau suivent les conventions de Noteriv", () => {
  const panel = env.panels.get("pmd-panel");
  assert.match(panel.icon, /^<svg[\s>]/);
  assert.match(panel.icon, /stroke="currentColor"/);
  assert.equal(panel.title, "Panneau détaillé");
  assert.equal(env.panels.has("pmd-large-preview"), false, "L'aperçu ne doit pas avoir sa propre icône");
  assert.equal(env.commands.get("convert-current").icon, panel.icon);
  assert.equal(env.codeBlockProcessors.has("pmd"), true);
  const html = plugin._test.staticPanelHtml() + plugin._test.staticSettingsHtml();
  assert.match(html, /font-family:var\(--text-font/);
  assert.match(html, /font-size:13px/);
  assert.match(html, /var\(--font-mono/);
  assert.match(html, /border:1px solid var\(--border\)/);
  assert.match(html, /class="st-test-btn"/);
  assert.match(html, /class="st-text-input"/);
  assert.match(html, /class="st-select"/);
  assert.equal((html.match(/<details class="nr-pmd-section"/g) || []).length, 6);
  assert.equal((html.match(/<details class="nr-pmd-section" open>/g) || []).length, 2);
  assert.match(html, /<summary>Style du document<\/summary>/);
  assert.doesNotMatch(html, /Style CSS du document/);
  assert.match(html, /data-role="style-file"/);
  assert.match(html, /accept="\.css,\.md,text\/css,text\/markdown"/);
  assert.match(html, /data-action="apply-style"/);
  assert.match(html, /data-action="large-preview"/);
  assert.match(html, /data-action="preview">Vignette d'aperçu/);
  assert.match(html, /data-action="large-preview">Aperçu PMD/);
  assert.doesNotMatch(html, /--border-primary|background:var\(--bg-primary|background:var\(--bg-secondary|rgba\(0,0,0/);
});

test("l’icône unique associe le panneau et l’Aperçu PMD redimensionnable", async () => {
  const parent = new FakeElement("div");
  const mainHost = new FakeElement("div");
  mainHost.className = "outline-panel plugin-panel";
  const mainContainer = new FakeElement("div");
  mainContainer.className = "plugin-panel-body";
  mainHost.append(mainContainer);
  parent.append(mainHost);
  const ribbon = new FakeElement("button");
  ribbon.className = "ribbon-btn ribbon-btn-active";
  ribbon.title = "Panneau détaillé";
  ribbon.addEventListener("click", () => {
    ribbon.className = ribbon.className.includes("ribbon-btn-active") ? "ribbon-btn" : "ribbon-btn ribbon-btn-active";
  });
  const listeners = Object.create(null);
  global.document = {
    createElement: (tagName) => new FakeElement(tagName),
    body: new FakeElement("body"),
    querySelector: (selector) => [
      'button[title="Panneau détaillé"]',
      'button[title="PORTABLE MARKDOWN"]'
    ].includes(selector) ? ribbon : null,
    addEventListener: (type, listener) => {
      (listeners[type] || (listeners[type] = [])).push(listener);
    },
    removeEventListener: (type, listener) => {
      listeners[type] = (listeners[type] || []).filter((candidate) => candidate !== listener);
    }
  };
  global.window = { innerWidth: 1200 };
  const revoked = [];
  let urlSequence = 0;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  URL.createObjectURL = (blob) => {
    assert.equal(blob.type, "image/svg+xml");
    urlSequence += 1;
    return "blob:pmd-" + urlSequence;
  };
  URL.revokeObjectURL = (url) => revoked.push(url);
  const file = {
    info: { valid: true, title: "Document test", pages: 2, labels: ["I", "II"] },
    page: (index) => '<svg xmlns="http://www.w3.org/2000/svg"><text>Page ' + (index + 1) + "</text></svg>"
  };

  try {
    assert.equal(env.panels.size, 1);
    assert.equal(env.panels.has("pmd-panel"), true);
    assert.equal(env.panels.has("pmd-large-preview"), false);
    const host = plugin._test.ensureLargePreviewPanel(mainContainer);
    assert.ok(host, "Le volet adjacent est créé avec le panneau principal");
    assert.deepEqual(parent.children, [host, mainHost], "L'aperçu reste avant le panneau principal");
    const container = host.children[1];
    const closeButton = host.children[0].children[1];
    host.getBoundingClientRect = () => ({ width: Number.parseFloat(host.style.width) || 480 });
    const opened = await plugin._test.openLargePmdPreview(file, "Notes/Test.pmd");
    assert.equal(opened, true);
    assert.match(ribbon.className, /ribbon-btn-active/);
    assert.equal(document.body.children.length, 0, "Aucune pop-up n'est ajoutée au body");

    assert.match(host.className, /nr-pmd-large-panel-host/);
    assert.match(container.className, /nr-pmd-large-panel-body/);
    assert.equal(closeButton.className, "outline-close");
    const root = container.children[0];
    assert.equal(root.className, "nr-pmd-large-panel");
    const style = root.children[0];
    const title = root.children[1];
    const pages = root.children[2];
    const resizer = root.children[3];
    assert.doesNotMatch(style.textContent, /position:fixed|nr-pmd-large-viewer|aria-modal/);
    assert.match(style.textContent, /\.plugin-panel\.nr-pmd-large-panel-host/);
    assert.equal(title.textContent, "Notes/Test.pmd · 2 page(s) · SVG");
    assert.equal(pages.className, "nr-pmd-large-pages");
    assert.equal(pages.tabindex, "0");
    assert.equal(resizer.role, "separator");
    assert.equal(resizer["aria-label"], "Redimensionner le volet Aperçu PMD");
    const images = pages.children.filter((child) => child.className === "page");
    const labels = pages.children.filter((child) => child.className === "label");
    assert.equal(images.length, 2);
    assert.deepEqual(images.map((image) => image.src), ["blob:pmd-1", "blob:pmd-2"]);
    assert.deepEqual(labels.map((label) => label.textContent), ["Page I", "Page II"]);

    const secondFile = {
      info: { valid: true, title: "Autre document", pages: 1, labels: ["1"] },
      page: () => '<svg xmlns="http://www.w3.org/2000/svg"><text>Autre</text></svg>'
    };
    await plugin._test.openLargePmdPreview(secondFile, "Notes/Autre.pmd");
    assert.deepEqual(revoked, ["blob:pmd-1", "blob:pmd-2"]);
    assert.equal(title.textContent, "Notes/Autre.pmd · 1 page(s) · SVG");
    assert.deepEqual(pages.children.filter((child) => child.className === "page").map((image) => image.src), ["blob:pmd-3"]);
    assert.match(ribbon.className, /ribbon-btn-active/, "Une nouvelle ouverture ne referme pas le volet");

    let prevented = false;
    resizer.listeners.mousedown[0]({ button: 0, clientX: 800, preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(listeners.mousemove.length, 1);
    listeners.mousemove[0]({ clientX: 700 });
    assert.equal(host.style.width, "580px");
    listeners.mouseup[0]({});
    assert.equal(listeners.mousemove.length, 0);
    assert.equal(listeners.mouseup.length, 0);
    resizer.listeners.keydown[0]({ key: "ArrowLeft", preventDefault: () => {} });
    assert.equal(host.style.width, "620px");
    resizer.listeners.dblclick[0]({ preventDefault: () => {} });
    assert.equal(host.style.width, "");

    await closeButton.emit("click");
    assert.doesNotMatch(ribbon.className, /ribbon-btn-active/, "Le × de l'aperçu ferme aussi le panneau principal");
    assert.equal(parent.children.includes(host), false, "Le volet adjacent est supprimé avec le panneau");
    assert.equal(container.children.length, 0);
    assert.deepEqual(revoked, ["blob:pmd-1", "blob:pmd-2", "blob:pmd-3"]);
    assert.doesNotMatch(host.className, /nr-pmd-large-panel-host/);
    assert.equal(document.body.children.length, 0);
  } finally {
    plugin._test.resetLargePmdPreview(false);
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  }
});

test("renderPanel crée et supprime l’aperçu avec le panneau principal", async () => {
  env.files.set(".noteriv/plugins/portable-markdown/config.json", JSON.stringify({
    defaultLanguage: "fr",
    panelMode: "compact",
    defaultStyle: ""
  }));
  plugin.onUnload();
  await plugin.onLoad(env.api);
  const harness = createCompactPanelHarness();
  const parent = new FakeElement("div");
  const mainHost = new FakeElement("div");
  mainHost.className = "outline-panel plugin-panel";
  mainHost.append(harness.container);
  parent.append(mainHost);
  const cleanup = plugin._test.renderPanel(harness.container, {
    prepareCurrentNotePmd: async () => { throw new Error("Pas de note dans ce test DOM"); }
  });
  await settlePanel();
  assert.equal(parent.children.length, 2);
  const preview = parent.children[0];
  assert.notEqual(preview, mainHost);
  assert.match(preview.className, /nr-pmd-large-panel-host/);
  assert.equal(preview.children[0].children[0].textContent, "Aperçu PMD");
  cleanup();
  assert.deepEqual(parent.children, [mainHost]);
});

test("la conversion accepte un chemin absolu explicite si currentFile est nul", async () => {
  plugin.onUnload();
  env.api.app.currentFile = null;
  await plugin.onLoad(env.api);
  env.setEditorContent("# Note absolue\n\nTexte avec **gras**.");
  const messages = [];
  const target = await plugin._test.convertCurrentToPmd("/vault/Notes/Absolu.md", (message) => messages.push(message));
  assert.equal(target, "Notes/Absolu.pmd");
  assert.equal(env.files.has("Notes/Absolu.pmd"), true);
  assert.match(env.files.get("Notes/Absolu.pmd"), /^%PMD-0\.1/);
  assert.match(messages[messages.length - 1], /créé et ouvert/);
});

test("la conversion explique lorsque le chemin de la note est indisponible", async () => {
  plugin.onUnload();
  env.api.app.currentFile = null;
  await plugin.onLoad(env.api);
  env.setEditorContent("# Sans chemin\n\nTexte.");
  const target = await plugin._test.convertCurrentToPmd();
  assert.equal(target, null);
  assert.match(env.notices[env.notices.length - 1], /chemin introuvable/i);
  plugin._test.rememberCurrentFile({ path: "/vault/Notes/Ouverte.md" });
  assert.equal(plugin._test.currentNotePath(), "Notes/Ouverte.md");
});

test("la conversion préserve les blocs, le code indenté et le code inline", async () => {
  const markdown = [
    "# Code",
    "",
    "Inline `if [[ -f x ]]`, `Array<string>`, `[[Wiki]]`, `<b>gras</b>` et `<!-- garder -->`.",
    "",
    "```html",
    "if [[ -f x ]]",
    "Array<string>",
    "<b>gras</b>",
    "<!-- garder -->",
    "[[Wiki]]",
    "```",
    "",
    "    [[Wiki]] <i>code</i> <!-- garder -->",
    ""
  ].join("\n");
  const result = await plugin._test.markdownToPmd(markdown, "Notes/Code.md");
  assert.equal(result.validation.valid, true, JSON.stringify(result.validation.problems));
  for (const expected of [
    "`if [[ -f x ]]`",
    "`Array<string>`",
    "`[[Wiki]]`",
    "`<b>gras</b>`",
    "`<!-- garder -->`",
    "```html\nif [[ -f x ]]\nArray<string>\n<b>gras</b>\n<!-- garder -->\n[[Wiki]]\n```",
    "    [[Wiki]] <i>code</i> <!-- garder -->"
  ]) assert.ok(result.source.includes(expected), "Code modifié : " + expected);
});

test("les listes YAML courtes deviennent des mots-clés et une date invalide avertit sans échouer", async () => {
  assert.deepEqual(plugin._test.parseFlowList('[a, b, "c,d"]'), ["a", "b", "c,d"]);
  const result = await plugin._test.markdownToPmd([
    "---",
    "title: Listes",
    "tags: [a, b]",
    "date: 2026-12-26 10:30",
    "---",
    "# Listes",
    ""
  ].join("\n"), "Notes/Listes.md");
  assert.equal(result.validation.valid, true, JSON.stringify(result.validation.problems));
  assert.equal((result.source.match(/^keyword:/gm) || []).length, 2);
  assert.match(result.source, /^keyword: a$/m);
  assert.match(result.source, /^keyword: b$/m);
  assert.doesNotMatch(result.source, /^date:/m);
  assert.ok(result.warnings.some((warning) => warning.startsWith("Date ignorée")), JSON.stringify(result.warnings));
});

test("la conversion signale emoji, notes de bas de page et écritures non latines", async () => {
  const result = await plugin._test.markdownToPmd("# Unicode\n\n😀\n\n[^1]: note\n\nΩ", "Notes/Unicode.md");
  assert.equal(result.validation.valid, true, JSON.stringify(result.validation.problems));
  assert.ok(result.warnings.some((warning) => warning.startsWith("Emoji détecté")), JSON.stringify(result.warnings));
  assert.ok(result.warnings.some((warning) => warning.startsWith("Note de bas de page détectée")), JSON.stringify(result.warnings));
  assert.ok(result.warnings.some((warning) => warning.startsWith("Écriture non latine détectée")), JSON.stringify(result.warnings));
});

test("la conversion lit la note active au clic plutôt que l’ancien indice", async () => {
  plugin._test.rememberCurrentFile({ path: "/vault/Notes/Alpha.md" });
  env.api.app.currentFile = "Notes/Beta.md";
  env.setEditorContent("# Beta\n\nTexte de Beta.");
  const target = await plugin._test.convertCurrentToPmd();
  assert.equal(target, "Notes/Beta.pmd");
  assert.equal(env.files.has("Notes/Alpha.pmd"), false);
  assert.match(env.files.get("Notes/Beta.pmd"), /^title: Beta$/m);
  assert.match(env.files.get("Notes/Beta.pmd"), /Texte de Beta\./);
});

test("la recherche PMD parcourt plus de 1 000 entrées", async () => {
  for (let index = 0; index < 1050; index += 1) {
    const extension = index >= 1000 ? ".pmd" : ".md";
    env.files.set("Notes/Note-" + String(index).padStart(4, "0") + extension, "contenu");
  }
  const result = await plugin._test.listPmdFiles();
  assert.equal(result.files.length, 50);
  assert.ok(result.visited >= 1050);
  assert.equal(result.files.includes("Notes/Note-1049.pmd"), true);
});

test("le modèle inséré est léger et refuse une note Markdown", () => {
  env.api.app.currentFile = "Notes/Plain.md";
  env.setEditorContent("Markdown inchangé");
  assert.equal(plugin._test.insertTemplate(), null);
  assert.equal(env.api.editor.getContent(), "Markdown inchangé");
  env.api.app.currentFile = "Notes/Document.pmd";
  const template = plugin._test.insertTemplate();
  assert.ok(template.length < 2000);
  assert.doesNotMatch(template, /%PMD:style/);
  assert.doesNotMatch(template, /font\/ttf/);
  const light = plugin._test.assemblePmd([{ key: "title", value: "Light" }], "Body", [], false);
  assert.doesNotMatch(light, /%PMD:style/);
});

test("une erreur de sauvegarde ne prétend pas que le moteur est indisponible", () => {
  const message = plugin._test.actionError("save", new Error("Écriture refusée"));
  assert.match(message, /Enregistrement impossible/);
  assert.match(message, /Écriture refusée/);
  assert.doesNotMatch(message, /Moteur officiel indisponible/);
});

test("main.js contient les deux notices MIT complètes", () => {
  const code = fs.readFileSync(path.join(__dirname, "..", "main.js"), "utf8");
  assert.match(code, /pmd-web, licence MIT/);
  assert.match(code, /pmd-rs et pmd\.wasm, licence MIT/);
  assert.equal((code.match(/Permission is hereby granted/g) || []).length >= 2, true);
});

test("les brouillons survivent à la réouverture, à Nouveau et à leur restauration", async () => {
  const first = createPanelHarness();
  plugin._test.renderPanel(first.container);
  await settlePanel();
  assert.equal(first.roles["convert-path"].value, "");
  const draft = "%PMD-0.1\n%PMD:meta\ntitle: Brouillon\n%PMD:body\nTexte non enregistré\n%PMD:end\n";
  first.roles.source.value = draft;
  await first.roles.source.emit("input");

  const second = createPanelHarness();
  plugin._test.renderPanel(second.container);
  await settlePanel();
  assert.equal(second.roles.source.value, draft);
  assert.equal(second.roles.drafts.hidden, false);

  await second.actions.new.emit("click");
  await settlePanel();
  assert.match(second.roles.source.value, /Document sans titre/);
  assert.equal(plugin._test.draftKeys().length, 2);
  const originalKey = plugin._test.draftKeys().find((key) => key !== second.roles.drafts.value);
  second.roles.drafts.value = "new:1";
  await second.roles.drafts.emit("change");
  await settlePanel();
  assert.equal(second.roles.source.value, draft);
  assert.ok(originalKey);
});

test("une conversion conserve le brouillon ouvert dans le panneau", async () => {
  const harness = createPanelHarness();
  plugin._test.renderPanel(harness.container);
  await settlePanel();
  const draft = "%PMD-0.1\n%PMD:meta\ntitle: À conserver\n%PMD:body\nBrouillon\n%PMD:end\n";
  harness.roles.source.value = draft;
  await harness.roles.source.emit("input");
  env.api.app.currentFile = "Notes/Beta.md";
  env.setEditorContent("# Beta\n\nTexte de Beta.");
  await harness.actions.convert.emit("click");
  await settlePanel();
  assert.equal(env.files.has("Notes/Beta.pmd"), true);
  assert.equal(plugin._test.draftKeys().includes("new:1"), true);
  assert.match(harness.roles.source.value, /Texte de Beta\./);
  harness.roles.drafts.value = "new:1";
  await harness.roles.drafts.emit("change");
  await settlePanel();
  assert.equal(harness.roles.source.value, draft);
});

test("Appliquer le style modifie le brouillon sans enregistrer automatiquement", async () => {
  const minimal = fs.readFileSync(path.join(__dirname, "minimal.pmd"), "utf8");
  const target = "Notes/Test.pmd";
  const harness = await loadPanelFile(target, minimal);
  harness.roles.pages.hidden = false;
  harness.roles["style-file"].files = [localCssFile("compact.md", "@page { size: A5; }\nbody { font-size: 11pt; }")];
  await harness.roles["style-file"].emit("change");
  assert.equal(harness.roles["style-file-name"].textContent, "compact.md");

  await harness.actions["apply-style"].emit("click");
  await settlePanel();
  const revised = harness.roles.source.value;
  assert.equal(plugin._test.parsePmd(revised).valid, true);
  assert.match(revised, /%PMD:style\n@page \{ size: A5; \}\nbody \{ font-size: 11pt; \}\n%PMD:end/);
  assert.equal(env.files.get(target), minimal, "Le fichier disque ne doit pas changer avant Enregistrer");
  assert.equal(harness.roles.pages.hidden, true, "L'ancien aperçu doit être invalidé");
  assert.match(harness.roles.status.textContent, /Fixer la mise en page, puis sur Enregistrer/);
  assert.equal(plugin._test.draftKeys().includes("file:" + target), true);

  await harness.actions.save.emit("click");
  await settlePanel();
  assert.match(env.files.get(target), /@page \{ size: A5; \}/);
  assert.equal(plugin._test.draftKeys().includes("file:" + target), false);
});

test("Appliquer le style refuse une référence asset absente sans modifier le PMD", async () => {
  const minimal = fs.readFileSync(path.join(__dirname, "minimal.pmd"), "utf8");
  const target = "Notes/Test.pmd";
  const harness = await loadPanelFile(target, minimal);
  harness.roles["style-file"].files = [localCssFile(
    "missing-font.css",
    '@font-face { font-family: "Missing"; src: url("asset:missing-font"); }'
  )];

  await harness.actions["apply-style"].emit("click");
  await settlePanel();
  assert.equal(harness.roles.source.value, minimal);
  assert.equal(env.files.get(target), minimal);
  assert.match(harness.roles.status.textContent, /Application du style impossible/);
  assert.match(harness.roles.status.textContent, /missing-font/);
  assert.equal(plugin._test.draftKeys().includes("file:" + target), false);
});

test("la sauvegarde demande confirmation avant d’écraser un changement externe", async () => {
  const minimal = fs.readFileSync(path.join(__dirname, "minimal.pmd"), "utf8");
  const target = "Notes/Test.pmd";
  env.files.set(target, minimal);
  const harness = createPanelHarness();
  plugin._test.renderPanel(harness.container);
  await settlePanel();
  harness.roles.files.value = target;
  await harness.roles.files.emit("change");
  await settlePanel();
  assert.equal(harness.roles.path.value, target);
  const draft = minimal.replace("Hello", "Brouillon");
  harness.roles.source.value = draft;
  await harness.roles.source.emit("input");
  const external = minimal.replace("Hello", "Modification externe");
  env.files.set(target, external);

  await harness.actions.save.emit("click");
  await settlePanel();
  assert.equal(harness.roles.confirm.hidden, false);
  assert.match(harness.roles["confirm-message"].textContent, /modifié ailleurs/);
  assert.equal(env.files.get(target), external);
  await harness.cancel.emit("click");
  await settlePanel();
  assert.equal(env.files.get(target), external);
  assert.equal(harness.roles.source.value, draft);
  assert.equal(plugin._test.draftKeys().includes("file:" + target), true);

  await harness.actions.save.emit("click");
  await settlePanel();
  assert.equal(harness.roles.confirm.hidden, false);
  await harness.accept.emit("click");
  await settlePanel();
  assert.match(env.files.get(target), /Brouillon/);
  assert.equal(harness.roles.confirm.hidden, true);
  assert.equal(plugin._test.draftKeys().includes("file:" + target), false);
});

test("le panneau épuré est le défaut et propose Rafraîchir et Export PDF", async () => {
  plugin.onUnload();
  env = createEnvironment();
  await plugin.onLoad(env.api);
  assert.deepEqual(plugin._test.getConfig(), {
    defaultLanguage: "fr",
    panelMode: "compact",
    defaultStyle: ""
  });
  assert.equal(env.panels.get("pmd-panel").title, "PORTABLE MARKDOWN");
  assert.equal(env.panels.size, 1);
  assert.equal(env.panels.has("pmd-large-preview"), false);
  assert.equal(env.codeBlockProcessors.has("pmd"), true);
  const html = plugin._test.staticCompactPanelHtml();
  assert.match(html, /Conversion automatique de la note courante/);
  assert.match(html, /data-action="refresh">Rafraîchir/);
  assert.match(html, /data-action="pdf">Export PDF/);
  assert.equal((html.match(/<button/g) || []).length, 2);
  const controls = html.replace(/<style>[\s\S]*?<\/style>/, "");
  assert.doesNotMatch(controls, /compact-style|save-pdf|data-role="source"|data-role="files"|data-role="path"|type="file"|data-action="apply-style"|data-action="new"|data-action="large-preview"/);
  const settings = plugin._test.staticSettingsHtml();
  assert.match(settings, /data-role="panel-mode"/);
  assert.match(settings, /data-role="style-directory"/);
  assert.match(settings, /webkitdirectory/);
  assert.match(settings, /data-role="default-style"/);
  assert.match(settings, /value="compact" selected>Panneau épuré \(défaut\)/);
  assert.ok(settings.indexOf('data-role="panel-mode"') < settings.indexOf('data-role="style-directory"'));
  assert.ok(settings.indexOf('data-role="panel-mode"') < settings.indexOf('data-role="engine-file"'));
  assert.ok(settings.indexOf('data-role="style-directory"') < settings.indexOf('data-role="default-style"'));

  const harness = createCompactPanelHarness();
  plugin._test.renderPanel(harness.container);
  await settlePanel();
  assert.deepEqual(Object.keys(harness.actions), ["refresh", "pdf"]);
  assert.match(harness.roles.status.textContent, /Actualisation impossible/);
  assert.match(harness.roles.status.textContent, /Note courante introuvable/);
  assert.equal(env.files.has("Notes/Test.pmd"), false);
  await harness.actions.pdf.emit("click");
  await settlePanel();
  assert.match(harness.roles.status.textContent, /Aucun aperçu valide/);
});

test("le panneau épuré convertit et ouvre l’Aperçu PMD automatiquement puis sur Rafraîchir", async () => {
  plugin.onUnload();
  const markdown = "# Titre initial\n\nTexte de la note.";
  env = createEnvironment({
    "Notes/Test.md": markdown,
    "Styles/default.md": "body { font-size: 11pt; }\n",
    ".noteriv/plugins/portable-markdown/config.json": JSON.stringify({
      defaultLanguage: "fr",
      panelMode: "compact",
      defaultStyle: "Styles/default.md"
    })
  });
  env.setEditorContent(markdown);
  await plugin.onLoad(env.api);
  const harness = createCompactPanelHarness();
  const file = { info: { valid: true, title: "Titre", pages: 1, labels: ["1"] }, page: () => "<svg></svg>" };
  const sources = [];
  const styledSources = [];
  const titles = [];
  let openCalls = 0;
  const cleanup = plugin._test.renderPanel(harness.container, {
    prepareCurrentNotePmd: () => plugin._test.prepareCurrentNotePmd({
      prepareTemporaryPmd: async (source, stylePath) => {
        sources.push(source);
        assert.equal(stylePath, "Styles/default.md");
        const css = await plugin._test.readVaultStyle(stylePath);
        const revised = plugin._test.replacePmdStyle(source, css);
        styledSources.push(revised);
        return { source: revised, file, stylePath };
      }
    }),
    openLargePmdPreview: async (openedFile, title) => {
      assert.equal(openedFile, file);
      titles.push(title);
      openCalls += 1;
      return true;
    }
  });
  await settlePanel();
  assert.equal(openCalls, 1, "L'ouverture du panneau doit suffire à afficher l’Aperçu PMD");
  assert.deepEqual(titles, ["Notes/Test.md"]);
  assert.equal(sources.length, 1);
  assert.match(sources[0], /Titre initial/);
  assert.match(styledSources[0], /body \{ font-size: 11pt; \}/);
  assert.match(harness.roles.status.textContent, /Note courante convertie/);
  assert.match(harness.roles.status.textContent, /1 page\(s\) dans l’Aperçu PMD/);
  assert.deepEqual(Object.keys(harness.actions), ["refresh", "pdf"]);
  assert.equal(env.files.get("Notes/Test.md"), markdown);
  assert.equal(env.files.has("Notes/Test.pmd"), false);

  const updated = "# Titre modifié\n\nNouveau texte.";
  env.setEditorContent(updated);
  await harness.actions.refresh.emit("click");
  await settlePanel();
  assert.equal(openCalls, 2);
  assert.equal(sources.length, 2);
  assert.match(sources[1], /Titre modifié/);
  assert.match(sources[1], /Nouveau texte/);
  assert.deepEqual(titles, ["Notes/Test.md", "Notes/Test.md"]);
  assert.equal(env.files.get("Notes/Test.md"), markdown, "La note sur disque ne doit jamais être réécrite");
  assert.equal(env.files.has("Notes/Test.pmd"), false);
  cleanup();
});

test("Export PDF du panneau épuré utilise le document de l’Aperçu PMD", async () => {
  plugin.onUnload();
  const markdown = "# Titre PDF\n\nTexte de la note.";
  env = createEnvironment({ "Notes/Test.md": markdown });
  env.setEditorContent(markdown);
  await plugin.onLoad(env.api);
  const harness = createCompactPanelHarness();
  const file = {
    info: { valid: true, stale: false, title: "Titre PDF", pages: 1, labels: ["1"] },
    page: () => "<svg></svg>"
  };
  const bridge = { name: "desktop-test" };
  let preparations = 0;
  let openCalls = 0;
  let exportCalls = 0;
  let exportedFile = null;
  let exportedPath = null;
  let exportedBridge = null;
  const cleanup = plugin._test.renderPanel(harness.container, {
    prepareCurrentNotePmd: async () => {
      preparations += 1;
      return { path: "Notes/Test.md", source: "%PMD-0.1\n%PMD:end\n", file, converted: true, styleLabel: "" };
    },
    openLargePmdPreview: async (openedFile, title) => {
      assert.equal(openedFile, file);
      assert.equal(title, "Notes/Test.md");
      openCalls += 1;
      return true;
    },
    savePdfToChosenPath: async (openedFile, notePath, receivedBridge) => {
      exportCalls += 1;
      exportedFile = openedFile;
      exportedPath = notePath;
      exportedBridge = receivedBridge;
      return { canceled: false, path: "/vault/Notes/Test.pdf", defaultPath: "/vault/Notes/Test.pdf", download: false };
    },
    pdfBridge: bridge
  });
  await settlePanel();
  assert.equal(preparations, 1);
  assert.equal(openCalls, 1);

  await harness.actions.pdf.emit("click");
  await settlePanel();
  assert.equal(exportCalls, 1);
  assert.equal(exportedFile, file, "L'export doit utiliser le document déjà affiché");
  assert.equal(exportedPath, "Notes/Test.md", "Le chemin de la note fournit le nom PDF par défaut");
  assert.equal(exportedBridge, bridge);
  assert.equal(preparations, 1, "L’export utilise l’aperçu sans reconvertir la note");
  assert.equal(openCalls, 1, "L'export ne rouvre pas l'aperçu");
  assert.equal(env.files.has("Notes/Test.pmd"), false);
  assert.match(harness.roles.status.textContent, /PDF enregistré : \/vault\/Notes\/Test.pdf/);
  cleanup();
});

test("les réglages choisissent un répertoire puis persistent un style externe après rechargement", async () => {
  const previousRender = env.panels.get("pmd-panel").render;
  const harness = createSettingsHarness();
  const cleanup = plugin._test.renderSettings(harness.container);
  await settlePanel();
  assert.equal(harness.roles["default-style"].children.length, 1, "Le style attend d'abord le choix du répertoire");
  const externalFile = (name, relativePath, content) => ({
    ...localCssFile(name, content),
    webkitRelativePath: relativePath
  });
  harness.roles["style-directory"].files = [
    externalFile("default.md", "ExternalStyles/default.md", "body { font-size: 11pt; }\n"),
    externalFile("other.css", "ExternalStyles/other.css", "body { color: black; }\n"),
    externalFile("ignore.txt", "ExternalStyles/ignore.txt", "pas du CSS")
  ];
  await harness.roles["style-directory"].emit("change");
  assert.equal(harness.roles["default-style"].children.length, 3, "Les .css et .md du dossier doivent être sélectionnables");
  assert.match(harness.roles["style-directory-name"].textContent, /ExternalStyles/);
  harness.roles["panel-mode"].value = "compact";
  harness.roles["default-style"].value = "ExternalStyles/default.md";
  await harness.roles["default-style"].emit("change");
  await harness.actions.save.emit("click");
  await settlePanel();
  const saved = JSON.parse(env.files.get(".noteriv/plugins/portable-markdown/config.json"));
  assert.equal(saved.panelMode, "compact");
  assert.equal(saved.defaultStyle, "ExternalStyles/default.md");
  assert.equal(saved.defaultStyleContent, "body { font-size: 11pt; }");
  assert.equal(saved.defaultStyleDirectory, "ExternalStyles");
  assert.equal(env.files.has("ExternalStyles/default.md"), false, "Le fichier externe n'est pas copié dans le vault");
  assert.equal(env.panels.get("pmd-panel").title, "PORTABLE MARKDOWN");
  assert.equal(env.panels.size, 1);
  assert.notEqual(env.panels.get("pmd-panel").render, previousRender, "PluginMount doit recevoir une nouvelle fonction render");
  assert.match(harness.roles.status.textContent, /PORTABLE MARKDOWN/);

  cleanup();
  plugin.onUnload();
  await plugin.onLoad(env.api);
  assert.equal(plugin._test.getConfig().defaultStyle, "ExternalStyles/default.md");
  assert.equal(plugin._test.getConfig().defaultStyleContent, "body { font-size: 11pt; }");
  assert.equal(env.panels.size, 1);
  env.setEditorContent("# Note rechargée\n\nTexte.");
  const prepared = await plugin._test.prepareCurrentNotePmd({
    prepareTemporaryPmd: async (source, stylePath) => {
      const css = await plugin._test.readSelectedStyle(stylePath);
      return {
        source: plugin._test.replacePmdStyle(source, css),
        file: { info: { valid: true, pages: 1 } },
        stylePath,
        styleLabel: stylePath
      };
    }
  });
  assert.equal(prepared.stylePath, "ExternalStyles/default.md");
  assert.equal(prepared.converted, true);
  assert.match(prepared.source, /body \{ font-size: 11pt; \}/);
  assert.equal(await plugin._test.readSelectedStyle(prepared.stylePath), "body { font-size: 11pt; }");
});

test("un ancien chemin de style du vault reste relu sans copie de contenu", async () => {
  env.files.set("Styles/legacy.css", "body { color: navy; }\n");
  env.files.set(".noteriv/plugins/portable-markdown/config.json", JSON.stringify({
    defaultLanguage: "fr",
    panelMode: "compact",
    defaultStyle: "Styles/legacy.css"
  }));
  plugin.onUnload();
  await plugin.onLoad(env.api);
  assert.equal(plugin._test.getConfig().defaultStyleContent, undefined);
  assert.equal(await plugin._test.readSelectedStyle("Styles/legacy.css"), "body { color: navy; }");
  env.files.set("Styles/legacy.css", "body { color: green; }\n");
  assert.equal(await plugin._test.readSelectedStyle("Styles/legacy.css"), "body { color: green; }");
});

test("prepareTemporaryPmd applique une copie de style externe sans fichier dans le vault", async () => {
  env.files.set(".noteriv/plugins/portable-markdown/config.json", JSON.stringify({
    defaultLanguage: "fr",
    panelMode: "compact",
    defaultStyle: "Outside/style.css",
    defaultStyleContent: "body { color: #123456; }",
    defaultStyleDirectory: "Outside"
  }));
  plugin.onUnload();
  await plugin.onLoad(env.api);
  const minimal = fs.readFileSync(path.join(__dirname, "minimal.pmd"), "utf8");
  const prepared = await plugin._test.prepareTemporaryPmd(minimal, "Outside/style.css", {
    openOfficial: async (source) => ({ info: { valid: true, stale: false }, recorded: () => source })
  });
  assert.match(prepared.source, /body \{ color: #123456; \}/);
  assert.equal(prepared.styleLabel, "Outside/style.css");
  assert.equal(env.files.has("Outside/style.css"), false);
});

test("les styles .css et .md du vault sont listés et validés sans lecture hors coffre", async () => {
  env.files.set("Styles/a.css", "body { color: black; }\n");
  env.files.set("Styles/imbriqué/b.css", "@page { size: A5; }\n");
  env.files.set("Styles/modèle.md", "body { color: navy; }\n");
  env.files.set("Styles/ignore.txt", "pas du CSS");
  const result = await plugin._test.listStyleFiles();
  assert.deepEqual(result.files, ["Styles/a.css", "Styles/imbriqué/b.css", "Styles/modèle.md"]);
  assert.equal(await plugin._test.readVaultStyle("Styles/a.css"), "body { color: black; }");
  assert.equal(await plugin._test.readVaultStyle("Styles/modèle.md"), "body { color: navy; }");
  assert.equal(env.files.get("Styles/modèle.md"), "body { color: navy; }\n");
  await assert.rejects(plugin._test.readVaultStyle("../outside.md"), /relatif au coffre/);
  await assert.rejects(plugin._test.readVaultStyle("Styles/missing.md"), /introuvable/);
  await assert.rejects(plugin._test.readVaultStyle("Styles/ignore.txt"), /\.css ou \.md/);
});

test("l’extraction reconnaît plusieurs blocs pmd et préserve les fences imbriquées", () => {
  const markdown = [
    "```pmd",
    "premier",
    "```",
    "",
    "````pmd",
    "second",
    "```html",
    "<b>exemple</b>",
    "```",
    "````",
    ""
  ].join("\n");
  const blocks = plugin._test.extractPmdCodeBlocks(markdown);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].source, "premier\n");
  assert.match(blocks[1].source, /```html\n<b>exemple<\/b>\n```/);
  assert.equal(blocks[1].index, 1);
  const withArguments = plugin._test.extractPmdCodeBlocks("```pmd titre=\"Demo\"\ncontenu\n```\n");
  assert.equal(withArguments.length, 1, "Noteriv accepte des arguments après le langage de la fence");
  assert.equal(withArguments[0].source, "contenu\n");
});

test("deux blocs pmd identiques conservent des index actifs distincts", async () => {
  createCompactPanelHarness();
  const processor = env.codeBlockProcessors.get("pmd");
  const source = "bloc identique\n";
  env.api.app.currentFile = "Notes/Test.md";
  env.setEditorContent("```pmd\n" + source + "```\n\n```pmd\n" + source + "```");
  const first = new FakeElement();
  const second = new FakeElement();
  const cleanupFirst = processor(source, first, { sourcePath: "Notes/Test.md" });
  await settlePanel();
  assert.equal(plugin._test.activePmdBlockIndex(), 0);
  const cleanupSecond = processor(source, second, { sourcePath: "Notes/Test.md" });
  await settlePanel();
  assert.equal(plugin._test.activePmdBlockIndex(), 1);
  await first.emit("click");
  assert.equal(plugin._test.activePmdBlockIndex(), 0);
  cleanupFirst();
  cleanupSecond();
});

test("le contexte épuré refuse l’ancienne note et lit seulement la note courante", async () => {
  plugin._test.rememberCurrentFile("Notes/Ancienne.md");
  env.api.app.currentFile = null;
  env.setEditorContent("```pmd\nancien\n```");
  await assert.rejects(plugin._test.currentPmdContext(), /Ouvrez une note/);
  env.api.app.currentFile = "Notes/Courante.md";
  env.setEditorContent("```pmd\nun\n```\n\n```pmd\ndeux\n```");
  const context = await plugin._test.currentPmdContext();
  assert.equal(context.path, "Notes/Courante.md");
  assert.equal(context.blocks.length, 2);
  assert.equal(context.activeIndex, 0);
});

test("Rafraîchir ne modifie que les aperçus de la note courante", async () => {
  createCompactPanelHarness();
  const processor = env.codeBlockProcessors.get("pmd");
  env.api.app.currentFile = "Notes/A.md";
  env.setEditorContent("```pmd\ninvalide A\n```");
  const elementA = new FakeElement();
  const cleanupA = processor("invalide A", elementA, { sourcePath: "Notes/A.md" });
  await settlePanel();
  env.api.app.currentFile = "Notes/B.md";
  env.setEditorContent("```pmd\ninvalide B\n```");
  const elementB = new FakeElement();
  const cleanupB = processor("invalide B", elementB, { sourcePath: "Notes/B.md" });
  await settlePanel();
  const statusA = elementA.children[0].children[1];
  const statusB = elementB.children[0].children[1];
  statusA.textContent = "sentinelle A";
  statusB.textContent = "sentinelle B";

  env.api.app.currentFile = "Notes/A.md";
  env.setEditorContent("```pmd\ninvalide A modifié\n```");
  await plugin._test.refreshCurrentNotePmdBlocks("");
  assert.notEqual(statusA.textContent, "sentinelle A");
  assert.equal(statusB.textContent, "sentinelle B");
  assert.equal(plugin._test.pmdBlockCount(), 2);
  cleanupA();
  cleanupB();
});

test("Rafraîchir retrouve le bloc Split même si ctx.sourcePath est nul et la note principale sans PMD", async () => {
  createCompactPanelHarness();
  const processor = env.codeBlockProcessors.get("pmd");
  const source = fs.readFileSync(path.join(__dirname, "minimal.pmd"), "utf8");
  env.api.app.currentFile = "Notes/Principale.md";
  env.setEditorContent("Note principale sans bloc PMD\n");
  env.files.set("Notes/Principale.md", "Note principale sans bloc PMD\n");
  env.files.set("Notes/Split.md", "```pmd\n" + source + "```\n");

  const element = new FakeElement();
  const owner = new FakeElement();
  owner.getAttribute = (name) => name === "data-note-path" ? "Notes/Split.md" : null;
  element.isConnected = false;
  element.closest = () => element.isConnected ? owner : null;
  const cleanup = processor(source, element, { sourcePath: null, language: "pmd" });
  element.isConnected = true;

  const context = await plugin._test.refreshCurrentNotePmdBlocks("");
  assert.equal(context.path, "Notes/Split.md");
  assert.equal(context.blocks.length, 1);
  assert.equal(context.activeIndex, 0);
  assert.equal(context.records.length, 1);
  assert.equal(context.records[0].sourcePath, "Notes/Split.md");
  cleanup();
});

test("un bloc pmd invalide affiche son erreur sans écrire de PMD et son cleanup est complet", async () => {
  createCompactPanelHarness();
  const markdown = "```pmd\nceci n'est pas du PMD\n```\n";
  env.files.set("Notes/Test.md", markdown);
  env.setEditorContent(markdown);
  const element = new FakeElement();
  const cleanup = env.codeBlockProcessors.get("pmd")("ceci n'est pas du PMD\n", element, { sourcePath: "Notes/Test.md" });
  await settlePanel();
  const status = element.children[0].children[1];
  assert.match(status.textContent, /Structure PMD invalide/);
  assert.equal(env.files.get("Notes/Test.md"), markdown);
  assert.equal(env.files.has("Notes/Test.pmd"), false);
  assert.equal(plugin._test.pmdBlockCount(), 1);
  cleanup();
  assert.equal(plugin._test.pmdBlockCount(), 0);
  plugin.onUnload();
  assert.equal(env.codeBlockProcessors.has("pmd"), false);
});

test("Sauvegarder propose le PDF dans le dossier de la note puis utilise le chemin choisi", async () => {
  const file = {
    info: { valid: true, stale: false },
    pdf: () => new Uint8Array([37, 80, 68, 70])
  };
  assert.equal(plugin._test.defaultPdfPath("Notes/Test.md"), "/vault/Notes/Test.pdf");
  const calls = [];
  const bridge = {
    saveFileDialog: async (defaultPath) => {
      calls.push({ type: "dialog", defaultPath });
      return "/chosen/Custom";
    },
    writeBinaryFile: async (path, base64) => {
      calls.push({ type: "write", path, base64 });
      return true;
    }
  };
  const result = await plugin._test.savePdfToChosenPath(file, "Notes/Test.md", bridge);
  assert.equal(result.canceled, false);
  assert.equal(result.path, "/chosen/Custom.pdf");
  assert.equal(calls[0].defaultPath, "/vault/Notes/Test.pdf");
  assert.equal(calls[1].path, "/chosen/Custom.pdf");
  assert.deepEqual(Array.from(Buffer.from(calls[1].base64, "base64")), [37, 80, 68, 70]);
});

test("Sauvegarder corrige le suffixe macOS dans le vault sans second dialogue", async () => {
  assert.equal(plugin._test.pdfExportFixId, "pdf-suffix-r2");
  const file = { info: { valid: true, stale: false }, pdf: () => new Uint8Array([37, 80, 68, 70]) };
  const calls = [];
  const result = await plugin._test.savePdfToChosenPath(file, "Notes/nom.md", {
    saveFileDialog: async () => "/vault/Notes/nom.pdf.md",
    showOpenDialog: async () => { calls.push("folder"); return { canceled: true, filePaths: [] }; },
    writeBinaryFile: async (path) => { calls.push(path); return path === "/vault/Notes/nom.pdf"; }
  });
  assert.equal(result.canceled, false);
  assert.equal(result.path, "/vault/Notes/nom.pdf");
  assert.deepEqual(calls, ["/vault/Notes/nom.pdf"]);
});

test("Sauvegarder répare aussi un ancien double suffixe hors du vault", async () => {
  const file = { info: { valid: true, stale: false }, pdf: () => new Uint8Array([37, 80, 68, 70]) };
  const calls = [];
  let folderGranted = false;
  const result = await plugin._test.savePdfToChosenPath(file, "Notes/nom.md", {
    saveFileDialog: async () => "/Users/simon/nom.pdf.md.pdf",
    showOpenDialog: async () => {
      calls.push("folder");
      folderGranted = true;
      return { canceled: false, filePaths: ["/Users/simon"] };
    },
    writeBinaryFile: async (path) => {
      calls.push(path);
      return folderGranted && path === "/Users/simon/nom.pdf";
    }
  });
  assert.equal(result.canceled, false);
  assert.equal(result.path, "/Users/simon/nom.pdf");
  assert.deepEqual(calls, ["folder", "/Users/simon/nom.pdf"]);
});

test("Sauvegarder n’écrit rien si le choix du PDF est annulé", async () => {
  const file = { info: { valid: true, stale: false }, pdf: () => new Uint8Array([1, 2, 3]) };
  let writeCalled = false;
  const result = await plugin._test.savePdfToChosenPath(file, "Notes/Test.md", {
    saveFileDialog: async () => null,
    writeBinaryFile: async () => { writeCalled = true; return true; }
  });
  assert.equal(result.canceled, true);
  assert.equal(result.path, null);
  assert.equal(writeCalled, false);
});

test("Sauvegarder corrige le .md ajouté par macOS et fait autoriser le dossier hors vault", async () => {
  const file = { info: { valid: true, stale: false }, pdf: () => new Uint8Array([37, 80, 68, 70]) };
  const stem = "Chaine de fall back - ordre et couverture des pannes";
  const chosen = "/Users/simon/" + stem + ".pdf.md";
  const expected = "/Users/simon/" + stem + ".pdf";
  const calls = [];
  let folderGranted = false;
  const bridge = {
    saveFileDialog: async (defaultPath) => {
      calls.push({ type: "dialog", defaultPath });
      return chosen;
    },
    showOpenDialog: async (options) => {
      calls.push({ type: "folder", options });
      folderGranted = true;
      return { canceled: false, filePaths: ["/Users/simon"] };
    },
    writeBinaryFile: async (path, base64) => {
      const allowed = path === chosen || (folderGranted && path.startsWith("/Users/simon/"));
      calls.push({ type: "write", path, base64, allowed });
      return allowed;
    }
  };
  const result = await plugin._test.savePdfToChosenPath(file, "Notes/Test.md", bridge);
  assert.equal(result.canceled, false);
  assert.equal(result.path, expected);
  assert.deepEqual(calls.map((call) => call.type), ["dialog", "folder", "write"]);
  assert.equal(calls[1].options.defaultPath, "/Users/simon");
  assert.deepEqual(calls[1].options.properties, ["openDirectory"]);
  assert.equal(calls[2].allowed, true);
  assert.equal(calls[2].path.includes(".pdf.md.pdf"), false);
  assert.deepEqual(Array.from(Buffer.from(calls[2].base64, "base64")), [37, 80, 68, 70]);
});

test("Sauvegarder n’écrit rien si la confirmation du dossier PDF est annulée", async () => {
  const file = { info: { valid: true, stale: false }, pdf: () => new Uint8Array([1, 2, 3]) };
  let writeCalled = false;
  const result = await plugin._test.savePdfToChosenPath(file, "Notes/Test.md", {
    saveFileDialog: async () => "/Users/simon/Note.pdf.md",
    showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
    writeBinaryFile: async () => { writeCalled = true; return true; }
  });
  assert.equal(result.canceled, true);
  assert.equal(result.path, null);
  assert.equal(writeCalled, false);
});

test("Sauvegarder utilise directement un chemin PDF exact sans second dialogue", async () => {
  const file = { info: { valid: true, stale: false }, pdf: () => new Uint8Array([1, 2, 3]) };
  const chosen = "/Users/simon/Note.pdf";
  let folderCalled = false;
  const result = await plugin._test.savePdfToChosenPath(file, "Notes/Test.md", {
    saveFileDialog: async () => chosen,
    showOpenDialog: async () => { folderCalled = true; return { canceled: true, filePaths: [] }; },
    writeBinaryFile: async (path) => path === chosen
  });
  assert.equal(result.canceled, false);
  assert.equal(result.path, chosen);
  assert.equal(folderCalled, false);
});

test("le processeur pmd applique le style par défaut sans modifier la note avec le vrai moteur", async (t) => {
  if (!plugin._test.hasEmbeddedWasm() || !plugin._test.hasDefaultLayout()) {
    t.skip("Build complet avec pmd.wasm et les polices intégrées requises.");
    return;
  }
  const converted = await plugin._test.markdownToPmd("# Hello\n\nA single paragraph.", "Notes/Test.md");
  const styleMatch = converted.source.match(/%PMD:style\n([\s\S]*?)\n%PMD:asset /);
  assert.ok(styleMatch);
  const css = styleMatch[1].replace("font-size: 12pt", "font-size: 13pt");
  assert.notEqual(css, styleMatch[1]);
  env.files.set("Styles/default.md", css);
  env.files.set(".noteriv/plugins/portable-markdown/config.json", JSON.stringify({
    defaultLanguage: "fr",
    panelMode: "detailed",
    defaultStyle: "Styles/default.md"
  }));
  plugin.onUnload();
  await plugin.onLoad(env.api);
  const markdown = "```pmd\n" + converted.source + "```\n";
  env.files.set("Notes/Test.md", markdown);
  env.setEditorContent(markdown);
  createCompactPanelHarness();
  const element = new FakeElement();
  const cleanup = env.codeBlockProcessors.get("pmd")(converted.source, element, { sourcePath: "Notes/Test.md" });
  const root = element.children[0];
  const status = root.children[1];
  for (let index = 0; index < 100 && /Rendu PMD/.test(status.textContent); index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.match(status.className, /ok/, status.textContent);
  assert.match(status.textContent, /Styles\/default\.md/);
  assert.ok(root.children[2].children.length >= 2);
  assert.equal(env.files.get("Notes/Test.md"), markdown);
  assert.equal(env.files.has("Notes/Test.pmd"), false);
  cleanup();
});

test("main.js est compatible avec l’évaluation Function utilisée par Noteriv", () => {
  const code = fs.readFileSync(path.join(__dirname, "..", "main.js"), "utf8");
  const wrapped = '"use strict";\nvar module = { exports: {} };\nvar exports = module.exports;\n' + code + '\nreturn module.exports;';
  const evaluated = new Function(wrapped)();
  assert.equal(typeof evaluated.onLoad, "function");
  assert.equal(typeof evaluated.onUnload, "function");
});

test("le vrai moteur intégré ouvre un PMD converti avec sa mise en page et produit une page SVG", async (t) => {
  if (!plugin._test.hasEmbeddedWasm()) {
    t.skip("Aucun vendor/pmd.wasm intégré ; exécuter build-pmd-wasm.sh pour activer ce test.");
    return;
  }
  if (!plugin._test.hasDefaultLayout()) {
    t.skip("Les polices du style intégré sont absentes ; exécuter build-pmd-wasm.sh pour activer ce test.");
    return;
  }
  const converted = await plugin._test.markdownToPmd([
    "---",
    "title: Test PMD",
    "lang: fr",
    "---",
    "# Test PMD",
    "",
    "Texte avec **gras**, *italique*, ***les deux***, `code` et des accents : éàç.",
    ""
  ].join("\n"), "Test.md");
  assert.equal(converted.validation.valid, true, JSON.stringify(converted.validation.problems));
  const file = await plugin._test.openOfficial(converted.source);
  assert.equal(file.info.valid, true, JSON.stringify(file.info.problems));
  assert.ok(file.info.pages >= 1);
  assert.match(file.page(0), /<svg[\s>]/);
});

test("le vrai moteur détecte une mise en page obsolète après un changement de style", async (t) => {
  if (!plugin._test.hasEmbeddedWasm()) {
    t.skip("Aucun vendor/pmd.wasm intégré ; exécuter build-pmd-wasm.sh pour activer ce test.");
    return;
  }
  if (!plugin._test.hasDefaultLayout()) {
    t.skip("Les polices du style intégré sont absentes ; exécuter build-pmd-wasm.sh pour activer ce test.");
    return;
  }
  const converted = await plugin._test.markdownToPmd("# Style\n\nUn paragraphe pour vérifier la pagination.", "Style.md");
  const initial = await plugin._test.openOfficial(converted.source);
  assert.equal(initial.info.valid, true, JSON.stringify(initial.info.problems));
  const recorded = initial.recorded();
  const styleMatch = converted.source.match(/%PMD:style\n([\s\S]*?)\n%PMD:asset /);
  assert.ok(styleMatch, "Section style intégré introuvable");
  const changedCss = styleMatch[1].replace("font-size: 12pt", "font-size: 13pt");
  assert.notEqual(changedCss, styleMatch[1]);

  const revised = plugin._test.replacePmdStyle(recorded, changedCss);
  const stale = await plugin._test.openOfficial(revised);
  assert.equal(stale.info.stale, true, JSON.stringify(stale.info.problems));
  const fixed = await plugin._test.openOfficial(stale.recorded());
  assert.equal(fixed.info.valid, true, JSON.stringify(fixed.info.problems));
  assert.equal(fixed.info.stale, false);
});


test("le style intégré est monochrome strict, conserve les graisses et justifie les paragraphes", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "vendor", "default-style.css"), "utf8");
  const colors = [...new Set(css.match(/#[0-9a-fA-F]{3,8}\b/g) || [])].sort();
  assert.deepEqual(colors, ["#000000", "#ffffff"]);
  assert.match(css, /^p\s*\{[^}]*text-align:\s*justify;/m);
  assert.match(css, /h1 \{ font-size: 2\.1em; font-weight: 500;/);
  assert.match(css, /h2 \{ font-size: 1\.6em; font-weight: 600;/);
  assert.match(css, /h4 \{ font-size: 1em; font-weight: 700;/);
  assert.match(css, /strong \{ font-weight: 600; \}/);
  assert.equal((css.match(/@font-face\s*\{/g) || []).length, 17);
  assert.match(css, /font-family: "Newsreader"; src: url\(asset:newsreader-semibold-italic\); font-weight: 600; font-style: italic;/);
  assert.match(css, /font-family: "Cabin"; src: url\(asset:cabin-medium\); font-weight: 500; font-style: normal;/);
  assert.match(css, /font-family: "Cabin"; src: url\(asset:cabin-bold\); font-weight: 700; font-style: normal;/);
  assert.match(css, /font-family: "Cabin"; src: url\(asset:cabin-bold-italic\); font-weight: 700; font-style: italic;/);
  assert.match(css, /font-family: "Noto Sans Mono"; src: url\(asset:notosansmono-regular\); font-weight: 400; font-style: normal;/);
});

test("le panneau épuré utilise le style intégré sans aucun réglage", async (t) => {
  if (!plugin._test.hasDefaultLayout()) {
    t.skip("Les polices du style intégré sont absentes ; exécuter build-pmd-wasm.sh.");
    return;
  }
  plugin.onUnload();
  const markdown = "# Sans réglage\n\nUn paragraphe **gras**, *italique* et ***les deux***.";
  env = createEnvironment({
    "Notes/Test.md": markdown,
    ".noteriv/plugins/portable-markdown/config.json": JSON.stringify({
      defaultLanguage: "fr",
      panelMode: "compact",
      defaultStyle: ""
    })
  });
  env.setEditorContent(markdown);
  await plugin.onLoad(env.api);
  const opened = [];
  const prepared = await plugin._test.prepareCurrentNotePmd({
    prepareTemporaryPmd: (source, stylePath) => plugin._test.prepareTemporaryPmd(source, stylePath, {
      openOfficial: async (revised) => {
        opened.push(revised);
        return { info: { valid: true, stale: false }, recorded: () => revised };
      }
    })
  });
  assert.equal(prepared.converted, true);
  assert.equal(prepared.stylePath, "");
  assert.equal(prepared.styleLabel, plugin._test.defaultStyleLabel());
  assert.equal(opened.length, 1);
  const parsed = plugin._test.parsePmd(prepared.source);
  assert.equal(parsed.valid, true, JSON.stringify(parsed.problems));
  const style = parsed.sections.find((section) => section.name === "style");
  assert.match(style.content, /text-align: justify/);
  assert.match(style.content, /color: #000000/);
  assert.equal(parsed.assets.filter((asset) => asset.mediaType === "font/ttf").length, 17);
  assert.deepEqual(plugin._test.missingStyleAssetReferences(prepared.source), []);
  assert.equal(env.files.get("Notes/Test.md"), markdown);
  assert.equal(env.files.has("Notes/Test.pmd"), false);
});

test("le style personnel est conservé et l’injection préserve les autres sections", async (t) => {
  if (!plugin._test.hasDefaultLayout()) {
    t.skip("Les polices du style intégré sont absentes ; exécuter build-pmd-wasm.sh.");
    return;
  }
  const minimal = fs.readFileSync(path.join(__dirname, "minimal.pmd"), "utf8");
  const withSections = minimal.replace("%PMD:end", [
    "%PMD:style",
    "body { color: #123456; }",
    "%PMD:asset image-1.svg image/svg+xml utf8",
    "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\"></svg>",
    "%PMD:layout",
    "version 1",
    "%PMD:end"
  ].join("\n"));
  const opened = [];
  const dependencies = {
    openOfficial: async (source) => {
      opened.push(source);
      return { info: { valid: true, stale: false }, recorded: () => source };
    }
  };
  const personal = await plugin._test.prepareTemporaryPmd(withSections, "", dependencies);
  assert.equal(personal.source, withSections);
  assert.equal(personal.styleLabel, "Style du document");
  assert.equal(opened[0], withSections);

  const withoutStyle = withSections.replace("%PMD:style\nbody { color: #123456; }\n", "");
  const injected = await plugin._test.prepareTemporaryPmd(withoutStyle, "", dependencies);
  assert.equal(injected.styleLabel, plugin._test.defaultStyleLabel());
  assert.match(injected.source, /%PMD:asset image-1\.svg image\/svg\+xml utf8\n<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="10" height="10"><\/svg>/);
  assert.match(injected.source, /%PMD:layout\nversion 1\n%PMD:end\n$/);
  assert.equal(plugin._test.parsePmd(injected.source).valid, true);
  assert.equal(plugin._test.parsePmd(injected.source).assets.filter((asset) => asset.mediaType === "font/ttf").length, 17);
  assert.deepEqual(plugin._test.missingStyleAssetReferences(injected.source), []);
  assert.equal(withoutStyle.includes("newsreader-regular"), false, "La source ne doit jamais être modifiée");
});

test("les dix-sept polices embarquées sont statiques et portent les bonnes graisses", async (t) => {
  if (!plugin._test.hasDefaultLayout()) {
    t.skip("Les polices du style intégré sont absentes ; exécuter build-pmd-wasm.sh.");
    return;
  }
  const expected = {
    "newsreader-regular": [400, false],
    "newsreader-italic": [400, true],
    "newsreader-medium": [500, false],
    "newsreader-medium-italic": [500, true],
    "newsreader-semibold": [600, false],
    "newsreader-semibold-italic": [600, true],
    "newsreader-bold": [700, false],
    "newsreader-bold-italic": [700, true],
    "cabin-regular": [400, false],
    "cabin-italic": [400, true],
    "cabin-medium": [500, false],
    "cabin-medium-italic": [500, true],
    "cabin-semibold": [600, false],
    "cabin-semibold-italic": [600, true],
    "cabin-bold": [700, false],
    "cabin-bold-italic": [700, true],
    "notosansmono-regular": [400, false]
  };
  const converted = await plugin._test.markdownToPmd("# Polices\n\nTexte.", "Test.md");
  const assets = plugin._test.parsePmd(converted.source).assets.filter((asset) => asset.mediaType === "font/ttf");
  assert.deepEqual(assets.map((asset) => asset.id).sort(), Object.keys(expected).sort());
  for (const asset of assets) {
    const bytes = Buffer.from(asset.content.replace(/\s/g, ""), "base64");
    const tableCount = bytes.readUInt16BE(4);
    const tables = new Map();
    for (let index = 0; index < tableCount; index += 1) {
      const record = 12 + index * 16;
      const tag = bytes.toString("ascii", record, record + 4);
      tables.set(tag, { offset: bytes.readUInt32BE(record + 8), length: bytes.readUInt32BE(record + 12) });
    }
    assert.equal(tables.has("fvar"), false, asset.id + " ne doit pas être variable");
    assert.equal(tables.has("cmap"), true, asset.id);
    assert.equal(tables.has("head"), true, asset.id);
    assert.equal(tables.has("glyf") || tables.has("CFF "), true, asset.id);
    const os2 = tables.get("OS/2");
    assert.ok(os2 && os2.length >= 64, asset.id + " : table OS/2 absente");
    assert.equal(bytes.readUInt16BE(os2.offset + 4), expected[asset.id][0], asset.id + " : graisse");
    const selection = bytes.readUInt16BE(os2.offset + 62);
    assert.equal(Boolean(selection & 1), expected[asset.id][1], asset.id + " : italique");
  }
});

test("les dix-sept polices embarquées couvrent les flèches et symboles courants", async (t) => {
  if (!plugin._test.hasDefaultLayout()) {
    t.skip("Les polices du style intégré sont absentes ; exécuter build-pmd-wasm.sh.");
    return;
  }
  const required = [
    ...Array.from({ length: 0x70 }, (_, index) => 0x2190 + index),
    ...Array.from({ length: 0x100 }, (_, index) => 0x2200 + index),
    ...Array.from({ length: 0x60 }, (_, index) => 0x25a0 + index),
    0x03b1, 0x03b2, 0x03b3, 0x0394, 0x03a9, 0x2713, 0x2605, 0x2660, 0x2665
  ];
  const converted = await plugin._test.markdownToPmd("# Symboles\n\n← → α ∑", "Test.md");
  const assets = plugin._test.parsePmd(converted.source).assets.filter((asset) => asset.mediaType === "font/ttf");
  assert.equal(assets.length, 17);
  for (const asset of assets) {
    const bytes = Buffer.from(asset.content.replace(/\s/g, ""), "base64");
    const codepoints = readFontCodepoints(bytes);
    const missing = required.filter((codepoint) => !codepoints.has(codepoint));
    assert.deepEqual(missing, [], asset.id + " : glyphes manquants");
  }
});

test("un style Tiemessen explicite reçoit les polices absentes dans le PMD temporaire", async (t) => {
  if (!plugin._test.hasDefaultLayout()) {
    t.skip("Les polices du style intégré sont absentes ; exécuter build-pmd-wasm.sh.");
    return;
  }
  const minimal = fs.readFileSync(path.join(__dirname, "minimal.pmd"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "..", "vendor", "default-style.css"), "utf8");
  env.files.set("Styles/tiemessen.md", css);
  const opened = [];
  const prepared = await plugin._test.prepareTemporaryPmd(minimal, "Styles/tiemessen.md", {
    openOfficial: async (source) => {
      opened.push(source);
      return { info: { valid: true, stale: false }, recorded: () => source };
    }
  });
  assert.equal(prepared.stylePath, "Styles/tiemessen.md");
  assert.equal(prepared.styleLabel, "Styles/tiemessen.md");
  assert.equal(opened.length, 1);
  const parsed = plugin._test.parsePmd(prepared.source);
  assert.equal(parsed.valid, true, JSON.stringify(parsed.problems));
  assert.equal(parsed.assets.filter((asset) => asset.mediaType === "font/ttf").length, 17);
  assert.deepEqual(plugin._test.missingStyleAssetReferences(prepared.source), []);
  assert.equal(plugin._test.parsePmd(minimal).assets.length, 0, "La source reste sans polices");
  assert.equal(env.files.get("Styles/tiemessen.md"), css, "La note de style n'est pas modifiée");
  assert.equal(env.files.has("Notes/Test.pmd"), false);
});

test("un style personnel referenciant Tiemessen recoit seulement ses polices manquantes", async (t) => {
  if (!plugin._test.hasDefaultLayout()) {
    t.skip("Les polices du style intégré sont absentes ; exécuter build-pmd-wasm.sh.");
    return;
  }
  const minimal = fs.readFileSync(path.join(__dirname, "minimal.pmd"), "utf8");
  const css = "@font-face { font-family: \"Newsreader\"; src: url(asset:newsreader-regular); font-weight: 400; }\nbody { font-family: \"Newsreader\"; color: #123456; }";
  const personal = minimal.replace("%PMD:end", "%PMD:style\n" + css + "\n%PMD:end");
  const prepared = await plugin._test.prepareTemporaryPmd(personal, "", {
    openOfficial: async (source) => ({ info: { valid: true, stale: false }, recorded: () => source })
  });
  assert.equal(prepared.styleLabel, "Style du document");
  const parsed = plugin._test.parsePmd(prepared.source);
  assert.deepEqual(parsed.assets.map((asset) => asset.id), ["newsreader-regular"]);
  assert.equal(parsed.sections.find((section) => section.name === "style").content, css);
  assert.deepEqual(plugin._test.missingStyleAssetReferences(prepared.source), []);
  assert.equal(plugin._test.parsePmd(personal).assets.length, 0);
});

test("un asset personnel réellement absent est signalé avant le moteur", async (t) => {
  if (!plugin._test.hasDefaultLayout()) {
    t.skip("Les polices du style intégré sont absentes ; exécuter build-pmd-wasm.sh.");
    return;
  }
  const minimal = fs.readFileSync(path.join(__dirname, "minimal.pmd"), "utf8");
  const personal = minimal.replace("%PMD:end", "%PMD:style\nbody { background-image: url(asset:missing-custom); }\n%PMD:end");
  let opened = false;
  await assert.rejects(
    plugin._test.prepareTemporaryPmd(personal, "", {
      openOfficial: async (source) => { opened = true; return { info: { valid: true, stale: false }, recorded: () => source }; }
    }),
    /assets absents du PMD temporaire : missing-custom/
  );
  assert.equal(opened, false);
});

test("le vrai moteur accepte un style Tiemessen explicite et injecte ses polices", async (t) => {
  if (!plugin._test.hasEmbeddedWasm() || !plugin._test.hasDefaultLayout()) {
    t.skip("Build complet avec pmd.wasm et les polices intégrées requises.");
    return;
  }
  const minimal = fs.readFileSync(path.join(__dirname, "minimal.pmd"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "..", "vendor", "default-style.css"), "utf8");
  env.files.set("Styles/tiemessen.md", css);
  const prepared = await plugin._test.prepareTemporaryPmd(minimal, "Styles/tiemessen.md");
  assert.equal(prepared.file.info.valid, true, JSON.stringify(prepared.file.info.problems));
  assert.ok(prepared.file.info.pages >= 1);
  assert.match(prepared.file.page(0), /<svg[\s>]/);
  assert.equal(plugin._test.parsePmd(prepared.source).assets.filter((asset) => asset.mediaType === "font/ttf").length, 17);
  assert.deepEqual(plugin._test.missingStyleAssetReferences(prepared.source), []);
  assert.equal(plugin._test.parsePmd(minimal).assets.length, 0);
});
