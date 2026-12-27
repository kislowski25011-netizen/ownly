"use client";

import { useEffect } from "react";
import { reportError } from "@/features/errors/watch";
import { translator } from "@/i18n/translate";

const texts = (["de", "en"] as const).map((language) => translator(language));

/**
 * The last resort when even the frame of the page fails, and with it the language and the styles. So it says everything
 * in both languages, and a plain link loads the same address again, which works without any script.
 */
export default function GlobalError({ error }: { error: unknown }) {
  useEffect(() => reportError(error), [error]);
  return (
    <html lang="de">
      <body
        style={{
          colorScheme: "light dark",
          fontFamily: "system-ui, sans-serif",
          lineHeight: 1.5,
          padding: "4rem 1.5rem",
          maxWidth: "32rem",
          margin: "0 auto",
        }}
      >
        <title>OWNLY AI</title>
        {texts.map((t) => (
          <div key={t.language} lang={t.language} style={{ marginBottom: "2.5rem" }}>
            <h1 style={{ fontSize: "1.5rem", margin: "0 0 0.5rem" }}>{t("OWNLY AI could not start")}</h1>
            <p style={{ margin: "0 0 1rem" }}>{t("Your data is safe. Try again in a moment.")}</p>
            {/* An ordinary link, because the page has to be loaded from the server again. */}
            <a href="">{t("Try again")}</a>
          </div>
        ))}
      </body>
    </html>
  );
}
