"""Turns the rendered pictures into what the app loads: python pack.py <stills> <turns> <public folder>

The shadow runs out before the edge of the picture, so no edge can be seen on the page. The frames of a turn lie below
each other in one picture, the last one at the bottom.
"""
import glob, os, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

stills, turns, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)


def soft(path, size):
    a = Image.open(path).convert("RGBA")
    a = a.resize((size, size), Image.LANCZOS) if a.width != size else a
    q = 128
    m = Image.new("L", (q, q), 0)
    ImageDraw.Draw(m).ellipse((14, 14, q - 14, q - 14), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(9)).resize((size, size), Image.BICUBIC)
    # Only the shadow fades. The object itself is opaque and stays whole.
    alpha = a.getchannel("A")
    solid = alpha.point(lambda v: 255 if v > 225 else 0).filter(ImageFilter.MaxFilter(3))
    a.putalpha(ImageChops.multiply(alpha, ImageChops.lighter(m, solid)))
    return a


for path in sorted(glob.glob(f"{stills}/*.png")):
    kind = os.path.basename(path)[:-4]
    soft(path, 1000).save(f"{out}/{kind}.webp", quality=88, alpha_quality=90, method=6)
    soft(path, 480).save(f"{out}/{kind}-small.webp", quality=88, alpha_quality=90, method=6)
    frames = sorted(glob.glob(f"{turns}/{kind}-*.png"))
    if frames:
        s = 320
        strip = Image.new("RGBA", (s, s * len(frames)))
        for i, f in enumerate(frames):
            strip.paste(soft(f, s), (0, i * s))
        strip.save(f"{out}/{kind}-turn.webp", quality=78, alpha_quality=100, method=6)
