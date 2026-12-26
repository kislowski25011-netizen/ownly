"use server";

import { revalidatePath } from "next/cache";
import { databaseError, done, fail, type ActionResult } from "@/lib/action-result";
import { requireUser } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";

export async function deleteConversation(id: string): Promise<ActionResult> {
  const { db } = await requireUser();
  if (!uuid.safeParse(id).success) return fail("This conversation no longer exists.");
  const { error } = await db.from("ai_conversations").delete().eq("id", id);
  if (error) return databaseError(error, "The conversation could not be deleted. Try again.");
  revalidatePath("/assistant");
  return done(undefined);
}
