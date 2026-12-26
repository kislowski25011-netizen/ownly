import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/privacy"].map((path) => ({ url: new URL(path, env.NEXT_PUBLIC_SITE_URL).toString() }));
}
