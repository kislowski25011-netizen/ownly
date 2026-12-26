import type { Translate } from "@/i18n/translate";
import type { Reminder } from "./select";

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** Product names come from users and documents. In a subject they must stay on one line. */
const oneLine = (text: string) => text.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim();

export function reminderEmail(
  reminders: Reminder[],
  options: { siteUrl: string; unsubscribeUrl: string; t: Translate },
) {
  const { siteUrl, unsubscribeUrl, t } = options;
  const link = (r: Reminder) => new URL(r.href, siteUrl).toString();
  const why = t("You get this email because you turned on email reminders in OWNLY AI.");
  const subject =
    reminders.length === 1
      ? oneLine(reminders[0].title).slice(0, 150)
      : t("{n} purchases need your attention", { n: reminders.length });
  const text = [
    ...reminders.flatMap((r) => [oneLine(r.title), oneLine(r.detail), link(r), ""]),
    why,
    `${t("Stop these emails")}: ${unsubscribeUrl}`,
  ].join("\n");
  const rows = reminders
    .map(
      (r) => `<tr><td style="padding:16px 0;border-bottom:1px solid #dfe3e1">
<a href="${escape(link(r))}" style="color:#16233b;font-weight:600;font-size:16px;text-decoration:none">${escape(oneLine(r.title))}</a>
<div style="color:#5b6679;font-size:14px;margin-top:4px">${escape(oneLine(r.detail))}</div></td></tr>`,
    )
    .join("");
  const html = `<!doctype html><html lang="${t.language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#f5f6f4;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#16233b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px"><tr><td style="padding:28px">
<div style="font-weight:600;font-size:15px">OWNLY AI</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px">${rows}</table>
<p style="margin:24px 0 0;color:#5b6679;font-size:13px;line-height:1.5">${escape(why)}<br><a href="${escape(unsubscribeUrl)}" style="color:#5b6679">${escape(t("Stop these emails"))}</a></p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject, text, html };
}
