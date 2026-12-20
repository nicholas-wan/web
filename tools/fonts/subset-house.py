"""Cut House's signature face and optionally the italic used in its prose.

Pass the path to LibreCaslonText-Italic.ttf to also subset the text in <em>.
The README records the source and licence. With no arguments only the
checked-in Raleway 400 Latin file is needed.

House sets "Nicholas Wan" in Raleway twice: the cover's top-left name and the
end links' name in capitals. The full 18 KB Latin face downloaded at the highest
priority beside the cover photo on a cold phone load, so the page now gets only
the letters of the name in both cases. residence.css still declares the full
face first under the same family, so a character outside the cut falls back to
it instead of to Arial. Rerun after changing the name, then copy the printed
unicode-range into the cut's @font-face in the album-residence bundle.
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
if not names:
    raise ValueError("No signature link in house.html")
text = unescape(" ".join(re.sub("<[^>]*>", "", n) for n in names))
characters = "".join(sorted(set(text + text.upper() + " ")))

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


cut(FONTS / "raleway-400-latin.woff2", "raleway-400-signature.woff2", characters)
if len(sys.argv) > 1:
    italic = "".join(re.findall(r"<em>([^<]+)</em>", house))
    cut(sys.argv[1], "libre-caslon-italic-house.woff2", unescape(italic))
