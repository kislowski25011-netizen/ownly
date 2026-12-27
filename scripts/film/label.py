import random

from PIL import Image, ImageDraw

W, H = 1000, 680
im = Image.new("RGB", (W, H), "#fff")
d = ImageDraw.Draw(im)
ink = "#0f1a30"
g = "#0a7350"
for i, c in enumerate([g, ink, ink, ink]):
    d.arc((60, 56, 176, 172), -88 + i * 90, -88 + i * 90 + 78, fill=c, width=28)
random.seed(4)
for y, w in ((78, 430), (112, 560), (146, 360)):
    d.rounded_rectangle((230, y, 230 + w, y + 14), 7, fill="#c9d0dc")
d.line((60, 220, 940, 220), fill=ink, width=5)
x = 60
while x < 900:
    w = random.choice([5, 5, 9, 14, 20])
    d.rectangle((x, 260, x + w, 500), fill=ink)
    x += w + random.choice([6, 9, 14])
d.line((60, 545, 940, 545), fill=ink, width=5)
for y, w in ((580, 300), (615, 420)):
    d.rounded_rectangle((60, y, 60 + w, y + 14), 7, fill="#c9d0dc")
d.polygon([(860, 570), (900, 612), (874, 612), (874, 646), (846, 646), (846, 612), (820, 612)], fill=ink)
im.save("label.png")
