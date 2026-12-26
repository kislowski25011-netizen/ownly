"use client";

import { useT } from "@/i18n/client";
import { CalendarDays, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Dialog } from "@/components/ui/dialog";
import { Field, FormError, Input, MoneyInput } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import type { Minor } from "@/lib/money";
import { formatMonth } from "@/lib/format";
import { deleteBudget, savePeriodBudget, setDefaultBudget, setMonthBudgets } from "../actions";

export function DefaultBudget({
  amount,
  currency,
  locale,
}: {
  amount: Minor | null;
  currency: string;
  locale: string;
}) {
  const t = useT();
  const { run, pending, error, fields } = useAction();
  const [value, setValue] = useState(amount);
  return (
    <Dialog
      title={t("Monthly budget")}
      description={t("Applies to every calendar month without its own budget.")}
      trigger={
        <Button variant="secondary" size="sm">
          {amount === null ? t("Set monthly budget") : t("Change")}
        </Button>
      }
    >
      {(close) => (
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => setDefaultBudget({ amountMinor: value ?? -1, currency }), {
              success: "Budget saved",
              onSuccess: close,
            });
          }}
        >
          <Field label={t("Amount per month")} error={fields.amountMinor}>
            {(p) => <MoneyInput {...p} value={value} currency={currency} locale={locale} onValue={setValue} />}
          </Field>
          <FormError>{Object.keys(fields).length ? undefined : error}</FormError>
          <Button type="submit" pending={pending}>
            {t("Save budget")}
          </Button>
        </form>
      )}
    </Dialog>
  );
}

/** Different amounts for different months, entered together. An empty month keeps the usual budget. */
export function MonthBudgets({
  months,
  usual,
  currency,
  locale,
}: {
  months: { month: string; amount: Minor | null }[];
  usual: string | null;
  currency: string;
  locale: string;
}) {
  const t = useT();
  const { run, pending, error, fields } = useAction();
  const [amounts, setAmounts] = useState(months);
  return (
    <Dialog
      title={t("Budgets by month")}
      description={
        usual
          ? t("Enter an amount where a month should differ. Empty months keep your usual {amount}.", { amount: usual })
          : t("Enter an amount for the months you want to limit. Leave the others empty.")
      }
      onOpenChange={(open) => open && setAmounts(months)}
      trigger={
        <Button variant="secondary" size="sm">
          <CalendarDays aria-hidden />
          {t("Plan months")}
        </Button>
      }
    >
      {(close) => (
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () =>
                setMonthBudgets({
                  currency,
                  months: amounts.map((m) => ({ month: m.month, amountMinor: m.amount })),
                }),
              { success: "Budgets saved", onSuccess: close },
            );
          }}
        >
          <div className="grid gap-3">
            {amounts.map((m, n) => (
              <Field
                key={m.month}
                label={formatMonth(m.month, "long", locale)}
                error={fields[`months.${n}.amountMinor`]}
                className="grid-cols-[minmax(0,1fr)_10rem] items-center"
              >
                {(p) => (
                  <MoneyInput
                    {...p}
                    value={m.amount}
                    currency={currency}
                    locale={locale}
                    onValue={(amount) =>
                      setAmounts((prev) => prev.map((x) => (x.month === m.month ? { ...x, amount } : x)))
                    }
                  />
                )}
              </Field>
            ))}
          </div>
          <FormError>{Object.keys(fields).length ? undefined : error}</FormError>
          <Button type="submit" pending={pending}>
            {t("Save budgets")}
          </Button>
        </form>
      )}
    </Dialog>
  );
}

type Period = { id?: string; label: string; startsOn: string; endsOn: string; amount: Minor | null };

export function PeriodBudget({ period, currency, locale }: { period: Period; currency: string; locale: string }) {
  const t = useT();
  const { run, pending, error, fields } = useAction();
  const [b, setB] = useState(period);
  return (
    <Dialog
      title={period.id ? t("Edit period") : t("Budget for a period")}
      description={t(
        "For a holiday, Ramadan, a move or any other dates. It can span several months and replaces the monthly budget while it runs.",
      )}
      trigger={
        period.id ? (
          <Button variant="quiet" size="icon" aria-label={t("Edit {name}", { name: period.label })}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button variant="secondary" size="sm">
            <Plus aria-hidden />
            {t("Add period")}
          </Button>
        )
      }
    >
      {(close) => (
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () =>
                savePeriodBudget({
                  id: b.id,
                  label: b.label,
                  startsOn: b.startsOn,
                  endsOn: b.endsOn,
                  amountMinor: b.amount ?? -1,
                  currency,
                }),
              {
                success: "Budget saved",
                onSuccess: () => {
                  if (!period.id) setB(period);
                  close();
                },
              },
            );
          }}
        >
          <Field label={t("Name")} error={fields.label}>
            {(p) => (
              <Input
                {...p}
                value={b.label}
                maxLength={60}
                placeholder={t("Summer holiday")}
                onChange={(e) => setB({ ...b, label: e.target.value })}
                required
              />
            )}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("From")} error={fields.startsOn}>
              {(p) => (
                <Input
                  {...p}
                  type="date"
                  value={b.startsOn}
                  onChange={(e) => setB({ ...b, startsOn: e.target.value })}
                  required
                />
              )}
            </Field>
            <Field label={t("Until")} error={fields.endsOn}>
              {(p) => (
                <Input
                  {...p}
                  type="date"
                  min={b.startsOn}
                  value={b.endsOn}
                  onChange={(e) => setB({ ...b, endsOn: e.target.value })}
                  required
                />
              )}
            </Field>
          </div>
          <Field label={t("Amount")} error={fields.amountMinor}>
            {(p) => (
              <MoneyInput
                {...p}
                value={b.amount}
                currency={currency}
                locale={locale}
                onValue={(amount) => setB({ ...b, amount })}
              />
            )}
          </Field>
          <FormError>{Object.keys(fields).length ? undefined : error}</FormError>
          <Button type="submit" pending={pending}>
            {t("Save budget")}
          </Button>
        </form>
      )}
    </Dialog>
  );
}

export const RemoveBudget = ({ id, name }: { id: string; name: string }) => {
  const t = useT();
  return (
    <ConfirmButton
      trigger={
        <Button variant="quiet" size="icon" aria-label={t("Remove {name}", { name })}>
          <Trash2 aria-hidden />
        </Button>
      }
      title={t("Remove {name}?", { name })}
      description={t("Your orders are not affected.")}
      confirm={t("Remove budget")}
      success="Budget removed"
      action={() => deleteBudget(id)}
    />
  );
};
