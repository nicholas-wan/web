"""Cut Pre-wedding's names face to the letters of the names.

Pre-wedding sets "Nicholas & Yingxian" in Merriweather 300 italic twice, the
title page's heading and the closing colophon, and nowhere else. The full
32 KB Latin italic downloaded at the highest priority on a cold phone load and
swapped the title in after the cover had painted, so the page now gets only
the letters of the names. prewed.css still declares the full face first under
the same family, so a character outside the cut falls back to it instead of to
Georgia. Rerun after changing the names, then copy the printed unicode-range
into the cut's @font-face in the album-prewed bundle.
"""
from html import unescape
from pathlib import Path
import re
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
FONTS = ROOT / "assets" / "fonts"
prewed = (ROOT / "prewed.html").read_text(encoding="utf-8")
names = re.findall(r'<(?:h1|p) class="names"[^>]*>(.*?)</(?:h1|p)>', prewed, re.S)
if not names:
    raise ValueError("No names in prewed.html")
characters = "".join(sorted(set(unescape(" ".join(re.sub("<[^>]*>", "", n) for n in names)) + " ")))


def ranges(codes):
    out, run = [], [codes[0], codes[0]]
    for c in codes[1:]:
        if c == run[1] + 1:
            run[1] = c
        else:
            out.append(run)
            run = [c, c]
    out.append(run)
    return ",".join(f"U+{a:04X}" if a == b else f"U+{a:04X}-{b:04X}" for a, b in out)


source = FONTS / "merriweather-300-italic-latin.woff2"
font = TTFont(source, recalcTimestamp=False)
codes = set(map(ord, characters))
missing = codes - font.getBestCmap().keys()
if missing:
    raise ValueError(f"Missing characters in {source.name}: {missing}")
options = subset.Options()
options.layout_features = ["*"]
subsetter = subset.Subsetter(options)
subsetter.populate(text=characters)
subsetter.subset(font)
font.flavor = "woff2"
dest = FONTS / "merriweather-300-italic-names.woff2"
font.save(dest)
print(dest.name, dest.stat().st_size, "bytes")
print("unicode-range:" + ranges(sorted(codes)))
