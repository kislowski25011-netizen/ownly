import "server-only";

/** At least this long, because the route is open to the internet. */
const MIN_SECRET = 24;

/**
 * Where mails arrive, or null while no receiving service is set up. MAIL_IN_ADDRESS holds "{code}" where the person's own
 * part goes, for example "abc123+{code}@cloudmailin.net" or "{code}@in.example.com".
 */
export function mailSetup() {
  const pattern = process.env.MAIL_IN_ADDRESS?.trim().toLowerCase();
  const secret = process.env.MAIL_IN_SECRET?.trim();
  if (!pattern || !secret || secret.length < MIN_SECRET || !/^[a-z0-9._+-]*\{code\}@[a-z0-9.-]+$/.test(pattern))
    return null;
  const [before, after] = pattern.split("{code}") as [string, string];
  return {
    secret,
    addressFor: (code: string) => pattern.replace("{code}", code),
    /** The code in the first address that is one of ours. */
    codeIn(recipients: string[]): string | null {
      for (const recipient of recipients) {
        const address = recipient
          .trim()
          .toLowerCase()
          .replace(/^.*<|>.*$/g, "");
        if (!address.startsWith(before) || !address.endsWith(after)) continue;
        const code = address.slice(before.length, address.length - after.length);
        if (/^[0-9a-f]{24}$/.test(code)) return code;
      }
      return null;
    },
  };
}
