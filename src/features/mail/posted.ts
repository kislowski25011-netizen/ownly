import { z } from "zod";
import { todayIn } from "@/lib/dates";
import type { IncomingMail } from "./read";

const words = z.union([z.string(), z.array(z.string())]).transform((v) => (Array.isArray(v) ? (v[0] ?? "") : v));
const optional = z
  .string()
  .nullish()
  .transform((v) => v ?? "");
const attachment = z.object({ content_type: optional, file_name: optional, content: optional });
/** The JSON that CloudMailin posts, reduced to what is needed. Of the attachments only PDFs are looked at. */
const posted = z.object({
  headers: z.record(z.string(), z.unknown()).default({}),
  envelope: z.object({ to: optional, from: optional, recipients: z.array(z.string()).max(100).nullish() }),
  plain: optional,
  html: optional,
  attachments: z.array(z.unknown()).max(50).catch([]).default([]),
});

export type PostedMail = { recipients: string[]; mail: IncomingMail; id: string; files: Buffer[] };

export function readPosted(json: unknown): PostedMail | null {
  const parsed = posted.safeParse(json);
  if (!parsed.success) return null;
  const { headers, envelope, plain, html, attachments } = parsed.data;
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
    files: attachments.flatMap((entry) => {
      const file = attachment.safeParse(entry).data;
      const pdf = file && (/pdf/i.test(file.content_type) || /\.pdf$/i.test(file.file_name));
      return pdf && file.content ? [Buffer.from(file.content, "base64")] : [];
    }),
  };
}
