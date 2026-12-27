"""Turns the rendered pictures into the files the page loads: python pack.py <folder with the pictures> <public/film/n>"""

import os
import shutil
import sys

from PIL import Image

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


# The numbers are the steps of the camera, as in film.tsx.
FILMS = {
    "land": ((2160, 1215), 91, [*range(0, 17, 2), *range(17, 43), *range(45, 64, 3)]),
    "port": ((1080, 1920), 88, [*range(0, 13, 2), *range(13, 33), *range(35, 48, 3)]),
}
for name, (size, quality, steps) in FILMS.items():
    os.makedirs(O + name, exist_ok=True)
    for i, step in enumerate(steps):
        go(f"{B}{name}/{step:03d}.png", f"{O}{name}/{i:03d}.webp", size, quality)
    if os.path.exists(f"{B}{name}.bin"):
        shutil.copy(f"{B}{name}.bin", f"{O}{name}.bin")
go(B + "hi/000.png", O + "wide.webp", (2400, 1350), 90)
go(B + "hit/002.png", O + "label-tall.webp", (1080, 1440), 78)
go(B + "hip/000.png", O + "tall.webp", (1080, 1920), 88)
go(B + "hi/001.png", O + "evening.webp", (2400, 1200), 78)
go(B + "hi/003.png", O + "evening-tall.webp", (1080, 1500), 78)
go(B + "hi/002.png", O + "label.webp", (2400, 1200), 78)

# The front door of the overview, by day and in the evening.
if os.path.exists(B + "overview"):
    V = os.path.join(O, "../../overview/")
    os.makedirs(V, exist_ok=True)
    for light in ("day", "evening"):
        go(f"{B}overview/{light}/000.png", f"{V}{light}.webp", (2400, 1760), 88)
        go(f"{B}overview/{light}/001.png", f"{V}{light}-tall.webp", (1080, 1800), 84)
