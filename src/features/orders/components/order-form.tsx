"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, MoneyInput, Select, unreadableAmount } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { applyCapture, type Sources } from "@/features/capture/apply";
import { CaptureBox, type Reading } from "@/features/capture/components/capture-box";
import { readFileText } from "@/features/capture/read-file";
import { checkFile, uploadFile } from "@/features/documents/upload-file";
import { useT } from "@/i18n/client";
import type { PlainMessage } from "@/i18n/translate";
import { done } from "@/lib/action-result";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { saveOrder } from "../actions";
import { draftPlace, dropDraft, keepDraft, readDraft } from "../draft";
import { countsFromOrder, findShop, previewReturn, type Shop } from "../estimate";
import { ARRIVALS, arrivalDay, productSum, toInput, type Arrival, type FormState } from "../form-state";
import { ORDER_LABELS } from "../status";
import { Choice } from "./form-choice";
import { ItemLines, type Category } from "./form-items";
import { isInside, MoreFields, OrderDate } from "./form-more";
import { ShopField } from "./form-shop";

const ARRIVAL_LABELS: Record<Arrival, PlainMessage> = {
  today: "Today",
  yesterday: "Yesterday",
  before_yesterday: "2 days ago",
  other: "Another day",
  not_yet: "Not yet",
};
export function OrderForm({
  start,
  order,
  document: attached,
  filledFrom,
  mail,
  shops,
  recent = [],
  categories,
  account,
}: {
  start: FormState;
  /** Set when a saved order is changed. */
  order?: { id: string; updatedAt: string };
  /** An uploaded document the new order belongs to. Its text is read when nothing was read before. */
  document?: { id: string; title: string; readable: boolean };
  filledFrom?: string;
  /** The waiting email the form was filled in from. */
  mail?: { id: string; from: string | null };
  shops: (Shop & { website: string | null })[];
  recent?: string[];
  categories: Category[];
  account: { id: string; locale: string; today: string; country: string; reminderDays: number };
}) {
  const t = useT();
  const router = useRouter();
  const { run, pending, error, fields } = useAction();
  const element = useRef<HTMLFormElement>(null);
  const place = draftPlace({ id: order?.id, updatedAt: order?.updatedAt, documentId: attached?.id, mailId: mail?.id });

  const [{ form, sources }, setState] = useState<{ form: FormState; sources: Sources }>({ form: start, sources: {} });
  const [requestId, setRequestId] = useState<string>();
  const [restored, setRestored] = useState<{ fileName?: string } | null>(null);
  const [more, setMore] = useState(Boolean(order || filledFrom || mail));
  const [unreadable, setUnreadable] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  const touched = useRef(false);
  const saved = useRef(false);

  /** Changes made by the person. A found value they change is theirs from then on. */
  const set = (change: Partial<FormState>) => {
    touched.current = true;
    setUnreadable(false);
    setState((now) => ({
      form: { ...now.form, ...change },
      sources: Object.fromEntries(Object.entries(now.sources).filter(([key]) => !(key in change))),
    }));
  };

  const read = async (text: string) => {
    const { foundAnything, readPurchase } = await import("@/features/capture/parse");
    const capture = readPurchase(text, { shops, today: account.today, currency: start.currency });
    if (!foundAnything(capture))
      return setReading({
        tone: "nothing",
        text: "Nothing certain was found in it. Enter the details yourself.",
        unclear: capture.unclear,
      });
    touched.current = true;
    setState((now) => applyCapture(now.form, now.sources, capture, categories));
    if (capture.orderNumber || capture.orderedOn || capture.shipping || capture.discount || capture.items.length)
      setMore(true);
    setReading({
      tone: "found",
      text: "Filled in what is clear. Compare the marked fields before you save.",
      unclear: capture.unclear,
    });
  };

  const readFrom = async (load: () => Promise<Blob>) => {
    setBusy(true);
    setReading(null);
    try {
      const result = await readFileText(await load());
      if ("text" in result) await read(result.text);
      else setReading({ tone: "nothing", text: result.problem, unclear: [] });
    } catch {
      setReading({ tone: "nothing", text: "The file could not be opened. Try again.", unclear: [] });
    }
    setBusy(false);
  };

  const chooseFile = async (chosen: File | null) => {
    setFileError(undefined);
    setReading(null);
    setFile(null);
    if (!chosen) return;
    const checked = await checkFile(chosen);
    if ("error" in checked) return setFileError(checked.error);
    setFile(chosen);
    await readFrom(async () => chosen);
  };

  // What was typed before comes back. It can only be read in the browser, so it follows right after the first picture.
  const begin = useEffectEvent(() => {
    const draft = readDraft(localStorage, account.id, place);
    setRequestId(draft?.requestId ?? crypto.randomUUID());
    if (draft && !touched.current) {
      setState({ form: draft.form, sources: draft.found });
      setRestored({ fileName: draft.fileName });
      if (draft.form.orderNumber || draft.form.notes || draft.form.returnDeadline) setMore(true);
    } else if (attached?.readable)
      void readFrom(async () => {
        const response = await fetch(`/api/documents/${attached.id}/file`);
        if (!response.ok) throw new Error("not available");
        return response.blob();
      });
  });
  useEffect(() => {
    const timer = setTimeout(() => begin(), 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (requestId && touched.current && !saved.current)
      keepDraft(localStorage, account.id, place, { form, found: sources, requestId, fileName: file?.name });
  }, [form, sources, file, requestId, account.id, place]);

  const discard = () => {
    dropDraft(localStorage, account.id, place);
    touched.current = false;
    setState({ form: start, sources: {} });
    setRequestId(crypto.randomUUID());
    setRestored(null);
    setReading(null);
    setFile(null);
  };

  useEffect(() => {
    if (Object.keys(fields).length) element.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [fields]);

  const shop = findShop(shops, form.retailerName);
  const askBusiness = shop?.sellers === "mixed";
  const waiting = form.arrival === "not_yet";
  // Needed for the return date, so it is asked up here instead of behind "Add more".
  const orderDateAbove = waiting || (form.arrival !== null && countsFromOrder(shop));
  const sum = productSum(form);
  const total = form.total ?? sum;
  const differs = form.total !== null && sum !== null && form.total !== sum;
  const status = form.arrival === null ? null : waiting ? form.status : "delivered";
  const preview = status
    ? previewReturn(
        {
          shop,
          shopName: form.retailerName,
          status,
          orderedOn: form.orderedOn || null,
          deliveredOn: waiting ? null : form.deliveredOn || null,
          returnDeadline: form.returnDeadline || null,
          fromBusiness: form.fromBusiness,
        },
        {
          today: account.today,
          country: account.country,
          reminderDays: account.reminderDays,
          locale: account.locale,
          t,
        },
      )
    : null;
  const note = (key: keyof Sources) =>
    // The usual currency needs no proof.
    sources[key] && !(key === "currency" && form.currency === start.currency) ? (
      <span className="block rounded-sm bg-accent-soft px-2 py-1 text-ink">
        {t("Found:")} <q className="break-words whitespace-pre-line">{sources[key]}</q>
      </span>
    ) : undefined;

  const submit = () => {
    const bad = unreadableAmount(element.current);
    setUnreadable(Boolean(bad));
    if (bad) {
      // It may stand in the closed part.
      if (bad.closest("details:not([open])")) flushSync(() => setMore(true));
      return bad.focus();
    }
    const input = toInput(form, {
      askBusiness,
      hasFile: Boolean(file && Object.keys(sources).length),
      documentId: attached?.id,
      mailId: mail?.id,
      requestId: order ? undefined : requestId,
      seenUpdatedAt: order?.updatedAt,
    });
    run(
      async () => {
        const result = await saveOrder(input, order?.id);
        if (!result.ok) return result;
        saved.current = true;
        dropDraft(localStorage, account.id, place);
        if (!file) return result;
        const sent = await uploadFile(file, { kind: "invoice", orderId: result.data.id }).catch(() => null);
        if (sent?.ok) return result;
        return done({
          ...result.data,
          warnings: [
            ...result.data.warnings,
            "The order is saved, the file is not. Upload it again on this page." as const,
          ],
        });
      },
      {
        success: order ? "Changes saved" : undefined,
        onSuccess: ({ id, warnings }) => {
          if (!order)
            toast.success(preview?.deadline ? t("Saved. {deadline}", { deadline: preview.text }) : t("Order added"));
          if (warnings.length) toast.warning(warnings.map((w) => t.known(w)).join(" "), { duration: 10_000 });
          router.push(`/orders/${id}`);
        },
      },
    );
  };

  return (
    <form
      ref={element}
      noValidate
      // The bar at the bottom of a phone must never cover the field in use.
      className="grid max-w-[35rem] gap-6 **:scroll-mb-44 lg:**:scroll-mb-8"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending) submit();
      }}
    >
      {restored && (
        <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-md bg-sunken py-1.5 pr-1.5 pl-3.5 text-sm">
          {t("Your draft is still here.")}
          <Button variant="quiet" size="sm" onClick={discard}>
            {t("Discard draft")}
          </Button>
        </p>
      )}
      {filledFrom && (
        <p className="rounded-md bg-accent-soft px-3.5 py-2.5 text-sm">
          {t("Filled in from {document}. Compare it with the document before you save.", { document: filledFrom })}
        </p>
      )}
      {mail && (
        <p className="rounded-md bg-accent-soft px-3.5 py-2.5 text-sm">
          {mail.from
            ? t("Filled in from an email by {sender}. Add what is missing.", { sender: mail.from })
            : t("Filled in from an email you passed on. Add what is missing.")}
        </p>
      )}
      {!order && !mail && (
        <CaptureBox
          file={file}
          attached={attached}
          reading={reading}
          busy={busy}
          error={fileError}
          lostFile={restored?.fileName}
          onFile={(chosen) => void chooseFile(chosen)}
          onText={(text) => void read(text)}
        />
      )}
      <ShopField
        value={form.retailerName}
        shops={shops}
        recent={recent}
        error={fields.retailerName}
        hint={note("retailerName")}
        onChange={(retailerName) => set({ retailerName })}
      />
      {askBusiness && (
        <Choice
          label={t("Did you buy from a business?")}
          hint={t("There is no right of withdrawal with private sellers.")}
          options={[
            { value: "yes", label: t("Yes, a business") },
            { value: "no", label: t("No, private") },
          ]}
          value={form.fromBusiness === null ? null : form.fromBusiness ? "yes" : "no"}
          onChange={(value) => set({ fromBusiness: value === "yes" })}
        />
      )}
      <div className="grid gap-3">
        <Choice
          label={t("Has it arrived?")}
          error={fields.status}
          options={ARRIVALS.map((value) => ({ value, label: t(ARRIVAL_LABELS[value]) }))}
          value={form.arrival}
          onChange={(arrival) =>
            set({
              arrival,
              // Another day keeps what was there, so it can be corrected instead of typed again.
              deliveredOn: arrival === "other" ? form.deliveredOn : arrivalDay(arrival, account.today),
            })
          }
        />
        {form.arrival === "other" && (
          <Field label={t("Delivered on")} error={fields.deliveredOn} className="animate-rise sm:max-w-60">
            {(p) => (
              <Input
                {...p}
                type="date"
                min="2000-01-01"
                max={account.today}
                value={form.deliveredOn}
                onChange={(e) => set({ deliveredOn: e.target.value })}
              />
            )}
          </Field>
        )}
        {orderDateAbove && (
          <div className="animate-rise sm:max-w-60">
            <OrderDate
              form={form}
              set={set}
              error={fields.orderedOn}
              today={account.today}
              optional={!waiting}
              hint={
                note("orderedOn") ??
                (waiting ? undefined : t("{shop} counts the days from the order.", { shop: form.retailerName.trim() }))
              }
            />
          </div>
        )}
        {order && waiting && (
          <Field label={t("Status")} className="animate-rise sm:max-w-60">
            {(p) => (
              <Select
                {...p}
                value={form.status}
                onChange={(e) => set({ status: e.target.value as FormState["status"] })}
              >
                {(["ordered", "shipped", "cancelled"] as const).map((s) => (
                  <option key={s} value={s}>
                    {t(ORDER_LABELS[s])}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
      </div>
      <ItemLines
        items={form.items}
        categories={categories}
        fields={fields}
        hint={note("items") && <div className="text-xs">{note("items")}</div>}
        onChange={(items) => set({ items })}
      />
      <Field
        label={t("You paid")}
        error={fields.totalMinor}
        className="sm:max-w-60"
        hint={
          differs ? (
            <>
              {t("Products add up to {amount}.", { amount: formatMoney(sum!, form.currency, account.locale) })}{" "}
              <button type="button" className="underline underline-offset-2" onClick={() => set({ total: null })}>
                {t("Use that")}
              </button>
            </>
          ) : (
            (note("total") ?? t("The whole amount, with shipping."))
          )
        }
      >
        {(p) => (
          <MoneyInput
            {...p}
            key={form.currency}
            className="h-11"
            value={total}
            currency={form.currency}
            locale={account.locale}
            onValue={(value) => set({ total: value })}
          />
        )}
      </Field>

      <div aria-live="polite" className="empty:hidden">
        {preview && (
          <div
            className={cn(
              "border-l-4 py-0.5 pl-3.5",
              { accent: "border-accent", warning: "border-warning", muted: "border-control" }[preview.tone],
            )}
          >
            <p className="font-medium">{preview.text}</p>
            {preview.reason && <p className="text-sm text-muted">{preview.reason}</p>}
          </div>
        )}
      </div>

      <MoreFields
        form={form}
        set={set}
        fields={fields}
        categories={categories}
        locale={account.locale}
        today={account.today}
        open={more || isInside(fields)}
        onToggle={setMore}
        askOrderDate={!orderDateAbove}
        withParcel={!order && form.status !== "cancelled"}
        note={note}
      />

      <div
        data-form-bar=""
        className="sticky bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-10 -mx-1 grid gap-3 rounded-xl bg-surface p-2 shadow-float lg:static lg:mx-0 lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none"
      >
        <FormError>{unreadable ? t("An amount can't be read. Nothing was saved yet.") : error}</FormError>
        <div className="flex gap-2">
          <Button type="submit" pending={pending} className="h-12 flex-1 lg:h-10 lg:flex-none">
            {order ? t("Save changes") : t("Add order")}
          </Button>
          <Button asChild variant="quiet" className="h-12 max-sm:px-2 lg:h-10">
            <Link href={order ? `/orders/${order.id}` : "/orders"}>{t("Cancel")}</Link>
          </Button>
        </div>
      </div>
    </form>
  );
}
