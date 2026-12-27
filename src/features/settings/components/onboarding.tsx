"use client";

import { useT } from "@/i18n/client";
import type { PlainMessage } from "@/i18n/translate";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, MoneyInput, Select } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { loadSampleData } from "@/features/samples/actions";
import { setDefaultBudget } from "@/features/spending/actions";
import { done } from "@/lib/action-result";
import { CURRENCIES, type Minor } from "@/lib/money";
import { saveProfile } from "../actions";
import { COUNTRIES } from "../options";

type Start = "order" | "sample" | "document";
const STARTS: { id: Start; title: PlainMessage; text: PlainMessage }[] = [
  { id: "order", title: "Add an order", text: "Shop, product and price are enough." },
  {
    id: "document",
    title: "Upload an invoice",
    text: "PDF or photo. A PDF fills in the details it can read, a photo is only saved.",
  },
  { id: "sample", title: "Look around first", text: "Example orders you can remove at any time." },
];

/** Two short steps. Nothing here asks for inbox access. */
export function Onboarding({ name: initialName }: { name: string }) {
  const t = useT();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [name, setName] = useState(initialName);
  const [country, setCountry] = useState("DE");
  const [currency, setCurrency] = useState<(typeof CURRENCIES)[number]>("EUR");
  const [budget, setBudget] = useState<Minor | null>(null);
  const [start, setStart] = useState<Start>("order");
  const { run, pending, error } = useAction();
  const chosen = COUNTRIES.find((c) => c.code === country)!;

  const finish = () =>
    run(
      async () => {
        // The device knows the time zone best. It decides what "today" means for deadlines.
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || chosen.timezone;
        const saved = await saveProfile({ displayName: name, country, currency, timezone, reminderDays: 5 }, true);
        if (!saved.ok) return saved;
        if (budget !== null) {
          const result = await setDefaultBudget({ amountMinor: budget, currency });
          if (!result.ok) return result;
        }
        if (start === "sample") {
          const result = await loadSampleData();
          if (!result.ok) return result;
        }
        return done(undefined);
      },
      {
        onSuccess: () =>
          router.push(start === "order" ? "/orders/new" : start === "document" ? "/documents?upload=1" : "/overview"),
      },
    );

  return (
    <div>
      <p className="mb-2 text-sm text-muted">{t("Step {n} of 2", { n: step })}</p>
      {step === 1 ? (
        <form
          className="grid animate-rise gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            setStep(2);
          }}
        >
          <div>
            <h1 className="text-2xl">{t("A little about you")}</h1>
            <p className="mt-1 text-muted">{t("Your country decides which return rules OWNLY AI assumes.")}</p>
          </div>
          <Field label={t("First name")} optional>
            {(p) => (
              <Input
                {...p}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                autoComplete="given-name"
              />
            )}
          </Field>
          <Field label={t("Country")}>
            {(p) => (
              <Select
                {...p}
                value={country}
                onChange={(e) => {
                  setCountry(e.target.value);
                  setCurrency(COUNTRIES.find((c) => c.code === e.target.value)!.currency);
                }}
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {t(c.name)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t("Main currency")}>
            {(p) => (
              <Select {...p} value={currency} onChange={(e) => setCurrency(e.target.value as typeof currency)}>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t("Monthly shopping budget")} optional hint={t("You can add or change this later.")}>
            {(p) => (
              <MoneyInput
                {...p}
                key={currency}
                value={budget}
                currency={currency}
                locale={`${t.language}-${country}`}
                onValue={setBudget}
              />
            )}
          </Field>
          <Button type="submit">{t("Continue")}</Button>
        </form>
      ) : (
        <form
          className="grid animate-rise gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            finish();
          }}
        >
          <h1 className="text-2xl">{t("How do you want to start?")}</h1>
          <fieldset className="grid gap-2">
            <legend className="sr-only">{t("First step")}</legend>
            {STARTS.map((s) => (
              <label
                key={s.id}
                className="flex items-start gap-3 rounded-lg border bg-surface p-4 transition-colors has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-accent"
              >
                <input
                  type="radio"
                  name="start"
                  value={s.id}
                  checked={start === s.id}
                  onChange={() => setStart(s.id)}
                  className="mt-1 size-4 shrink-0 accent-(--accent)"
                />
                <span>
                  <span className="block font-medium">{t(s.title)}</span>
                  <span className="block text-sm text-muted">{t(s.text)}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <FormError>{error}</FormError>
          <div className="flex justify-between gap-2">
            <Button variant="quiet" onClick={() => setStep(1)}>
              {t("Back")}
            </Button>
            <Button type="submit" pending={pending}>
              {start === "sample" ? t("Load sample data") : t("Get started")}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
