#!/usr/bin/env python3
"""Allège les captures des guides (docs/guides-utilisateurs/captures) : PNG en palette de 256 couleurs.

Les captures d'interface (aplats, texte) restent nettes ; le poids est divisé par 3 à 4.
Usage : python3 scripts/guides/optimize-captures.py   (requiert Pillow ; idempotent)
"""
from pathlib import Path
import sys

try:
    from PIL import Image
except ImportError:  # pragma: no cover
    sys.exit("Pillow est requis : pip install pillow")

root = Path(__file__).resolve().parents[2] / "docs" / "guides-utilisateurs" / "captures"
before = after = 0
for path in sorted(root.rglob("*.png")):
    size = path.stat().st_size
    with Image.open(path) as img:
        if img.mode == "P":
            continue  # déjà optimisée
        rgb = img.convert("RGB")
    rgb.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(path, optimize=True)
    before += size
    after += path.stat().st_size
if before:
    print(f"{before / 1e6:.1f} Mo -> {after / 1e6:.1f} Mo")
else:
    print("Aucune capture à optimiser.")
