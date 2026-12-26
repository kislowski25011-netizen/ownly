import type { MetadataRoute } from "next";
import { localPath, PUBLIC_PAGES } from "@/i18n/config";
import { env } from "@/lib/env";

export default function sitemap(): MetadataRoute.Sitemap {
  const address = (path: string) => new URL(path, env.NEXT_PUBLIC_SITE_URL).toString();
  return PUBLIC_PAGES.flatMap((path) =>
    (["de", "en"] as const).map((language) => ({
      url: address(localPath(path, language)),
      alternates: { languages: { de: address(localPath(path, "de")), en: address(localPath(path, "en")) } },
    })),
  );
}
