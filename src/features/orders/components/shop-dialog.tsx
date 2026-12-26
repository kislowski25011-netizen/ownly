"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormError, Input, Select } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { saveShop } from "../actions";

type Shop = { id: string; name: string; website: string | null; windowDays: number | null; basis: string };

/** The user's own knowledge about a shop: how long returns are possible and where its site is. */
export function ShopDialog({ shop }: { shop: Shop }) {
  const { run, pending, error, fields } = useAction();
  const [website, setWebsite] = useState(shop.website ?? "");
  const [days, setDays] = useState(shop.windowDays === null ? "" : String(shop.windowDays));
  const [basis, setBasis] = useState(shop.basis as "delivery" | "dispatch" | "order");
  return (
    <Dialog
      title={shop.name}
      description={`Applies to all your orders from ${shop.name}. Only you see it.`}
      trigger={
        <Button variant="quiet" size="sm" className="-mr-2">
          Shop rules
        </Button>
      }
    >
      {(close) => (
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveShop({ id: shop.id, website, days: days === "" ? null : Number(days), basis }), {
              success: "Shop saved",
              onSuccess: close,
            });
          }}
        >
          <Field
            label="Days to return"
            optional
            error={fields.days}
            hint="As written on the shop's website. Leave empty if you don't know."
          >
            {(p) => (
              <Input
                {...p}
                inputMode="numeric"
                value={days}
                onChange={(e) => setDays(e.target.value.replace(/\D/g, "").slice(0, 3))}
              />
            )}
          </Field>
          <Field label="Counted from">
            {(p) => (
              <Select {...p} value={basis} onChange={(e) => setBasis(e.target.value as typeof basis)}>
                <option value="delivery">Delivery</option>
                <option value="dispatch">Dispatch</option>
                <option value="order">Order date</option>
              </Select>
            )}
          </Field>
          <Field label="Website" optional error={fields.website}>
            {(p) => (
              <Input
                {...p}
                inputMode="url"
                autoCapitalize="none"
                autoComplete="off"
                placeholder="shop.de"
                maxLength={200}
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            )}
          </Field>
          <FormError>{Object.keys(fields).length ? undefined : error}</FormError>
          <Button type="submit" pending={pending}>
            Save shop
          </Button>
        </form>
      )}
    </Dialog>
  );
}
