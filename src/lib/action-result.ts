import { z } from "zod";
import { isMessage, type Message } from "@/i18n/translate";

type Values = Record<string, string | number>;
/** Errors travel as English keys with their values. The browser shows them in the language of the page. */
type Failure = { ok: false; error: string; values?: Values; fields?: Record<string, string> };
export type ActionResult<T = undefined> = { ok: true; data: T } | Failure;

export const done = <T>(data: T): ActionResult<T> => ({ ok: true, data });
export const fail = (error: Message, extra: { fields?: Record<string, Message>; values?: Values } = {}): Failure => ({
  ok: false,
  error,
  ...extra,
});

export function invalid(error: z.ZodError) {
  const fields: Record<string, Message> = {};
  for (const issue of error.issues)
    fields[issue.path.join(".")] ??= isMessage(issue.message) ? issue.message : "Check this field.";
  return fail("Check the highlighted fields.", { fields });
}

/** Database rules raise readable messages with code P0001. Everything else is logged and kept generic. */
export function databaseError(error: { code?: string; message: string }, fallback: Message) {
  if (error.code === "P0001") {
    const text = `${error.message.charAt(0).toUpperCase()}${error.message.slice(1)}.`;
    return fail(isMessage(text) ? text : fallback);
  }
  if (error.code === "P0002") return fail("This record no longer exists.");
  // Only the code: messages and details can contain personal data.
  console.error("database error", { code: error.code });
  return fail(fallback);
}
