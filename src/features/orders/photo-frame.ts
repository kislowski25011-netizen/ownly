/** The ground every product stands on, the same in both themes. Equals --photo in globals.css. */
export const PHOTO_GROUND = "#f3f5f8";
/** Free space around a product, as a part of the frame. scripts/samples/photos.py uses the same. */
export const FRAME_MARGIN = 0.09;
export const FRAME_RATIO = 4 / 3;

const WHITE = 241;

export type Box = { x: number; y: number; width: number; height: number };

/**
 * Where the product is in a picture from a shop, which nearly always has a white ground. Null for a photo someone took
 * themselves: that one is not cut. `pixels` are RGBA without transparency.
 */
export function productBox(pixels: ArrayLike<number>, width: number, height: number): Box | null {
  const white = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return pixels[i]! >= WHITE && pixels[i + 1]! >= WHITE && pixels[i + 2]! >= WHITE;
  };
  // A product may touch one edge. Three white corners and mostly white edges still mean a shop's picture.
  const corners = [white(0, 0), white(width - 1, 0), white(0, height - 1), white(width - 1, height - 1)];
  let edge = 0;
  for (let x = 0; x < width; x++) edge += Number(white(x, 0)) + Number(white(x, height - 1));
  for (let y = 0; y < height; y++) edge += Number(white(0, y)) + Number(white(width - 1, y));
  if (corners.filter(Boolean).length < 3 || edge < 0.7 * 2 * (width + height)) return null;

  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (!white(x, y)) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** The place of a product in the frame: as large as the margin allows, in the middle. */
export function placeInFrame(product: Pick<Box, "width" | "height">, frame: { width: number; height: number }): Box {
  const scale = Math.min(
    (frame.width * (1 - 2 * FRAME_MARGIN)) / product.width,
    (frame.height * (1 - 2 * FRAME_MARGIN)) / product.height,
  );
  const [width, height] = [product.width * scale, product.height * scale];
  return { x: (frame.width - width) / 2, y: (frame.height - height) / 2, width, height };
}
