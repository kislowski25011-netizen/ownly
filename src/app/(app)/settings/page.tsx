import { getT, titled } from "@/i18n/server";
import Link from "next/link";
import type { ReactNode } from "react";
import { reminderSetup } from "@/features/reminders/setup";
import { PageHeader } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { InstallApp } from "@/features/install/install";
import { mailSetup } from "@/features/mail/address";
import { MailSetup } from "@/features/mail/components/mail-setup";
import { getMailAddress } from "@/features/mail/queries";
import { RemoveSamples } from "@/features/samples/buttons";
import {
  AiConsent,
  EmailReminders,
  DeleteAccount,
  ExportButton,
  LanguagePicker,
  ProfileForm,
  SignOutEverywhere,
  ThemePicker,
} from "@/features/settings/components/settings-forms";
import { getAiProvider } from "@/lib/ai";
import { formatDateTime } from "@/lib/format";
import type { CURRENCIES } from "@/lib/money";

export const generateMetadata = titled("Settings");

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
  const t = await getT();
  const account = await getAccount();
  const { count: samples } = await account.db
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("is_sample", true);
  const receiving = mailSetup();
  const mail = await getMailAddress(account);
  return (
    <div className="max-w-4xl">
      <PageHeader title={t("Settings")} description={account.email} />
      <Block title={t("You")}>
        <ProfileForm
          profile={{
            displayName: account.name ?? "",
            country: account.country,
            currency: account.currency as (typeof CURRENCIES)[number],
            timezone: account.timezone,
            reminderDays: account.reminderDays,
          }}
        />
      </Block>
      <Block title={t("Language")} text={t("Also used for the emails you get.")}>
        <LanguagePicker />
      </Block>
      <Block
        id="mail"
        title={t("Orders from your emails")}
        text={t("Your mailbox passes on order emails. OWNLY AI has no access to it.")}
      >
        <div className="grid gap-4">
          <MailSetup
            address={mail && receiving ? receiving.addressFor(mail.code) : null}
            available={receiving !== null}
            lastMail={mail?.last_mail_at ? formatDateTime(mail.last_mail_at, account.timezone, account.locale) : null}
          />
          <p className="max-w-prose text-sm text-muted">
            {t(
              "An email is read while it arrives. Only the shop, sender, order number, day, amounts, products, tracking number and an attached invoice are kept. The email itself is never stored.",
            )}{" "}
            <Link href="/privacy#mail" className="underline underline-offset-4">
              {t("What exactly happens")}
            </Link>
          </p>
        </div>
      </Block>
      <Block
        id="reminders"
        title={t("Reminders")}
        text={t("Deadlines always show up on your overview. Emails are extra.")}
      >
        <div className="grid gap-3">
          <EmailReminders on={account.emailReminders} available={reminderSetup() !== null} />
          <p className="max-w-prose text-sm text-muted">
            {reminderSetup()
              ? t(
                  "At most one email a day to {email}, and never twice about the same thing. Every email has a link to stop them.",
                  { email: account.email },
                )
              : t("Email reminders aren't available yet, so nothing is sent for now.")}
          </p>
        </div>
      </Block>
      <Block title={t("On your device")} text={t("Opens like an app, with its own icon.")}>
        <InstallApp />
      </Block>
      <Block title={t("Appearance")}>
        <ThemePicker />
      </Block>
      <Block id="ai" title={t("AI")} text={t("Off until you allow it. OWNLY AI works without it.")}>
        <div className="grid gap-3">
          <AiConsent allowed={account.aiConsent} />
          <p className="max-w-prose text-sm text-muted">
            {t(
              "Your questions, the records needed to answer them, and files you ask to have read are sent to Anthropic, a provider in the United States. Other records stay here. You can switch this off at any time.",
            )}{" "}
            <Link href="/privacy#ai" className="underline underline-offset-4">
              {t("What exactly is sent")}
            </Link>
          </p>
          {!getAiProvider() && (
            <p className="text-sm text-muted">{t("AI isn't connected yet, so nothing is sent for now.")}</p>
          )}
        </div>
      </Block>
      <Block title={t("Your data")} text={t("Take it with you or remove it.")}>
        <div className="flex flex-wrap gap-2">
          <ExportButton />
          {Boolean(samples) && <RemoveSamples />}
        </div>
        <p className="mt-3 text-sm text-muted">
          {t("The export is a zip file with all your records and every file you uploaded.")}
        </p>
      </Block>
      <Block
        title={t("Your devices")}
        text={t("Lost a phone, or logged in somewhere you no longer trust? This ends every session, also this one.")}
      >
        <SignOutEverywhere />
      </Block>
      <Block title={t("Delete account")} text={t("Removes everything, including files.")}>
        <DeleteAccount />
      </Block>
    </div>
  );
}
