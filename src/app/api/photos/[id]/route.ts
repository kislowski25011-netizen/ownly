import { photoStore } from "@/features/orders/photos";
import { requireUser } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";

/** A person's own photo of a product. Only the owner's session can read the row and the file. */
export async function GET(_: Request, { params }: RouteContext<"/api/photos/[id]">) {
  const { db } = await requireUser();
  const { id } = await params;
  const { data: item } = uuid.safeParse(id).success
    ? await db.from("order_items").select("photo_path").eq("id", id).maybeSingle()
    : { data: null };
  const { data: file } = item?.photo_path ? await photoStore(db).download(item.photo_path) : { data: null };
  if (!file) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(file.stream(), {
    headers: {
      "Content-Type": file.type,
      "Content-Length": String(file.size),
      // The address carries the version of the photo. Only this browser may keep it, and only for a day.
      "Cache-Control": "private, max-age=86400",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
