import { de } from "@/i18n/de";
import type { PlainMessage } from "@/i18n/translate";

/** Changes with the pictures, because browsers keep them for a year. Made by scripts/samples/photos.py. */
const FOLDER = "/samples/1";

const PHOTOS = {
  "T-shirt, black": "t-shirt",
  "Running socks, 3 pairs": "socks",
  "Wireless headphones": "headphones",
  "Rain jacket, size M": "jacket",
  "Wall shelf, oak": "shelf",
  "Desk lamp": "lamp",
  "Notebook, black": "notebook",
  "Trail running shoes": "shoes",
  "Hand blender": "blender",
} satisfies Partial<Record<PlainMessage, string>>;

/** The names were saved in the language someone had when they loaded the samples. */
const BY_NAME = new Map(
  Object.entries(PHOTOS).flatMap(([name, file]) => {
    const url = `${FOLDER}/${file}.webp`;
    return [
      [name, url],
      [de[name as keyof typeof PHOTOS], url],
    ];
  }),
);

/** A catalogue photo for a product of the sample orders. Never call it for something a person really bought. */
export const samplePhoto = (name: string) => BY_NAME.get(name) ?? null;
