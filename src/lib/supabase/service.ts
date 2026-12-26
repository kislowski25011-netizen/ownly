import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Acts without a signed-in user and SKIPS Row Level Security. Only features/reminders may use it, because a scheduled
 * job has nobody signed in. ESLint stops other files from importing it, and every query must name the user.
 * In our tables the key may only read what a reminder needs. Supabase also lets it manage accounts and files, so it
 * must stay secret.
 */
export function createServiceClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;
