"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { databaseError, done, fail, invalid, type ActionResult } from "@/lib/action-result";
import { daysBetween, isMonth } from "@/lib/dates";
import { requireUser } from "@/lib/supabase/server";
import { currencyCode, minor, uuid } from "@/lib/validation";

const defaultInput = z.object({ amountMinor: minor, currency: currencyCode });

export async function setDefaultBudget(input: z.input<typeof defaultInput>): Promise<ActionResult> {
  const { user, db } = await requireUser();
  const parsed = defaultInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const values = { amount_minor: parsed.data.amountMinor, currency: parsed.data.currency };
  const { data, error } = await db
    .from("budgets")
    .update(values)
    .eq("user_id", user.id)
    .is("starts_on", null)
    .select("id");
  if (error) return databaseError(error, "The budget could not be saved. Try again.");
  if (data.length === 0) {
    const { error: insertError } = await db.from("budgets").insert(values);
    if (insertError) return databaseError(insertError, "The budget could not be saved. Try again.");
  }
  revalidatePath("/", "layout");
  return done(undefined);
}

const periodInput = z
  .object({
    id: uuid.optional(),
    label: z.string().trim().min(1, "Give the period a name.").max(60),
    startsOn: z.iso.date("Enter a valid date."),
    endsOn: z.iso.date("Enter a valid date."),
    amountMinor: minor,
    currency: currencyCode,
  })
  .superRefine((b, ctx) => {
    if (b.endsOn < b.startsOn)
      ctx.addIssue({ code: "custom", path: ["endsOn"], message: "The end must be after the start." });
    else if (daysBetween(b.startsOn, b.endsOn) > 366)
      ctx.addIssue({ code: "custom", path: ["endsOn"], message: "A period can last up to one year." });
  });

export async function savePeriodBudget(input: z.input<typeof periodInput>): Promise<ActionResult> {
  const { db } = await requireUser();
  const parsed = periodInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const b = parsed.data;
  const values = {
    label: b.label,
    starts_on: b.startsOn,
    ends_on: b.endsOn,
    amount_minor: b.amountMinor,
    currency: b.currency,
  };
  const { error } = b.id
    ? await db.from("budgets").update(values).eq("id", b.id)
    : await db.from("budgets").insert(values);
  if (error)
    return error.code === "23505"
      ? fail("You already have a budget for exactly these dates.")
      : databaseError(error, "The budget could not be saved. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}

const monthsInput = z.object({
  currency: currencyCode,
  months: z
    .array(z.object({ month: z.string().refine(isMonth), amountMinor: minor.nullable() }))
    .min(1)
    .max(24),
});

/** Saves several months at once. A month without an amount goes back to the usual monthly budget. */
export async function setMonthBudgets(input: z.input<typeof monthsInput>): Promise<ActionResult> {
  const { db } = await requireUser();
  const parsed = monthsInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { error } = await db.rpc("set_month_budgets", {
    p_months: parsed.data.months.map((m) => ({ month: m.month, amount_minor: m.amountMinor })),
    p_currency: parsed.data.currency,
  });
  if (error) return databaseError(error, "The budgets could not be saved. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}

export async function deleteBudget(id: string): Promise<ActionResult> {
  const { db } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("This record no longer exists.");
  const { error } = await db.from("budgets").delete().eq("id", id);
  if (error) return databaseError(error, "The budget could not be removed. Try again.");
  revalidatePath("/", "layout");
  return done(undefined);
}
