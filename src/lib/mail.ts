import "server-only";
import { createTransport } from "nodemailer";

export type Mail = { to: string; subject: string; text: string; html: string; unsubscribeUrl: string };
export interface Mailer {
  send(mail: Mail): Promise<void>;
}

/** Works with every provider that offers SMTP. Null when none is configured. */
export function getMailer(): Mailer | null {
  const { SMTP_URL, MAIL_FROM } = process.env;
  if (!SMTP_URL || !MAIL_FROM) return null;
  const transport = createTransport(SMTP_URL, { from: MAIL_FROM });
  return {
    async send({ unsubscribeUrl, ...mail }) {
      await transport.sendMail({
        ...mail,
        disableFileAccess: true,
        disableUrlAccess: true,
        // Lets mail apps show their own "unsubscribe" button (RFC 8058).
        headers: {
          "List-Unsubscribe": `<${unsubscribeUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      });
    },
  };
}
