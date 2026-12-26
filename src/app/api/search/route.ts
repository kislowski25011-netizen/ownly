import { getAccount } from "@/features/account/context";
import { findEverywhere } from "@/features/search/queries";

/** Backs the search dialog. Runs as the signed-in user, so only their own records can match. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim().slice(0, 100) ?? "";
  if (query.length < 2) return Response.json([]);
  const results = await findEverywhere(await getAccount(), query);
  return Response.json(results, { headers: { "Cache-Control": "private, no-store" } });
}
