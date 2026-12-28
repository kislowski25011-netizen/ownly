import { loadShopPhoto } from "@/features/orders/shop-photo";
import { publicUrl } from "@/lib/public-fetch";
import { requireUser } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";

const answer = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Loads the shop's picture that a mail about the order named. The browser says only which product. The address comes
 * from the person's own row and passes the same checks as a link they type. The browser makes the picture smaller and
 * saves it like any other photo. An address that leads nowhere is removed, so nobody asks for it again.
 */
export async function POST(_: Request, { params }: RouteContext<"/api/photos/[id]/shop">) {
  const { db } = await requireUser();
  const { id } = await params;
  const { data: item } = uuid.safeParse(id).success
    ? await db.from("order_items").select("photo_link").eq("id", id).is("photo_path", null).maybeSingle()
    : { data: null };
  if (!item?.photo_link) return answer(404);
  const address = publicUrl(item.photo_link);
  if (address) {
    const { data: allowed } = await db.rpc("consume_rate_limit", { p_bucket: "picture" });
    if (!allowed) return answer(429);
    const photo = await loadShopPhoto(address);
    if (photo.ok)
      return new Response(photo.bytes, {
        headers: {
          "Content-Type": "application/octet-stream",
          "Cache-Control": "no-store",
          "Content-Security-Policy": "default-src 'none'",
        },
      });
    // The shop may only be slow or down for a moment.
    if (photo.reason === "unreachable") return answer(503);
  }
  await db.from("order_items").update({ photo_link: null }).eq("id", id);
  return answer(404);
}
