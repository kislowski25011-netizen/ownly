import "server-only";
import { createTransport } from "nodemailer";

type Content = { to: string; subject: string; text: string };
export type Mail = Content & { html: string; unsubscribeUrl: string };
/** Written by a person to a shop. Our address sends it, theirs gets the answer and a copy. */
export type PersonalMail = Content & { name: string; from: string };
export interface Mailer {
  send(mail: Mail): Promise<void>;
  sendFor(mail: PersonalMail): Promise<void>;
}

/** Works with every provider that offers SMTP. Null when none is configured. */
export function getMailer(): Mailer | null {
  const { SMTP_URL, MAIL_FROM } = process.env;
  if (!SMTP_URL || !MAIL_FROM) return null;
  const transport = createTransport(
    // Someone waits in front of a button, so a silent server must not take the usual minutes.
    { url: SMTP_URL, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 25_000 },
    { from: MAIL_FROM },
  );
  const closed = { disableFileAccess: true, disableUrlAccess: true };
  return {
    async send({ unsubscribeUrl, ...mail }) {
      await transport.sendMail({
        ...mail,
        ...closed,
        // Lets mail apps show their own "unsubscribe" button (RFC 8058).
        headers: {
          "List-Unsubscribe": `<${unsubscribeUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      });
    },
    async sendFor({ name, from, to, subject, text }) {
      const sender = /<([^<>]+)>\s*$/.exec(MAIL_FROM)?.[1] ?? MAIL_FROM;
      const { accepted } = await transport.sendMail({
        from: { name: `${name} (OWNLY AI)`, address: sender },
        replyTo: { name, address: from },
        to: { name: "", address: to },
        cc: { name: "", address: from },
        subject,
        text,
        ...closed,
      });
      // The server may take the copy and refuse the shop. That is not sent.
      if (!accepted.some((address) => String(address).toLowerCase() === to.toLowerCase()))
        throw Object.assign(new Error("recipient refused"), { code: "ERECIPIENT" });
    },
  };
}

/** The connection broke while the text was on its way. The server may have taken it, so nobody may say "not sent". */
export const isUnclear = (error: unknown) => {
  const e = error as { command?: string; responseCode?: number } | null;
  return e?.command === "DATA" && e.responseCode === undefined;
};
/** For the log: the code only, because messages of mail servers contain addresses. */
export const mailErrorCode = (error: unknown) => (error as { code?: string } | null)?.code ?? "unknown";
