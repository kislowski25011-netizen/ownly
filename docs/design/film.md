# The film on the landing page

The first screen is a drive of the camera: a parcel on a doorstep, the camera goes closer while the page scrolls, the parcel opens, headphones lie in it on green paper, four cards rise out of it, and the camera goes on until the light becomes the page. Further down are two still pictures of the same place, one from close up and one in the evening with an empty doorstep.

All pictures are our own renderings. Nothing was bought, taken from a stock library or made by an image model. The label on the parcel shows no carrier, no shop and no address.

## Files

| File in `public/film/2/` | What | Size in pixels |
|---|---|---|
| `land/000` to `land/050` | The drive for wide windows | 1440 x 810 |
| `port/000` to `port/037` | The drive for phones held upright | 720 x 1280 |
| `land.bin`, `port.bin` | Where every point of a picture is in the next and in the previous one | |
| `wide`, `tall` | The first picture, sharper. It stands there before the film and without it | 2400 x 1350, 1080 x 1920 |
| `label`, `label-tall` | Close-up | 2400 x 1200, 1080 x 1440 |
| `evening`, `evening-tall` | Evening | 2400 x 1200, 1080 x 1500 |

They are cached for a year. Changed pictures get a new folder number, in `film.tsx` and `story.tsx`.

## How it behaves

- Pictures alone would jump: one per 48 pixels of scrolling, about 15 a second. So `film-painter.ts` calculates every place between two pictures with WebGL 2. `land.bin` holds how the points of the ground move from picture to picture, and the parcel with its flaps as nine plain boards with their exact position in every picture. For the wanted moment both are laid out and every pixel is looked up in the two pictures. Where a flap covered something in one of them, only the other one counts. So the camera moves with every pixel and edges stay sharp, without more pictures.
- When the scrolling stops, the camera settles on the closest picture, which is sharper than a place in between.
- The page loads first, then every eighth picture, then the gaps. A missing picture is replaced by its neighbour. Pictures are decoded off the main thread, at most 20 stay on the graphics card.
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
LAND="[*range(39), *range(40, 61, 2), 63]"; PORT="[*range(29), *range(30, 45, 2), 47]"   # as in film.tsx and pack.py
FN=63 /tmp/film/bin/python scene.py seq "$LAND" 1440x810 24 out/land
FN=47 /tmp/film/bin/python scene.py seq "$PORT" 720x1280 24 out/port
FN=63 /tmp/film/bin/python scene.py motion "$LAND" 1440x810 1 out/land.bin motion.py
FN=47 /tmp/film/bin/python scene.py motion "$PORT" 720x1280 1 out/port.bin motion.py
# the headphones as a model for the section further down
/tmp/film/bin/python scene.py model "0" 100x100 1 ../../public/film/2/headphones.bin model.py
/tmp/film/bin/python scene.py seq "[0]" 2400x1350 48 out/hi
/tmp/film/bin/python scene.py seq "[0]" 1080x1920 48 out/hip
/tmp/film/bin/python scene.py still "[1]" 2400x1200 40 out/hi dusk.py
/tmp/film/bin/python scene.py still "[3]" 1080x1500 40 out/hi dusk.py
/tmp/film/bin/python scene.py still "[2]" 2400x1200 40 out/hi closeup.py
/tmp/film/bin/python scene.py still "[2]" 1080x1440 36 out/hit closeup_tall.py
/tmp/film/bin/python pack.py out ../../public/film/3
```

`FN` is the number of the last picture. Finished pictures are skipped, so an interrupted run goes on where it stopped. On four processor cores without a graphics card the whole set takes about an hour and a half. The files with the ways take one minute and must be made again when the camera, the flaps or the list of pictures change.

When only the content of the parcel changes, `ONLY_PARCEL=1` with the folders `out/land-parcel` and `out/port-parcel` draws just the open parcel, and `pack.py` lays it on the earlier pictures.
