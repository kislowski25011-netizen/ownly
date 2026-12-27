import "@fontsource-variable/instrument-sans";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Toaster } from "sonner";
import { SignInAgain } from "@/features/auth/sign-in-again";
import { ErrorWatch } from "@/features/errors/watch";
import { LanguageProvider } from "@/i18n/client";
import { getLanguage, getT } from "@/i18n/server";
import { NONCE_HEADER } from "@/lib/content-policy";
import { env } from "@/lib/env";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
    title: { default: t("OWNLY AI: return deadlines, refunds and invoices in one place"), template: "%s | OWNLY AI" },
    description: t(
      "Keep orders, deliveries, return deadlines, refunds, invoices and warranties in one place. Made for people who shop online in Germany and Europe.",
    ),
    applicationName: "OWNLY AI",
    appleWebApp: { title: "OWNLY AI", statusBarStyle: "default" },
  };
}
export const viewport: Viewport = {
  viewportFit: "cover",
};

// Light is the standard. Runs before the first paint, so another choice never flashes.
const themeScript = `try{var t=localStorage.getItem("theme");if(t==="dark"||t==="system")document.documentElement.dataset.theme=t}catch(e){}`;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [language, t, head] = await Promise.all([getLanguage(), getT(), headers()]);
  return (
    <html lang={language} data-theme="light" suppressHydrationWarning>
      <head>
        {/* Browsers hide the nonce from the page after loading, so React must not compare it. */}
        <script
          nonce={head.get(NONCE_HEADER) ?? undefined}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: themeScript }}
        />
      </head>
      <body>
        <LanguageProvider language={language}>
          {children}
          <SignInAgain />
        </LanguageProvider>
        <ErrorWatch />
        <Toaster
          position="top-center"
          containerAriaLabel={t("Notifications")}
          toastOptions={{
            classNames: { toast: "!rounded-lg !border-0 !bg-ink !text-canvas !shadow-float !font-sans !text-sm" },
          }}
        />
      </body>
    </html>
  );
}
