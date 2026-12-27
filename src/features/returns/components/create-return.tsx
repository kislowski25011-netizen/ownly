"use client";

import { useT } from "@/i18n/client";
import type { PlainMessage } from "@/i18n/translate";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FormError, Input, MoneyInput, Select } from "@/components/ui/field";
import { Panel } from "@/components/ui/page";
import { useAction } from "@/components/ui/use-action";
import { formatMoney, type Minor } from "@/lib/money";
import { createReturn } from "../actions";
import { expectedRefund, type Line } from "../refund";

/** Stored as written here and translated wherever it is shown. */
const REASONS: PlainMessage[] = [
  "Does not fit",
  "Not as described",
  "Damaged or faulty",
  "Arrived too late",
  "Changed my mind",
];

type Props = {
  orderId: string;
  /** Only what can still go back, with the pieces that are left. */
  items: { id: string; name: string; quantity: number; unitPriceMinor: number | null }[];
  /** What was bought and paid, and what earlier returns and credits already took from it. */
  paid: { totalMinor: number; shippingMinor: number; discountMinor: number; lines: Line[] };
  earlier: { refundsMinor: number; pieces: Record<string, number> };
  broken: boolean;
  currency: string;
  locale: string;
};

export function CreateReturn({ orderId, items, paid, earlier, broken, currency, locale }: Props) {
  const t = useT();
  const router = useRouter();
  const { run, pending, error, fields } = useAction();
  const [chosen, setChosen] = useState<Record<string, number>>(() =>
    items.length === 1 ? { [items[0].id]: items[0].quantity } : {},
  );
  const [amount, setAmount] = useState<Minor | null>(null);
  const [own, setOwn] = useState(false);
  const [reason, setReason] = useState<string>(broken ? "Damaged or faulty" : "");
  const [notes, setNotes] = useState("");
  const suggested = expectedRefund(paid, chosen, earlier.refundsMinor, earlier.pieces);
  const picked = Object.entries(chosen).filter(([, q]) => q > 0);
  const hint =
    suggested === null
      ? t("No price is saved for these products. Enter what you paid for them.")
      : paid.discountMinor > 0
        ? t("Your discount is shared across the items. If everything goes back, standard delivery is included.")
        : paid.shippingMinor > 0
          ? t("If everything goes back, standard delivery is included. Change it if the shop keeps a fee.")
          : t("Change it if the shop keeps a fee.");

  return (
    <form
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () =>
            createReturn({
              orderId,
              items: picked.map(([orderItemId, quantity]) => ({ orderItemId, quantity })),
              expectedMinor: (own ? amount : suggested) ?? -1,
              reason,
              notes,
            }),
          { success: "Return started", onSuccess: ({ id }) => router.push(`/returns/${id}`) },
        );
      }}
    >
      <fieldset>
        <legend className="mb-3 font-medium">{t("What goes back?")}</legend>
        <Panel>
          <ul className="divide-y">
            {items.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <label className="flex min-h-10 min-w-0 flex-1 items-center gap-3">
                  <Checkbox
                    checked={(chosen[i.id] ?? 0) > 0}
                    onChange={(e) => setChosen({ ...chosen, [i.id]: e.target.checked ? i.quantity : 0 })}
                  />
                  <span className="min-w-0">
                    <span className="block break-words">{i.name}</span>
                    <span className="block text-sm text-muted">
                      {i.unitPriceMinor === null
                        ? t("Price not given")
                        : formatMoney(i.unitPriceMinor, currency, locale)}
                    </span>
                  </span>
                </label>
                {i.quantity > 1 && (chosen[i.id] ?? 0) > 0 && (
                  <Select
                    aria-label={t("How many of {product}", { product: i.name })}
                    className="w-24"
                    value={chosen[i.id]}
                    onChange={(e) => setChosen({ ...chosen, [i.id]: Number(e.target.value) })}
                  >
                    {Array.from({ length: i.quantity }, (_, n) => (
                      <option key={n} value={n + 1}>
                        {n + 1}
                      </option>
                    ))}
                  </Select>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Refund you expect")} hint={hint} error={fields.expectedMinor}>
          {(p) => (
            <MoneyInput
              {...p}
              value={own ? amount : suggested}
              currency={currency}
              locale={locale}
              onValue={(v) => {
                setAmount(v);
                setOwn(true);
              }}
            />
          )}
        </Field>
        <Field label={t("Reason")} optional>
          {(p) => (
            <Select {...p} value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">{t("Not given")}</option>
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {t(r)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t("Note")} optional className="sm:col-span-2">
          {(p) => <Input {...p} value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />}
        </Field>
      </div>
      <p className="rounded-md bg-sunken px-3.5 py-2.5 text-sm">
        {t("OWNLY AI keeps track of the return. You still need to register it with the shop yourself.")}
      </p>
      <FormError>{Object.keys(fields).length ? undefined : error}</FormError>
      <div className="flex gap-2">
        <Button type="submit" pending={pending} disabled={picked.length === 0}>
          {t("Start return")}
        </Button>
        <Button asChild variant="quiet">
          <Link href={`/orders/${orderId}`}>{t("Cancel")}</Link>
        </Button>
      </div>
    </form>
  );
}
