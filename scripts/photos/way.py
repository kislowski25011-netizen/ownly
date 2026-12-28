"""Makes the pictures behind the deliveries from seven photos of unsplash.com.

python -I way.py <folder with the originals, named by their id> <public/photos/way/1>

The photos and their licence are listed in docs/design/photos.md. Lorry, van and parcel are cut out, so that they can
move on their own. What stood behind them is filled in from the rows beside them.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SOURCE, OUT = Path(sys.argv[1]), Path(sys.argv[2])
LORRY = "1694113372786-2553caec0c76"
VAN = "1694802180731-1ee2ea37692a"
PARCEL = "1782405183299-f177ddb3f437"
OPEN = "1782405183431-893f08e24b1a"
DOOR = "1614018453562-77f6180ce036"
HALL = "1769355104335-acef3aa4c9b6"
LOCKERS = "1711346254167-95dbfeeefe3f"
rng = np.random.default_rng(4)


def load(name):
    return Image.open(SOURCE / f"{name}.jpg").convert("RGB")


def save(image, name, quality=80):
    image.save(OUT / f"{name}.webp", quality=quality, method=6)
    print(name, image.size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


def mask(size, shape, soft):
    m = Image.new("L", size)
    ImageDraw.Draw(m).polygon(shape, fill=255)
    return m.filter(ImageFilter.GaussianBlur(soft))


def beside(photo, box, slope, grain=2.5):
    """Fills a box in a photo that is blurred sideways: from its left and right edge, along the slope of the road."""
    x0, y0, x1, y1 = box
    a = np.asarray(photo, dtype=np.float32)
    left, right = a[:, x0 - 40 : x0].mean(1), a[:, x1 : x1 + 40].mean(1)
    rows = np.arange(y0, y1)
    s = np.interp(rows, slope[0], slope[1])
    out = np.array(photo)
    for x in range(x0, x1):
        t = (x - x0) / (x1 - x0)
        t = t * t * (3 - 2 * t)
        l, r = rows - s * (x - x0), rows + s * (x1 - x)
        for c in range(3):
            v = np.interp(l, np.arange(len(a)), left[:, c]) * (1 - t) + np.interp(r, np.arange(len(a)), right[:, c]) * t
            out[y0:y1, x, c] = np.clip(v + rng.normal(0, grain, len(rows)), 0, 255)
    return Image.fromarray(out)


def fill(photo, hole, grain):
    """Fills a hole on a plain surface with a smooth change of colour between its edges."""
    k = 8
    small = photo.resize((photo.width // k, photo.height // k), Image.BOX)
    a = np.asarray(small, dtype=np.float32).copy()
    h = np.asarray(hole.resize(small.size, Image.BOX)) > 2
    a[h] = a[~h].mean(0)
    ys, xs = np.where(h)
    y0, y1, x0, x1 = max(1, ys.min()), ys.max() + 1, max(1, xs.min()), xs.max() + 1
    inside = h[y0:y1, x0:x1, None]
    # From coarse to fine would be faster, but the hole is small enough.
    for _ in range(6000):
        near = (a[y0 - 1 : y1 - 1, x0:x1] + a[y0 + 1 : y1 + 1, x0:x1] + a[y0:y1, x0 - 1 : x1 - 1] + a[y0:y1, x0 + 1 : x1 + 1]) / 4
        a[y0:y1, x0:x1] = np.where(inside, near, a[y0:y1, x0:x1])
    smooth = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize(photo.size, Image.BICUBIC)
    noise = rng.normal(0, grain, (photo.height, photo.width, 1))
    noisy = Image.fromarray(np.clip(np.asarray(smooth) + noise, 0, 255).astype(np.uint8))
    return Image.composite(noisy, photo, hole.filter(ImageFilter.GaussianBlur(6)))


def vehicle(name, photo, shape, box, slope, ground, width, flip):
    """The road without the vehicle, and the vehicle with its shadow on nothing."""
    x0, y0, x1, y1 = box
    empty = beside(photo, box, slope)
    # The shadow lies under the wheels, a bit wider than the vehicle.
    shade = mask(photo.size, ground, 14).point(lambda v: int(v * 0.5))
    cut = Image.new("RGBA", photo.size, (30, 22, 14, 0))
    cut.putalpha(shade)
    body = photo.convert("RGBA")
    body.putalpha(mask(photo.size, shape, 1.6))
    cut = Image.alpha_composite(cut, body).crop((x0, y0, x1, y1 + 60))
    empty = empty.resize((width, round(photo.height * width / photo.width)), Image.LANCZOS)
    if flip:
        empty, cut = (i.transpose(Image.FLIP_LEFT_RIGHT) for i in (empty, cut))
        x0, x1 = photo.width - x1, photo.width - x0
    print(name, "left %.4f top %.4f width %.4f" % (x0 / photo.width, y0 / photo.height, (x1 - x0) / photo.width))
    save(empty, f"{name}-road", 72)
    save(cut, name, 84)


def lorry():
    shape = [(836, 3534), (829, 3450), (829, 3400), (837, 3340), (842, 3297), (853, 3277), (880, 3262), (950, 3253), (1010, 3241), (1060, 3235), (1120, 3231), (2250, 3223), (2251, 3508), (2262, 3535), (2256, 3560), (2200, 3570), (2060, 3570), (1990, 3597), (1930, 3600), (1870, 3595), (1810, 3595), (1760, 3590), (1690, 3588), (1640, 3562), (1400, 3557), (1290, 3568), (1230, 3570), (1180, 3558), (1040, 3550), (960, 3560), (905, 3552), (890, 3540)]  # fmt: skip
    ground = [(870, 3545), (2240, 3560), (2230, 3608), (1500, 3596), (900, 3568)]
    slope = ([0, 3420, 3490, 3650, 4143], [0, 0, 0.036, 0.055, 0.06])
    vehicle("lorry", load(LORRY), shape, (800, 3190, 2300, 3655), slope, ground, 2200, True)


def van():
    shape = [(2465, 5146), (2540, 5102), (3030, 5110), (3062, 5114), (3175, 5206), (3275, 5306), (3345, 5346), (3385, 5400), (3392, 5440), (3407, 5470), (3403, 5500), (3330, 5558), (3270, 5566), (3245, 5564), (3235, 5598), (3200, 5625), (3160, 5622), (3125, 5594), (3100, 5568), (2640, 5557), (2616, 5570), (2598, 5604), (2560, 5616), (2530, 5604), (2506, 5574), (2480, 5549), (2420, 5544), (2409, 5500), (2419, 5440), (2426, 5330), (2441, 5240)]  # fmt: skip
    ground = [(2440, 5560), (3330, 5565), (3300, 5622), (2470, 5615)]
    slope = ([0, 5200, 5270, 5650, 6933], [0, 0, 0.013, 0.023, 0.03])
    vehicle("van", load(VAN), shape, (2370, 5060, 3440, 5700), slope, ground, 2200, False)


def streaks():
    """The verge that rushes past: light and dark streaks that repeat without a seam, nearer ones longer and thicker."""
    w, h = 2048, 512
    total = np.zeros((h, w), np.float32)
    fx = np.fft.rfftfreq(w) * w
    fy = np.fft.fftfreq(h)[:, None] * h
    for long, thick, near in ((9, 150, 0.0), (6, 70, 0.5), (4, 34, 1.0)):
        noise = np.fft.rfft2(rng.normal(0, 1, (h, w)))
        layer = np.fft.irfft2(noise * np.exp(-((fx / long) ** 2) - (fy / thick) ** 2), s=(h, w))
        depth = np.linspace(0, 1, h)[:, None]
        total += layer / layer.std() * np.clip(1 - np.abs(depth - near) * 1.6, 0, 1)
    total *= 0.075
    alpha = np.clip(np.abs(total), 0, 0.3)
    tone = np.where(total > 0, 1, 0)[..., None] * np.array([255, 246, 190]) + np.where(total > 0, 0, 1)[..., None] * np.array([12, 26, 4])  # fmt: skip
    save(Image.fromarray(np.dstack([tone, alpha * 255]).astype(np.uint8)), "streaks", 60)


def parcel():
    photo = load(PARCEL)
    k = photo.width / 1500
    grow = lambda points: [(x * k, y * k) for x, y in points]
    shape = grow([(360, 456), (830, 340), (1171, 437), (1165, 618), (700, 768), (362, 638)])
    around = grow([(340, 440), (830, 322), (1200, 425), (1200, 640), (705, 795), (420, 790), (70, 640), (340, 545)])
    hole = Image.new("L", photo.size)
    ImageDraw.Draw(hole).polygon(around, fill=255)
    empty = fill(photo, hole, 1.6)
    a, b = (np.asarray(i.filter(ImageFilter.GaussianBlur(5)), dtype=np.float32).mean(2) for i in (photo, empty))
    # Only what is darker than the empty table is shadow. Under the parcel it goes on, one sees it when the parcel lifts.
    box = np.asarray(mask(photo.size, shape, 1), dtype=np.float32) / 255
    dark = np.clip(1 - a / b, 0, 1) * (np.asarray(hole) > 0) * (box < 0.02)
    dark = np.maximum(dark, 0.22 * box)
    shade = Image.new("RGBA", photo.size, (58, 42, 34, 0))
    shade.putalpha(Image.fromarray((np.clip(dark * 1.25, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4)))
    body = photo.convert("RGBA")
    body.putalpha(mask(photo.size, shape, 1.6))
    x0, y0, x1, y1 = (int(v * k) for v in (60, 310, 1210, 800))
    print("parcel left %.4f top %.4f width %.4f" % (x0 / photo.width, y0 / photo.height, (x1 - x0) / photo.width))
    size = (2560, round(photo.height * 2560 / photo.width))
    small = (round((x1 - x0) * 2560 / photo.width), round((y1 - y0) * 2560 / photo.width))
    save(empty.resize(size, Image.LANCZOS), "table", 78)
    save(shade.crop((x0, y0, x1, y1)).resize(small, Image.LANCZOS), "parcel-shadow", 70)
    save(body.crop((x0, y0, x1, y1)).resize(small, Image.LANCZOS), "parcel", 84)
    save(load(OPEN).resize(size, Image.LANCZOS), "open", 78)


def door():
    """The parcel at the door carries the name of a food company. It is taken off, our parcels come from any shop."""
    photo = load(DOOR)
    k = photo.width / 1500
    hole = Image.new("L", photo.size)
    d = ImageDraw.Draw(hole)
    for x0, y0, x1, y1 in ((746, 500, 850, 542), (776, 608, 948, 670), (810, 757, 905, 785), (1006, 510, 1073, 558), (1024, 620, 1130, 660), (1043, 752, 1103, 782)):  # fmt: skip
        d.rectangle([v * k for v in (x0, y0, x1, y1)], fill=255)
    clean = fill(photo, hole, 5)
    save(clean.resize((2560, round(photo.height * 2560 / photo.width)), Image.LANCZOS), "door", 80)


def plain():
    hall = load(HALL)
    save(hall.resize((3200, round(hall.height * 3200 / hall.width)), Image.LANCZOS), "hall", 78)
    lockers = load(LOCKERS).crop((60, 40, 3940, 2700))
    # A black and white photo. A breath of warmth puts it beside the others.
    warm = np.asarray(lockers, dtype=np.float32) * np.array([1.06, 1.03, 0.985]) + 8
    lockers = Image.fromarray(np.clip(warm, 0, 255).astype(np.uint8))
    save(lockers.resize((2560, round(lockers.height * 2560 / lockers.width)), Image.LANCZOS), "lockers", 76)


OUT.mkdir(parents=True, exist_ok=True)
for make in (lorry, van, streaks, parcel, door, plain):
    if len(sys.argv) < 4 or make.__name__ in sys.argv[3:]:
        make()
