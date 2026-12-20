"""Cut House's signature face from the checked-in Raleway 400 Latin file.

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

font = TTFont(FONTS / "raleway-400-latin.woff2", recalcTimestamp=False)
missing = set(map(ord, characters)) - font.getBestCmap().keys()
if missing:
    raise ValueError(f"Missing characters in raleway-400-latin.woff2: {missing}")
options = subset.Options()
options.layout_features = ["*"]
subsetter = subset.Subsetter(options)
subsetter.populate(text=characters)
subsetter.subset(font)
dest = FONTS / "raleway-400-signature.woff2"
font.save(dest)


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


print(dest.name, dest.stat().st_size, "bytes")
print("unicode-range:" + ranges(sorted(map(ord, characters))))
