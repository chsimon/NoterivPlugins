#!/usr/bin/env node
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const EXPECTED_FIX = "pdf-suffix-r2";
let targetMayHaveChanged = false;

function replaceOnce(source, needle, replacement, label) {
  const first = source.indexOf(needle);
  if (first < 0) throw new Error("Bloc introuvable : " + label);
  if (source.indexOf(needle, first + needle.length) >= 0) {
    throw new Error("Bloc ambigu, plusieurs occurrences : " + label);
  }
  return source.slice(0, first) + replacement + source.slice(first + needle.length);
}

function declaration(source, name) {
  const needle = "var " + name + " = ";
  const start = source.indexOf(needle);
  if (start < 0) throw new Error("Déclaration introuvable : " + name);
  const end = source.indexOf("\n", start);
  return source.slice(start, end < 0 ? source.length : end);
}

function digest(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function runVerification(script, target) {
  const result = spawnSync(process.execPath, [script, target], {
    encoding: "utf8",
    maxBuffer: 4 * 1024 * 1024
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("La vérification du fichier patché a échoué.");
}

function main() {
  const argument = process.argv[2];
  if (!argument) {
    console.error("Usage : node scripts/apply-pdf-export-fix.js /chemin/vers/.noteriv/plugins/portable-markdown/main.js");
    process.exitCode = 2;
    return;
  }

  const target = path.resolve(argument);
  const verifyScript = path.join(__dirname, "verify-pdf-export.js");
  const templatePath = path.join(__dirname, "..", "src", "main.template.js");
  const source = fs.readFileSync(target, "utf8");
  const template = fs.readFileSync(templatePath, "utf8");

  const existingMarker = source.match(/var PDF_EXPORT_FIX_ID = "([^"]+)";/);
  if (existingMarker && existingMarker[1] !== EXPECTED_FIX) {
    throw new Error("Le fichier porte un autre correctif (" + existingMarker[1] + "). Aucun changement effectué.");
  }

  const templateStart = template.indexOf("function chosenPdfPath(chosen) {");
  const templateEnd = template.indexOf("function comparablePmdSource(source) {", templateStart);
  if (templateStart < 0 || templateEnd < 0) throw new Error("Le bloc PDF du modèle source est introuvable.");
  const pdfBlock = template.slice(templateStart, templateEnd);

  const starts = [
    source.indexOf("function chosenPdfPath(chosen) {"),
    source.indexOf("async function savePdfToChosenPath(file, notePath, bridge) {")
  ].filter((index) => index >= 0);
  if (!starts.length) throw new Error("Le bloc d’export PDF attendu est introuvable. Aucun changement effectué.");
  const targetStart = Math.min.apply(null, starts);
  const targetEnd = source.indexOf("function comparablePmdSource(source) {", targetStart);
  if (targetEnd < 0) throw new Error("La fin du bloc d’export PDF est introuvable. Aucun changement effectué.");

  let patched = source.slice(0, targetStart) + pdfBlock + source.slice(targetEnd);
  const marker = "var PDF_EXPORT_FIX_ID = \"" + EXPECTED_FIX + "\";";
  if (existingMarker) {
    patched = replaceOnce(
      patched,
      existingMarker[0],
      marker,
      "marqueur du correctif"
    );
  } else {
    patched = replaceOnce(
      patched,
      "var EMBEDDED_PMD_WASM_BASE64",
      marker + "\nvar EMBEDDED_PMD_WASM_BASE64",
      "début du moteur embarqué"
    );
  }

  const oldExports = "    defaultPdfPath: defaultPdfPath,\n    savePdfToChosenPath: savePdfToChosenPath,";
  const newExports = "    defaultPdfPath: defaultPdfPath,\n" +
    "    pdfExportFixId: PDF_EXPORT_FIX_ID,\n" +
    "    chosenPdfPath: chosenPdfPath,\n" +
    "    savePdfToChosenPath: savePdfToChosenPath,";
  if (patched.includes(oldExports)) {
    patched = replaceOnce(patched, oldExports, newExports, "exports de test PDF");
  } else if (!patched.includes("pdfExportFixId: PDF_EXPORT_FIX_ID") || !patched.includes("chosenPdfPath: chosenPdfPath")) {
    throw new Error("Les exports de contrôle PDF sont introuvables. Aucun changement effectué.");
  }

  if (!patched.includes("Correctif export PDF actif")) {
    const engineStatus = "    '<p data-role=\"engine-status\" class=\"engine-status\"></p>',";
    patched = replaceOnce(
      patched,
      engineStatus,
      engineStatus + "\n    '<p class=\"help\">Correctif export PDF actif : <code>' + PDF_EXPORT_FIX_ID + '</code>.</p>',",
      "ligne de statut des réglages"
    );
  }

  // Ces déclarations contiennent le moteur et les polices embarqués. Le patch
  // ne doit jamais les réécrire, même si leur contenu Base64 est très long.
  for (const name of ["EMBEDDED_PMD_WASM_BASE64", "EMBEDDED_PMD_WASM_SHA256", "DEFAULT_PMD_STYLE", "DEFAULT_PMD_FONTS"]) {
    const before = declaration(source, name);
    const after = declaration(patched, name);
    if (before !== after) throw new Error("Protection échouée : " + name + " aurait été modifié.");
  }
  const wasmBefore = declaration(source, "EMBEDDED_PMD_WASM_BASE64");
  const wasmDigest = digest(wasmBefore);

  // Vérification syntaxique avant toute écriture dans le fichier installé.
  new Function(patched);

  if (patched === source) {
    runVerification(verifyScript, target);
    console.log("Le fichier était déjà à jour ; aucun changement ni sauvegarde nécessaires.");
    return;
  }

  const temporary = path.join(
    path.dirname(target),
    "." + path.basename(target) + "." + EXPECTED_FIX + "." + process.pid + ".tmp"
  );
  let temporaryWritten = false;
  try {
    fs.writeFileSync(temporary, patched, { encoding: "utf8", flag: "wx" });
    temporaryWritten = true;
    runVerification(verifyScript, temporary);

    let backup = target + ".before-" + EXPECTED_FIX;
    let suffix = 0;
    while (fs.existsSync(backup)) {
      suffix += 1;
      backup = target + ".before-" + EXPECTED_FIX + "-" + suffix;
    }
    fs.copyFileSync(target, backup, fs.constants.COPYFILE_EXCL);
    targetMayHaveChanged = true;
    try {
      fs.renameSync(temporary, target);
      temporaryWritten = false;
    } catch (error) {
      // Repli pour les systèmes qui refusent de renommer par-dessus un fichier.
      fs.copyFileSync(temporary, target);
      fs.unlinkSync(temporary);
      temporaryWritten = false;
    }

    console.log("OK : correctif " + EXPECTED_FIX + " appliqué et vérifié.");
    console.log("Sauvegarde de l’ancien fichier : " + backup);
    console.log("Empreinte de la déclaration Wasm avant/après, inchangée : " + wasmDigest);
    console.log("Dans Noteriv, désactivez puis réactivez Portable Markdown, ou redémarrez Noteriv.");
    console.log("Relancez ensuite : node " + verifyScript + " \"" + target + "\"");
  } finally {
    if (temporaryWritten && fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}

try {
  main();
} catch (error) {
  console.error("ÉCHEC : " + error.message);
  console.error(targetMayHaveChanged
    ? "Le remplacement a été tenté ; conserve la sauvegarde indiquée et vérifie le fichier avant de réessayer."
    : "Le fichier installé n’a pas été modifié.");
  process.exitCode = 1;
}
