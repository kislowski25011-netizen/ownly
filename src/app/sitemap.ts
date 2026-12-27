import type { MetadataRoute } from "next";
import { getShopsOrNone } from "@/features/marketing/shop-queries";
import { isChecked } from "@/features/marketing/shops";
import { localPath, PUBLIC_PAGES, type PublicPage } from "@/i18n/config";
import { env } from "@/lib/env";
import { getOperator } from "@/lib/operator";

// The shops come from the database, which the build does not need.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const address = (path: string) => new URL(path, env.NEXT_PUBLIC_SITE_URL).toString();
  const { missing } = getOperator();
  // These two ask search engines to stay away until they are complete.
  const hidden: PublicPage[] = [
    ...(missing.length ? (["/impressum"] as const) : []),
    ...(missing.includes("email") ? (["/kontakt"] as const) : []),
  ];
  const pages: { path: PublicPage; checkedOn?: string }[] = [
    ...PUBLIC_PAGES.filter((path) => !hidden.includes(path)).map((path) => ({ path })),
    ...(await getShopsOrNone())
      .filter(isChecked)
      .map((shop) => ({ path: `/rueckgabefrist/${shop.slug}` as const, checkedOn: shop.checkedOn })),
  ];
  return pages.flatMap(({ path, checkedOn }) =>
    (["de", "en"] as const).map((language) => ({
      url: address(localPath(path, language)),
      ...(checkedOn ? { lastModified: checkedOn } : {}),
      alternates: { languages: { de: address(localPath(path, "de")), en: address(localPath(path, "en")) } },
    })),
  );
}
