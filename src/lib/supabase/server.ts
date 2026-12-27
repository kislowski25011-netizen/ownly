import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { env } from "@/lib/env";
import { SignedOutError } from "@/lib/signed-out";
import type { Database } from "@/types/database";
import { sessionCookie } from "./cookies";

/** One client per request. It acts as the signed-in user, so Row Level Security always applies. */
export const createClient = cache(async () => {
  const cookieStore = await cookies();
  return createServerClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(toSet) {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, sessionCookie(options));
        } catch {
          // Server Components cannot set cookies. proxy.ts refreshes the session instead.
        }
      },
    },
  });
});

/** Verified user id and email, or null. getClaims checks the token signature on every call. */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) return null;
  return { id: data.claims.sub, email: typeof data.claims.email === "string" ? data.claims.email : "" };
});

/** Use at the top of every protected page, action and route. */
export async function requireUser() {
  const user = await getUser();
  if (!user) {
    // A form is waiting for this answer in the browser. A redirect would take away what was typed.
    if ((await headers()).has("next-action")) throw new SignedOutError();
    redirect("/login");
  }
  return { user, db: await createClient() };
}
