"use client";

import { Check, Copy, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Dialog } from "@/components/ui/dialog";
import { Field, FormError, Input, MoneyInput, Select, Textarea } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import type { Minor } from "@/lib/money";
import { advanceReturn, deleteReturn, updateReturnNotes } from "../actions";
import { RETURN_TRANSITIONS, TRANSITION_ACTIONS, type ReturnStatus } from "../lifecycle";
import { refundMessage, type RefundMessageInput } from "../refund-message";

type Target = Exclude<ReturnStatus, "initiated">;
const QUESTIONS: Record<Target, { title: string; date: string; description?: string }> = {
  shipped: { title: "Sent it back?", date: "Sent on", description: "Keep the receipt until the money has arrived." },
  received: { title: "The shop has it?", date: "Received on" },
  refund_pending: { title: "Refund announced?", date: "Announced on" },
  refunded: {
    title: "Money arrived?",
    date: "Received on",
    description: "The amount is taken off your spending for that purchase.",
  },
  rejected: {
    title: "Return rejected?",
    date: "Rejected on",
    description: "You can reopen it if the shop changes its mind.",
  },
  closed: {
    title: "Close this return?",
    date: "Closed on",
    description: "It stays in your history. This cannot be reopened.",
  },
};

type AdvanceProps = { id: string; today: string; expected: Minor; currency: string; locale: string };

/** Records what happened. With one target it asks only for the details, with several it first asks which one. */
function Advance({
  id,
  targets,
  label,
  primary,
  today,
  expected,
  currency,
  locale,
}: AdvanceProps & { targets: Target[]; label: string; primary?: boolean }) {
  const { run, pending, error } = useAction();
  const [target, setTarget] = useState(targets[0]);
  const [on, setOn] = useState(today);
  const [amount, setAmount] = useState<Minor | null>(expected);
  const [carrier, setCarrier] = useState("DHL");
  const [number, setNumber] = useState("");
  const q = QUESTIONS[target];
  return (
    <Dialog
      title={targets.length > 1 ? "What happened?" : q.title}
      description={targets.length > 1 ? undefined : q.description}
      trigger={<Button variant={primary ? "primary" : "secondary"}>{label}</Button>}
    >
      {(close) => (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () =>
                advanceReturn({
                  id,
                  status: target,
                  on,
                  ...(target === "refunded" ? { receivedMinor: amount ?? -1 } : {}),
                  ...(target === "shipped" && number.trim() ? { carrier, trackingNumber: number } : {}),
                }),
              { success: "Return updated", onSuccess: close },
            );
          }}
        >
          {targets.length > 1 && (
            <Field label="Update" hint={q.description}>
              {(p) => (
                <Select {...p} value={target} onChange={(e) => setTarget(e.target.value as Target)}>
                  {targets.map((t) => (
                    <option key={t} value={t}>
                      {TRANSITION_ACTIONS[t]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <Field label={q.date}>
            {(p) => (
              <Input {...p} type="date" max={today} value={on} onChange={(e) => setOn(e.target.value)} required />
            )}
          </Field>
          {target === "refunded" && (
            <Field label="Amount received">
              {(p) => <MoneyInput {...p} value={amount} currency={currency} locale={locale} onValue={setAmount} />}
            </Field>
          )}
          {target === "shipped" && (
            <div className="grid gap-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <Field label="Carrier">
                {(p) => (
                  <Select {...p} value={carrier} onChange={(e) => setCarrier(e.target.value)}>
                    {["DHL", "Hermes", "DPD", "GLS", "UPS", "Other"].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Tracking number" optional>
                {(p) => (
                  <Input
                    {...p}
                    value={number}
                    maxLength={60}
                    autoComplete="off"
                    onChange={(e) => setNumber(e.target.value)}
                  />
                )}
              </Field>
            </div>
          )}
          <FormError>{error}</FormError>
          <Button type="submit" pending={pending}>
            Save
          </Button>
        </form>
      )}
    </Dialog>
  );
}

export function ReturnActions({ status, ...rest }: AdvanceProps & { status: ReturnStatus }) {
  const main: Target = status === "initiated" ? "shipped" : status === "rejected" ? "refund_pending" : "refunded";
  // A finished refund can technically be closed, but that would change nothing for the user.
  const targets = status === "refunded" ? [] : RETURN_TRANSITIONS[status].filter((t): t is Target => t !== "initiated");
  const others = targets.filter((t) => t !== main);
  if (targets.length === 0) return null;
  return (
    <>
      <Advance
        key={`${status}-main`}
        targets={[main]}
        label={status === "rejected" ? "Shop agreed after all" : TRANSITION_ACTIONS[main]}
        primary
        {...rest}
      />
      {others.length > 0 && (
        <Advance
          key={`${status}-other`}
          targets={others}
          label={others.length === 1 ? TRANSITION_ACTIONS[others[0]] : "Something else happened"}
          {...rest}
        />
      )}
    </>
  );
}

export function RefundReminder({ facts, german }: { facts: RefundMessageInput; german: boolean }) {
  const [language, setLanguage] = useState<"de" | "en">(german ? "de" : "en");
  const [copied, setCopied] = useState(false);
  const text = refundMessage(facts, language);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Copying is blocked. Select the text and copy it yourself.");
    }
  };
  return (
    <Dialog
      title="Ask the shop about your refund"
      description="Copy this into the shop's contact form or an email."
      trigger={<Button variant="secondary">Write to the shop</Button>}
      className="sm:max-w-lg"
    >
      {() => (
        <div className="grid gap-4">
          <Field label="Language">
            {(p) => (
              <Select
                {...p}
                className="w-40"
                value={language}
                onChange={(e) => setLanguage(e.target.value as "de" | "en")}
              >
                <option value="de">German</option>
                <option value="en">English</option>
              </Select>
            )}
          </Field>
          <Textarea aria-label="Message" readOnly value={text} rows={12} lang={language} />
          <Button onClick={copy}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? "Copied" : "Copy message"}
          </Button>
        </div>
      )}
    </Dialog>
  );
}

export function ReturnNotes({ id, notes }: { id: string; notes: string }) {
  const { run, pending, error } = useAction();
  const [value, setValue] = useState(notes);
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateReturnNotes(id, value), { success: "Note saved" });
      }}
    >
      <Field label="Notes">
        {(p) => (
          <Textarea
            {...p}
            value={value}
            maxLength={4000}
            placeholder="Return number, who you talked to, what the shop promised"
            onChange={(e) => setValue(e.target.value)}
          />
        )}
      </Field>
      <FormError>{error}</FormError>
      <Button
        type="submit"
        variant="secondary"
        size="sm"
        className="justify-self-start"
        pending={pending}
        disabled={value === notes}
      >
        Save note
      </Button>
    </form>
  );
}

export function DeleteReturn({ id }: { id: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      trigger={
        <Button variant="quiet" size="sm">
          <Trash2 aria-hidden />
          Delete return
        </Button>
      }
      title="Delete this return?"
      description="Its history and refund entry are deleted too. The order stays."
      confirm="Delete return"
      success="Return deleted"
      action={() => deleteReturn(id)}
      onDone={() => router.push("/returns")}
    />
  );
}
