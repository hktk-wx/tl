#!/usr/bin/env python3
"""Generate PWA icons (blue rounded square + white 账)."""
import os
from PIL import Image, ImageDraw, ImageFont

BLUE = (37, 99, 235)  # #2563eb
WHITE = (255, 255, 255)
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'icons')
os.makedirs(OUT, exist_ok=True)

FONT_CANDIDATES = [
    r'C:\Windows\Fonts\msyhbd.ttc',
    r'C:\Windows\Fonts\msyh.ttc',
    r'C:\Windows\Fonts\simhei.ttf',
]

def load_font(size):
    for p in FONT_CANDIDATES:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                continue
    return ImageFont.load_default()


def make_icon(px, out_name, text='账', padding_ratio=0.0):
    img = Image.new('RGBA', (px, px), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # rounded square
    radius = int(px * 0.22)
    d.rounded_rectangle([0, 0, px - 1, px - 1], radius=radius, fill=BLUE)
    # text centered
    font = load_font(int(px * (0.62 if not padding_ratio else 0.5)))
    bbox = d.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    x = (px - tw) / 2 - bbox[0]
    y = (px - th) / 2 - bbox[1]
    d.text((x, y), text, font=font, fill=WHITE)
    img.save(os.path.join(OUT, out_name))


make_icon(192, 'icon-192.png')
make_icon(512, 'icon-512.png')
# maskable: extra padding so the glyph survives circular crops
make_icon(512, 'icon-512-maskable.png', padding_ratio=0.3)
print('icons generated in', OUT)
