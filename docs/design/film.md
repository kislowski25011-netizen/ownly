# The film on the landing page

The first screen is a drive of the camera: a parcel on a doorstep, the camera goes closer while the page scrolls, the parcel opens, four cards rise out of it, and the camera dives into the white paper that becomes the page. Further down are two still pictures of the same place, one from close up and one in the evening with an empty doorstep.

All pictures are our own renderings. Nothing was bought, taken from a stock library or made by an image model. The label on the parcel shows no carrier, no shop and no address.

## Files

| File in `public/film/1/` | What | Size in pixels |
|---|---|---|
| `land/000` to `land/126` | The drive for wide windows: every second place, and every place from 31 to 85, where the parcel opens | 1440 x 810 |
| `port/000` to `port/094` | The drive for phones held upright: every second place, and every place from 23 to 63 | 720 x 1280 |
| `wide`, `tall` | The first picture, sharper. It stands there before the film and without it | 2400 x 1350, 1080 x 1920 |
| `label`, `label-tall` | Close-up | 2400 x 1200, 1080 x 1440 |
| `evening`, `evening-tall` | Evening | 2400 x 1200, 1080 x 1500 |

They are cached for a year. Changed pictures get a new folder number, in `film.tsx` and `story.tsx`.

## How it behaves

- `film.tsx` draws the pictures on a canvas. The page loads first, then every sixteenth place, then the gaps. A missing picture is replaced by its neighbour, so the film works from the first pictures on.
- A phone loads only the upright set, a wide window only the wide one.
- With "reduce motion", with a data saver and without scripts there is only the first picture. No film picture is loaded, and the page goes on right below it.
- "Open the parcel" scrolls to the open parcel. Wheel, touch, key or pointer take over at once.
- Between two pictures one goes over into the other, so slow scrolling shows no steps. When the scrolling stops, one sharp picture stays.
- The movement is one GSAP time line in `film.tsx`, tied to the scroll position. Lenis lets the mouse wheel glide (`scroll.tsx`). Touch keeps the native scrolling.

## Making the pictures again

The scene is a Python script for Blender's own module. It is not a dependency of the app and is never installed by `npm install`.

```bash
python3 -m venv /tmp/film && /tmp/film/bin/pip install bpy pillow   # Python version as required by bpy
cd scripts/film
/tmp/film/bin/python label.py                                        # the label on the parcel, label.png
FN=63 /tmp/film/bin/python scene.py seq "range(64)" 1440x810 24 out/land
FN=47 /tmp/film/bin/python scene.py seq "range(48)" 720x1280 24 out/port
FN=126 /tmp/film/bin/python scene.py seq "range(31,86,2)" 1440x810 24 out/land2
FN=94 /tmp/film/bin/python scene.py seq "range(23,64,2)" 720x1280 24 out/port2
/tmp/film/bin/python scene.py seq "[0]" 2400x1350 48 out/hi
/tmp/film/bin/python scene.py seq "[0]" 1080x1920 48 out/hip
/tmp/film/bin/python scene.py still "[1]" 2400x1200 40 out/hi dusk.py
/tmp/film/bin/python scene.py still "[3]" 1080x1500 40 out/hi dusk.py
/tmp/film/bin/python scene.py still "[2]" 2400x1200 40 out/hi closeup.py
/tmp/film/bin/python scene.py still "[2]" 1080x1440 36 out/hit closeup_tall.py
/tmp/film/bin/python pack.py out ../../public/film/2
```

`FN` is the number of the last picture. Finished pictures are skipped, so an interrupted run goes on where it stopped. On four processor cores without a graphics card the whole set takes about two and a half hours.
