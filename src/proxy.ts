import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  isLanguage,
  LANGUAGE_COOKIE,
  LANGUAGE_HEADER,
  localPath,
  preferredLanguage,
  readPublicPath,
} from "@/i18n/config";
import { contentPolicy, NONCE_HEADER } from "@/lib/content-policy";
import { env } from "@/lib/env";
import { needsLogin } from "@/lib/private-areas";
import { sessionCookie } from "@/lib/supabase/cookies";
import { safeNextPath } from "@/lib/utils";

const PUBLIC_PATHS = [
  "/login",
  "/signup",
  "/forgot-password",
  "/language",
  "/auth/confirm",
  "/unsubscribe",
  // These two check their own secret or signature.
  "/api/jobs/reminders",
  "/api/reminders/unsubscribe",
  // Checks the password of the receiving service.
  "/api/mail/incoming",
  // Checks the origin and stores no personal data.
  "/api/errors",
  // Counts from the shared shop list and the two days in its address.
  "/api/calendar/shop",
];
const SIGNED_OUT_ONLY = ["/login", "/signup", "/forgot-password"];

/** Sends people to the version in their language. Search engines send neither a cookie nor a language and see both. */
function moveToLanguage(
  request: NextRequest,
  page: NonNullable<ReturnType<typeof readPublicPath>>,
  saved: string | undefined,
) {
  const accepted = request.headers.get("accept-language");
  // Without a saved choice only the German start address is moved: a link to /en was meant that way.
  const wanted = isLanguage(saved) ? saved : page.language === "de" ? preferredLanguage(accepted) : page.language;
  if (wanted === page.language) return null;
  const target = new URL(localPath(page.path, wanted) + request.nextUrl.search, request.url);
  const response = NextResponse.redirect(target);
  response.headers.set("Vary", "Accept-Language, Cookie");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/** Every answer gets its own script policy. Next.js reads the nonce from the request and puts it on its scripts. */
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = contentPolicy({
    files: env.NEXT_PUBLIC_SUPABASE_URL,
    nonce,
    development: process.env.NODE_ENV === "development",
  });
  request.headers.set(NONCE_HEADER, nonce);
  request.headers.set("Content-Security-Policy", policy);
  const response = await route(request);
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

/** Refreshes the session and sends visitors to the right side of the login wall. Data access is still checked by RLS. */
async function route(request: NextRequest) {
  // Nobody outside decides this header, only the address below.
  request.headers.delete(LANGUAGE_HEADER);
  const page = readPublicPath(request.nextUrl.pathname);
  const saved = request.cookies.get(LANGUAGE_COOKIE)?.value;
  // The browser waits for the result of a Server Action and cannot follow a redirect from here. Actions check the session
  // themselves and say when it has ended.
  const isAction = request.method === "POST" && request.headers.has("next-action");
  if (page) {
    const moved = isAction ? null : moveToLanguage(request, page, saved);
    if (moved) return moved;
    request.headers.set(LANGUAGE_HEADER, page.language);
  } else if (request.nextUrl.pathname.startsWith("/en/")) request.headers.set(LANGUAGE_HEADER, "en");
  const forward = () => {
    if (page?.language !== "en") return NextResponse.next({ request });
    const next = NextResponse.rewrite(new URL(page.path + request.nextUrl.search, request.url), { request });
    // Someone who came in through /en stays in English on the login page.
    if (!saved) next.cookies.set(LANGUAGE_COOKIE, "en", { path: "/", sameSite: "lax", httpOnly: true });
    return next;
  };
  let response = forward();

  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(toSet, headers) {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = forward();
        for (const { name, value, options } of toSet) response.cookies.set(name, value, sessionCookie(options));
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  if (isAction) return response;
  const signedIn = Boolean(data?.claims.sub);
  const { pathname, search } = request.nextUrl;

  const redirectTo = (path: string) => {
    const target = NextResponse.redirect(new URL(path, request.url));
    for (const cookie of response.cookies.getAll()) target.cookies.set(cookie);
    return target;
  };

  // Everything else is either public or does not exist, and then the visitor is told so instead of being asked to log in.
  if (!signedIn && !PUBLIC_PATHS.includes(pathname) && needsLogin(pathname)) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    return redirectTo(`/login?next=${encodeURIComponent(pathname + search)}`);
  }
  if (signedIn && SIGNED_OUT_ONLY.includes(pathname))
    return redirectTo(safeNextPath(request.nextUrl.searchParams.get("next")));
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|share/|manifest\\.webmanifest|sw\\.js|offline\\.|.*\\.(?:svg|png|jpg|webp|woff2|mjs|wasm)$).*)",
  ],
};
