import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Client } from "pg";
import type { Database } from "@/types/database";

process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
// These tests create and delete accounts. They must never run against a hosted project.
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname))
  throw new Error("Integration tests only run against a local Supabase.");

export type Db = SupabaseClient<Database>;
const client = (): Db => createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
export const anonymous = client;

let counter = 0;
export async function newUser() {
  const db = client();
  const email = `it-${process.pid}-${Date.now()}-${counter++}@example.com`;
  const { data, error } = await db.auth.signUp({ email, password: "integration-test-1" });
  if (error || !data.user) throw error ?? new Error("no user");
  return { db, id: data.user.id, email };
}

/** Direct access that bypasses every policy. Only for checking what the policies did. */
export async function postgres() {
  const pg = new Client({
    connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  });
  await pg.connect();
  return pg;
}

export async function must<T>(query: PromiseLike<{ data: T; error: unknown }>): Promise<NonNullable<T>> {
  const { data, error } = await query;
  if (error) throw error;
  return data as NonNullable<T>;
}

export const orderInput = (change: Record<string, unknown> = {}) => ({
  retailer_name: "Zalando",
  order_number: "X-1",
  status: "delivered",
  ordered_on: "2026-06-01",
  delivered_on: "2026-06-04",
  currency: "EUR",
  total_minor: 10000,
  ...change,
});
export const twoItems = [
  { name: "Blue shirt", quantity: 2, unit_price_minor: 2500 },
  { name: "Shoes", quantity: 1, unit_price_minor: 5000 },
];
export const addOrder = (db: Db, change = {}, items: object[] = twoItems) =>
  must(db.rpc("save_order", { p_order: orderInput(change), p_items: items as never }));
export const itemsOf = (db: Db, id: string) =>
  must(db.from("order_items").select("id, name, quantity").eq("order_id", id).order("position"));
