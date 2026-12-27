import "server-only";
import type { requireUser } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof requireUser>>["db"];
const BUCKET = "documents";
export const PHOTO_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
/** The browser makes photos much smaller than this before it sends them. */
export const MAX_PHOTO_BYTES = 950_000;

/** The address of a photo changes with the photo, so a browser may keep it. */
export const photoUrl = (itemId: string, path: string | null) =>
  path ? `/api/photos/${itemId}?v=${path.split("/").at(-1)!.slice(0, 8)}` : null;

export async function photosOf(db: Db, orderIds: string[]) {
  if (orderIds.length === 0) return [];
  const { data } = await db
    .from("order_items")
    .select("photo_path")
    .in("order_id", orderIds)
    .not("photo_path", "is", null);
  return (data ?? []).flatMap((i) => (i.photo_path ? [i.photo_path] : []));
}

/** Files whose product is gone. Call it with what the products had before a change. */
export async function removeLostPhotos(db: Db, before: string[]) {
  if (before.length === 0) return;
  const { data, error } = await db.from("order_items").select("photo_path").in("photo_path", before);
  if (error) return;
  const used = new Set(data.map((i) => i.photo_path));
  const lost = before.filter((path) => !used.has(path));
  if (lost.length > 0) await db.storage.from(BUCKET).remove(lost);
}

export const photoStore = (db: Db) => db.storage.from(BUCKET);
