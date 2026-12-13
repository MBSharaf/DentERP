"""Generate all Denttag brand logo & PWA icon assets from the official crowned-molar mark.

Usage:
    python clients/web/scripts/brand-icons.py [--source path/to/raw-logo.jpg]

When --source is omitted, recolours clients/web/brand/logo-master.png to the design-system palette.
Needs Pillow + numpy only.
"""

from __future__ import annotations

import argparse
import base64
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

WEB_ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = WEB_ROOT / "public"
ICONS_DIR = PUBLIC_DIR / "icons"
SRC_ASSETS_DIR = WEB_ROOT / "src" / "assets"
# Untouched two-ink master. Every run recolours from it, so the script is safe to re-run.
MASTER_MARK = WEB_ROOT / "brand" / "logo-master.png"

# Design-system palette (DESIGN.md palette_core). The mark is recoloured to these exact values.
SLATE = (48, 56, 65)  # #303841
TEAL = (118, 171, 174)  # #76ABAE
TEAL_INK = (39, 93, 96)  # #275D60
CANVAS = (245, 245, 245)  # #F5F5F5
CORAL = (255, 87, 34)  # #FF5722

TILE_RADIUS_RATIO = 28 / 120
MASKABLE_SCALE = 0.78


def extract_rgba_from_white_bg(src_path: Path) -> tuple[Image.Image, Image.Image]:
    """Extract halo-free transparent light & dark variants from a white-background logo image."""
    im = Image.open(src_path).convert("RGB")
    arr = np.asarray(im, dtype=np.float32)

    # Crop safely around the crowned tooth mark (excludes any faint bottom text below y=645 on 1024x814 source)
    h, w, _ = arr.shape
    if (w, h) == (1024, 814):
        crop = arr[108:642, 326:698, :]
    else:
        crop = arr

    r, g, b = crop[:, :, 0], crop[:, :, 1], crop[:, :, 2]
    dr = 255.0 - r
    dg = 255.0 - g
    db = 255.0 - b
    max_d = np.maximum(np.maximum(dr, dg), db)

    alpha_rough = np.clip((max_d - 6.0) / 238.0, 0.0, 1.0)
    g_unmix = np.clip(255.0 - dg / np.maximum(alpha_rough, 0.08), 0.0, 255.0)
    # Navy (#112B47) has g ~ 43; emerald-teal (#03AB96) has g ~ 171
    w_teal = np.clip((g_unmix - 70.0) / 65.0, 0.0, 1.0)

    r_fg = 17.0 * (1.0 - w_teal) + 3.0 * w_teal
    alpha = np.clip((255.0 - r) / (255.0 - r_fg), 0.0, 1.0)
    alpha = np.where(max_d < 10.0, 0.0, alpha)
    alpha = np.where(alpha > 0.96, 1.0, alpha)

    safe_a = np.maximum(alpha, 0.03)
    cr = np.clip((r - (1.0 - alpha) * 255.0) / safe_a, 0.0, 255.0)
    cg = np.clip((g - (1.0 - alpha) * 255.0) / safe_a, 0.0, 255.0)
    cb = np.clip((b - (1.0 - alpha) * 255.0) / safe_a, 0.0, 255.0)

    low_a = alpha < 0.25
    target_r = 17.0 * (1.0 - w_teal) + 3.0 * w_teal
    target_g = 43.0 * (1.0 - w_teal) + 171.0 * w_teal
    target_b = 71.0 * (1.0 - w_teal) + 150.0 * w_teal
    blend = np.clip(alpha / 0.25, 0.0, 1.0)
    cr = np.where(low_a, cr * blend + target_r * (1.0 - blend), cr)
    cg = np.where(low_a, cg * blend + target_g * (1.0 - blend), cg)
    cb = np.where(low_a, cb * blend + target_b * (1.0 - blend), cb)

    light_rgba = np.stack([cr, cg, cb, alpha * 255.0], axis=-1).astype(np.uint8)

    # Dark-mode variant: preserve vibrant emerald-teal, remap deep navy to luminous pearl-ice (#E6F1FA)
    navy_w = 1.0 - w_teal
    dr_c = cr * w_teal + (230.0 + (cr - 17.0) * 0.25) * navy_w
    dg_c = np.clip(cg * 1.08, 0, 255) * w_teal + (241.0 + (cg - 43.0) * 0.20) * navy_w
    db_c = np.clip(cb * 1.08, 0, 255) * w_teal + (250.0 + (cb - 71.0) * 0.15) * navy_w
    dark_rgba = np.stack(
        [
            np.clip(dr_c, 0, 255),
            np.clip(dg_c, 0, 255),
            np.clip(db_c, 0, 255),
            alpha * 255.0,
        ],
        axis=-1,
    ).astype(np.uint8)

    ys, xs = np.where(light_rgba[:, :, 3] > 12)
    y0, y1 = max(0, int(ys.min()) - 4), min(light_rgba.shape[0], int(ys.max()) + 5)
    x0, x1 = max(0, int(xs.min()) - 4), min(light_rgba.shape[1], int(xs.max()) + 5)

    return (
        Image.fromarray(light_rgba[y0:y1, x0:x1], "RGBA"),
        Image.fromarray(dark_rgba[y0:y1, x0:x1], "RGBA"),
    )


def recolor_to_palette(mark: Image.Image, base: tuple[int, int, int], accent: tuple[int, int, int]) -> Image.Image:
    """Map the mark's two inks onto design-system colours, keeping its alpha (anti-aliasing) intact.

    The source has a dark half (low green-minus-red) and a teal half (high green-minus-red); every pixel is
    blended between `base` and `accent` by that weight so edges stay smooth.
    """
    arr = np.asarray(mark.convert("RGBA"), dtype=np.float32)
    r, g, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 3]
    accent_w = np.clip((g - r - 45.0) / 90.0, 0.0, 1.0)
    out = np.empty_like(arr)
    for i in range(3):
        out[:, :, i] = base[i] * (1.0 - accent_w) + accent[i] * accent_w
    out[:, :, 3] = a
    return Image.fromarray(out.astype(np.uint8), "RGBA")


def fit_square(img: Image.Image, size: int, pad_ratio: float = 0.05) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    usable = int(round(size * (1.0 - 2 * pad_ratio)))
    scale = min(usable / img.width, usable / img.height)
    nw, nh = max(1, int(round(img.width * scale))), max(1, int(round(img.height * scale)))
    resized = img.resize((nw, nh), Image.LANCZOS)
    canvas.alpha_composite(resized, ((size - nw) // 2, (size - nh) // 2))
    return canvas


def render_tile(mark: Image.Image, size: int, *, rounded: bool = True, scale: float = 0.84) -> Image.Image:
    """Render the new crowned-molar logo centered on a crisp studio-white icon tile."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    bg = (255, 255, 255, 255)
    border = (224, 234, 238, 255)
    if rounded:
        r = max(4, int(round(size * TILE_RADIUS_RATIO)))
        draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=r, fill=bg, outline=border, width=max(1, size // 64))
    else:
        draw.rectangle((0, 0, size, size), fill=bg)

    mark_px = max(1, int(round(size * scale)))
    resized = mark.resize((mark_px, mark_px), Image.LANCZOS)
    offset = (size - mark_px) // 2
    img.alpha_composite(resized, (offset, offset))
    return img


def write_favicon_svg(mark: Image.Image, out_path: Path) -> None:
    """Write a crisp rounded-tile SVG favicon with the exact new crowned-molar logo."""
    buf = BytesIO()
    mark.resize((128, 128), Image.LANCZOS).save(buf, format="PNG", optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">\n'
        '  <defs>\n'
        '    <linearGradient id="tileBg" x1="0" y1="0" x2="1" y2="1">\n'
        '      <stop offset="0%" stop-color="#FFFFFF"/>\n'
        '      <stop offset="100%" stop-color="#F5F5F5"/>\n'
        '    </linearGradient>\n'
        '  </defs>\n'
        '  <rect width="120" height="120" rx="28" fill="url(#tileBg)" stroke="#D9E6EA" stroke-width="2"/>\n'
        f'  <image href="data:image/png;base64,{b64}" x="12" y="12" width="96" height="96" preserveAspectRatio="xMidYMid meet"/>\n'
        '</svg>\n'
    )
    out_path.write_text(svg, encoding="utf-8")


def write_og_card(dark_mark: Image.Image, out_path: Path) -> None:
    """Generate a 1200x630 Open Graph / social share card for paid ads & link previews."""
    w, h = 1200, 630
    arr = np.zeros((h, w, 4), dtype=np.float32)
    yy, xx = np.mgrid[0:h, 0:w]
    nx = xx / w
    ny = yy / h

    # Deep slate gradient matching Denttag's hero surface (#141A21 -> #1E2832)
    r = 20.0 + 14.0 * (1.0 - ny)
    g = 26.0 + 18.0 * (1.0 - ny)
    b = 33.0 + 22.0 * (1.0 - ny)

    # Top-right clinical teal aura (#76ABAE)
    d1 = np.sqrt(((nx - 0.85) * 1.4) ** 2 + ((ny - 0.12) * 1.2) ** 2)
    g1 = np.clip(1.0 - d1 / 0.85, 0.0, 1.0) ** 2
    r += TEAL[0] * g1 * 0.30
    g += TEAL[1] * g1 * 0.30
    b += TEAL[2] * g1 * 0.30

    # Bottom-left subtle warm coral rim (#FF5722)
    d2 = np.sqrt(((nx - 0.10) * 1.5) ** 2 + ((ny - 0.92) * 1.4) ** 2)
    g2 = np.clip(1.0 - d2 / 0.72, 0.0, 1.0) ** 2
    r += 255.0 * g2 * 0.18
    g += 87.0 * g2 * 0.14
    b += 34.0 * g2 * 0.12

    arr[:, :, 0] = np.clip(r, 0, 255)
    arr[:, :, 1] = np.clip(g, 0, 255)
    arr[:, :, 2] = np.clip(b, 0, 255)
    arr[:, :, 3] = 255.0

    card = Image.fromarray(arr.astype(np.uint8), "RGBA")
    draw = ImageDraw.Draw(card)

    # Hairline outer luxury frame
    draw.rounded_rectangle((28, 28, w - 28, h - 28), radius=32, outline=(118, 171, 174, 70), width=2)

    # Place crisp luminous dark-mode logo on the right
    mark_sized = dark_mark.resize((320, 320), Image.LANCZOS)
    card.alpha_composite(mark_sized, (790, 155))

    # Load clean system font fallback
    font_paths = [
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
    ]
    reg_paths = [
        r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arial.ttf",
    ]
    font_bold = next((p for p in font_paths if Path(p).exists()), None)
    font_reg = next((p for p in reg_paths if Path(p).exists()), None)

    f_badge = ImageFont.truetype(font_bold, 22) if font_bold else ImageFont.load_default()
    f_title = ImageFont.truetype(font_bold, 74) if font_bold else ImageFont.load_default()
    f_sub = ImageFont.truetype(font_bold, 32) if font_bold else ImageFont.load_default()
    f_body = ImageFont.truetype(font_reg, 24) if font_reg else ImageFont.load_default()

    # Subtle translucent teal pill badge (alpha-composited cleanly)
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    odraw = ImageDraw.Draw(overlay)
    badge_text = "CLOUD DENTAL LAB ERP SYSTEM"
    bt_w = odraw.textlength(badge_text, font=f_badge)
    odraw.rounded_rectangle(
        (84, 94, int(84 + bt_w + 48), 144),
        radius=25,
        fill=(*TEAL, 44),
        outline=(*TEAL, 140),
        width=2,
    )
    card.alpha_composite(overlay)
    draw = ImageDraw.Draw(card)
    draw.text((108, 106), badge_text, fill=(*TEAL, 255), font=f_badge)

    # Brand lockup
    draw.text((84, 172), "Dent", fill=(245, 248, 250, 255), font=f_title)
    dent_w = draw.textlength("Dent", font=f_title)
    draw.text((84 + dent_w, 172), "tag", fill=(*TEAL, 255), font=f_title)

    # Value proposition
    draw.text((84, 276), "All-in-One Operating System", fill=(235, 242, 247, 255), font=f_sub)
    draw.text((84, 320), "for Modern Dental Laboratories", fill=(235, 242, 247, 255), font=f_sub)

    draw.text(
        (84, 392),
        "32-Tooth Chart  •  3D STL & Design Approval  •  Doctor Portal",
        fill=(158, 176, 192, 255),
        font=f_body,
    )
    draw.text(
        (84, 430),
        "Dynamic Workflows  •  External Milling  •  Accounting & Payroll",
        fill=(158, 176, 192, 255),
        font=f_body,
    )

    # CTA pill accent
    cta = "Up to 3 months free on yearly plans"
    cta_w = draw.textlength(cta, font=f_badge)
    draw.rounded_rectangle((84, 496, int(84 + cta_w + 64), 554), radius=16, fill=(*CORAL, 255))
    draw.text((116, 511), cta, fill=(255, 255, 255, 255), font=f_badge)

    card.convert("RGB").save(out_path, format="PNG", optimize=True)
    card.convert("RGB").save(out_path.with_suffix(".webp"), format="WEBP", quality=86, method=6)
    card.convert("RGB").save(out_path.with_suffix(".avif"), format="AVIF", quality=78)


def save_modern_formats(img: Image.Image, png_path: Path, *, webp_quality: int = 88, avif_quality: int = 80) -> None:
    """Save PNG fallback alongside next-gen WebP and AVIF variants for <picture> delivery."""
    img.save(png_path, format="PNG", optimize=True)
    img.save(png_path.with_suffix(".webp"), format="WEBP", quality=webp_quality, method=6)
    img.save(png_path.with_suffix(".avif"), format="AVIF", quality=avif_quality)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, default=None, help="Raw logo image on white background")
    args = parser.parse_args()

    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    SRC_ASSETS_DIR.mkdir(parents=True, exist_ok=True)

    if args.source is not None:
        light_tight, _ = extract_rgba_from_white_bg(args.source)
        fit_square(light_tight, 512, pad_ratio=0.05).save(MASTER_MARK, format="PNG", optimize=True)

    master = Image.open(MASTER_MARK).convert("RGBA")
    light_512 = recolor_to_palette(master, SLATE, TEAL)
    dark_512 = recolor_to_palette(master, CANVAS, TEAL)
    save_modern_formats(light_512, PUBLIC_DIR / "logo-mark.png")
    save_modern_formats(dark_512, PUBLIC_DIR / "logo-mark-dark.png")

    # Compact high-DPI assets imported directly into React (Vite hashed + works under any base path)
    save_modern_formats(light_512.resize((256, 256), Image.LANCZOS), SRC_ASSETS_DIR / "logo-mark.png")
    save_modern_formats(dark_512.resize((256, 256), Image.LANCZOS), SRC_ASSETS_DIR / "logo-mark-dark.png")

    # PWA & browser icons
    render_tile(light_512, 192, rounded=True, scale=0.84).save(ICONS_DIR / "icon-192.png", optimize=True)
    render_tile(light_512, 512, rounded=True, scale=0.84).save(ICONS_DIR / "icon-512.png", optimize=True)
    render_tile(light_512, 180, rounded=False, scale=0.82).save(ICONS_DIR / "apple-touch-icon-180.png", optimize=True)
    render_tile(light_512, 512, rounded=False, scale=MASKABLE_SCALE).save(ICONS_DIR / "icon-maskable-512.png", optimize=True)

    write_favicon_svg(light_512, PUBLIC_DIR / "icon.svg")
    write_og_card(dark_512, PUBLIC_DIR / "og-image.png")
    print("All Denttag brand icons & OG card generated cleanly.")


if __name__ == "__main__":
    main()
