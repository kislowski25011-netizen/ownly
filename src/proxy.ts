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
import { env } from "@/lib/env";

const PUBLIC_PATHS = [
  "/",
  "/login",
  "/signup",
  "/forgot-password",
  "/privacy",
  "/language",
  "/auth/confirm",
  "/unsubscribe",
  // These two check their own secret or signature.
  "/api/jobs/reminders",
  "/api/reminders/unsubscribe",
  // Checks the origin and stores no personal data.
  "/api/errors",
  "/robots.txt",
  "/sitemap.xml",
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

/** Refreshes the session and sends visitors to the right side of the login wall. Data access is still checked by RLS. */
export async function proxy(request: NextRequest) {
  // Nobody outside decides this header, only the address below.
  request.headers.delete(LANGUAGE_HEADER);
  const page = readPublicPath(request.nextUrl.pathname);
  const saved = request.cookies.get(LANGUAGE_COOKIE)?.value;
  if (page) {
    const moved = moveToLanguage(request, page, saved);
    if (moved) return moved;
    request.headers.set(LANGUAGE_HEADER, page.language);
  }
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
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims.sub);
  const { pathname, search } = request.nextUrl;

  const redirectTo = (path: string) => {
    const target = NextResponse.redirect(new URL(path, request.url));
    for (const cookie of response.cookies.getAll()) target.cookies.set(cookie);
    return target;
  };

  if (!signedIn && !page && !PUBLIC_PATHS.includes(pathname)) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    return redirectTo(`/login?next=${encodeURIComponent(pathname + search)}`);
  }
  if (signedIn && SIGNED_OUT_ONLY.includes(pathname)) return redirectTo("/overview");
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|share/|manifest\\.webmanifest|sw\\.js|offline\\.|.*\\.(?:svg|png|jpg|webp|woff2)$).*)",
  ],
};
