import { FRAME_RATIO, PHOTO_GROUND, placeInFrame, productBox } from "./photo-frame";

const SIDE = 1400;
const MAX_BYTES = 900_000;
const FRAME = { width: 1200, height: 1200 / FRAME_RATIO };

/**
 * Drawn again in a smaller size. That also drops what a camera writes into a file, such as the place. A product from a
 * shop's page, which stands on white, is placed like all others: same size, same ground, nothing cut off.
 */
export async function shrink(file: Blob): Promise<Blob | null> {
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) return null;
  const draw = (width: number, height: number, paint: (pen: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    if (!pen) return null;
    // JPEG has no transparency, so a cut-out product stands on white and not on black.
    pen.fillStyle = "white";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.imageSmoothingQuality = "high";
    paint(pen);
    return { canvas, pen };
  };
  const scale = Math.min(1, SIDE / Math.max(picture.width, picture.height));
  // A small copy is enough to find the product.
  const look = Math.min(1, 240 / Math.max(picture.width, picture.height));
  const small = draw(picture.width * look, picture.height * look, (pen) =>
    pen.drawImage(picture, 0, 0, pen.canvas.width, pen.canvas.height),
  );
  if (!small) return null;
  const { width, height } = small.canvas;
  const box = productBox(small.pen.getImageData(0, 0, width, height).data, width, height);
  const drawn = box
    ? draw(FRAME.width, FRAME.height, (pen) => {
        const [x, y] = [picture.width / width, picture.height / height];
        const place = placeInFrame({ width: box.width * x, height: box.height * y }, FRAME);
        pen.drawImage(
          picture,
          ...([box.x * x, box.y * y, box.width * x, box.height * y] as const),
          ...([place.x, place.y, place.width, place.height] as const),
        );
        pen.globalCompositeOperation = "multiply";
        pen.fillStyle = PHOTO_GROUND;
        pen.fillRect(0, 0, FRAME.width, FRAME.height);
      })
    : draw(picture.width * scale, picture.height * scale, (pen) =>
        pen.drawImage(picture, 0, 0, pen.canvas.width, pen.canvas.height),
      );
  picture.close();
  if (!drawn) return null;
  const { canvas } = drawn;
  for (const quality of [0.86, 0.7, 0.5]) {
    const blob = await new Promise<Blob | null>((ready) => canvas.toBlob(ready, "image/jpeg", quality));
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  return null;
}
