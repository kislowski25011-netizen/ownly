"use client";

/* eslint-disable @next/next/no-img-element -- A private photo must not pass an image service. */

import { Camera, ClipboardPaste } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormError, Input } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { useT } from "@/i18n/client";
import type { PlainMessage } from "@/i18n/translate";
import { fail, type ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/utils";
import { pictureFromShop, removePhoto, savePhoto } from "../photo-actions";
import { FRAME_RATIO, PHOTO_GROUND, placeInFrame, productBox } from "../photo-frame";

const SIDE = 1400;
const MAX_BYTES = 900_000;
const FRAME = { width: 1200, height: 1200 / FRAME_RATIO };
const NO_PICTURE = "There is no picture and no link in the clipboard.";
const isLink = (text: string) => /^https?:\/\/\S+$/i.test(text.trim());
const isPicture = (type: string) => type.startsWith("image/");

/**
 * Drawn again in a smaller size. That also drops what a camera writes into a file, such as the place. A product from a
 * shop's page, which stands on white, is placed like all others: same size, same ground, nothing cut off.
 */
async function shrink(file: Blob): Promise<Blob | null> {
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

type Found = Blob | string | null;
type Read = () => Promise<Found> | Found;
type Props = { item: { id: string; name: string; photo: string | null; samplePhoto: boolean }; label?: PlainMessage };

function PhotoForm({ item, close }: Props & { close: () => void }) {
  const t = useT();
  const { run, pending, error } = useAction();
  const [over, setOver] = useState(false);
  const busy = useRef(false);
  const own = item.photo && !item.samplePhoto ? item.photo : null;
  /** One action from the clipboard to the saved photo, so a paste right after a failed one is never lost. */
  const save = (read: Read) => {
    if (busy.current) return;
    busy.current = true;
    run(() => store(read).finally(() => (busy.current = false)), { success: "Photo saved", onSuccess: close });
  };
  /** A picture is saved as it is, a link leads to the picture on the shop's page. */
  const store = async (read: Read): Promise<ActionResult> => {
    let found = await read();
    if (typeof found === "string") {
      if (!isLink(found)) return fail(NO_PICTURE);
      const loaded = await pictureFromShop(found);
      if (!loaded.ok) return loaded;
      found = new Blob([loaded.data]);
    }
    // Something else was pasted: say why nothing happens.
    if (!found) return fail(NO_PICTURE);
    const small = await shrink(found);
    if (!small) return fail("This picture can't be opened. Use JPG, PNG or WebP.");
    const form = new FormData();
    form.set("item", item.id);
    form.set("photo", small, "photo.jpg");
    return savePhoto(form);
  };
  const send = (file: Blob | undefined) => file && save(() => file);
  const pasted = useEffectEvent((e: ClipboardEvent) => {
    const inField = e.target instanceof HTMLInputElement;
    const file = [...(e.clipboardData?.files ?? [])].find((f) => isPicture(f.type)) ?? null;
    // Text pasted into the field for the link stays there until the button is pressed.
    if (!file && inField) return;
    e.preventDefault();
    const text = e.clipboardData?.getData("text/plain") ?? "";
    save(() => file ?? text);
  });
  useEffect(() => {
    const listen = (e: ClipboardEvent) => pasted(e);
    document.addEventListener("paste", listen);
    return () => document.removeEventListener("paste", listen);
  }, []);
  /** For phones and for people who prefer a button. The browser may ask first. */
  const paste = () =>
    save(async () => {
      for (const entry of await navigator.clipboard.read().catch(() => [])) {
        const type = entry.types.find(isPicture);
        if (type) return entry.getType(type);
        if (entry.types.includes("text/plain")) return (await entry.getType("text/plain")).text();
      }
      return null;
    });
  return (
    <div
      className={cn("grid gap-4 rounded-md", over && "outline-2 outline-offset-8 outline-accent")}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        send(e.dataTransfer.files[0]);
      }}
    >
      {own && (
        <img
          src={own}
          alt={t("Your photo of {product}", { product: item.name })}
          className="aspect-4/3 w-full rounded-md object-cover"
        />
      )}
      <form
        className="flex items-start gap-2 max-sm:flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          const link = String(new FormData(e.currentTarget).get("link"));
          save(() => link);
        }}
      >
        <Field
          label={t("Link to the product")}
          hint={t("We open the shop's page once to load its photo. The link is not stored.")}
          className="w-full flex-1"
        >
          {(props) => (
            <Input
              {...props}
              name="link"
              type="url"
              inputMode="url"
              required
              autoComplete="off"
              placeholder="https://"
            />
          )}
        </Field>
        <Button type="submit" pending={pending} className="sm:mt-7">
          {pending ? t("Loading photo") : t("Load photo")}
        </Button>
      </form>
      <FormError>{error}</FormError>
      <p className="border-t pt-4 text-sm text-muted">
        {t("Or copy the picture in the shop and paste it here, or take one from your device.")}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={pending} onClick={paste}>
          <ClipboardPaste aria-hidden />
          {t("Paste picture")}
        </Button>
        <Button asChild variant="secondary" disabled={pending}>
          <label className="has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={pending}
              onChange={(e) => {
                send(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {t("Choose file")}
          </label>
        </Button>
        {own && (
          <Button
            variant="quiet"
            disabled={pending}
            onClick={() => run(() => removePhoto(item.id), { success: "Photo removed", onSuccess: close })}
          >
            {t("Remove photo")}
          </Button>
        )}
      </div>
    </div>
  );
}

export function PhotoButton({ item, label }: Props) {
  const t = useT();
  return (
    <Dialog
      title={t("Photo of {product}", { product: item.name })}
      description={t("Only you can see it. It is made smaller first, and the place where it was taken is left out.")}
      trigger={
        label ? (
          <Button variant="secondary" size="sm">
            <Camera aria-hidden />
            {t(label)}
          </Button>
        ) : (
          <Button variant="quiet" size="icon" aria-label={t("Photo of {product}", { product: item.name })}>
            <Camera aria-hidden />
          </Button>
        )
      }
    >
      {(close) => <PhotoForm item={item} close={close} />}
    </Dialog>
  );
}
