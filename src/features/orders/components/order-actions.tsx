"use client";

import { useT } from "@/i18n/client";
import type { PlainMessage } from "@/i18n/translate";
import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Dialog } from "@/components/ui/dialog";
import { Field, FormError, Input, MoneyInput, Select } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { WARRANTY_KINDS, WARRANTY_LABELS, type WarrantyKind } from "@/features/documents/kinds";
import { addMonths } from "@/lib/dates";
import type { Minor } from "@/lib/money";
import { addWarranty, deleteOrder, deleteWarranty, markDelivered } from "../actions";
import { addCredit, keepOrder, removeCredit, setSeller } from "../after-actions";
import { MoreMenu } from "./more-menu";

type Arrival = { id: string; orderedOn: string; today: string };

/** The form lives inside the dialog, so every opening starts fresh and a cancelled entry is forgotten. */
function DeliveredForm({ id, orderedOn, today, close }: Arrival & { close: () => void }) {
  const t = useT();
  const { run, pending, error } = useAction();
  const [on, setOn] = useState(today);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => markDelivered(id, on), { success: "Marked as delivered", onSuccess: close });
      }}
    >
      <Field label={t("Delivered on")}>
        {(p) => (
          <Input
            {...p}
            type="date"
            min={orderedOn}
            max={today}
            value={on}
            onChange={(e) => setOn(e.target.value)}
            required
          />
        )}
      </Field>
      <FormError>{error}</FormError>
      <Button type="submit" pending={pending}>
        {t("Save")}
      </Button>
    </form>
  );
}

export function MarkDelivered({
  parcels = 1,
  variant,
  label,
  ...arrival
}: Arrival & { parcels?: number; variant?: "primary" | "secondary" | "quiet"; label?: string }) {
  const t = useT();
  return (
    <Dialog
      title={parcels > 1 ? t("When did the last parcel arrive?") : t("When did it arrive?")}
      description={t("The return window counts from this day.")}
      trigger={<Button variant={variant}>{label ?? t("Mark as delivered")}</Button>}
    >
      {(close) => <DeliveredForm {...arrival} close={close} />}
    </Dialog>
  );
}

/** All parcels are there. One tap completes the order and starts the return window. */
export function ConfirmArrival({
  day,
  dayText,
  parcels,
  ...arrival
}: Arrival & { day: string; dayText: string; parcels: number }) {
  const t = useT();
  const { run, pending } = useAction();
  return (
    <>
      <Button
        pending={pending}
        onClick={() => run(() => markDelivered(arrival.id, day), { success: "Marked as delivered", toastError: true })}
      >
        {t("Yes, on {date}", { date: dayText })}
      </Button>
      <Button asChild variant="secondary">
        <Link href={`/orders/${arrival.id}/help?about=missing`}>{t("Something is missing")}</Link>
      </Button>
      <MarkDelivered {...arrival} parcels={parcels} variant="quiet" label={t("On another day")} />
    </>
  );
}

/** Ends the reminders about the return window. Can be undone while the window is open. */
export function KeepOrder({ id, kept }: { id: string; kept: boolean }) {
  const t = useT();
  const { run, pending } = useAction();
  return (
    <Button
      variant="secondary"
      pending={pending}
      onClick={() =>
        run(() => keepOrder(id, !kept), {
          success: kept ? "The return window counts again" : "Kept. No more reminders for it",
          toastError: true,
        })
      }
    >
      {kept ? t("Return it after all") : t("I'm keeping it")}
    </Button>
  );
}

export function SellerQuestion({ id }: { id: string }) {
  const t = useT();
  const { run, pending } = useAction();
  const answer = (business: boolean) => () =>
    run(() => setSeller(id, business), { success: "Answer saved", toastError: true });
  return (
    <>
      <Button pending={pending} onClick={answer(true)}>
        {t("Yes, a business")}
      </Button>
      <Button variant="secondary" pending={pending} onClick={answer(false)}>
        {t("No, a private person")}
      </Button>
    </>
  );
}

export function OrderMenu({ id, title }: { id: string; title: string }) {
  const t = useT();
  return (
    <MoreMenu
      editHref={`/orders/${id}/edit`}
      remove={{
        label: t("Delete order"),
        title: t("Delete {name}?", { name: title }),
        description: t(
          "This also deletes its deliveries, returns and warranties. Uploaded documents stay in your library.",
        ),
        success: "Order deleted",
        action: () => deleteOrder(id),
        then: "/orders",
      }}
    />
  );
}

// ---------------------------------------------------------------- money back without a return

/** Stored as written here and translated wherever it is shown. */
const CREDIT_REASONS: PlainMessage[] = ["Credit from the shop", "Price reduction", "Other reason"];
type CreditProps = { orderId: string; today: string; currency: string; locale: string; paidMinor: Minor };

function CreditForm({ orderId, today, currency, locale, paidMinor, close }: CreditProps & { close: () => void }) {
  const t = useT();
  const { run, pending, error, fields } = useAction();
  const [amount, setAmount] = useState<Minor | null>(null);
  const [on, setOn] = useState(today);
  const [note, setNote] = useState<string>(CREDIT_REASONS[0]!);
  const [sure, setSure] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());
  const tooMuch = amount !== null && amount > paidMinor;
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (tooMuch && !sure) return setSure(true);
        run(() => addCredit({ orderId, amountMinor: amount ?? 0, on, note, requestId }), {
          success: "Money back saved",
          onSuccess: close,
        });
      }}
    >
      <Field label={t("Amount")} error={fields.amountMinor}>
        {(p) => (
          <MoneyInput
            {...p}
            value={amount}
            currency={currency}
            locale={locale}
            onValue={(v) => {
              setAmount(v);
              setSure(false);
            }}
          />
        )}
      </Field>
      <Field label={t("Received on")} error={fields.on}>
        {(p) => <Input {...p} type="date" max={today} value={on} onChange={(e) => setOn(e.target.value)} required />}
      </Field>
      <Field label={t("Reason")}>
        {(p) => (
          <Select {...p} value={note} onChange={(e) => setNote(e.target.value)}>
            {CREDIT_REASONS.map((r) => (
              <option key={r} value={r}>
                {t(r)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <FormError>
        {sure && tooMuch
          ? t("That is more than you paid. Is that right?")
          : Object.keys(fields).length
            ? undefined
            : error}
      </FormError>
      <Button type="submit" pending={pending}>
        {sure && tooMuch ? t("Yes, save it") : t("Save")}
      </Button>
    </form>
  );
}

export function AddCredit({ variant = "secondary", ...props }: CreditProps & { variant?: "secondary" | "quiet" }) {
  const t = useT();
  return (
    <Dialog
      title={t("Money back without a return")}
      description={t("The amount is taken off your spending for that purchase.")}
      trigger={
        <Button variant={variant} size="sm">
          {t("Got money back")}
        </Button>
      }
    >
      {(close) => <CreditForm {...props} close={close} />}
    </Dialog>
  );
}

export function RemoveCredit({ id, name }: { id: string; name: string }) {
  const t = useT();
  return (
    <ConfirmButton
      trigger={
        <Button variant="quiet" size="icon" className="-my-2 -mr-2" aria-label={t("Remove {name}", { name })}>
          <Trash2 aria-hidden />
        </Button>
      }
      title={t("Remove this amount?")}
      description={t("It then counts as spent again.")}
      confirm={t("Remove amount")}
      success="Amount removed"
      action={() => removeCredit(id)}
    />
  );
}

// ---------------------------------------------------------------- legal rights and guarantees

type WarrantyProps = {
  orderId: string;
  items: { id: string; name: string }[];
  start: string;
  /** Two years are only suggested where they were checked. A guarantee has no usual length, so it stays empty. */
  twoYears: boolean;
};

function WarrantyForm({ orderId, items, start, twoYears, close }: WarrantyProps & { close: () => void }) {
  const t = useT();
  const { run, pending, error, fields } = useAction();
  const suggestion = (kind: WarrantyKind) => (kind === "statutory" && twoYears ? addMonths(start, 24) : "");
  const [w, setW] = useState({
    kind: "manufacturer" as WarrantyKind,
    itemId: items.length === 1 ? items[0]!.id : "",
    provider: "",
    startsOn: start,
    endsOn: "",
  });
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addWarranty({ orderId, ...w }), { success: "Warranty saved", onSuccess: close });
      }}
    >
      <Field label={t("Type")} hint={t(WARRANTY_LABELS[w.kind].help)}>
        {(p) => (
          <Select
            {...p}
            value={w.kind}
            onChange={(e) => {
              const kind = e.target.value as WarrantyKind;
              setW({ ...w, kind, endsOn: suggestion(kind) });
            }}
          >
            {WARRANTY_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(WARRANTY_LABELS[k].name)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {items.length > 1 && (
        <Field label={t("Product")}>
          {(p) => (
            <Select {...p} value={w.itemId} onChange={(e) => setW({ ...w, itemId: e.target.value })}>
              <option value="">{t("Whole order")}</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      {w.kind !== "statutory" && (
        <Field label={t("Given by")} optional error={fields.provider}>
          {(p) => (
            <Input
              {...p}
              value={w.provider}
              maxLength={120}
              onChange={(e) => setW({ ...w, provider: e.target.value })}
            />
          )}
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Starts")} error={fields.startsOn}>
          {(p) => (
            <Input
              {...p}
              type="date"
              value={w.startsOn}
              onChange={(e) => setW({ ...w, startsOn: e.target.value })}
              required
            />
          )}
        </Field>
        <Field label={t("Ends")} error={fields.endsOn}>
          {(p) => (
            <Input
              {...p}
              type="date"
              value={w.endsOn}
              onChange={(e) => setW({ ...w, endsOn: e.target.value })}
              required
            />
          )}
        </Field>
      </div>
      <p className="text-xs text-muted">
        {w.kind === "statutory" && twoYears
          ? t("The end date is a suggestion. Check it against your receipt or the guarantee terms.")
          : t("The end date is in the guarantee terms or on your receipt.")}
      </p>
      <FormError>{Object.keys(fields).length ? undefined : error}</FormError>
      <Button type="submit" pending={pending}>
        {t("Save warranty")}
      </Button>
    </form>
  );
}

/** Statutory rights and guarantees are separate records. The form explains the difference. */
export function AddWarranty(props: WarrantyProps) {
  const t = useT();
  return (
    <Dialog
      title={t("Add a guarantee")}
      trigger={
        <Button variant="secondary" size="sm">
          {t("Add a guarantee")}
        </Button>
      }
    >
      {(close) => <WarrantyForm {...props} close={close} />}
    </Dialog>
  );
}

export const RemoveWarranty = ({ id, name }: { id: string; name: string }) => {
  const t = useT();
  return (
    <ConfirmButton
      trigger={
        <Button variant="quiet" size="icon" aria-label={t("Remove {name}", { name })}>
          <Trash2 aria-hidden />
        </Button>
      }
      title={t("Remove this warranty?")}
      confirm={t("Remove warranty")}
      success="Warranty removed"
      description={t("{name} will no longer be tracked.", { name })}
      action={() => deleteWarranty(id)}
    />
  );
};
