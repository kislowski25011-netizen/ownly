"""Makes the photos of the sample orders from real catalogue photos.

Source: Amazon Berkeley Objects, (c) Amazon.com, CC BY 4.0, https://amazon-berkeley-objects.s3.amazonaws.com/index.html
Changed: cut to the product, placed on a pale 4:3 ground. `photo-frame.ts` does the same with pictures people add.

    python photos.py ../../public/samples/1
"""

import io
import sys
import urllib.request
from pathlib import Path

from PIL import Image, ImageChops

BASE = "https://amazon-berkeley-objects.s3.amazonaws.com/images/original/"
PHOTOS = {
    "t-shirt": "d0/d0369102.jpg",
    "socks": "9a/9ae94bd7.jpg",
    "headphones": "e3/e3e4cc9a.jpg",
    "jacket": "91/91e96626.jpg",
    "shelf": "60/608b7806.jpg",
    "lamp": "9a/9a969676.jpg",
    "notebook": "d7/d7ef01c5.jpg",
    "shoes": "4f/4f819472.jpg",
    "blender": "b6/b676fd7c.jpg",
}
WIDTH, HEIGHT, MARGIN = 1200, 900, 0.09
GROUND = (243, 245, 248)

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
for name, path in PHOTOS.items():
    with urllib.request.urlopen(BASE + path) as answer:
        photo = Image.open(io.BytesIO(answer.read())).convert("RGB")
    white = Image.new("RGB", photo.size, "white")
    box = ImageChops.difference(photo, white).convert("L").point(lambda v: 255 if v > 14 else 0).getbbox()
    product = photo.crop(box)
    # A person runs out of the picture above and below, so that one fills the height. The head is not needed.
    cut = name == "t-shirt"
    if cut:
        product = product.crop((0, round(product.height * 0.1), *product.size))
    room = (WIDTH * (1 - 2 * MARGIN), HEIGHT * (1 if cut else 1 - 2 * MARGIN))
    scale = min(room[0] / product.width, room[1] / product.height)
    product = product.resize((round(product.width * scale), round(product.height * scale)), Image.LANCZOS)
    page = Image.new("RGB", (WIDTH, HEIGHT), "white")
    page.paste(product, ((WIDTH - product.width) // 2, (HEIGHT - product.height) // 2))
    ImageChops.multiply(page, Image.new("RGB", page.size, GROUND)).save(out / f"{name}.webp", quality=84, method=6)
