import { FlaskConical } from "lucide-react";
import type { Account } from "@/features/account/context";
import { RemoveSamples } from "./buttons";

/** Stands above every page while there is sample data, so nobody reads the first sentence as a real debt. */
export async function SampleNote({ account }: { account: Account }) {
  const { data } = await account.db
    .from("orders")
    .select("id")
    .eq("user_id", account.userId)
    .eq("is_sample", true)
    .limit(1);
  if (!data?.length) return null;
  return (
    <section
      aria-label={account.t("Sample data")}
      className="flex items-center gap-x-2.5 bg-warning-soft px-4 py-1 text-sm sm:px-6 lg:rounded-t-xl lg:px-10"
    >
      <FlaskConical aria-hidden className="size-4 shrink-0 text-warning" strokeWidth={1.8} />
      <p className="min-w-0 py-1">{account.t("Sample data. None of these purchases are real.")}</p>
      <span className="ml-auto shrink-0">
        <RemoveSamples quiet />
      </span>
    </section>
  );
}
