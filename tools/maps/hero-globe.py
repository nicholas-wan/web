"""Rewrite the globe's land dots in assets/js/hero-finds.js from the site's world map.

Run `python -I tools/maps/hero-globe.py` (needs Pillow) after changing
images/travel/world-map.svg, which is drawn from public-domain Natural Earth data.
"""
import json
import math
import re
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SCALE, DOTS = 3, 5200

svg = (ROOT / "images/travel/world-map.svg").read_text(encoding="utf-8")
land = svg[svg.index("<g "):]
land = land[:land.index("</g>")]
image = Image.new("1", (1200 * SCALE, 624 * SCALE))
draw = ImageDraw.Draw(image)
for path in re.findall(r' d="([^"]+)"', land):
    for shape in path.split("Z"):
        n = [float(v) * SCALE for v in re.findall(r"-?\d+\.?\d*", shape)]
        if len(n) >= 6:
            draw.polygon(list(zip(n[::2], n[1::2])), fill=1)

# The map's Natural Earth projection, as in projectCoordinate (travel-map.js).
HALF = math.pi / 2
X_MAX = math.pi * .8707
Y_MAX = HALF * (1.007226 + HALF**2 * (.015085 + HALF**4 * (-.044475 + .028874 * HALF**2 - .005916 * HALF**4)))


def project(lat, lon):
    l, p = math.radians(lon), math.radians(lat)
    a = p * p
    b = a * a
    x = l * (.8707 - .131979 * a + b * (-.013791 + b * (.003971 * a - .001529 * b)))
    y = p * (1.007226 + a * (.015085 + b * (-.044475 + .028874 * a - .005916 * b)))
    return (x + X_MAX) / (2 * X_MAX) * 1200 * SCALE, (Y_MAX - y) / (2 * Y_MAX) * 624 * SCALE


pixels, out = image.load(), []
for i in range(DOTS):  # a Fibonacci sphere: even spacing at every latitude
    lat = math.degrees(math.asin(1 - 2 * (i + .5) / DOTS))
    lon = i * 137.50776405 % 360 - 180
    if lat < -58:
        continue
    x, y = project(lat, lon)
    if pixels[min(image.width - 1, max(0, int(x))), min(image.height - 1, max(0, int(y)))]:
        out += [round(lat * 10), round(lon * 10)]

target = ROOT / "assets/js/hero-finds.js"
script = target.read_text(encoding="utf-8")
script, count = re.subn(r"const LAND = \[[^\]]*\];", "const LAND = " + json.dumps(out, separators=(",", ":")) + ";", script)
assert count == 1, "LAND not found"
target.write_text(script, encoding="utf-8", newline="\n")
print(len(out) // 2, "land dots")
