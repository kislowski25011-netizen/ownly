import type { Metadata } from "next";
import Link from "next/link";
import { UnsubscribeForm } from "@/features/reminders/unsubscribe-form";
import { readUnsubscribe } from "@/features/reminders/token";

export const metadata: Metadata = { title: "Stop email reminders", robots: { index: false }, referrer: "no-referrer" };

export default async function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  const { u, t } = await searchParams;
  if (typeof u === "string" && typeof t === "string" && readUnsubscribe({ u, t }, process.env.CRON_SECRET))
    return <UnsubscribeForm user={u} token={t} />;
  return (
    <>
      <h1 className="text-2xl">This link does not work</h1>
      <p className="mt-2 text-muted">
        It may be incomplete. You can turn off email reminders in{" "}
        <Link href="/settings#reminders" className="text-ink underline underline-offset-4">
          Settings
        </Link>
        .
      </p>
    </>
  );
}
