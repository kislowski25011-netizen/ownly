# The film on the landing page

The first screen is a drive of the camera: a parcel on a doorstep, the camera goes closer while the page scrolls, the parcel opens, white paper lies in it, four cards rise out of it, and the camera goes on until the light becomes the page. Further down are two still pictures of the same place, one from close up and one in the evening with an empty doorstep.

All pictures are our own renderings. Nothing was bought, taken from a stock library or made by an image model. The label on the parcel shows no carrier, no shop and no address.

## Files

| File in `public/film/3/` | What | Size in pixels |
|---|---|---|
| `land/000` to `land/041` | The drive for wide windows | 2160 x 1215 |
| `port/000` to `port/031` | The drive for phones held upright | 1080 x 1920 |
| `land.bin`, `port.bin` | Where every point of a picture is in the next and in the previous one | |
| `wide`, `tall` | The first picture. It stands there before the film and without it | 2400 x 1350, 1080 x 1920 |
| `label`, `label-tall` | Close-up | 2400 x 1200, 1080 x 1440 |
| `evening`, `evening-tall` | Evening | 2400 x 1200, 1080 x 1500 |

They are cached for a year. Changed pictures get a new folder number, in `film.tsx` and `story.tsx`.

## How it behaves

- Pictures alone would jump: one per 48 pixels of scrolling, about 15 a second. So `film-painter.ts` calculates every place between two pictures with WebGL 2. `land.bin` holds how the points of the ground move from picture to picture, and the parcel with its flaps as plain boards with their exact position in every picture. For the wanted moment both are laid out and every pixel is looked up in the two pictures. Where a flap covered something in one of them, only the other one counts. So the camera moves with every pixel and edges stay sharp, without more pictures.
- Two pictures laid over each other look soft. So the nearer picture stands alone for most of the way, and only in the middle the two change over. When the scrolling stops, only the nearer one is shown, moved to the exact place. It is read with a sharp filter (Catmull-Rom).
- While the flaps move, there is a picture for every step, because their shadows cannot be calculated from the neighbours. While only the camera moves, every second or third step is enough.
- If the graphics card is too slow, the film is calculated with fewer points while the camera moves, down to about a third. Standing still it is always complete.
- The page loads first, then every eighth picture, then the gaps. A missing picture is replaced by its neighbour. Pictures are decoded off the main thread, at most 12 stay on the graphics card.
- A phone loads only the upright set, a wide window only the wide one.
- With "reduce motion", with a data saver, without WebGL and without scripts there is only the first picture. No film picture is loaded, and the page goes on right below it.
- "Open the parcel" scrolls to the open parcel. Wheel, touch, key or pointer take over at once.
- The movement is one GSAP time line in `film.tsx`, tied to the scroll position. Lenis lets the mouse wheel glide (`scroll.tsx`). Touch keeps the native scrolling.

## Making the pictures again

The scene is a Python script for Blender's own module. It is not a dependency of the app and is never installed by `npm install`.

```bash
python3 -m venv /tmp/film && /tmp/film/bin/pip install bpy pillow   # Python version as required by bpy
cd scripts/film
/tmp/film/bin/python label.py                                        # the label on the parcel, label.png
LAND="[*range(0, 17, 2), *range(17, 43), *range(45, 64, 3)]"; PORT="[*range(0, 13, 2), *range(13, 33), *range(35, 48, 3)]"   # as in film.tsx and pack.py
FN=63 /tmp/film/bin/python scene.py seq "$LAND" 2160x1215 24 out/land
FN=47 /tmp/film/bin/python scene.py seq "$PORT" 1080x1920 24 out/port
FN=63 /tmp/film/bin/python scene.py motion "$LAND" 2160x1215 1 out/land.bin motion.py
FN=47 /tmp/film/bin/python scene.py motion "$PORT" 1080x1920 1 out/port.bin motion.py
/tmp/film/bin/python scene.py seq "[0]" 2400x1350 48 out/hi
/tmp/film/bin/python scene.py seq "[0]" 1080x1920 48 out/hip
/tmp/film/bin/python scene.py still "[1]" 2400x1200 40 out/hi dusk.py
/tmp/film/bin/python scene.py still "[3]" 1080x1500 40 out/hi dusk.py
/tmp/film/bin/python scene.py still "[2]" 2400x1200 40 out/hi closeup.py
/tmp/film/bin/python scene.py still "[2]" 1080x1440 36 out/hit closeup_tall.py
for S in "[0] 2400x1760" "[1] 1080x1800"; do set -- $S                 # the front door of the overview
  /tmp/film/bin/python scene.py still "$1" $2 32 out/overview/day overview.py
  EVENING=1 /tmp/film/bin/python scene.py still "$1" $2 40 out/overview/evening overview.py
done
/tmp/film/bin/python pack.py out ../../public/film/3
```

`FN` is the number of the last picture. Finished pictures are skipped, so an interrupted run goes on where it stopped. On four processor cores without a graphics card the whole set takes about two and a half hours. The files with the ways take one minute and must be made again when the camera, the flaps or the list of pictures change.

The short flaps start only when both long ones stand upright (`pose` in `scene.py`). Earlier they would cut through them.

## The street

`scripts/film/street.py` builds the street, the houses and the van from simple shapes and renders them with Blender. No bought models, no brands. `scripts/film/street_pack.py` turns the pictures into `public/street/1`.

```
python scripts/film/street.py street out/day/s0.png 100 48 0,27     # one of four pieces of the street
python scripts/film/street.py body out/day/body.png 160 96          # also door, shadow, parcel, wheel, far
EVENING=1 python scripts/film/street.py street out/evening/s0.png 100 48 0,27
python scripts/film/street_pack.py out public/street/1
```

- The pieces are 0,27, 27,54, 54,81 and 81,108 metres. Each takes about two minutes on four processor cores.
- Wheels are rendered with 320 pixels per metre, the parcel with 360, the hills in the distance with 40 and the range -4,80.
- The numbers in `street.module.css` and `places.ts` are metres of this scene. Whoever moves a house there moves them too.
- The folder is cached for ever. New pictures need a new number.
