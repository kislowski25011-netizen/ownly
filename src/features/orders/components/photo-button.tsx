"use client";

/* eslint-disable @next/next/no-img-element -- A private photo must not pass an image service. */

import { Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { useT } from "@/i18n/client";
import type { PlainMessage } from "@/i18n/translate";
import { fail } from "@/lib/action-result";
import { removePhoto, savePhoto } from "../photo-actions";

const SIDE = 1400;
const MAX_BYTES = 900_000;

/** Drawn again in a smaller size. That also drops what a camera writes into a file, such as the place. */
async function shrink(file: File): Promise<Blob | null> {
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) return null;
  const scale = Math.min(1, SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const pen = canvas.getContext("2d");
  if (!pen) return null;
  // JPEG has no transparency, so a cut-out product stands on white and not on black.
  pen.fillStyle = "white";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  for (const quality of [0.86, 0.7, 0.5]) {
    const blob = await new Promise<Blob | null>((ready) => canvas.toBlob(ready, "image/jpeg", quality));
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  return null;
}

type Props = { item: { id: string; name: string; photo: string | null }; label?: PlainMessage };

function PhotoForm({ item, close }: Props & { close: () => void }) {
  const t = useT();
  const { run, pending, error } = useAction();
  const send = (file: File | undefined) => {
    if (!file) return;
    run(
      async () => {
        const small = await shrink(file);
        if (!small) return fail("This picture can't be opened. Use JPG, PNG or WebP.");
        const form = new FormData();
        form.set("item", item.id);
        form.set("photo", small, "photo.jpg");
        return savePhoto(form);
      },
      { success: "Photo saved", onSuccess: close },
    );
  };
  return (
    <div className="grid gap-4">
      {item.photo && (
        <img
          src={item.photo}
          alt={t("Your photo of {product}", { product: item.name })}
          className="aspect-4/3 w-full rounded-md object-cover"
        />
      )}
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-2">
        <Button asChild pending={pending}>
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
            {pending ? t("Saving") : item.photo ? t("Choose another photo") : t("Choose photo")}
          </label>
        </Button>
        {item.photo && (
          <Button
            variant="secondary"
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
