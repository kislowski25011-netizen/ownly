import type { Account } from "@/features/account/context";
import { moneyState } from "./refund";

/** How many returns wait for the person: not sent yet, or their money is late. Shown in the navigation. */
export async function ReturnsWaiting({ account }: { account: Account }) {
  const { data } = await account.db
    .from("returns")
    .select("status, shipped_on, asked_on, refund:refunds (status, expected_minor, received_minor)")
    .eq("user_id", account.userId)
    .in("status", ["initiated", "shipped", "received", "refund_pending"])
    .limit(100);
  // A missing number is better than a broken page.
  const count = (data ?? []).filter((r) => {
    if (r.status === "initiated") return true;
    const refund = Array.isArray(r.refund) ? r.refund[0] : r.refund;
    const state = moneyState(
      {
        status: r.status,
        shippedOn: r.shipped_on,
        askedOn: r.asked_on,
        refund: refund
          ? { status: refund.status, expectedMinor: refund.expected_minor, receivedMinor: refund.received_minor }
          : null,
      },
      account.today,
    );
    return state === "late" || state === "short";
  }).length;
  if (count === 0) return null;
  return (
    <span className="ml-auto text-xs font-medium text-ink">
      <span aria-hidden>{count}</span>
      <span className="sr-only">, {account.t.count(count, "1 return needs you", "{n} returns need you")}</span>
    </span>
  );
}
