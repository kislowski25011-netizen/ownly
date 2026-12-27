import type { MetadataRoute } from "next";
import { PUBLIC_PAGES } from "@/i18n/config";
import { env } from "@/lib/env";

/** Everything is closed except the pages for visitors. "/en" and "/rueckgabefrist" include the pages below them. */
export default function robots(): MetadataRoute.Robots {
  const german = PUBLIC_PAGES.filter((path) => path !== "/");
  return {
    rules: { userAgent: "*", allow: ["/$", ...german, "/en", "/share/", "/_next/static/"], disallow: "/" },
    sitemap: `${env.NEXT_PUBLIC_SITE_URL}/sitemap.xml`,
  };
}
