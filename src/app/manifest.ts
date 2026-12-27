import type { MetadataRoute } from "next";
import { getT } from "@/i18n/server";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const t = await getT();
  return {
    id: "/overview",
    name: "OWNLY AI",
    short_name: "OWNLY AI",
    description: t("Orders, return deadlines, refunds, invoices and warranties in one place."),
    lang: t.language,
    start_url: "/overview",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    categories: ["shopping", "finance", "productivity"],
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: t("Add order"), url: "/orders/new" },
      { name: t("Returns"), url: "/returns" },
    ],
  };
}
