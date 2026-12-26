"use client";

import { useT } from "@/i18n/client";
import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Dialog } from "@/components/ui/dialog";
import { Field, FormError, Input, Select } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { WARRANTY_KINDS, WARRANTY_LABELS, type WarrantyKind } from "@/features/documents/kinds";
import { addMonths } from "@/lib/dates";
import { addWarranty, deleteOrder, deleteWarranty, markDelivered } from "../actions";

export function MarkDelivered({ id, orderedOn, today }: { id: string; orderedOn: string; today: string }) {
  const t = useT();
  const { run, pending, error } = useAction();
  const [on, setOn] = useState(today);
  return (
    <Dialog
      title={t("When did it arrive?")}
      description={t("The return window counts from this day.")}
      trigger={<Button>{t("Mark as delivered")}</Button>}
    >
      {(close) => (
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
      )}
    </Dialog>
  );
}

export function OrderMenu({ id, title }: { id: string; title: string }) {
  const t = useT();
  const router = useRouter();
  return (
    <>
      <Button asChild variant="secondary">
        <Link href={`/orders/${id}/edit`}>
          <Pencil aria-hidden />
          {t("Edit")}
        </Link>
      </Button>
      <ConfirmButton
        trigger={
          <Button variant="secondary" size="icon" aria-label={t("Delete order")}>
            <Trash2 aria-hidden />
          </Button>
        }
        title={t("Delete {name}?", { name: title })}
        confirm={t("Delete order")}
        success="Order deleted"
        description={t(
          "This also deletes its deliveries, returns and warranties. Uploaded documents stay in your library.",
        )}
        action={() => deleteOrder(id)}
        onDone={() => router.push("/orders")}
      />
    </>
  );
}

/** Statutory rights and guarantees are separate records. The form explains the difference and suggests an end date. */
export function AddWarranty({
  orderId,
  items,
  start,
}: {
  orderId: string;
  items: { id: string; name: string }[];
  start: string;
}) {
  const t = useT();
  const { run, pending, error, fields } = useAction();
  const suggestion = (kind: WarrantyKind) =>
    addMonths(start, kind === "statutory" || kind === "manufacturer" ? 24 : 12);
  const [w, setW] = useState({
    kind: "statutory" as WarrantyKind,
    itemId: "",
    provider: "",
    startsOn: start,
    endsOn: suggestion("statutory"),
  });
  return (
    <Dialog
      title={t("Add warranty")}
      trigger={
        <Button variant="secondary" size="sm">
          {t("Add warranty")}
        </Button>
      }
    >
      {(close) => (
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
            {t("The end date is a suggestion. Check it against your receipt or the guarantee terms.")}
          </p>
          <FormError>{Object.keys(fields).length ? undefined : error}</FormError>
          <Button type="submit" pending={pending}>
            {t("Save warranty")}
          </Button>
        </form>
      )}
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
