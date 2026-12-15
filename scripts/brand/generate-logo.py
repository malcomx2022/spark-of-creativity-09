#!/usr/bin/env python3
"""Génère les fichiers du logo DomiCares à partir du logo fourni par l'équipe (doc 15 §107).

Usage : python3 -I scripts/brand/generate-logo.py  (depuis la racine du dépôt, Pillow requis).

L'emblème (quatre cercles tangents en bas) est redessiné à partir des mesures du fichier source
`domicares-logo-source.jpg` (738 × 589 px) : il reste net à toute taille. Le mot « DomiCares »
(texture argentée) est repris tel quel du fichier source, fond blanc rendu transparent.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'scripts/brand/domicares-logo-source.jpg'

BLUE = '#3A81BF'   # moyenne mesurée dans le fichier source
GREEN = '#65D895'
WHITE = '#FFFFFF'

# Mesures dans le fichier source : centre horizontal 369,5 ; cercles tangents en bas (y = 367,5).
SRC_CX, SRC_BOTTOM = 369.5, 367.5
CIRCLES = [(122.5, BLUE), (90.0, WHITE), (61.0, GREEN), (30.0, WHITE)]  # rayon, couleur
OUTER_R = CIRCLES[0][0]
TEXT_BOX = (76, 382, 662, 476)  # mot « DomiCares » dans le fichier source
SS = 4  # suréchantillonnage pour lisser les bords


def emblem(diameter: int) -> Image.Image:
    """Emblème seul, fond transparent, inscrit dans un carré de `diameter` px."""
    size = diameter * SS
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    scale = size / (2 * OUTER_R)
    cx, bottom = size / 2, size
    for r, color in CIRCLES:
        rr = r * scale
        draw.ellipse((cx - rr, bottom - 2 * rr, cx + rr, bottom), fill=color)
    return img.resize((diameter, diameter), Image.LANCZOS)


def square_icon(size: int, ratio: float, background: str | None) -> Image.Image:
    """Icône carrée : emblème centré occupant `ratio` du côté, sur fond uni ou transparent."""
    canvas = Image.new('RGBA', (size, size), background or (0, 0, 0, 0))
    d = round(size * ratio)
    mark = emblem(d)
    canvas.alpha_composite(mark, ((size - d) // 2, (size - d) // 2))
    return canvas


def wordmark() -> Image.Image:
    """Mot « DomiCares » du fichier source, blanc rendu transparent (bords désentrelacés)."""
    crop = Image.open(SOURCE).convert('RGB').crop(TEXT_BOX)
    out = Image.new('RGBA', crop.size)
    threshold = 222  # intérieur des lettres : luminance 140 à 220 ; fond : 250 et plus
    src, dst = crop.load(), out.load()
    for y in range(crop.height):
        for x in range(crop.width):
            r, g, b = src[x, y]
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            a = max(0.0, min(1.0, (255 - lum) / (255 - threshold)))
            if a <= 0.02:
                dst[x, y] = (0, 0, 0, 0)
                continue
            unblend = lambda c: max(0, min(255, round((c - 255 * (1 - a)) / a)))
            dst[x, y] = (unblend(r), unblend(g), unblend(b), round(a * 255))
    return out.crop(out.getbbox())


def full_logo() -> Image.Image:
    """Logo complet (emblème au-dessus du mot), fond transparent, proportions du fichier source."""
    text = wordmark()
    scale = 1  # résolution du fichier source (≈ 600 px de large, suffisant pour un PDF A4)
    text = text.resize((text.width * scale, text.height * scale), Image.LANCZOS)
    d = round(2 * OUTER_R * scale)
    gap = round((TEXT_BOX[1] + 6 - SRC_BOTTOM) * scale)  # écart mesuré entre emblème et mot
    pad = 8 * scale
    width = max(d, text.width) + 2 * pad
    height = pad + d + gap + text.height + pad
    canvas = Image.new('RGBA', (width, height), (0, 0, 0, 0))
    canvas.alpha_composite(emblem(d), ((width - d) // 2, pad))
    canvas.alpha_composite(text, ((width - text.width) // 2, pad + d + gap))
    return canvas


def main() -> None:
    assets, public, pwa = ROOT / 'src/assets', ROOT / 'public', ROOT / 'public/pwa'
    # Interface (en-tête, pied de page, rapport de consultation) : emblème seul, le nom est écrit à côté.
    square_icon(512, 0.92, None).save(assets / 'logo.png', optimize=True)
    # Relevés de revenus PDF : logo complet.
    full_logo().save(assets / 'logo-full.png', optimize=True)
    # Onglet du navigateur.
    square_icon(512, 0.92, None).save(public / 'favicon.png', optimize=True)
    square_icon(64, 0.94, None).save(public / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    # PWA : icônes opaques sur fond blanc ; masquable dans la zone sûre (cercle de 80 %).
    square_icon(192, 0.78, WHITE).save(pwa / 'icon-192.png', optimize=True)
    square_icon(512, 0.78, WHITE).save(pwa / 'icon-512.png', optimize=True)
    square_icon(512, 0.62, WHITE).save(pwa / 'icon-maskable.png', optimize=True)
    square_icon(180, 0.78, WHITE).convert('RGB').save(pwa / 'apple-touch-icon.png', optimize=True)
    # Version vectorielle de l'emblème.
    k = 2 * OUTER_R
    circles = ''.join(
        f'  <circle cx="256" cy="{512 * (1 - r / k) * 0.92 + 512 * 0.04:.2f}" r="{512 * 0.92 * r / k:.2f}" fill="{c}"/>\n'
        for r, c in CIRCLES
    )
    (pwa / 'icon.svg').write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">\n'
        '  <rect width="512" height="512" fill="#FFFFFF"/>\n' + circles + '</svg>\n'
    )


if __name__ == '__main__':
    main()
