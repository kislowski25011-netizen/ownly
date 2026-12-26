import "@fontsource-variable/schibsted-grotesk";
import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { env } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  title: { default: "OWNLY AI: everything you buy, in one place", template: "%s | OWNLY AI" },
  description:
    "Keep orders, deliveries, return deadlines, refunds, invoices and warranties in one place. Made for people who shop online in Germany and Europe.",
  applicationName: "OWNLY AI",
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f6f4" },
    { media: "(prefers-color-scheme: dark)", color: "#10161f" },
  ],
  viewportFit: "cover",
};

// Runs before the first paint so a chosen theme never flashes.
const themeScript = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {children}
        <Toaster
          position="top-center"
          toastOptions={{
            classNames: { toast: "!rounded-md !border-line !bg-surface !text-ink !shadow-float !font-sans" },
          }}
        />
      </body>
    </html>
  );
}
