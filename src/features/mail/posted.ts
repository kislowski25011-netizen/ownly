import { z } from "zod";
import { todayIn } from "@/lib/dates";
import type { IncomingMail } from "./read";

const words = z.union([z.string(), z.array(z.string())]).transform((v) => (Array.isArray(v) ? (v[0] ?? "") : v));
const optional = z
  .string()
  .nullish()
  .transform((v) => v ?? "");
/** The JSON that CloudMailin posts, reduced to what is needed. Attachments are not even looked at. */
const posted = z.object({
  headers: z.record(z.string(), z.unknown()).default({}),
  envelope: z.object({ to: optional, from: optional, recipients: z.array(z.string()).max(100).nullish() }),
  plain: optional,
  html: optional,
});

export type PostedMail = { recipients: string[]; mail: IncomingMail; id: string };

export function readPosted(json: unknown): PostedMail | null {
  const parsed = posted.safeParse(json);
  if (!parsed.success) return null;
  const { headers, envelope, plain, html } = parsed.data;
  const header = (name: string) => {
    const entry = Object.entries(headers).find(([key]) => key.toLowerCase().replaceAll("-", "_") === name);
    return words.safeParse(entry?.[1]).data ?? "";
  };
  const sent = Date.parse(header("date"));
  return {
    recipients: [envelope.to, ...(envelope.recipients ?? [])],
    mail: {
      from: header("from") || envelope.from,
      subject: header("subject"),
      plain,
      html,
      sentOn: Number.isNaN(sent) ? null : todayIn("Europe/Berlin", new Date(sent)),
    },
    id: header("message_id"),
  };
}
