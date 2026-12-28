import type { NextConfig } from "next";
import { contentPolicy } from "./src/lib/content-policy";

// Pages get their policy with a nonce from src/proxy.ts. These addresses never pass through it.
const WITHOUT_PROXY = ["/share/:path*", "/sw.js", "/offline.:language.html", "/_next/image"];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  // Reads the PDFs that come with order mails. It loads parts of itself while running, which bundling breaks.
  serverExternalPackages: ["pdfjs-dist"],
  // Files go straight to storage. Forms never come close to this.
  experimental: { serverActions: { bodySizeLimit: "1mb" } },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        ],
      },
      // These folders have a number that changes with the pictures.
      { source: "/film/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/street/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/samples/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      ...WITHOUT_PROXY.map((source) => ({
        source,
        headers: [
          {
            key: "Content-Security-Policy",
            value: contentPolicy({ files: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "" }),
          },
        ],
      })),
    ];
  },
};

export default nextConfig;
