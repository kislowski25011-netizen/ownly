import { z } from "zod";

export type ActionResult<T = undefined> =
  { ok: true; data: T } | { ok: false; error: string; fields?: Record<string, string> };

export const done = <T>(data: T): ActionResult<T> => ({ ok: true, data });
export const fail = (
  error: string,
  fields?: Record<string, string>,
): { ok: false; error: string; fields?: Record<string, string> } => ({ ok: false, error, fields });

export function invalid(error: z.ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[issue.path.join(".")] ??= issue.message;
  return fail("Check the highlighted fields.", fields);
}

/** Database rules raise readable messages with code P0001. Everything else is logged and kept generic. */
export function databaseError(error: { code?: string; message: string }, fallback: string) {
  if (error.code === "P0001") return fail(error.message.charAt(0).toUpperCase() + error.message.slice(1) + ".");
  if (error.code === "P0002") return fail("This record no longer exists.");
  // Only the code: messages and details can contain personal data.
  console.error("database error", { code: error.code });
  return fail(fallback);
}
