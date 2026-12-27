"""Turns the rendered pictures into the files the page loads: python pack.py <folder with the pictures> <public/film/n>"""

import glob
import os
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


# The even places of the film come from the first run, the odd ones from the second, see docs/design/film.md.
for d, s in (("land", (1440, 810)), ("port", (720, 1280))):
    os.makedirs(O + d, exist_ok=True)
    for run, step in ((d, 2), (d + "2", 1)):
        for f in glob.glob(B + run + "/*.png"):
            place = int(os.path.basename(f)[:3]) * step
            go(f, f"{O}{d}/{place:03d}.webp", s, 66)
go(B + "hi/000.png", O + "wide.webp", (2400, 1350), 80)
go(B + "hit/002.png", O + "label-tall.webp", (1080, 1440), 78)
go(B + "hip/000.png", O + "tall.webp", (1080, 1920), 78)
go(B + "hi/001.png", O + "evening.webp", (2400, 1200), 78)
go(B + "hi/003.png", O + "evening-tall.webp", (1080, 1500), 78)
go(B + "hi/002.png", O + "label.webp", (2400, 1200), 78)
