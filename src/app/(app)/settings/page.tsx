import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { reminderSetup } from "@/features/reminders/setup";
import { PageHeader } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { RemoveSamples } from "@/features/samples/buttons";
import {
  AiConsent,
  EmailReminders,
  DeleteAccount,
  ExportButton,
  ProfileForm,
  ThemePicker,
} from "@/features/settings/components/settings-forms";
import { getAiProvider } from "@/lib/ai";
import type { CURRENCIES } from "@/lib/money";

export const metadata: Metadata = { title: "Settings" };

const Block = ({
  id,
  title,
  text,
  children,
}: {
  id?: string;
  title: string;
  text?: ReactNode;
  children: ReactNode;
}) => (
  <section id={id} className="grid scroll-mt-6 gap-5 border-t py-8 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-10">
    <div>
      <h2 className="text-lg">{title}</h2>
      {text && <p className="mt-1 text-sm text-muted">{text}</p>}
    </div>
    <div>{children}</div>
  </section>
);

export default async function SettingsPage() {
  const account = await getAccount();
  const { count: samples } = await account.db
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("is_sample", true);
  return (
    <div className="max-w-4xl">
      <PageHeader title="Settings" description={account.email} />
      <Block title="You">
        <ProfileForm
          profile={{
            displayName: account.name ?? "",
            country: account.country,
            locale: account.locale,
            currency: account.currency as (typeof CURRENCIES)[number],
            timezone: account.timezone,
            reminderDays: account.reminderDays,
          }}
        />
      </Block>
      <Block id="reminders" title="Reminders" text="Deadlines always show up on your overview. Emails are extra.">
        <div className="grid gap-3">
          <EmailReminders on={account.emailReminders} available={reminderSetup() !== null} />
          <p className="max-w-prose text-sm text-muted">
            {reminderSetup()
              ? `At most one email a day to ${account.email}, and never twice about the same thing. Every email has a link to stop them.`
              : "Email is not connected on this server yet, so nothing is sent at the moment."}
          </p>
        </div>
      </Block>
      <Block title="Appearance">
        <ThemePicker />
      </Block>
      <Block id="ai" title="AI" text="Off until you allow it. OWNLY AI works without it.">
        <div className="grid gap-3">
          <AiConsent allowed={account.aiConsent} />
          <p className="max-w-prose text-sm text-muted">
            Your questions, the records needed to answer them, and files you ask to have read are sent to Anthropic, a
            provider in the United States. Other records stay here. You can switch this off at any time.{" "}
            <Link href="/privacy#ai" className="underline underline-offset-4">
              What exactly is sent
            </Link>
          </p>
          {!getAiProvider() && (
            <p className="text-sm text-muted">
              The AI model is not connected on this server yet, so nothing is sent at the moment.
            </p>
          )}
        </div>
      </Block>
      <Block title="Your data" text="Take it with you or remove it.">
        <div className="flex flex-wrap gap-2">
          <ExportButton />
          {Boolean(samples) && <RemoveSamples />}
        </div>
        <p className="mt-3 text-sm text-muted">
          The export is a JSON file with all your records. Download uploaded files one by one from Documents.
        </p>
      </Block>
      <Block title="Delete account" text="Removes everything, including files.">
        <DeleteAccount />
      </Block>
    </div>
  );
}
