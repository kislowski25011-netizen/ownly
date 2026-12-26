import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import Link from "next/link";
import { UnsubscribeForm } from "@/features/reminders/unsubscribe-form";
import { readUnsubscribe } from "@/features/reminders/token";

export const generateMetadata = async (): Promise<Metadata> => ({
  title: (await getT())("Stop email reminders"),
  robots: { index: false },
  referrer: "no-referrer",
});

export default async function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  const t = await getT();
  const { u, t: token } = await searchParams;
  if (typeof u === "string" && typeof token === "string" && readUnsubscribe({ u, t: token }, process.env.CRON_SECRET))
    return <UnsubscribeForm user={u} token={token} />;
  return (
    <>
      <h1 className="text-2xl">{t("This link does not work")}</h1>
      <p className="mt-2 text-muted">
        {t.rich("It may be incomplete. You can turn off email reminders in the {link}.", {
          link: (
            <Link href="/settings#reminders" className="text-ink underline underline-offset-4">
              {t("Settings")}
            </Link>
          ),
        })}
      </p>
    </>
  );
}
