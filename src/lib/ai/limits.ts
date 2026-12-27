import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/** The database never grants one person more than this per day, whatever the settings say (take_ai_call). */
export const PERSON_CEILING = 50;
const DEFAULTS = { perPerson: 20, total: 200 };

const whole = (value: string | undefined, fallback: number) =>
  value !== undefined && /^\d{1,7}$/.test(value.trim()) ? Number(value) : fallback;

/** AI calls per day. An unreadable value falls back to the default instead of meaning "no limit". 0 switches AI off. */
export const readAiLimits = (from: Record<string, string | undefined>) => ({
  perPerson: Math.min(whole(from.OWNLY_AI_DAILY_PER_PERSON, DEFAULTS.perPerson), PERSON_CEILING),
  total: whole(from.OWNLY_AI_DAILY_TOTAL, DEFAULTS.total),
});

export type AiCall = "ok" | "person" | "service";

/** Ask before every AI call. Without a clear yes from the database there is no call. */
export async function takeAiCall(db: SupabaseClient<Database>): Promise<AiCall> {
  const { perPerson, total } = readAiLimits(process.env);
  const { data, error } = await db.rpc("take_ai_call", { p_per_person: perPerson, p_total: total });
  if (error) console.error("ai limit not checked", { code: error.code });
  return data === "ok" || data === "person" ? data : "service";
}
