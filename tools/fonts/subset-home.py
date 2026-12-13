"""Rebuild the Home and Projects heading fonts from the existing Latin cuts."""
from pathlib import Path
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
