#!/usr/bin/env python3
"""Ajoute les symboles Noto Sans Math absents aux faces statiques Tiemessen.

Les contours sont décomposés, mis à l'échelle de l'UPEM de chaque face et
ajoutés en fin de police : les glyphes et les mappings existants sont préservés.
Le script est idempotent et ne remplace jamais un glyphe déjà présent.
"""

import argparse
import json
from collections import Counter
from pathlib import Path

from fontTools.misc.transform import Transform
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

FONT_FILES = (
    "newsreader-regular.ttf",
    "newsreader-italic.ttf",
    "newsreader-medium.ttf",
    "newsreader-medium-italic.ttf",
    "newsreader-semibold.ttf",
    "newsreader-semibold-italic.ttf",
    "newsreader-bold.ttf",
    "newsreader-bold-italic.ttf",
    "cabin-regular.ttf",
    "cabin-italic.ttf",
    "cabin-medium.ttf",
    "cabin-medium-italic.ttf",
    "cabin-semibold.ttf",
    "cabin-semibold-italic.ttf",
    "cabin-bold.ttf",
    "cabin-bold-italic.ttf",
    "notosansmono-regular.ttf",
)

SYMBOL_BLOCKS = (
    ("grec", 0x0370, 0x03FF),
    ("lettres_et_symboles", 0x2100, 0x214F),
    ("fleches", 0x2190, 0x21FF),
    ("operateurs_mathematiques", 0x2200, 0x22FF),
    ("symboles_techniques", 0x2300, 0x23FF),
    ("formes_geometriques", 0x25A0, 0x25FF),
    ("symboles_divers", 0x2600, 0x26FF),
    ("dingbats", 0x2700, 0x27BF),
)

NOTICE = (
    "Modified for Portable Markdown: missing symbols in the selected Greek, "
    "letterlike, arrows, mathematical, technical, geometric and dingbat blocks "
    "were added from Noto Sans Math Regular. Noto Sans Math is copyright 2022 "
    "The Noto Project Authors (https://github.com/notofonts/math), SIL OFL 1.1; "
    "see OFL-NotoSansMath.txt. Original glyphs and names are unchanged."
)


def selected_codepoints(donor_cmap):
    selected = {}
    for block, start, end in SYMBOL_BLOCKS:
        for codepoint in range(start, end + 1):
            if codepoint in donor_cmap:
                selected[codepoint] = block
    return selected


def unique_glyph_name(codepoint, existing):
    base = f"uni{codepoint:04X}"
    name = base
    suffix = 1
    while name in existing:
        name = f"{base}.noteriv{suffix}"
        suffix += 1
    return name


def add_description(font, notice):
    name_table = font["name"]
    current = name_table.getDebugName(10) or ""
    if notice in current:
        return
    description = f"{current}\n{notice}".strip()
    platforms = {
        (record.platformID, record.platEncID, record.langID)
        for record in name_table.names
        if record.nameID == 1
    }
    for platform_id, encoding_id, language_id in platforms:
        name_table.setName(
            description, 10, platform_id, encoding_id, language_id
        )


def augment_font(path, donor, donor_cmap, selected):
    before_bytes = path.stat().st_size
    font = TTFont(path)
    if "fvar" in font:
        font.close()
        raise ValueError(f"Police variable refusée : {path.name}")
    if "glyf" not in font or "cmap" not in font:
        font.close()
        raise ValueError(f"Police TrueType à glyf/cmap requise : {path.name}")

    original_order = list(font.getGlyphOrder())
    original_cmap = dict(font.getBestCmap())
    original_cmap_ids = {
        codepoint: font.getGlyphID(glyph_name)
        for codepoint, glyph_name in original_cmap.items()
    }
    additions = [
        (codepoint, block)
        for codepoint, block in sorted(selected.items())
        if codepoint not in original_cmap
    ]
    result = {
        "file": path.name,
        "before_bytes": before_bytes,
        "after_bytes": before_bytes,
        "added": len(additions),
        "blocks": {},
        "unchanged": not additions,
    }
    for _, block in additions:
        result["blocks"][block] = result["blocks"].get(block, 0) + 1
    if not additions:
        font.close()
        return result

    donor_glyphs = donor.getGlyphSet()
    base_scale = font["head"].unitsPerEm / donor["head"].unitsPerEm
    advances = [
        font["hmtx"][name][0]
        for name in original_order
        if font["hmtx"][name][0] > 0
    ]
    advance_counts = Counter(advances)
    common_advance, common_count = advance_counts.most_common(1)[0]
    monospace_advance = (
        common_advance if common_count / len(advances) >= 0.9 else None
    )
    order = list(original_order)
    existing_names = set(order)
    added = []

    for codepoint, block in additions:
        source_name = donor_cmap[codepoint]
        name = unique_glyph_name(codepoint, existing_names)
        recording = DecomposingRecordingPen(donor_glyphs)
        donor_glyphs[source_name].draw(recording)
        bounds_pen = BoundsPen(donor_glyphs)
        recording.replay(bounds_pen)
        bounds = bounds_pen.bounds
        donor_advance, donor_lsb = donor["hmtx"][source_name]
        scale = base_scale
        offset_x = 0
        advance = round(donor_advance * base_scale)
        if bounds and monospace_advance and donor_advance > 0:
            donor_width = bounds[2] - bounds[0]
            if donor_width > 0:
                scale = min(
                    base_scale,
                    (monospace_advance * 0.85) / donor_width,
                )
            offset_x = (
                (monospace_advance - donor_width * scale) / 2
                - bounds[0] * scale
            )
            advance = monospace_advance
        pen = TTGlyphPen(None)
        recording.replay(
            TransformPen(pen, Transform(scale, 0, 0, scale, offset_x, 0))
        )
        glyph = pen.glyph()
        font["glyf"][name] = glyph
        glyph.recalcBounds(font["glyf"])
        if hasattr(glyph, "xMin"):
            lsb = glyph.xMin
        else:
            lsb = round(donor_lsb * scale)
        font["hmtx"][name] = (advance, lsb)
        order.append(name)
        existing_names.add(name)
        added.append((codepoint, name))

    font.setGlyphOrder(order)
    font["glyf"].glyphOrder = order
    font["maxp"].numGlyphs = len(order)
    font["hhea"].numberOfHMetrics = len(order)
    for table in font["cmap"].tables:
        if table.isUnicode() and table.format != 14:
            for codepoint, name in added:
                table.cmap[codepoint] = name
    add_description(font, NOTICE)

    temporary = path.with_name(path.stem + ".tmp.ttf")
    try:
        font.save(temporary)
        font.close()
        check = TTFont(temporary)
        check_cmap = check.getBestCmap()
        check_order = list(check.getGlyphOrder())
        assert check_order[: len(original_order)] == original_order
        assert len(check_order) == len(order)
        assert check["maxp"].numGlyphs == len(order)
        assert 0 < check["hhea"].numberOfHMetrics <= len(order)
        assert "fvar" not in check
        for codepoint, glyph_id in original_cmap_ids.items():
            mapped_name = check_cmap.get(codepoint)
            assert mapped_name is not None
            assert check.getGlyphID(mapped_name) == glyph_id
        for index, (codepoint, _) in enumerate(added):
            mapped_name = check_cmap.get(codepoint)
            assert mapped_name is not None
            assert check.getGlyphID(mapped_name) == len(original_order) + index
            assert mapped_name in check["hmtx"].metrics
        check.close()
        temporary.replace(path)
    finally:
        if temporary.exists():
            temporary.unlink()

    result["after_bytes"] = path.stat().st_size
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--donor", type=Path, required=True)
    parser.add_argument("--fonts-dir", type=Path, required=True)
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()

    missing = [name for name in FONT_FILES if not (args.fonts_dir / name).is_file()]
    if missing:
        raise SystemExit("Faces manquantes : " + ", ".join(missing))

    donor = TTFont(args.donor)
    donor_cmap = donor.getBestCmap()
    selected = selected_codepoints(donor_cmap)
    results = []
    for name in FONT_FILES:
        result = augment_font(args.fonts_dir / name, donor, donor_cmap, selected)
        results.append(result)
        print(f"{name}: {result['added']} ajouts, {result['after_bytes']} octets")
    donor.close()

    report = {
        "donor": str(args.donor),
        "selected_donor_codepoints": len(selected),
        "fonts": results,
        "total_added": sum(item["added"] for item in results),
    }
    if args.report:
        args.report.write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
    print(f"Total : {report['total_added']} glyphes ajoutés dans 17 faces")


if __name__ == "__main__":
    main()
