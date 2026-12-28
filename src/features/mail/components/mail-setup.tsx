"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { CopyText } from "@/components/ui/copy";
import { ConfirmButton } from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { useAction } from "@/components/ui/use-action";
import { useT } from "@/i18n/client";
import { createMailAddress, removeMailAddress } from "../actions";
import { FILTER_WORDS, GMAIL_FILTER } from "../kinds";

const Steps = ({ children }: { children: ReactNode }) => (
  <ol className="grid max-w-prose list-decimal gap-2.5 pl-5 text-sm marker:text-muted">{children}</ol>
);

/** The personal address and how to make a mailbox pass on order mails, and only those. */
export function MailSetup({
  address,
  available,
  lastMail,
}: {
  address: string | null;
  available: boolean;
  lastMail: string | null;
}) {
  const t = useT();
  const { run, pending } = useAction();
  const [mailbox, setMailbox] = useState<"gmail" | "outlook" | "other">("gmail");
  if (!available)
    return (
      <p className="text-sm">{t("Receiving emails isn't connected yet, so no address can be created for now.")}</p>
    );
  if (!address)
    return (
      <div className="grid justify-items-start gap-3">
        <p className="max-w-prose">
          {t(
            "You get an address of your own. A rule in your mailbox passes on order emails to it. They appear under Orders, and you accept them with one press.",
          )}
        </p>
        <Button
          pending={pending}
          onClick={() => run(createMailAddress, { success: "Address created", toastError: true })}
        >
          {t("Create address")}
        </Button>
      </div>
    );
  const words = FILTER_WORDS.join(", ");
  const copyWords = (text: string) => (
    <CopyText
      text={text}
      label={t("Copy the search words")}
      copied={t("Search words copied")}
      wrap
      className="mt-1.5 rounded-md bg-sunken px-3 py-2"
    />
  );
  return (
    <div className="grid gap-5">
      <div>
        <p className="font-medium">{t("Your address for order emails")}</p>
        <CopyText
          text={address}
          label={t("Copy your address")}
          copied={t("Address copied")}
          wrap
          className="mt-1.5 min-h-11 rounded-md bg-sunken px-3 py-2 [&>span]:break-all"
        />
        <p className="mt-1.5 text-sm text-muted">
          {lastMail ? t("Last email: {time}", { time: lastMail }) : t("No email has arrived yet.")}
        </p>
      </div>
      <div className="grid justify-items-start gap-4">
        <Segmented
          label={t("Your mailbox")}
          value={mailbox}
          onValue={setMailbox}
          options={[
            { value: "gmail", label: "Gmail" },
            { value: "outlook", label: "Outlook" },
            { value: "other", label: t("Other||mailbox") },
          ]}
        />
        {mailbox === "gmail" && (
          <Steps>
            <li>
              {t(
                "Open Gmail on a computer. Under Settings, “Forwarding and POP/IMAP”, add your address from above as a forwarding address.",
              )}
            </li>
            <li>{t("Google sends a question to this address. It appears here under Orders. Confirm it there.")}</li>
            <li>
              {t("Paste these words into the search of Gmail and choose “Create filter” in the search options.")}
              {copyWords(GMAIL_FILTER)}
            </li>
            <li>
              {t(
                "Tick “Forward it to” and choose your address. Leave the general forwarding switched off, then only these emails are passed on.",
              )}
            </li>
          </Steps>
        )}
        {mailbox === "outlook" && (
          <Steps>
            <li>{t("Open the settings of Outlook, then the rules for emails, and add a rule.")}</li>
            <li>
              {t("As the condition, choose that the subject contains one of these words.")}
              {copyWords(words)}
            </li>
            <li>{t("As the action, choose “Redirect to” and paste your address. Then save.")}</li>
          </Steps>
        )}
        {mailbox === "other" && (
          <Steps>
            <li>{t("Forward a single order email to your address. That works with every mailbox.")}</li>
            <li>
              {t(
                "If your mailbox has filter rules with forwarding, make one for subjects with one of these words. Not every provider offers it.",
              )}
              {copyWords(words)}
            </li>
          </Steps>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <ConfirmButton
          trigger={
            <Button variant="secondary" size="sm">
              {t("New address")}
            </Button>
          }
          title={t("Replace your address?")}
          description={t(
            "The old address stops working at once. Enter the new one in your mailbox afterwards. Useful if advertising arrives here.",
          )}
          confirm={t("Replace address")}
          action={createMailAddress}
          success="New address created"
        />
        <ConfirmButton
          trigger={
            <Button variant="quiet" size="sm">
              {t("Switch off")}
            </Button>
          }
          title={t("Stop receiving emails?")}
          description={t(
            "The address stops working at once. Orders you accepted stay. Also remove the rule in your mailbox.",
          )}
          confirm={t("Switch off")}
          action={removeMailAddress}
          success="Emails are switched off"
        />
      </div>
    </div>
  );
}
