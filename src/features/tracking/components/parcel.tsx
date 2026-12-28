"use client";

import { useT } from "@/i18n/client";
import { ExternalLink, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Dialog } from "@/components/ui/dialog";
import { Field, FormError, Input, Select } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { addShipment, deleteShipment, refreshShipment, setShipmentStatus } from "../actions";
import {
  carrierName,
  CARRIERS,
  SHIPMENT_LABELS,
  SHIPMENT_STATUSES,
  suggestCarrier,
  trackingUrl,
  type CarrierId,
  type ShipmentStatus,
} from "../carriers";

export type ParcelView = {
  id: string;
  carrier: string;
  trackingNumber: string | null;
  status: ShipmentStatus;
  statusSource: "user" | "carrier";
  estimated: string | null;
  synced: string | null;
  live: boolean;
  isSample: boolean;
  events: { id: string; text: string; at: string; source: "user" | "carrier" }[];
};

/** Set the status, ask the carrier, open its page, or remove the parcel. */
export function ParcelControls({ parcel }: { parcel: ParcelView }) {
  const t = useT();
  const { run, pending } = useAction();
  // Nothing is saved while someone moves through the list with the arrow keys.
  const [status, setStatus] = useState(parcel.status);
  const [seen, setSeen] = useState(parcel.status);
  if (seen !== parcel.status) {
    setSeen(parcel.status);
    setStatus(parcel.status);
  }
  const url = parcel.isSample ? null : trackingUrl(parcel.carrier, parcel.trackingNumber);
  const carrier = t.known(carrierName(parcel.carrier));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        aria-label={t("Status of the {carrier} parcel", { carrier })}
        className="w-44"
        value={status}
        onChange={(e) => setStatus(e.target.value as ShipmentStatus)}
      >
        {SHIPMENT_STATUSES.map((s) => (
          <option key={s} value={s}>
            {t(SHIPMENT_LABELS[s])}
          </option>
        ))}
      </Select>
      {status !== parcel.status && (
        <Button
          pending={pending}
          onClick={() => run(() => setShipmentStatus(parcel.id, status), { success: "Status saved", toastError: true })}
        >
          {t("Save")}
        </Button>
      )}
      {parcel.live && !parcel.isSample && (
        <Button
          variant="secondary"
          pending={pending}
          onClick={() => run(() => refreshShipment(parcel.id), { success: "Status updated", toastError: true })}
        >
          {!pending && <RefreshCw aria-hidden />}
          {t("Refresh")}
        </Button>
      )}
      {url && (
        <Button asChild variant="secondary">
          <a href={url} target="_blank" rel="noreferrer noopener">
            {t("Track at {carrier}", { carrier })}
            <ExternalLink aria-hidden />
          </a>
        </Button>
      )}
      <ConfirmButton
        trigger={
          <Button variant="quiet" size="icon" aria-label={t("Remove the {carrier} parcel", { carrier })}>
            <Trash2 aria-hidden />
          </Button>
        }
        title={t("Remove this parcel?")}
        description={t("The order stays. Only the tracking entry is removed.")}
        confirm={t("Remove parcel")}
        success="Parcel removed"
        action={() => deleteShipment(parcel.id)}
      />
    </div>
  );
}

export function Parcel({ parcel }: { parcel: ParcelView }) {
  const t = useT();
  const carrier = t.known(carrierName(parcel.carrier));
  return (
    <div className="grid gap-3 @xl:grid-cols-[minmax(0,1fr)_auto] @xl:items-center">
      <div className="min-w-0">
        <p className="font-medium">
          {carrier} <span className="font-normal break-all text-muted">{parcel.trackingNumber}</span>
        </p>
        <p className="text-sm text-muted">
          {[
            parcel.statusSource === "carrier"
              ? [t("Reported by {carrier}", { carrier }), parcel.synced && t("checked {time}", { time: parcel.synced })]
                  .filter(Boolean)
                  .join(", ")
              : t("Status entered by you, not live"),
            parcel.estimated && t("Expected {date}", { date: parcel.estimated }),
          ]
            .filter(Boolean)
            .join(". ")}
        </p>
      </div>
      <ParcelControls parcel={parcel} />
      {parcel.events.length > 0 && (
        <details className="text-sm @xl:col-span-2">
          <summary className="w-fit text-muted hover:text-ink">
            {t("History")} ({parcel.events.length})
          </summary>
          <ol className="mt-2 grid gap-1.5">
            {parcel.events.map((e) => (
              <li key={e.id} className="flex flex-wrap justify-between gap-x-4">
                <span>
                  {e.text}
                  {e.source === "user" && <span className="text-muted"> {t("(you)")}</span>}
                </span>
                <span className="text-muted">{e.at}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

function ParcelForm({ orderId, close }: { orderId: string; close: () => void }) {
  const t = useT();
  const { run, pending, error, fields } = useAction();
  const [s, setS] = useState<{ carrier: CarrierId | ""; number: string; estimatedOn: string }>({
    carrier: "",
    number: "",
    estimatedOn: "",
  });
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addShipment({ orderId, ...s }), { success: "Parcel added", onSuccess: close });
      }}
    >
      <Field label={t("Tracking number")} error={fields.number}>
        {(p) => (
          <Input
            {...p}
            value={s.number}
            maxLength={60}
            autoComplete="off"
            required
            onChange={(e) =>
              setS({ ...s, number: e.target.value, carrier: suggestCarrier(e.target.value) ?? s.carrier })
            }
          />
        )}
      </Field>
      <Field label={t("Carrier")} error={fields.carrier}>
        {(p) => (
          <Select {...p} value={s.carrier} onChange={(e) => setS({ ...s, carrier: e.target.value as CarrierId })}>
            <option value="">{t("Please choose")}</option>
            {Object.entries(CARRIERS).map(([id, c]) => (
              <option key={id} value={id}>
                {t.known(c.name)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t("Expected on")} optional>
        {(p) => (
          <Input
            {...p}
            type="date"
            value={s.estimatedOn}
            onChange={(e) => setS({ ...s, estimatedOn: e.target.value })}
          />
        )}
      </Field>
      <FormError>{Object.keys(fields).length ? undefined : error}</FormError>
      <Button type="submit" pending={pending}>
        {t("Add parcel")}
      </Button>
    </form>
  );
}

export function AddParcel({ orderId, quiet }: { orderId: string; quiet?: boolean }) {
  const t = useT();
  return (
    <Dialog
      title={t("Add parcel")}
      trigger={
        <Button variant={quiet ? "quiet" : "secondary"} size={quiet ? "md" : "sm"}>
          <Plus aria-hidden />
          {t("Add parcel")}
        </Button>
      }
    >
      {(close) => <ParcelForm orderId={orderId} close={close} />}
    </Dialog>
  );
}
