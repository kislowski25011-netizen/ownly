"use client";

import { Download } from "lucide-react";
import { useOptimistic, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, FormError, Input, Select } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { CURRENCIES } from "@/lib/money";
import { cn } from "@/lib/utils";
import { setEmailReminders } from "@/features/reminders/actions";
import { deleteAccount, saveProfile, setAiConsent } from "../actions";
import { COUNTRIES } from "../options";

type Profile = {
  displayName: string;
  country: string;
  locale: string;
  currency: (typeof CURRENCIES)[number];
  timezone: string;
  reminderDays: number;
};

export function ProfileForm({ profile }: { profile: Profile }) {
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
      <Field label="First name" optional error={fields.displayName}>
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
      <Field label="Country" hint="Decides which return rules are assumed.">
        {(f) => (
          <Select
            {...f}
            value={p.country}
            onChange={(e) =>
              setP({ ...p, country: e.target.value, locale: COUNTRIES.find((c) => c.code === e.target.value)!.locale })
            }
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Main currency" hint="Spending totals use this one.">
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
      <Field label="Time zone">
        {(f) => (
          <Select {...f} value={p.timezone} onChange={(e) => setP({ ...p, timezone: e.target.value })}>
            {[...new Set([p.timezone, ...zones])].map((z) => (
              <option key={z}>{z}</option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Warn me before a return window ends">
        {(f) => (
          <Select
            {...f}
            value={String(p.reminderDays)}
            onChange={(e) => setP({ ...p, reminderDays: Number(e.target.value) })}
          >
            {[2, 3, 5, 7, 10, 14].map((d) => (
              <option key={d} value={d}>
                {d} days before
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="grid gap-3 sm:col-span-2">
        <FormError>{Object.keys(fields).length ? undefined : error}</FormError>
        <Button type="submit" pending={pending} className="justify-self-start">
          Save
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

export function ThemePicker() {
  const theme = useSyncExternalStore(listen, read, () => "system");
  return (
    <div role="group" aria-label="Appearance" className="inline-flex gap-1 rounded-lg bg-sunken p-1">
      {(["system", "light", "dark"] as const).map((t) => (
        <button
          key={t}
          type="button"
          aria-pressed={theme === t}
          onClick={() => chooseTheme(t)}
          className={cn(
            "h-9 rounded-md px-4 text-sm capitalize",
            theme === t ? "bg-surface font-medium shadow-lift" : "text-muted hover:text-ink",
          )}
        >
          {t}
        </button>
      ))}
    </div>
  );
}

export function EmailReminders({ on, available }: { on: boolean; available: boolean }) {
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
      <span className="font-medium">Email me before a return window ends and when a refund takes too long</span>
    </label>
  );
}

export function AiConsent({ allowed }: { allowed: boolean }) {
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
        Allow AI processing of my questions, matching records and documents I choose to read
      </span>
    </label>
  );
}

export const ExportButton = () => (
  <Button asChild variant="secondary">
    <a href="/api/export" download>
      <Download aria-hidden />
      Download my data
    </a>
  </Button>
);

export function DeleteAccount() {
  const { run, pending, error } = useAction();
  const [text, setText] = useState("");
  return (
    <Dialog
      title="Delete your account?"
      description="All orders, returns, documents and conversations are deleted for good. This cannot be undone."
      trigger={<Button variant="danger">Delete account</Button>}
    >
      {() => (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => deleteAccount(text));
          }}
        >
          <Field label="Type DELETE to confirm">
            {(p) => <Input {...p} value={text} autoComplete="off" onChange={(e) => setText(e.target.value)} />}
          </Field>
          <FormError>{error}</FormError>
          <Button type="submit" variant="danger" pending={pending} disabled={text !== "DELETE"}>
            Delete my account
          </Button>
        </form>
      )}
    </Dialog>
  );
}
