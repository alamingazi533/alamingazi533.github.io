#!/usr/bin/env python3
"""Inventory local raster assets and their references in site source; never rewrites assets."""
from collections import Counter
from pathlib import Path
import json
import re

ROOT = Path(".")
SKIP = {".git", "node_modules", "_site", ".github"}
EXTS = {".jpg", ".jpeg", ".webp", ".avif", ".png"}
SOURCE_EXTS = {".html", ".js", ".css", ".json", ".md", ".xml", ".yml"}

def jpeg_dimensions(path):
    try:
        data = path.read_bytes()
        if not data.startswith(b"\xff\xd8"):
            return None, None
        i = 2
        while i + 9 < len(data):
            if data[i] != 0xFF:
                i += 1
                continue
            while i < len(data) and data[i] == 0xFF:
                i += 1
            if i >= len(data):
                break
            marker = data[i]
            i += 1
            if marker in (0xD8, 0xD9) or 0xD0 <= marker <= 0xD7:
                continue
            if i + 2 > len(data):
                break
            length = int.from_bytes(data[i:i+2], "big")
            if length < 2 or i + length > len(data):
                break
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                return int.from_bytes(data[i+5:i+7], "big"), int.from_bytes(data[i+3:i+5], "big")
            i += length
    except OSError:
        pass
    return None, None

sources = []
for source in ROOT.rglob("*"):
    if not source.is_file() or source.suffix.lower() not in SOURCE_EXTS:
        continue
    if any(part in SKIP for part in source.parts):
        continue
    try:
        sources.append((source.as_posix(), source.read_text(encoding="utf-8")))
    except (OSError, UnicodeDecodeError):
        continue

assets = []
asset_paths = [p for p in ROOT.rglob("*") if p.is_file()
               and p.suffix.lower() in EXTS
               and not any(part in SKIP for part in p.parts)]
name_counts = Counter(p.name for p in asset_paths)

for path in asset_paths:
    rel = path.as_posix()
    needles = {rel, "/" + rel, "./" + rel}
    if name_counts[path.name] == 1:
        needles.add(path.name)
    referenced_by = []
    occurrence_count = 0
    for source_name, source_text in sources:
        hits = sum(source_text.count(needle) for needle in needles)
        if hits:
            referenced_by.append(source_name)
            occurrence_count += hits
    width, height = jpeg_dimensions(path) if path.suffix.lower() in {".jpg", ".jpeg"} else (None, None)
    assets.append({
        "path": rel,
        "format": path.suffix.lower().lstrip("."),
        "bytes": path.stat().st_size,
        "width": width,
        "height": height,
        "source_file_reference_count": len(referenced_by),
        "source_occurrence_count": occurrence_count,
        "referenced_by_sample": referenced_by[:8],
        "webp_avif_candidate": path.suffix.lower() in {".jpg", ".jpeg"} and path.stat().st_size >= 50_000,
    })

assets.sort(key=lambda item: item["bytes"], reverse=True)
summary = {
    "asset_count": len(assets),
    "format_counts": dict(Counter(item["format"] for item in assets)),
    "local_jpeg_count": sum(item["format"] in {"jpg", "jpeg"} for item in assets),
    "local_webp_count": sum(item["format"] == "webp" for item in assets),
    "local_avif_count": sum(item["format"] == "avif" for item in assets),
    "jpeg_bytes_total": sum(item["bytes"] for item in assets if item["format"] in {"jpg", "jpeg"}),
    "jpeg_candidates_50kb_or_more": sum(item["webp_avif_candidate"] for item in assets),
    "jpeg_assets_referenced_in_source": sum(item["format"] in {"jpg", "jpeg"} and item["source_file_reference_count"] > 0 for item in assets),
    "jpeg_assets_without_source_match": sum(item["format"] in {"jpg", "jpeg"} and item["source_file_reference_count"] == 0 for item in assets),
    "assets": assets,
}
out = Path("artifacts/image-audit/local-image-inventory.json")
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({k: v for k, v in summary.items() if k != "assets"}, ensure_ascii=False))
