"""Turns the rendered pictures into the files the page loads: python pack.py <folder with the pictures> <public/film/n>"""

import os
import shutil
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageOps

B = sys.argv[1] + "/"
O = sys.argv[2] + "/"


def go(a, b, size, q):
    if os.path.exists(a) and (not os.path.exists(b) or os.path.getmtime(b) < os.path.getmtime(a)):
        try:
            im = Image.open(a).convert("RGB")
        except Exception:
            return
        if im.size != size:
            im = im.resize(size, Image.LANCZOS)
        im.save(b, "WEBP", quality=q, method=6)


def laid(place, below, above):
    """The open parcel was drawn again in a frame of its own. It goes on top of the first picture with a soft edge."""
    picture = Image.open(below).convert("RGB")
    if os.path.exists(above):
        top = Image.open(above).convert("RGBA")
        left, up, right, low = top.getchannel("A").getbbox()
        w, h = picture.size
        mask = Image.new("L", (w, h), 0)
        # At the edge of the picture itself there is nothing to soften.
        soft = [0 if at_edge else 8 for at_edge in (left == 0, up == 0, right == w, low == h)]
        ImageDraw.Draw(mask).rectangle(
            (left + soft[0] * 2, up + soft[1] * 2, right - soft[2] * 2 - 1, low - soft[3] * 2 - 1), fill=255
        )
        pad = 64
        edge = ImageOps.expand(mask, pad)
        if not soft[0]:
            edge.paste(mask.crop((0, 0, 1, h)).resize((pad, h)), (0, pad))
        if not soft[2]:
            edge.paste(mask.crop((w - 1, 0, w, h)).resize((pad, h)), (pad + w, pad))
        full = edge.size[0]
        if not soft[1]:
            edge.paste(edge.crop((0, pad, full, pad + 1)).resize((full, pad)), (0, 0))
        if not soft[3]:
            edge.paste(edge.crop((0, pad + h - 1, full, pad + h)).resize((full, pad)), (0, pad + h))
        mask = edge.filter(ImageFilter.GaussianBlur(8)).crop((pad, pad, pad + w, pad + h))
        picture.paste(top.convert("RGB"), (0, 0), mask)
    picture.save(place, "WEBP", quality=70, method=6)


# The numbers are the steps of the camera, as in film.tsx.
FILMS = {"land": [*range(39), *range(40, 61, 2), 63], "port": [*range(29), *range(30, 45, 2), 47]}
for name, steps in FILMS.items():
    os.makedirs(O + name, exist_ok=True)
    for i, step in enumerate(steps):
        laid(f"{O}{name}/{i:03d}.webp", f"{B}{name}/{step:03d}.png", f"{B}{name}-parcel/{step:03d}.png")
    if os.path.exists(f"{B}{name}.bin"):
        shutil.copy(f"{B}{name}.bin", f"{O}{name}.bin")
go(B + "hi/000.png", O + "wide.webp", (2400, 1350), 80)
go(B + "hit/002.png", O + "label-tall.webp", (1080, 1440), 78)
go(B + "hip/000.png", O + "tall.webp", (1080, 1920), 78)
go(B + "hi/001.png", O + "evening.webp", (2400, 1200), 78)
go(B + "hi/003.png", O + "evening-tall.webp", (1080, 1500), 78)
go(B + "hi/002.png", O + "label.webp", (2400, 1200), 78)
