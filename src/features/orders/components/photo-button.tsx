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
import { shrink } from "../shrink";

const NO_PICTURE = "There is no picture and no link in the clipboard.";
const isLink = (text: string) => /^https?:\/\/\S+$/i.test(text.trim());
const isPicture = (type: string) => type.startsWith("image/");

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
