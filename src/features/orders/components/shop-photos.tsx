"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import { savePhoto } from "../photo-actions";
import { shrink } from "../shrink";

/** Each product is tried once per visit. What fails for a moment gets its next chance when the app is opened again. */
const tried = new Set<string>();
let waiting: string[] = [];
let running: Promise<void> | null = null;

/** False when it makes no sense to ask for the next one, because the limit is reached or the person is logged out. */
async function load(id: string): Promise<boolean> {
  const answer = await fetch(`/api/photos/${id}/shop`, { method: "POST" });
  if (answer.status === 429 || answer.redirected) return false;
  if (!answer.ok) return true;
  const small = await shrink(await answer.blob());
  if (!small) return true;
  const form = new FormData();
  form.set("item", id);
  form.set("photo", small, "photo.jpg");
  return (await savePhoto(form)).ok;
}

async function work() {
  for (;;) {
    const id = waiting.find((x) => !tried.has(x));
    if (!id) return;
    tried.add(id);
    // Nothing the person asked for just now, so a failure stays quiet. The product keeps "No photo yet" and its button.
    if (!(await load(id).catch(() => false))) return;
  }
}

/** Fetches the shops' pictures that accepted mails named, one after the other, while the person looks at the page. */
export function ShopPhotos({ items }: { items: string[] }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const key = items.join();
  useEffect(() => {
    waiting = key ? key.split(",") : [];
    if (!waiting.some((id) => !tried.has(id))) return;
    let here = true;
    running ??= work().finally(() => {
      running = null;
    });
    void Promise.resolve().then(() => here && setBusy(true));
    void running.then(() => here && setBusy(false));
    return () => {
      here = false;
    };
  }, [key]);
  return (
    <p role="status" className="text-sm text-muted not-empty:my-4">
      {busy && items.length > 0 && t("Loading the photos from your emails")}
    </p>
  );
}
