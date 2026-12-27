import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import type { Database } from "@/types/database";
import type { ErrorReport } from "./describe";

const RELEASE = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ?? "local";

/** Uses no session: a report never says who was signed in. Never throws, because it runs while something else failed. */
export async function storeError(side: "browser" | "server", report: ErrorReport) {
  try {
    const db = createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await db.rpc("report_error", {
      p_side: side,
      p_name: report.name,
      p_place: report.place,
      p_frames: report.frames,
      p_release: RELEASE,
    });
  } catch {
    // Nothing more can be done here.
  }
}
