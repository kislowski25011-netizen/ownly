"use client";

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
      <Field label="Name" error={fields.title}>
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
      <Field label="Type">
        {(p) => (
          <Select {...p} value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value as DocumentKind })}>
            {DOCUMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {DOCUMENT_LABELS[k]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Belongs to">
        {(p) => (
          <Select {...p} value={d.target} onChange={(e) => setD({ ...d, target: e.target.value })}>
            <option value="|">No order</option>
            {orders.map((o) =>
              o.items.length > 1 ? (
                <optgroup key={o.id} label={o.label}>
                  <option value={`${o.id}|`}>Whole order</option>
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
        Save
      </Button>
    </form>
  );
}

export function ReadDocument({ id, state }: { id: string; state: "ready" | "no-consent" | "not-configured" }) {
  const { run, pending, error } = useAction();
  if (state === "not-configured")
    return (
      <p className="text-sm text-muted">
        Automatic reading is not set up on this server. You can still{" "}
        <Link href={`/orders/new?document=${id}`} className="underline underline-offset-4">
          add the order yourself
        </Link>
        .
      </p>
    );
  if (state === "no-consent")
    return (
      <p className="text-sm text-muted">
        OWNLY AI can fill in the order for you. The file is then sent to an AI provider, so this is off until you{" "}
        <Link href="/settings#ai" className="underline underline-offset-4">
          allow it in Settings
        </Link>
        . You can also{" "}
        <Link href={`/orders/new?document=${id}`} className="underline underline-offset-4">
          add the order yourself
        </Link>
        .
      </p>
    );
  return (
    <div className="grid justify-items-start gap-3">
      <Button pending={pending} onClick={() => run(() => readDocument(id))}>
        {!pending && <Sparkles aria-hidden />}
        {pending ? "Reading the document" : "Read details with AI"}
      </Button>
      <p className="text-sm text-muted">You check everything before an order is saved.</p>
      <FormError>{error}</FormError>
    </div>
  );
}

export const DeleteDocument = ({ id, title }: { id: string; title: string }) => (
  <ConfirmButton
    trigger={
      <Button variant="quiet" size="sm">
        <Trash2 aria-hidden />
        Delete
      </Button>
    }
    title={`Delete ${title}?`}
    description="The file is removed for good. The order it belongs to stays."
    confirm="Delete document"
    action={() => deleteDocument(id)}
  />
);
