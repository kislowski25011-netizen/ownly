# Photos

Real photos on the deliveries page and in the four stations of the landing page. All come from Unsplash under the [Unsplash License](https://unsplash.com/license): free, also for commercial use, no credit required. We name the photographers here.

| Picture | Shown for | Photographer | Source |
|---|---|---|---|
| Lorry on a country road | on the way | Artem Balashevsky | [photo](https://unsplash.com/photos/a-white-truck-driving-down-a-road-next-to-a-lush-green-field-C-y-iAXoY_M) |
| White van | out for delivery | Artem Balashevsky | [photo](https://unsplash.com/photos/Rmi65gHRQgQ) |
| Parcel with orange tape | announced, problem | Giorgio Trovato | [photo](https://unsplash.com/photos/brown-cardboard-box-with-bright-orange-tape-_My6Tbu09ks) |
| Open box | sent back | Giorgio Trovato | [photo](https://unsplash.com/photos/open-cardboard-box-with-flaps-on-a-light-surface-HSxsGeMLlO4) |
| Parcel at the door | arrived | MealPro | [photo](https://unsplash.com/photos/brown-cardboard-box-beside-white-wooden-door-efgpRGeu9tg) |
| Boxes in a warehouse | ordered | Guilherme Mendes | [photo](https://unsplash.com/photos/cardboard-boxes-and-packaging-supplies-in-a-warehouse-RVP3wAw9gJY) |
| White lockers | ready for pickup | Joshua Hoehne | [photo](https://unsplash.com/photos/a-row-of-white-lockers-sitting-next-to-each-other-AUX3TAP7bNA) |

They show no order of anyone. The company name on the parcel at the door was removed, and photos with readable labels or logos were not used.

`scripts/photos/way.py` turns the originals into the files of `public/photos/way/1`: it cuts out what moves, fills the hole behind it and makes the verge that rushes past.

```
python3 -I scripts/photos/way.py <folder with originals> public/photos/way/1
```

New pictures go into a new folder number, because browsers keep the old ones for good.
