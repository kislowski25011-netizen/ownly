"""Turns the pictures of street.py into the files of public/street/1.

python street_pack.py <folder with day/ and evening/> <public/street/1>
"""

import os
import sys

from PIL import Image

source, target = sys.argv[1], sys.argv[2]


def save(image, path, quality):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    image.save(path, "WEBP", quality=quality, alpha_quality=90, method=6)
    print(path, image.size, os.path.getsize(path) // 1024, "KB")


for look in ("day", "evening"):
    for x in (0, 27, 54, 81):
        path = f"{source}/{look}/s{x}.png"
        if os.path.exists(path):
            save(Image.open(path), f"{target}/{look}/{x}.webp", 82)
    for name in ("body", "door", "shadow", "far", "parcel"):
        image = Image.open(f"{source}/{look}/{name}.png")
        save(image, f"{target}/{look}/{name}.webp", 84 if name != "far" else 70)
    # The wheel turns around its middle, so its picture is cut exactly to the tyre.
    wheel = Image.open(f"{source}/{look}/wheel.png")
    left, top, right, bottom = wheel.getchannel("A").point(lambda a: 255 * (a > 128)).getbbox()
    size = right - left
    save(wheel.crop((left, bottom - size, right, bottom)).resize((160, 160), Image.LANCZOS), f"{target}/{look}/wheel.webp", 86)
