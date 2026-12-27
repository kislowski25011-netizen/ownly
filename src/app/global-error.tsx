"use client";

import { useEffect } from "react";
import { reportError } from "@/features/errors/watch";
import { translator } from "@/i18n/translate";

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  // The page around it is gone, so the browser's own language is all there is.
  const t = translator(typeof navigator !== "undefined" && navigator.language.startsWith("de") ? "de" : "en");
  useEffect(() => reportError(error), [error]);
  return (
    <html lang={t.language}>
      <body
        style={{ fontFamily: "system-ui, sans-serif", padding: "4rem 1.5rem", maxWidth: "32rem", margin: "0 auto" }}
      >
        <h1>{t("OWNLY AI could not start")}</h1>
        <p>{t("Your data is safe. Try again in a moment.")}</p>
        <button type="button" onClick={reset}>
          {t("Try again")}
        </button>
      </body>
    </html>
  );
}
