import type { CookieOptions } from "@supabase/ssr";
import { env } from "@/lib/env";

/** Counted from the last visit, because every refresh of the session writes the cookie again. */
const SESSION_DAYS = 90;
const secure = env.NEXT_PUBLIC_SITE_URL.startsWith("https://") || process.env.VERCEL === "1";

/** Only the server reads the session, so scripts in the page never get to see it. The library's own 400 days are too long. */
export const sessionCookie = (options: CookieOptions): CookieOptions => ({
  ...options,
  httpOnly: true,
  secure,
  sameSite: "lax",
  path: "/",
  maxAge: options.maxAge === 0 ? 0 : SESSION_DAYS * 86_400,
});
