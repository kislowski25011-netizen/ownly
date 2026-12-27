"use client";

import { useT } from "@/i18n/client";
import { Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/dialog";
import { Field, FormError, Input, Select } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { deleteDocument, readDocument, updateDocument } from "../actions";
import { DOCUMENT_KINDS, DOCUMENT_LABELS, type DocumentKind } from "../kinds";

export function DocumentDetails({
  id,
  title,
  kind,
  orderId,
  itemId,
  orders,
}: {
  id: string;
  title: string;
  kind: DocumentKind;
  orderId: string;
  itemId: string;
  orders: { id: string; label: string; items: { id: string; name: string }[] }[];
}) {
  const t = useT();
  const { run, pending, error, fields } = useAction();
  const [d, setD] = useState({ title, kind, target: `${orderId}|${itemId}` });
  const changed = d.title !== title || d.kind !== kind || d.target !== `${orderId}|${itemId}`;
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const [order, item] = d.target.split("|");
        run(() => updateDocument({ id, title: d.title, kind: d.kind, orderId: order, itemId: item }), {
          success: "Document saved",
        });
      }}
    >
      <Field label={t("Name")} error={fields.title}>
        {(p) => (
          <Input
            {...p}
            value={d.title}
            maxLength={160}
            onChange={(e) => setD({ ...d, title: e.target.value })}
            required
          />
        )}
      </Field>
      <Field label={t("Type")}>
        {(p) => (
          <Select {...p} value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value as DocumentKind })}>
            {DOCUMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(DOCUMENT_LABELS[k])}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t("Belongs to")}>
        {(p) => (
          <Select {...p} value={d.target} onChange={(e) => setD({ ...d, target: e.target.value })}>
            <option value="|">{t("No order")}</option>
            {orders.map((o) =>
              o.items.length > 1 ? (
                <optgroup key={o.id} label={o.label}>
                  <option value={`${o.id}|`}>{t("Whole order")}</option>
                  {o.items.map((i) => (
                    <option key={i.id} value={`${o.id}|${i.id}`}>
                      {i.name}
                    </option>
                  ))}
                </optgroup>
              ) : (
                <option key={o.id} value={`${o.id}|`}>
                  {o.label}
                </option>
              ),
            )}
          </Select>
        )}
      </Field>
      <FormError>{Object.keys(fields).length ? undefined : error}</FormError>
      <Button type="submit" variant="secondary" className="justify-self-start" pending={pending} disabled={!changed}>
        {t("Save")}
      </Button>
    </form>
  );
}

/** Ways from a file to an order. A PDF can be read on the device, everything else needs AI or typing. */
export function ReadDocument({
  id,
  state,
  readable,
}: {
  id: string;
  state: "ready" | "no-consent" | "not-configured";
  readable: boolean;
}) {
  const t = useT();
  const { run, pending, error } = useAction();
  const byHand = (
    <Link href={`/orders/new?document=${id}`} className="underline underline-offset-4">
      {t("add the order yourself")}
    </Link>
  );
  if (readable && state !== "ready")
    return (
      <div className="grid justify-items-start gap-3">
        <Button asChild>
          <Link href={`/orders/new?document=${id}`}>{t("Add as order")}</Link>
        </Button>
        <p className="text-sm text-muted">
          {t("The PDF is read on your device, without AI. You check everything before it is saved.")}
        </p>
      </div>
    );
  if (state === "not-configured")
    return (
      <p className="text-sm text-muted">
        {t.rich("Invoices can't be read automatically yet. You can {link}.", { link: byHand })}
      </p>
    );
  if (state === "no-consent")
    return (
      <p className="text-sm text-muted">
        {t.rich(
          "OWNLY AI can fill in the order for you. The file is then sent to an AI provider, so this is off until you {allow}. You can also {link}.",
          {
            allow: (
              <Link href="/settings#ai" className="underline underline-offset-4">
                {t("allow it in Settings")}
              </Link>
            ),
            link: byHand,
          },
        )}
      </p>
    );
  return (
    <div className="grid justify-items-start gap-3">
      <Button pending={pending} onClick={() => run(() => readDocument(id))}>
        {!pending && <Sparkles aria-hidden />}
        {pending ? t("Reading the document") : t("Read details with AI")}
      </Button>
      <p className="text-sm text-muted">{t("You check everything before an order is saved.")}</p>
      <FormError>{error}</FormError>
    </div>
  );
}

export const DeleteDocument = ({ id, title }: { id: string; title: string }) => {
  const t = useT();
  return (
    <ConfirmButton
      trigger={
        <Button variant="quiet" size="sm">
          <Trash2 aria-hidden />
          {t("Delete")}
        </Button>
      }
      title={t("Delete {name}?", { name: title })}
      description={t("The file is removed for good. The order it belongs to stays.")}
      confirm={t("Delete document")}
      action={() => deleteDocument(id)}
    />
  );
};
