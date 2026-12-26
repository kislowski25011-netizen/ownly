"use server";

import { z } from "zod";
import { getLanguage } from "@/i18n/server";
import { done, fail, invalid, type ActionResult } from "@/lib/action-result";
import { createClient } from "@/lib/supabase/server";

export async function joinWaitlist(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  // Hidden field that people never see. Bots fill it in.
  if (form.get("company")) return done(undefined);
  const parsed = z
    .object({ email: z.email("Enter a valid email address.").max(254) })
    .safeParse({ email: form.get("email") });
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("join_waitlist", { p_email: parsed.data.email, p_locale: await getLanguage() });
  return error ? fail("That did not work. Try again in a minute.") : done(undefined);
}
