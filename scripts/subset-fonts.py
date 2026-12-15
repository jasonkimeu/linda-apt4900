"""Subset Newsreader italic for the marketing pages (docs/DESIGN.md §9).

Run after upgrading @fontsource-variable/newsreader:
    python scripts/subset-fonts.py
Needs fonttools and brotli (pip install fonttools brotli).
"""
from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "node_modules/@fontsource-variable/newsreader/files/newsreader-latin-wght-italic.woff2"
OUT = ROOT / "app/assets/fonts/newsreader-italic-latin.woff2"

# Basic Latin, Latin-1 letters, and typographic punctuation (curly quotes,
# dashes, ellipsis). Enough for every headline accent and the problem quotes.
UNICODES = "U+0020-007E,U+00A0-00FF,U+2013-2014,U+2018-201D,U+2026"

subset.main([
    str(SRC),
    f"--unicodes={UNICODES}",
    "--layout-features=kern,liga,calt,ccmp,locl,mark,mkmk",
    "--flavor=woff2",
    f"--output-file={OUT}",
])
print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size:,} bytes")
