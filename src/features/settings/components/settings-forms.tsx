"use client";

import { useT } from "@/i18n/client";
import { LANGUAGES, type Language } from "@/i18n/config";
import { Download } from "lucide-react";
import { useOptimistic, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, FormError, Input, Select } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { signOutEverywhere } from "@/features/auth/actions";
import { forgetDrafts } from "@/features/orders/draft";
import { CURRENCIES } from "@/lib/money";
import { cn } from "@/lib/utils";
import { setEmailReminders } from "@/features/reminders/actions";
import { deleteAccount, saveProfile, setAiConsent, setLanguage } from "../actions";
import { COUNTRIES } from "../options";

type Profile = {
  displayName: string;
  country: string;
  currency: (typeof CURRENCIES)[number];
  timezone: string;
  reminderDays: number;
};

export function ProfileForm({ profile }: { profile: Profile }) {
  const t = useT();
  const { run, pending, error, fields } = useAction();
  const [p, setP] = useState(profile);
  const zones = Intl.supportedValuesOf("timeZone").filter(
    (z) => z.startsWith("Europe/") || z === "America/New_York" || z === p.timezone,
  );
  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveProfile(p), { success: "Settings saved" });
      }}
    >
      <Field label={t("First name")} optional error={fields.displayName}>
        {(f) => (
          <Input
            {...f}
            value={p.displayName}
            maxLength={80}
            autoComplete="given-name"
            onChange={(e) => setP({ ...p, displayName: e.target.value })}
          />
        )}
      </Field>
      <Field label={t("Country")} hint={t("Decides which return rules are assumed.")}>
        {(f) => (
          <Select {...f} value={p.country} onChange={(e) => setP({ ...p, country: e.target.value })}>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {t(c.name)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t("Main currency")} hint={t("Spending totals use this one.")}>
        {(f) => (
          <Select
            {...f}
            value={p.currency}
            onChange={(e) => setP({ ...p, currency: e.target.value as Profile["currency"] })}
          >
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t("Time zone")}>
        {(f) => (
          <Select {...f} value={p.timezone} onChange={(e) => setP({ ...p, timezone: e.target.value })}>
            {[...new Set([p.timezone, ...zones])].map((z) => (
              <option key={z}>{z}</option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t("Warn me before a return window ends")}>
        {(f) => (
          <Select
            {...f}
            value={String(p.reminderDays)}
            onChange={(e) => setP({ ...p, reminderDays: Number(e.target.value) })}
          >
            {[2, 3, 5, 7, 10, 14].map((d) => (
              <option key={d} value={d}>
                {t("{n} days before", { n: d })}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="grid gap-3 sm:col-span-2">
        <FormError>{Object.keys(fields).length ? undefined : error}</FormError>
        <Button type="submit" pending={pending} className="justify-self-start">
          {t("Save")}
        </Button>
      </div>
    </form>
  );
}

const listen = (update: () => void) => {
  window.addEventListener("theme", update);
  return () => window.removeEventListener("theme", update);
};
const read = () => document.documentElement.dataset.theme ?? "system";

const chooseTheme = (next: string) => {
  if (next === "system") {
    delete document.documentElement.dataset.theme;
    localStorage.removeItem("theme");
  } else {
    document.documentElement.dataset.theme = next;
    localStorage.setItem("theme", next);
  }
  window.dispatchEvent(new Event("theme"));
};

const THEMES = [
  ["system", "System"],
  ["light", "Light"],
  ["dark", "Dark"],
] as const;

export function ThemePicker() {
  const t = useT();
  const theme = useSyncExternalStore(listen, read, () => "system");
  return (
    <div role="group" aria-label={t("Appearance")} className="inline-flex gap-1 rounded-lg bg-sunken p-1">
      {THEMES.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={theme === value}
          onClick={() => chooseTheme(value)}
          className={cn(
            "h-9 rounded-md px-4 text-sm",
            theme === value ? "bg-surface font-medium shadow-lift" : "text-muted hover:text-ink",
          )}
        >
          {t(label)}
        </button>
      ))}
    </div>
  );
}

export function EmailReminders({ on, available }: { on: boolean; available: boolean }) {
  const t = useT();
  const { run, pending } = useAction();
  // Shows the new state at once and falls back to the saved one if saving fails.
  const [shown, show] = useOptimistic(on);
  return (
    <label className="flex items-start gap-3">
      <Checkbox
        checked={shown}
        disabled={pending || (!available && !on)}
        onChange={(e) => {
          const next = e.target.checked;
          const save = () => {
            show(next);
            return setEmailReminders(next);
          };
          run(save, {
            success: next ? "Email reminders are on" : "Email reminders are off",
            toastError: true,
          });
        }}
        className="mt-0.5"
      />
      <span className="font-medium">{t("Email me before a return window ends and when a refund takes too long")}</span>
    </label>
  );
}

export function AiConsent({ allowed }: { allowed: boolean }) {
  const t = useT();
  const { run, pending } = useAction();
  const [shown, show] = useOptimistic(allowed);
  return (
    <label className="flex items-start gap-3">
      <Checkbox
        checked={shown}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.checked;
          const save = () => {
            show(next);
            return setAiConsent(next);
          };
          run(save, { success: next ? "AI is on" : "AI is off", toastError: true });
        }}
        className="mt-0.5"
      />
      <span className="font-medium">
        {t("Allow AI processing of my questions, matching records and documents I choose to read")}
      </span>
    </label>
  );
}

export function LanguagePicker() {
  const t = useT();
  const { run, pending } = useAction();
  return (
    <div role="group" aria-label={t("Language")} className="inline-flex gap-1 rounded-lg bg-sunken p-1">
      {(Object.keys(LANGUAGES) as Language[]).map((language) => (
        <button
          key={language}
          type="button"
          lang={language}
          disabled={pending}
          aria-pressed={t.language === language}
          onClick={() => t.language !== language && run(() => setLanguage(language), { toastError: true })}
          className={cn(
            "h-9 rounded-md px-4 text-sm",
            t.language === language ? "bg-surface font-medium shadow-lift" : "text-muted hover:text-ink",
          )}
        >
          {LANGUAGES[language]}
        </button>
      ))}
    </div>
  );
}

export const ExportButton = () => {
  const t = useT();
  return (
    <Button asChild variant="secondary">
      <a href="/api/export" download>
        <Download aria-hidden />
        {t("Download my data")}
      </a>
    </Button>
  );
};

export function SignOutEverywhere() {
  const t = useT();
  return (
    <form action={signOutEverywhere} onSubmit={forgetDrafts}>
      <Button type="submit" variant="secondary">
        {t("Log out on all devices")}
      </Button>
    </form>
  );
}

export function DeleteAccount() {
  const t = useT();
  const { run, pending, error } = useAction();
  const [text, setText] = useState("");
  const word = t("DELETE");
  return (
    <Dialog
      title={t("Delete your account?")}
      description={t("All orders, returns, documents and conversations are deleted for good. This cannot be undone.")}
      trigger={<Button variant="danger">{t("Delete account")}</Button>}
    >
      {() => (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            forgetDrafts();
            run(() => deleteAccount(text));
          }}
        >
          <Field label={t("Type {word} to confirm", { word })}>
            {(p) => <Input {...p} value={text} autoComplete="off" onChange={(e) => setText(e.target.value)} />}
          </Field>
          <FormError>{error}</FormError>
          <Button type="submit" variant="danger" pending={pending} disabled={text.trim() !== word}>
            {t("Delete my account")}
          </Button>
        </form>
      )}
    </Dialog>
  );
}
