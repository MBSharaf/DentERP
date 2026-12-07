"""Render the Denttag app icons (crowned molar on an ink tile) to PNG.

The geometry mirrors src/components/BrandMark.tsx; run after changing it:
    python -I clients/web/scripts/brand-icons.py
Needs Pillow only. Shapes are flattened to polygons and drawn 4x oversized, then downsampled for clean edges.
"""

import re
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

INK = (48, 56, 65, 255)  # #303841
CORAL = (255, 87, 34, 255)  # #FF5722
TOOTH = (246, 245, 242, 255)  # #F6F5F2

TOOTH_PATH = (
    "M18.5 29 C25 29 30 33.5 30 40 L30 42 C38 44.5 46 44.5 54 42 L54 40 C54 33.5 59 29 65.5 29 "
    "C72 29 77 33.5 77 40 L77 43 C81.5 43.5 84 46 84 50 C84 55 80 58 77 62 C76 72 75.5 84 74 92 "
    "C73 97 70 100 65.5 100 C61 100 58 97 57.5 92 C57 84 56.5 74 52 68 C49 64.5 45 63 42 63 "
    "C39 63 35 64.5 32 68 C27.5 74 27 84 26.5 92 C26 97 23 100 18.5 100 C14 100 11 97 10 92 "
    "C8.5 84 8 72 7 62 C4 58 0 55 0 50 C0 46 2.5 43.5 7 43 L7 40 C7 33.5 12 29 18.5 29 Z"
)
GUM_WIDTH = 3.2
OVERSAMPLE = 4
CURVE_STEPS = 24
TILE = 120  # icon grid
TILE_RADIUS = 28
MOLAR_OFFSET = (18, 3)  # molar position on the 120 grid
MASKABLE_SCALE = 0.8  # keep the molar inside the maskable safe zone


def cubic(p0, p1, p2, p3, steps=CURVE_STEPS):
    pts = []
    for i in range(1, steps + 1):
        t = i / steps
        u = 1 - t
        pts.append((
            u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0],
            u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1],
        ))
    return pts


def quad(p0, p1, p2, steps=CURVE_STEPS):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
             (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1])
            for t in (i / steps for i in range(steps + 1))]


def flatten(path):
    """Flatten an M/L/C/Z path (absolute commands only) to a point list."""
    # Split commands from numbers: "M18.5 29 C25" -> ["M", "18.5", "29", "C", "25"]; "-5" stays one token.
    tokens = re.findall(r"[MLCZ]|-?\d*\.?\d+", path)
    pts, i, cmd = [], 0, None
    while i < len(tokens):
        if tokens[i].isalpha():
            cmd = tokens[i]
            i += 1
            if cmd == "Z":
                continue
        nums = lambda n: [float(v) for v in tokens[i:i + n]]
        if cmd in ("M", "L"):
            x, y = nums(2)
            pts.append((x, y))
            i += 2
        elif cmd == "C":
            x1, y1, x2, y2, x, y = nums(6)
            pts.extend(cubic(pts[-1], (x1, y1), (x2, y2), (x, y)))
            i += 6
        else:
            raise ValueError(f"unsupported path command {cmd!r}")
    return pts


def render(size, background, scale=1.0, rounded=True):
    big = size * OVERSAMPLE
    k = big / TILE  # pixels per grid unit
    ox, oy = MOLAR_OFFSET
    # centre the molar on the tile when it is scaled down for the maskable icon
    cx, cy = TILE / 2, TILE / 2
    def to_px(p):
        x = cx + ((p[0] + ox) - cx) * scale
        y = cy + ((p[1] + oy) - cy) * scale
        return (x * k, y * k)

    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    if rounded:
        draw.rounded_rectangle((0, 0, big - 1, big - 1), radius=TILE_RADIUS * k, fill=background)
    else:
        draw.rectangle((0, 0, big, big), fill=background)

    tooth = Image.new("L", (big, big), 0)
    ImageDraw.Draw(tooth).polygon([to_px(p) for p in flatten(TOOTH_PATH)], fill=255)

    crown_area = Image.new("L", (big, big), 0)
    crown_outline = [(-5, 0), (90, 0), (90, 53)] + quad((90, 53), (42, 63), (-5, 53))
    ImageDraw.Draw(crown_area).polygon([to_px(p) for p in crown_outline], fill=255)

    gum = Image.new("L", (big, big), 0)
    ImageDraw.Draw(gum).line([to_px(p) for p in quad((-5, 54.5), (42, 64.5), (90, 54.5))],
                             fill=255, width=max(1, round(GUM_WIDTH * k * scale)))

    visible = ImageChops.subtract(tooth, gum)
    crown = ImageChops.multiply(visible, crown_area)
    root = ImageChops.subtract(visible, crown_area)
    img.paste(TOOTH, mask=root)
    img.paste(CORAL, mask=crown)
    return img.resize((size, size), Image.LANCZOS)


def main():
    out = Path(__file__).resolve().parent.parent / "public" / "icons"
    render(192, INK).save(out / "icon-192.png")
    render(512, INK).save(out / "icon-512.png")
    # iOS adds its own rounding and ignores transparency, so the touch icon is a full square
    render(180, INK, rounded=False).save(out / "apple-touch-icon-180.png")
    render(512, INK, scale=MASKABLE_SCALE, rounded=False).save(out / "icon-maskable-512.png")
    print("icons written to", out)


if __name__ == "__main__":
    main()
