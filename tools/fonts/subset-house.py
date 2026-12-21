"""Subset House's local fonts using the text that each face actually sets.

Run with no arguments for the signature, regular text and room headings.
Pass the path to LibreCaslonText-Italic.ttf to also subset the text in <em>.
The README records the source and licence. Keep the full local faces first
in the album-residence CSS so a new letter can fall back to them. Copy the
printed unicode-range into each corresponding subset's @font-face.
"""
from html import unescape
from pathlib import Path
import re
import sys
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
FONTS = ROOT / "assets" / "fonts"
house = (ROOT / "house.html").read_text(encoding="utf-8")
names = re.findall(r'<a class="signature"[^>]*>(.*?)</a>', house, re.S)

def plain_text(parts):
    if not parts:
        raise ValueError("Missing House text. Check the font selectors against house.html.")
    return unescape(" ".join(re.sub("<[^>]*>", "", part) for part in parts)).strip()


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


def cut(source, name, letters):
    font = TTFont(source, recalcTimestamp=False)
    codes = set(map(ord, letters))
    missing = codes - font.getBestCmap().keys()
    if missing:
        raise ValueError(f"Missing characters in {source}: {missing}")
    options = subset.Options()
    options.layout_features = ["*"]
    subsetter = subset.Subsetter(options)
    subsetter.populate(text=letters)
    subsetter.subset(font)
    font.flavor = "woff2"
    dest = FONTS / name
    font.save(dest)
    print(dest.name, dest.stat().st_size, "bytes")
    print("unicode-range:" + ranges(sorted(codes)))


signature = plain_text(names)
cut(FONTS / "raleway-400-latin.woff2", "raleway-400-signature.woff2", signature + signature.upper())

# CSS capitalizes the title and index. The intro paragraph is set in Figtree.
titles = re.findall(r'<(?:h1|h2 id="index-title")>(.*?)</h[12]>', house, re.S)
body = re.findall(r'<(?:dd|p|figcaption)>(.*?)</(?:dd|p|figcaption)>', house, re.S)
regular = plain_text(titles).upper() + " " + plain_text(body)
cut(FONTS / "libre-caslon-400-latin.woff2", "libre-caslon-400-house.woff2",
    re.sub(r"[ \t\r\n]+", " ", regular))

# Room numbers inside the span use the lighter weight.
rooms = re.findall(r'<h2 class="room-title">([^<]+)<span>', house)
cut(FONTS / "figtree-700-ascii.woff2", "figtree-700-house.woff2", plain_text(rooms).upper())

if len(sys.argv) > 1:
    italic = "".join(re.findall(r"<em>([^<]+)</em>", house))
    cut(sys.argv[1], "libre-caslon-italic-house.woff2", unescape(italic))
