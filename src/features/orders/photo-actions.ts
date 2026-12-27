"use server";

import { revalidatePath } from "next/cache";
import { detectFileType } from "@/features/documents/kinds";
import { databaseError, done, fail, type ActionResult } from "@/lib/action-result";
import { requireUser } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";
import { MAX_PHOTO_BYTES, PHOTO_TYPES, photoStore, removeLostPhotos } from "./photos";

/** The person's own photo of a product. The type is read from the bytes, whatever the browser says. */
export async function savePhoto(form: FormData): Promise<ActionResult> {
  const { user, db } = await requireUser();
  const id = uuid.safeParse(form.get("item"));
  const file = form.get("photo");
  if (!id.success || !(file instanceof File)) return fail("This record no longer exists.");
  if (file.size === 0) return fail("This file is empty.");
  if (file.size > MAX_PHOTO_BYTES) return fail("This photo is too large.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectFileType(bytes);
  if (!type || type === "application/pdf") return fail("This picture can't be opened. Use JPG, PNG or WebP.");
  const { data: item } = await db.from("order_items").select("photo_path").eq("id", id.data).maybeSingle();
  if (!item) return fail("This record no longer exists.");
  const { data: allowed } = await db.rpc("consume_rate_limit", { p_bucket: "upload" });
  if (!allowed) return fail("You have uploaded a lot in the last hour. Try again later.");

  const path = `${user.id}/photos/${crypto.randomUUID()}.${PHOTO_TYPES[type]}`;
  const { error: storageError } = await photoStore(db).upload(path, bytes, { contentType: type });
  if (storageError)
    return fail(
      /row-level security|unauthorized/i.test(storageError.message)
        ? "Your storage is full. Delete documents you no longer need."
        : "The photo could not be saved. Try again.",
    );
  const { data, error } = await db.from("order_items").update({ photo_path: path }).eq("id", id.data).select("id");
  if (error || data.length === 0) {
    await photoStore(db).remove([path]);
    return error
      ? databaseError(error, "The photo could not be saved. Try again.")
      : fail("This record no longer exists.");
  }
  if (item.photo_path) await removeLostPhotos(db, [item.photo_path]);
  revalidatePath("/", "layout");
  return done(undefined);
}

export async function removePhoto(itemId: string): Promise<ActionResult> {
  const { db } = await requireUser();
  if (!uuid.safeParse(itemId).success) return fail("This record no longer exists.");
  const { data: item } = await db.from("order_items").select("photo_path").eq("id", itemId).maybeSingle();
  if (!item?.photo_path) return fail("This record no longer exists.");
  const { error } = await db.from("order_items").update({ photo_path: null }).eq("id", itemId);
  if (error) return databaseError(error, "The photo could not be removed. Try again.");
  await removeLostPhotos(db, [item.photo_path]);
  revalidatePath("/", "layout");
  return done(undefined);
}
