"""Takes the sand out of the photo of an hourglass, so that the page can fill it by the days that are left.

python3 -I scripts/photos/glass.py <photo.jpg> public/photos/glass/1

Every file is one colour with transparency: what the photo darkens is opaque. The page gives it the colour of the theme.
The photo is listed in docs/design/photos.md. Numbers are pixels of the 1500 x 2241 cut-out.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 1500, 2241
rng = np.random.default_rng(5)


def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(r)), "float32") / 255


def polygon(points):
    m = Image.new("L", (W, H))
    ImageDraw.Draw(m).polygon(points, fill=255)
    return np.asarray(m.filter(ImageFilter.GaussianBlur(1.2)), "float32") / 255


def save(alpha, path, q=82, size=None):
    a = (np.clip(alpha, 0, 1) * 255).astype("uint8")
    if size:
        a = np.asarray(Image.fromarray(a).resize(size, Image.LANCZOS))
    im = Image.new("RGBA", (a.shape[1], a.shape[0]), (15, 23, 42, 0))
    im.putalpha(Image.fromarray(a))
    im.save(path, quality=q, alpha_quality=q, method=6)
    print(path, a.shape[::-1], Path(path).stat().st_size // 1024, "KB")


def main(src, out):
    out = Path(out)
    im = Image.open(src).convert("L")
    w, h = im.size
    s = w * 0.24 / 900
    left = w * 0.38 - 300 * s
    im = im.crop((int(left), int(h * 0.05), int(left + W * s), h)).resize((W, H), Image.LANCZOS)
    g = np.asarray(im, "float32") / 255

    # The studio behind it, row by row, from beside the glass.
    x = np.arange(W)
    l, r = np.median(g[:, 40:380], axis=1), np.median(g[:, 1160:1460], axis=1)
    k = np.ones(61) / 61
    l, r = (np.convolve(np.pad(v, 30, "edge"), k, "valid") for v in (l, r))
    back = l[:, None] + (r - l)[:, None] * (x / W)[None]
    dark = np.clip(1 - g / np.maximum(back, 0.05) - 0.012, 0, 1)
    dark *= blur(np.pad(np.ones((H, W - 160), "float32"), ((0, 0), (80, 80))), 40)  # fades out at the sides
    yy, xx = np.mgrid[0:H, 0:W].astype("float32")

    # The sand as it lies in the photo: the heap below and the tip in the funnel.
    heap = polygon([(464, 1664), (600, 1590), (690, 1535), (735, 1500), (772, 1488), (810, 1500), (870, 1535), (960, 1590),
                    (1052, 1648), (1052, 2030), (1040, 2066), (1010, 2084), (766, 2088), (510, 2084), (482, 2066), (464, 2030)])  # fmt: skip
    sand = blur((blur(dark, 1.5) > 0.6) * heap, 0.8)
    low = np.clip(dark * 1.02, 0, 1) * sand
    tip_shape = polygon([(676, 1006), (770, 996), (860, 1006), (848, 1036), (812, 1068), (776, 1108), (752, 1108), (716, 1068), (690, 1036)])

    # The glass without sand. Grains on the wall go first, then each gap is closed from its edges, row by row.
    glass = dark.copy()
    calm = np.asarray(Image.fromarray((dark * 255).astype("uint8")).filter(ImageFilter.MedianFilter(13)), "float32") / 255
    chamber = polygon([(480, 190), (1030, 190), (1030, 840), (870, 1000), (670, 1000), (480, 840)])
    glass = glass * (1 - chamber) + np.minimum(glass, calm + 0.03) * chamber

    def close(mask, pad=7):
        for y in range(H):
            on = np.flatnonzero(mask[y] > 0.02)
            if on.size:
                a, b = max(0, on[0] - pad), min(W - 1, on[-1] + pad)
                va, vb = glass[y, max(0, a - 6) : a + 1].mean(), glass[y, b : b + 7].mean()
                row = np.linspace(va, vb, b - a + 1) + rng.normal(0, 0.006, b - a + 1)
                m = np.clip(mask[y, a : b + 1] * 3, 0, 1)
                glass[y, a : b + 1] = glass[y, a : b + 1] * (1 - m) + np.minimum(row, 0.22) * m

    # In the funnel the edges are too dark to go by. It is as clear as the glass above it.
    funnel = blur(tip_shape * (yy < 1090), 5)
    glass = glass * (1 - np.clip(funnel * 2.2, 0, 1)) + 0.035 * np.clip(funnel * 2.2, 0, 1)
    close(((np.abs(xx - 768) < 26) & (yy > 1164) & (yy < 1500)).astype("float32"), 0)
    # Where the heap lay, the wall above it goes on to the bottom.
    wall = np.median(glass[1440:1486], axis=0)
    fill = wall[None] * (1.22 - 0.1 * np.clip((yy - 1650) / 430, 0, 1)) + rng.normal(0, 0.005, (H, W)).astype("float32")
    rim = np.clip(blur(heap, 1.5) - blur(heap, 9), 0, 1) * np.clip((yy - 1950) / 110, 0, 1) * 0.7
    lies = ((blur(dark, 1.5) > 0.35) * (blur(heap, 12) > 0.02) * (yy < 2030) + (heap > 0.1)).clip(0, 1).astype("float32")
    near = np.clip(blur(lies, 4) * 2.4, 0, 1) * (yy > 1470)
    glass = glass * (1 - near) + np.clip(fill + rim, 0, 1) * near

    # Sand that fills the upper half: grains of the heap on top, its dark front below.
    w2, h2 = 600, 700
    front = dark[1690:1960, 466:1050]
    front = np.asarray(Image.fromarray((front * 255).astype("uint8")).resize((w2, h2), Image.LANCZOS), "float32") / 255
    grain = dark[1560:1650, 640:940]
    grain = np.asarray(Image.fromarray((grain * 255).astype("uint8")).resize((w2, 90)), "float32") / 255
    u = (np.arange(w2) - w2 / 2) / (w2 / 2)
    v = np.arange(h2)[:, None]
    back_edge = 16 * u**2 + 3 + rng.normal(0, 1.1, w2)
    front_edge = 64 - 34 * u**2
    lit = np.clip((front_edge - v) / 5, 0, 1)
    rows = np.minimum(np.arange(h2), 89)
    top = front * (1 - lit) + (grain[rows] - 0.1) * lit
    top *= np.clip(v - back_edge, 0, 1)

    # One length of falling sand that joins itself.
    fall = dark[1140:1480, 733:803] - np.minimum(dark[1140:1480, 733:734], 0.2)
    fall = np.clip((fall - 0.12) * 1.25, 0, 1)
    n, f = fall.shape[0], 60
    t = np.linspace(0, 1, f)[:, None]
    joined = fall[: n - f].copy()
    joined[:f] = np.maximum(fall[:f] * t, fall[n - f :] * (1 - t))

    # The grain of the film costs more than the glass. Smooth places are smoothed, edges stay.
    soft = blur(glass, 3)
    edge = np.clip(np.abs(glass - soft) * 30 - 0.3, 0, 1)
    glass = soft + (glass - soft) * blur(edge, 1.5)
    save(glass, out / "glass.webp", 96, (1200, 1793))
    save(low[1480:2100, 440:1080], out / "low.webp")
    save(top, out / "high.webp")
    save(joined, out / "fall.webp")


main(*sys.argv[1:3])
