"use client";

import { useT } from "@/i18n/client";
import type { PlainMessage } from "@/i18n/translate";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormError, Input, MoneyInput, Select, Textarea } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { MoreMenu } from "@/features/orders/components/more-menu";
import { formatMoney, type Minor } from "@/lib/money";
import { advanceReturn, deleteReturn, recordRefund, rememberMessage, updateReturnNotes } from "../actions";
import { LETTER_PLACE, RETURN_TRANSITIONS, TRANSITION_ACTIONS, type ReturnStatus } from "../lifecycle";
import type { ReturnSituation } from "../reading";
import { Letter, type LetterProps } from "./letter";

/** Money has its own form, because it can arrive in parts. */
type Target = Exclude<ReturnStatus, "initiated" | "refunded">;
const QUESTIONS: Record<Target, { title: PlainMessage; date: PlainMessage; description?: PlainMessage }> = {
  shipped: {
    title: "Sent it back?",
    date: "Sent on",
    description: "Keep the proof of postage until the money has arrived.",
  },
  received: { title: "Has the shop received it?", date: "Received on" },
  refund_pending: { title: "Refund announced?", date: "Announced on" },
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

type Shared = { id: string; today: string; currency: string; locale: string };

function StepForm({ id, targets, today, close }: Shared & { targets: Target[]; close: () => void }) {
  const t = useT();
  const { run, pending, error, fields } = useAction();
  const [target, setTarget] = useState(targets[0]!);
  const [on, setOn] = useState(today);
  const [carrier, setCarrier] = useState("");
  const [number, setNumber] = useState("");
  const q = QUESTIONS[target];
  return (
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
              ...(target === "shipped" ? { carrier, trackingNumber: number } : {}),
            }),
          { success: "Return updated", onSuccess: close },
        );
      }}
    >
      {targets.length > 1 && (
        <Field label={t("New status")} hint={q.description && t(q.description)}>
          {(p) => (
            <Select {...p} value={target} onChange={(e) => setTarget(e.target.value as Target)}>
              {targets.map((next) => (
                <option key={next} value={next}>
                  {t(TRANSITION_ACTIONS[next])}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <Field label={t(q.date)} error={fields.on}>
        {(p) => <Input {...p} type="date" max={today} value={on} onChange={(e) => setOn(e.target.value)} required />}
      </Field>
      {target === "shipped" && (
        <div className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
          <Field label={t("Carrier")} optional>
            {(p) => (
              <Select {...p} value={carrier} onChange={(e) => setCarrier(e.target.value)}>
                <option value="">{t("Not given")}</option>
                {["DHL", "Hermes", "DPD", "GLS", "UPS", "Other"].map((c) => (
                  <option key={c} value={c}>
                    {t.known(c)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t("Tracking number")} optional>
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
      <FormError>{Object.keys(fields).length ? undefined : error}</FormError>
      <Button type="submit" pending={pending}>
        {t("Save")}
      </Button>
    </form>
  );
}

/** Records what happened. With one target it asks only for the details, with several it first asks which one. */
export function Step({
  targets,
  label,
  variant,
  ...shared
}: Shared & { targets: Target[]; label: string; variant?: "primary" | "secondary" | "quiet" }) {
  const t = useT();
  const q = QUESTIONS[targets[0]!];
  return (
    <Dialog
      title={targets.length > 1 ? t("What happened?") : t(q.title)}
      description={targets.length > 1 || !q.description ? undefined : t(q.description)}
      trigger={<Button variant={variant}>{label}</Button>}
    >
      {(close) => <StepForm {...shared} targets={targets} close={close} />}
    </Dialog>
  );
}

type Refund = { expectedMinor: Minor; receivedMinor: Minor };
type MoneyProps = Shared & {
  refund: Refund;
  paidMinor: Minor;
  /** add: another payment on top of what is there. correct: the amount that was typed is wrong. */
  mode: "add" | "correct";
  onAskForRest: () => void;
};

function MoneyForm({
  id,
  today,
  currency,
  locale,
  refund,
  paidMinor,
  mode,
  onAskForRest,
  close,
}: MoneyProps & { close: () => void }) {
  const t = useT();
  const { run, pending, error, fields } = useAction();
  const before = mode === "add" ? refund.receivedMinor : 0;
  const [amount, setAmount] = useState<Minor | null>(
    mode === "add" ? Math.max(0, refund.expectedMinor - before) : refund.receivedMinor,
  );
  const [on, setOn] = useState(today);
  const [sure, setSure] = useState(false);
  const [empty, setEmpty] = useState(false);
  const total = before + (amount ?? 0);
  const missing = refund.expectedMinor - total;
  const money = (minor: Minor) => formatMoney(minor, currency, locale);
  const tooMuch = total > paidMinor;
  const save = (restOpen: boolean) => {
    if (amount === null) return setEmpty(true);
    if (tooMuch && !sure) return setSure(true);
    run(() => recordRefund({ id, receivedMinor: total, on, restOpen }), {
      success: "Return updated",
      onSuccess: () => {
        close();
        if (restOpen) onAskForRest();
      },
    });
  };
  const isShort = amount !== null && missing > 0;
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save(isShort);
      }}
    >
      <Field
        label={mode === "add" ? t("Amount received") : t("Received in total")}
        error={empty ? "Enter an amount." : fields.receivedMinor}
      >
        {(p) => (
          <MoneyInput
            {...p}
            value={amount}
            currency={currency}
            locale={locale}
            onValue={(v) => {
              setAmount(v);
              setSure(false);
              setEmpty(false);
            }}
          />
        )}
      </Field>
      <Field label={t("Received on")} error={fields.on}>
        {(p) => <Input {...p} type="date" max={today} value={on} onChange={(e) => setOn(e.target.value)} required />}
      </Field>
      <div aria-live="polite" className="empty:hidden">
        {tooMuch && sure ? (
          <p className="rounded-md bg-warning-soft px-3 py-2 text-sm">
            {t("That is more than you paid. Is that right?")}
          </p>
        ) : (
          isShort && (
            <p className="rounded-md bg-warning-soft px-3 py-2 text-sm">
              {t("{amount} less than expected. What do you want to do?", { amount: money(missing) })}
            </p>
          )
        )}
      </div>
      <FormError>{Object.keys(fields).length ? undefined : error}</FormError>
      {isShort ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <Button type="submit" pending={pending}>
            {t("Ask for the rest")}
          </Button>
          <Button variant="secondary" pending={pending} onClick={() => save(false)}>
            {t("That is fine")}
          </Button>
        </div>
      ) : (
        <Button type="submit" pending={pending}>
          {tooMuch && sure ? t("Yes, save it") : t("Save")}
        </Button>
      )}
    </form>
  );
}

export function Money({
  label,
  variant,
  ...props
}: MoneyProps & { label: string; variant?: "primary" | "secondary" | "quiet" }) {
  const t = useT();
  return (
    <Dialog
      title={props.mode === "add" ? t("Money arrived?") : t("Change amount")}
      description={t("The amount is taken off your spending for that purchase.")}
      trigger={<Button variant={variant}>{label}</Button>}
    >
      {(close) => <MoneyForm {...props} close={close} />}
    </Dialog>
  );
}

function DeclaredForm({ id, today, close }: { id: string; today: string; close: () => void }) {
  const t = useT();
  const { run, pending, error, fields } = useAction();
  const [on, setOn] = useState(today);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => rememberMessage(id, "withdrawal", on), { success: "Return updated", onSuccess: close });
      }}
    >
      <Field label={t("Told the shop on")} error={fields.on}>
        {(p) => <Input {...p} type="date" max={today} value={on} onChange={(e) => setOn(e.target.value)} required />}
      </Field>
      <FormError>{Object.keys(fields).length ? undefined : error}</FormError>
      <Button type="submit" pending={pending}>
        {t("Save")}
      </Button>
    </form>
  );
}

/** Opens the letter in its place further down on the page, and brings it into view. */
function Below({ children }: { children: ReactNode }) {
  const place = useSyncExternalStore(
    () => () => {},
    () => document.getElementById(LETTER_PLACE),
    () => null,
  );
  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frame = requestAnimationFrame(() => place?.scrollIntoView({ behavior: calm ? "auto" : "smooth" }));
    return () => cancelAnimationFrame(frame);
  }, [place]);
  return place && createPortal(children, place);
}

/** One main button per situation, a second one where it makes sense, everything else behind a quiet one. */
export function ReturnActions({
  situation,
  status,
  refund,
  paidMinor,
  letter,
  writeNow,
  ...shared
}: Shared & {
  situation: ReturnSituation;
  status: ReturnStatus;
  refund: Refund;
  paidMinor: Minor;
  letter: LetterProps | null;
  /** The page was opened to write to the shop. */
  writeNow: boolean;
}) {
  const t = useT();
  const [writing, setWriting] = useState(writeNow);
  if (situation === "closed") return null;

  const writesFirst = situation === "declare" || situation === "late" || situation === "short";
  const write = letter && (
    <Button
      variant={writesFirst ? "primary" : "secondary"}
      aria-expanded={writing}
      aria-controls={LETTER_PLACE}
      onClick={() => setWriting(!writing)}
    >
      {t("Write to the shop")}
    </Button>
  );
  const moneyProps = { ...shared, refund, paidMinor, onAskForRest: () => setWriting(true) };
  const waits = ["waiting", "asked", "late", "short"].includes(situation);
  const main: Target | null = status === "initiated" ? "shipped" : status === "rejected" ? "refund_pending" : null;
  const others =
    status === "refunded"
      ? []
      : RETURN_TRANSITIONS[status].filter((s): s is Target => s !== "initiated" && s !== "refunded" && s !== main);

  return (
    <>
      <div className="flex flex-wrap gap-2 max-sm:[&>*]:grow">
        {writesFirst && write}
        {situation === "declare" && (
          <Dialog
            title={t("When did you tell the shop?")}
            description={t("From that day you have 14 days to post the parcel.")}
            trigger={<Button variant="secondary">{t("Already told the shop")}</Button>}
          >
            {(close) => <DeclaredForm id={shared.id} today={shared.today} close={close} />}
          </Dialog>
        )}
        {main && (
          <Step
            key={status}
            targets={[main]}
            label={status === "rejected" ? t("Shop agreed after all") : t(TRANSITION_ACTIONS[main])}
            variant={writesFirst ? "quiet" : "primary"}
            {...shared}
          />
        )}
        {waits && (
          <Money
            {...moneyProps}
            mode="add"
            label={refund.receivedMinor > 0 ? t("The rest arrived") : t("Money arrived")}
            variant={writesFirst ? "secondary" : "primary"}
          />
        )}
        {!writesFirst && write}
        {(situation === "refunded" || refund.receivedMinor > 0) && (
          <Money {...moneyProps} mode="correct" label={t("Change amount")} variant="quiet" />
        )}
        {others.length > 0 && (
          <Step
            key={`${status}-other`}
            targets={others}
            label={others.length === 1 ? t(TRANSITION_ACTIONS[others[0]!]) : t("Something else happened")}
            variant="quiet"
            {...shared}
          />
        )}
      </div>
      {letter && writing && (
        <Below>
          <Letter key={letter.kind} {...letter} />
        </Below>
      )}
    </>
  );
}

export function ReturnNotes({ id, notes }: { id: string; notes: string }) {
  const t = useT();
  const { run, pending, error } = useAction();
  const [value, setValue] = useState(notes);
  // What is typed while a note is being saved stays, and is then a change of its own.
  const [saved, setSaved] = useState(notes);
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (value === saved || pending) return;
        run(() => updateReturnNotes(id, value), { success: "Note saved", onSuccess: () => setSaved(value) });
      }}
    >
      <Field label={t("Notes")}>
        {(p) => (
          <Textarea
            {...p}
            value={value}
            maxLength={4000}
            placeholder={t("Return number, who you talked to, what the shop promised")}
            onChange={(e) => setValue(e.target.value)}
          />
        )}
      </Field>
      <FormError>{error}</FormError>
      <Button
        type="submit"
        variant="secondary"
        size="sm"
        className="justify-self-start aria-disabled:opacity-55"
        // Not disabled: a disabled button loses the keyboard focus right after saving.
        aria-disabled={value === saved || pending}
        aria-busy={pending || undefined}
      >
        {t("Save note")}
      </Button>
    </form>
  );
}

export function ReturnMenu({ id }: { id: string }) {
  const t = useT();
  return (
    <MoreMenu
      remove={{
        label: t("Delete return"),
        title: t("Delete this return?"),
        description: t("Its history and refund entry are deleted too. The order stays."),
        success: "Return deleted",
        action: () => deleteReturn(id),
        then: "/returns",
      }}
    />
  );
}
