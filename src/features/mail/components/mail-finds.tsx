"use client";

import { Paperclip, X } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CopyText } from "@/components/ui/copy";
import { Status } from "@/components/ui/feedback";
import { useAction } from "@/components/ui/use-action";
import type { Tone } from "@/features/orders/lifeline";
import { carrierName } from "@/features/tracking/carriers";
import { useT } from "@/i18n/client";
import type { Translate } from "@/i18n/translate";
import { formatNear } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { acceptAllMails, acceptMail, ignoreMail } from "../actions";
import { moneyBack } from "../bundle";
import { MAIL_LABELS, type MailKind } from "../kinds";
import type { WaitingMail } from "../queries";

type Account = { locale: string; currency: string; today: string };
const TONES: Record<MailKind, Tone> = {
  order: "neutral",
  invoice: "neutral",
  shipping: "transit",
  delivered: "accent",
  return: "warning",
  refund: "accent",
  cancelled: "neutral",
  confirmation: "warning",
};

function titleOf({ kind, details, order }: WaitingMail, t: Translate) {
  if (kind === "confirmation") return t("Gmail wants to know if you agree");
  const [first, ...others] = details.items;
  if (first) return others.length ? t("{product} and {n} more", { product: first.name, n: others.length }) : first.name;
  return order?.item ?? details.shop ?? t("An order");
}

/** The facts of the mails, each a short piece of its own. */
function factsOf(
  { kind, details: d, order, step, deliveredOn, refundedOn }: WaitingMail,
  account: Account,
  t: Translate,
): string[] {
  const day = (date: string) => formatNear(date, account.locale, account.today);
  const facts: (string | null)[] = [];
  const named = d.items.length > 0 || order?.item;
  if (d.shop && named) facts.push(d.shop);
  if (kind !== "confirmation") {
    if (d.total !== null) facts.push(formatMoney(d.total, d.currency ?? account.currency, account.locale));
    if (d.orderedOn)
      facts.push(
        d.orderedOnMailDay
          ? t("Email from {date}", { date: day(d.orderedOn) })
          : t("Ordered on {date}", { date: day(d.orderedOn) }),
      );
  }
  if (deliveredOn) facts.push(t("Arrived on {date}", { date: day(deliveredOn) }));
  if (d.refund !== null) {
    const amount = formatMoney(d.refund, d.currency ?? account.currency, account.locale);
    facts.push(
      refundedOn ? t("{amount} back on {date}", { amount, date: day(refundedOn) }) : t("{amount} back", { amount }),
    );
  }
  if (d.trackingNumber && d.carrier) facts.push(carrierName(d.carrier));
  if (d.trackingNumber) facts.push(d.trackingNumber);
  if (d.orderNumber) facts.push(t("Order number {number}", { number: d.orderNumber }));
  if (step === "look" && !order) facts.push(t("No order with this number yet"));
  return facts.filter((f) => f !== null);
}

function filesOf({ mails }: WaitingMail, t: Translate): string | null {
  const [invoice, credit] = [
    mails.some((m) => m.file && m.kind !== "refund"),
    mails.some((m) => m.file && m.kind === "refund"),
  ];
  if (invoice && credit) return t("With invoice and credit note as PDF");
  if (invoice) return t("With invoice as PDF");
  return credit ? t("With credit note as PDF") : null;
}

function noteOf(mail: WaitingMail, t: Translate) {
  const { kind, step, order, details } = mail;
  if (kind === "confirmation")
    return t("Only confirm if you have just entered your OWNLY AI address in Gmail. The page of Google opens.");
  if (step === "form") return t("Something is missing. Have a look and add it.");
  if (details.refund !== null && step !== "look" && (!order || moneyBack(mail, order)))
    return t("Accepting records the refund as received. Check your account if the money is there.");
  if (step === "look" && order && (kind === "return" || kind === "refund"))
    return t("Compare it with your return. Nothing is changed by itself.");
  return null;
}

function Row({ mail, account }: { mail: WaitingMail; account: Account }) {
  const t = useT();
  const { run, pending } = useAction();
  const title = titleOf(mail, t);
  const note = noteOf(mail, t);
  const files = filesOf(mail, t);
  const { step, order, details } = mail;
  const accept = () =>
    run(() => acceptMail(mail.id), {
      toastError: true,
      onSuccess: ({ orderId, warnings }) => {
        toast.success(
          t.rich("Saved. {link}", {
            link: (
              <Link href={`/orders/${orderId}`} className="underline underline-offset-4">
                {t("Open order")}
              </Link>
            ),
          }),
        );
        if (warnings.length) toast.warning(warnings.map((w) => t.known(w)).join(" "), { duration: 10_000 });
      },
    });
  return (
    <li className="grid gap-x-6 gap-y-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h3 className="min-w-0 font-medium break-words">{title}</h3>
          <Status tone={TONES[mail.kind]}>{t(MAIL_LABELS[mail.kind])}</Status>
        </div>
        <ul className="mt-1 flex flex-wrap gap-x-4 text-sm">
          {factsOf(mail, account, t).map((fact) => (
            <li key={fact} className="min-w-0 break-words">
              {fact}
            </li>
          ))}
        </ul>
        {details.confirmCode && (
          <p className="mt-1 flex items-center gap-1 text-sm">
            {t("Code")}
            <CopyText
              text={details.confirmCode}
              label={t("Copy code {code}", { code: details.confirmCode })}
              copied={t("Code copied")}
            />
          </p>
        )}
        {files && (
          <p className="mt-1 flex items-center gap-1.5 text-sm">
            <Paperclip aria-hidden className="size-4 text-muted" />
            {files}
          </p>
        )}
        {note && <p className="mt-1 max-w-prose text-sm text-muted">{note}</p>}
        {mail.sender && (
          <p className="mt-1 text-xs break-all text-muted">{t("Sender: {sender}", { sender: mail.sender })}</p>
        )}
      </div>
      <div className="flex items-start gap-1">
        {(step === "save" || step === "update") && (
          <Button
            variant="secondary"
            size="sm"
            pending={pending}
            onClick={accept}
            aria-label={t("Accept: {name}", { name: title })}
          >
            {t("Accept")}
          </Button>
        )}
        {(step === "save" || step === "form") && (
          <Button asChild variant={step === "form" ? "secondary" : "quiet"} size="sm">
            <Link href={`/orders/new?mail=${mail.id}`} aria-label={t("Check: {name}", { name: title })}>
              {t("Check||an entry")}
            </Link>
          </Button>
        )}
        {step === "look" && order && (
          <Button asChild variant="secondary" size="sm">
            <Link href={`/orders/${order.id}`}>{t("Open order")}</Link>
          </Button>
        )}
        {step === "confirm" && details.confirmUrl && (
          <Button asChild variant="secondary" size="sm">
            <a href={details.confirmUrl} target="_blank" rel="noreferrer noopener">
              {t("Confirm at Google")}
            </a>
          </Button>
        )}
        <Button
          variant="quiet"
          size="icon"
          className="size-9"
          aria-label={t("Remove {name}", { name: title })}
          title={t("Remove")}
          pending={pending}
          onClick={() => run(() => ignoreMail(mail.id), { success: "Email removed", toastError: true })}
        >
          {!pending && <X aria-hidden />}
        </Button>
      </div>
    </li>
  );
}

/** What came in by email and waits for a yes. Nothing here counts as an order yet. */
export function MailFinds({ mails, account }: { mails: WaitingMail[]; account: Account }) {
  const t = useT();
  const { run, pending } = useAction();
  if (mails.length === 0) return null;
  const ready = mails.filter((m) => m.step === "save" || m.step === "update").length;
  const acceptAll = () =>
    run(() => acceptAllMails(), {
      toastError: true,
      onSuccess: ({ accepted, left }) => {
        if (accepted) toast.success(t.count(accepted, "1 entry accepted", "{n} entries accepted"));
        if (left) toast.warning(t.count(left, "1 entry needs a look", "{n} entries need a look"), { duration: 10_000 });
      },
    });
  return (
    <section aria-labelledby="mail-finds" className="mb-10">
      <div className="mb-3 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="mail-finds" className="flex items-baseline gap-2.5 text-lg">
          {t("From your emails")}
          <span className="text-sm font-normal text-muted">{mails.length}</span>
        </h2>
        {ready > 1 && (
          <Button size="sm" pending={pending} onClick={acceptAll}>
            {t("Accept all {n}", { n: ready })}
          </Button>
        )}
      </div>
      <ul className="divide-y rounded-lg bg-surface shadow-lift">
        {mails.map((mail) => (
          <Row key={mail.id} mail={mail} account={account} />
        ))}
      </ul>
    </section>
  );
}
