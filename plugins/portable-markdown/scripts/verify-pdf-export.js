#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const EXPECTED_FIX = "pdf-suffix-r2";

async function main() {
  const argument = process.argv[2];
  if (!argument) {
    console.error("Usage : node scripts/verify-pdf-export.js /chemin/vers/main.js");
    process.exitCode = 2;
    return;
  }

  const target = path.resolve(argument);
  const source = fs.readFileSync(target, "utf8");
  const loadedModule = { exports: {} };

  // Même mode de chargement que Noteriv : le fichier est évalué comme du code,
  // pas simplement recherché comme texte dans une archive source.
  try {
    const evaluate = new Function("module", "exports", "require", source + "\n//# sourceURL=" + target);
    evaluate(loadedModule, loadedModule.exports, require);
  } catch (error) {
    throw new Error("Le fichier installé ne se charge pas : " + error.message);
  }

  const plugin = loadedModule.exports;
  if (!plugin._test || plugin._test.pdfExportFixId !== EXPECTED_FIX) {
    const found = plugin._test && plugin._test.pdfExportFixId ? plugin._test.pdfExportFixId : "aucun";
    throw new Error(
      "Correctif " + EXPECTED_FIX + " absent du fichier installé (marqueur : " + found + "). " +
      "Le main.js exécuté est ancien ou le patch n’a pas été appliqué au bon fichier."
    );
  }

  // Initialisation minimale : seul vaultPath est nécessaire aux exports testés.
  await plugin.onLoad({ app: { vaultPath: "/vault", currentFile: null } });
  const file = {
    info: { valid: true, stale: false },
    pdf: () => new Uint8Array([37, 80, 68, 70])
  };

  async function exportWith(chosen, authorizedFolder) {
    const writes = [];
    let folderDialogs = 0;
    const result = await plugin._test.savePdfToChosenPath(file, "Notes/nom.md", {
      saveFileDialog: async () => chosen,
      showOpenDialog: async () => {
        folderDialogs += 1;
        return authorizedFolder
          ? { canceled: false, filePaths: [authorizedFolder] }
          : { canceled: true, filePaths: [] };
      },
      writeBinaryFile: async (filePath) => {
        writes.push(filePath);
        return true;
      }
    });
    return { result, writes, folderDialogs };
  }

  const vault = await exportWith("/vault/Notes/nom.pdf.md", null);
  assert.equal(vault.result.path, "/vault/Notes/nom.pdf");
  assert.deepEqual(vault.writes, ["/vault/Notes/nom.pdf"]);
  assert.equal(vault.folderDialogs, 0);

  const outside = await exportWith("/Users/simon/nom.pdf.md", "/Users/simon");
  assert.equal(outside.result.path, "/Users/simon/nom.pdf");
  assert.deepEqual(outside.writes, ["/Users/simon/nom.pdf"]);
  assert.equal(outside.folderDialogs, 1);

  const doubled = await exportWith("/Users/simon/nom.pdf.md.pdf", "/Users/simon");
  assert.equal(doubled.result.path, "/Users/simon/nom.pdf");
  assert.deepEqual(doubled.writes, ["/Users/simon/nom.pdf"]);
  assert.equal(doubled.folderDialogs, 1);

  const exact = await exportWith("/Users/simon/nom.pdf", null);
  assert.equal(exact.result.path, "/Users/simon/nom.pdf");
  assert.deepEqual(exact.writes, ["/Users/simon/nom.pdf"]);
  assert.equal(exact.folderDialogs, 0);

  console.log("OK : " + EXPECTED_FIX + " est bien présent et chargé depuis :");
  console.log(target);
  console.log("OK : vault nom.pdf.md -> nom.pdf, sans second dialogue.");
  console.log("OK : hors vault nom.pdf.md -> nom.pdf, après autorisation du dossier.");
  console.log("OK : ancien nom.pdf.md.pdf -> nom.pdf.");
  console.log("OK : nom.pdf exact conservé, sans second dialogue.");
  console.log("Limite : pont Noteriv simulé ; ce contrôle ne remplace pas un essai sur macOS.");
}

main().catch((error) => {
  console.error("ÉCHEC : " + error.message);
  process.exitCode = 1;
});
