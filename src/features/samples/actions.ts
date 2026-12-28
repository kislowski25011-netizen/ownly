"use server";

import { revalidatePath } from "next/cache";
import { getAccount, type Account } from "@/features/account/context";
import type { PlainMessage } from "@/i18n/translate";
import { databaseError, done, fail, type ActionResult } from "@/lib/action-result";
import { addDays, addMonths } from "@/lib/dates";
import { moneyInputValue } from "@/lib/money";
import { photosOf, removeLostPhotos } from "@/features/orders/photos";
import { textPdf } from "./pdf";

type Sample = {
  shop: string;
  number: string;
  ordered: number;
  delivered?: number;
  status: "ordered" | "shipped" | "delivered";
  shipping?: number;
  items: [name: PlainMessage, quantity: number, priceMinor: number, category: string][];
};

/** Days are counted back from today, so the sample always looks current. */
const SAMPLES = {
  shirt: {
    shop: "Zalando",
    number: "SAMPLE-1001",
    ordered: 30,
    delivered: 27,
    status: "delivered",
    items: [
      ["T-shirt, black", 1, 4995, "fashion"],
      ["Running socks, 3 pairs", 1, 1495, "fashion"],
    ],
  },
  headphones: {
    shop: "MediaMarkt",
    number: "SAMPLE-1002",
    ordered: 44,
    delivered: 41,
    status: "delivered",
    items: [["Wireless headphones", 1, 17900, "electronics"]],
  },
  jacket: {
    shop: "About You",
    number: "SAMPLE-1003",
    ordered: 28,
    delivered: 25,
    status: "delivered",
    items: [["Rain jacket, size M", 1, 8990, "fashion"]],
  },
  shelf: {
    shop: "IKEA",
    number: "SAMPLE-1004",
    ordered: 5,
    status: "shipped",
    shipping: 590,
    items: [
      ["Wall shelf, oak", 2, 3499, "home"],
      ["Desk lamp", 1, 2499, "home"],
    ],
  },
  book: {
    shop: "Thalia",
    number: "SAMPLE-1005",
    ordered: 1,
    status: "ordered",
    items: [["Notebook, black", 1, 2800, "media"]],
  },
  shoes: {
    shop: "Nike",
    number: "SAMPLE-1006",
    ordered: 71,
    delivered: 67,
    status: "delivered",
    items: [["Trail running shoes", 1, 12999, "sports"]],
  },
  kitchen: {
    shop: "OTTO",
    number: "SAMPLE-1007",
    ordered: 96,
    delivered: 92,
    status: "delivered",
    shipping: 595,
    items: [["Hand blender", 1, 5999, "home"]],
  },
} satisfies Record<string, Sample>;

async function addOrder(account: Account, sample: Sample, categories: Map<string, string>) {
  const total = sample.items.reduce((s, [, q, p]) => s + q * p, 0) + (sample.shipping ?? 0);
  const { data, error } = await account.db.rpc("save_order", {
    p_order: {
      retailer_name: sample.shop,
      order_number: sample.number,
      status: sample.status,
      ordered_on: addDays(account.today, -sample.ordered),
      delivered_on: sample.delivered === undefined ? null : addDays(account.today, -sample.delivered),
      currency: "EUR",
      shipping_minor: sample.shipping ?? 0,
      total_minor: total,
      is_sample: true,
    },
    p_items: sample.items.map(([name, quantity, price, category]) => ({
      name: account.t(name),
      quantity,
      unit_price_minor: price,
      category_id: categories.get(category) ?? null,
    })),
  });
  if (error) throw error;
  return { id: data, total };
}

async function wipe(account: Account) {
  const { data: files } = await account.db.from("documents").select("id, storage_path").eq("is_sample", true);
  if (files?.length) {
    await account.db.storage.from("documents").remove(files.map((f) => f.storage_path));
    await account.db
      .from("documents")
      .delete()
      .in(
        "id",
        files.map((f) => f.id),
      );
  }
  const { data: orders } = await account.db.from("orders").select("id").eq("is_sample", true);
  const photos = await photosOf(
    account.db,
    (orders ?? []).map((o) => o.id),
  );
  const result = await account.db.from("orders").delete().eq("is_sample", true);
  if (!result.error) await removeLostPhotos(account.db, photos);
  return result;
}

/** Fills the account with clearly marked example records, using the same functions as real data. */
export async function loadSampleData(): Promise<ActionResult> {
  const account = await getAccount();
  const { db, today, userId, t } = account;
  const { count } = await db.from("orders").select("id", { count: "exact", head: true }).eq("is_sample", true);
  if (count) return fail("The sample data is already loaded.");
  try {
    const { data: rows } = await db.from("spending_categories").select("id, slug");
    const categories = new Map(rows?.map((c) => [c.slug, c.id]));
    const entries = await Promise.all(
      Object.entries(SAMPLES).map(async ([key, s]) => [key, await addOrder(account, s, categories)] as const),
    );
    const orders = Object.fromEntries(entries) as Record<keyof typeof SAMPLES, { id: string; total: number }>;
    const items = async (orderId: string) => {
      const { data, error } = await db
        .from("order_items")
        .select("id, quantity")
        .eq("order_id", orderId)
        .order("position");
      if (error) throw error;
      return data;
    };

    const shipment = await db.from("shipments").insert({
      order_id: orders.shelf.id,
      carrier: "dhl",
      tracking_number: "SAMPLE12345",
      status: "in_transit",
      estimated_delivery_on: addDays(today, 2),
    });
    if (shipment.error) throw shipment.error;

    // One return still waiting for its refund and one that is finished.
    for (const [key, sentDaysAgo, refunded] of [
      ["jacket", 17, false],
      ["shoes", 60, true],
    ] as const) {
      const { data: returnId, error } = await db.rpc("create_return", {
        p_order_id: orders[key].id,
        p_items: (await items(orders[key].id)).map((i) => ({ order_item_id: i.id, quantity: i.quantity })),
        p_expected_minor: orders[key].total,
        p_reason: "Does not fit",
      });
      if (error) throw error;
      const sent = await db.rpc("advance_return", {
        p_id: returnId,
        p_status: "shipped",
        p_on: addDays(today, -sentDaysAgo),
        p_carrier: "Hermes",
        p_tracking_number: `SAMPLE-R${sentDaysAgo}`,
      });
      if (sent.error) throw sent.error;
      if (refunded) {
        const received = await db.rpc("advance_return", {
          p_id: returnId,
          p_status: "refunded",
          p_on: addDays(today, -52),
          p_received_minor: orders[key].total,
        });
        if (received.error) throw received.error;
      }
    }

    const [headphones] = await items(orders.headphones.id);
    const bought = addDays(today, -SAMPLES.headphones.delivered);
    const warranties = await db.from("warranties").insert([
      {
        order_id: orders.headphones.id,
        order_item_id: headphones.id,
        kind: "statutory",
        starts_on: bought,
        ends_on: addMonths(bought, 24),
      },
      {
        order_id: orders.headphones.id,
        order_item_id: headphones.id,
        kind: "manufacturer",
        provider: t("Sample maker"),
        starts_on: bought,
        ends_on: addMonths(bought, 12),
      },
    ]);
    if (warranties.error) throw warranties.error;

    const file = textPdf([
      t("SAMPLE INVOICE, NOT A REAL PURCHASE"),
      "",
      t("Shop: MediaMarkt (sample)"),
      `${t("Order no.")}: SAMPLE-1002`,
      `${t("Date")}: ${addDays(today, -SAMPLES.headphones.ordered)}`,
      "",
      `1 x ${t("Wireless headphones")}   EUR ${moneyInputValue(17900, "EUR", account.locale)}`,
    ]);
    const id = crypto.randomUUID();
    const path = `${userId}/${id}.pdf`;
    const upload = await db.storage.from("documents").upload(path, file, { contentType: "application/pdf" });
    if (upload.error) throw upload.error;
    const document = await db.from("documents").insert({
      id,
      title: t("Sample invoice headphones"),
      kind: "invoice",
      order_id: orders.headphones.id,
      storage_path: path,
      mime_type: "application/pdf",
      size_bytes: file.length,
      issued_on: addDays(today, -SAMPLES.headphones.ordered),
      is_sample: true,
    });
    if (document.error) throw document.error;
  } catch (error) {
    console.error("sample data failed", {
      reason: error instanceof Error ? error.message : (error as { code?: string }).code,
    });
    await wipe(account);
    revalidatePath("/", "layout");
    return fail("The sample data could not be loaded. Try again.");
  }
  revalidatePath("/", "layout");
  return done(undefined);
}

export async function removeSampleData(): Promise<ActionResult> {
  const { error } = await wipe(await getAccount());
  if (error) return databaseError(error, "The sample data could not be removed. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}
