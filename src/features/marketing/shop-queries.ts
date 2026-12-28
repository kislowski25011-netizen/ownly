import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cache } from "react";
import { env } from "@/lib/env";
import type { Database } from "@/types/database";
import { toPublicShop, type PublicShop } from "./shops";

/**
 * The shared shop list as a visitor sees it, never as the signed-in person: their own shops must not reach a public page.
 * The answer is the same for everybody, so it is kept for an hour.
 */
const visitor = createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (input, init) => fetch(input, { ...init, next: { revalidate: 3600 } }) },
});

export const getPublicShops = cache(async (): Promise<PublicShop[]> => {
  const { data, error } = await visitor
    .from("retailers")
    .select(
      `id, name, website, return_window_days, return_window_basis, return_policy_url, policy_checked_on, policy_note, sellers,
       special:retailer_special_periods (counted_on, from_on, to_on, until_on, days, policy_url, checked_on)`,
    )
    .is("user_id", null)
    .order("name")
    .limit(500);
  if (error) throw new Error(`Could not load the shop list (${error.code}).`);
  return data.map(toPublicShop).sort((a, b) => a.name.localeCompare(b.name, "de"));
});

/** Names and web addresses only, to recognise a shop by them. */
export async function getShopAddresses() {
  const { data, error } = await visitor.from("retailers").select("name, website").is("user_id", null).limit(500);
  if (error) throw new Error(`Could not load the shop list (${error.code}).`);
  return data;
}

/** For pages that are useful without the list. The reason of a failure is in the error reports of the other pages. */
export const getShopsOrNone = () => getPublicShops().catch((): PublicShop[] => []);
