import { getT } from "@/i18n/server";
import { archiveNames } from "@/features/export/archive";
import { requireUser } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";

/**
 * A lasting address for a private file. Each visit checks the person and leads to a fresh link that works for one
 * minute, so a page that stays open never holds a dead one.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/documents/[id]/file">) {
  const { db } = await requireUser();
  const { id } = await params;
  const { data: document } = uuid.safeParse(id).success
    ? await db
        .from("documents")
        .select("id, title, storage_path, mime_type, issued_on, created_at")
        .eq("id", id)
        .maybeSingle()
    : { data: null };
  const wanted = new URL(request.url).searchParams.has("download");
  const { data } = document
    ? await db.storage
        .from("documents")
        // Named like in the export, with the ending that the title does not have.
        .createSignedUrl(
          document.storage_path,
          60,
          wanted ? { download: archiveNames([document]).get(document.id)!.split("/")[1] } : undefined,
        )
    : { data: null };
  const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
  if (!data)
    return new Response((await getT())("The file could not be opened. Try again."), {
      status: 404,
      headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
    });
  return new Response(null, { status: 307, headers: { ...headers, Location: data.signedUrl } });
}
