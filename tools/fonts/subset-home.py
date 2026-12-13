"""Rebuild the Home and Projects heading fonts from the existing Latin cuts."""
from html import unescape
from pathlib import Path
import re
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

FONTS = Path(__file__).resolve().parents[2] / "assets" / "fonts"


def cut(source, output, characters, axes=None):
    font = TTFont(FONTS / source, recalcTimestamp=False)
    missing = set(map(ord, characters)) - font.getBestCmap().keys()
    if missing:
        raise ValueError(f"Missing characters in {source}: {missing}")
    if axes:
        instantiateVariableFont(font, axes, inplace=True)
    options = subset.Options()
    options.layout_features = ["*"]
    subsetter = subset.Subsetter(options)
    subsetter.populate(text=characters)
    subsetter.subset(font)
    dest = FONTS / output
    font.save(dest)
    print(output, dest.stat().st_size, "bytes")


# The scramble can show any letter. Home uses the default width at several
# weights. Projects uses multiple widths and still needs the original cut.
cut("archivo-latin.woff2", "archivo-home.woff2",
    "".join(map(chr, range(32, 127))) + "\u00b7", {"wdth": 100})
cut("merriweather-300-italic-latin.woff2", "merriweather-wan.woff2", "Wan ")
cut("merriweather-700-latin.woff2", "merriweather-projects.woff2", "Side projects")

# About is laid out with the hero even on a cold load. Limit the faces for
# its short, fixed runs to the characters in the source. The full faces
# follow in the font stack for edits between regenerations.
home = (FONTS.parents[1] / "index.html").read_text(encoding="utf-8")


def text_of(pattern):
    matches = re.findall(pattern, home, re.S)
    if not matches:
        raise ValueError(f"No Home text for {pattern}")
    return unescape(re.sub("<[^>]*>", "", " ".join(matches)))


cut("merriweather-300-latin.woff2", "about-text.woff2",
    text_of(r'<div class="aboutblock">\s*<p>(.*?)</p>'))
cut("merriweather-700-latin.woff2", "about-headings.woff2",
    text_of(r'<h2[^>]*>(.*?)</h2>') + text_of(r'<span class="homepage-link__label">(.*?)</span>'))
cut("merriweather-700-italic-latin.woff2", "about-name.woff2",
    " " + text_of(r'<h2>[^<]*<em>(.*?)</em>'))
cut("raleway-400-latin.woff2", "about-links.woff2",
    "0" + text_of(r'<span class="homepage-link__desc">(.*?)</span>'))  # ch measure
