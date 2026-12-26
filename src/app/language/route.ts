import { NextResponse, type NextRequest } from "next/server";
import { isLanguage, readPublicPath } from "@/i18n/config";
import { rememberLanguage } from "@/i18n/server";

/** Remembers the chosen language and returns to the page the link was on. */
export async function GET(request: NextRequest) {
  const to = request.nextUrl.searchParams.get("to");
  if (isLanguage(to)) await rememberLanguage(to);

  // Only the path of our own page is used, so this cannot send anyone to another site.
  const from = URL.parse(request.headers.get("referer") ?? "");
  const own = from && from.host === (request.headers.get("host") ?? request.nextUrl.host);
  const target = new URL("/", request.url);
  if (own) {
    // The proxy adds /en again where the new language needs it.
    target.pathname = readPublicPath(from.pathname)?.path ?? from.pathname;
    target.search = from.search;
  }
  const response = NextResponse.redirect(target);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
