import "server-only";
import { detectFileType } from "@/features/documents/kinds";
import { loadPublic, publicUrl } from "@/lib/public-fetch";
import { picturesIn } from "./shop-picture";

const MAX_PAGE_BYTES = 2_000_000;
/** An answer of the server may not be much larger than this. */
const MAX_PICTURE_BYTES = 4_000_000;
const PICTURES = "image/webp,image/jpeg,image/png";

export type ShopPhoto =
  { ok: true; bytes: Uint8Array<ArrayBuffer> } | { ok: false; reason: "address" | "refused" | "unreachable" | "none" };

const isPicture = (bytes: Uint8Array) => ![null, "application/pdf"].includes(detectFileType(bytes));

/** The picture behind a link: the link is the picture itself, or a page that names it. The link is not logged. */
export async function loadShopPhoto(address: URL): Promise<ShopPhoto> {
  const signal = AbortSignal.timeout(12_000);
  const page = await loadPublic(address.href, {
    accept: `text/html,${PICTURES}`,
    maxBytes: MAX_PICTURE_BYTES,
    cut: true,
    signal,
  });
  if (!page.ok) return page;
  if (isPicture(page.data.bytes) && page.data.bytes.length < MAX_PICTURE_BYTES)
    return { ok: true, bytes: new Uint8Array(page.data.bytes) };
  const html = new TextDecoder().decode(page.data.bytes.subarray(0, MAX_PAGE_BYTES));
  for (const found of picturesIn(html)) {
    const picture = publicUrl(found, page.data.url);
    if (!picture) continue;
    const loaded = await loadPublic(picture.href, { accept: PICTURES, maxBytes: MAX_PICTURE_BYTES, signal });
    if (loaded.ok && isPicture(loaded.data.bytes)) return { ok: true, bytes: new Uint8Array(loaded.data.bytes) };
  }
  return { ok: false, reason: "none" };
}
