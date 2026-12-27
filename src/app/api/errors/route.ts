import { z } from "zod";
import { placeOf } from "@/features/errors/describe";
import { storeError } from "@/features/errors/store";
import { isSameOrigin } from "@/lib/same-origin";

const schema = z.object({
  name: z.string().regex(/^[A-Za-z]{1,60}$/),
  place: z.string().max(400),
  frames: z.array(z.string().max(240)).max(8),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });
  const body = await request.text();
  if (body.length > 4000) return new Response(null, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) return new Response(null, { status: 400 });
  await storeError("browser", { ...parsed.data, place: placeOf(parsed.data.place) });
  return new Response(null, { status: 204 });
}
