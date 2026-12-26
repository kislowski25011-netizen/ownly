import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sendReminders } from "@/features/reminders/job";
import { addDays, todayIn } from "@/lib/dates";
import type { Mail } from "@/lib/mail";
import type { ServiceClient } from "@/lib/supabase/service";
import type { Database } from "@/types/database";
import { addOrder, must, newUser, postgres, type Db } from "../support/database";

const service: ServiceClient = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,
  { auth: { persistSession: false } },
);
const today = todayIn("Europe/Berlin");
/** Delivered so that a deadline the user entered falls in the given number of days. */
const ending = (db: Db, days: number, name: string, change = {}) =>
  addOrder(
    db,
    {
      ordered_on: addDays(today, -20),
      delivered_on: addDays(today, -15),
      return_deadline: addDays(today, days),
      ...change,
    },
    [{ name, quantity: 1, unit_price_minor: 1000 }],
  );
const wants = (user: { db: Db; id: string }) =>
  must(user.db.from("user_preferences").update({ email_reminders: true }).eq("user_id", user.id).select());

let alice: Awaited<ReturnType<typeof newUser>>;
let bob: Awaited<ReturnType<typeof newUser>>;
let carol: Awaited<ReturnType<typeof newUser>>;
let pg: Awaited<ReturnType<typeof postgres>>;
const run = async (fail = false) => {
  const mails: Mail[] = [];
  const result = await sendReminders(
    service,
    {
      send: async (mail) => {
        if (fail) throw new Error("mailbox is down");
        mails.push(mail);
      },
    },
    "integration-test-secret",
  );
  return { result, to: (user: { email: string }) => mails.filter((m) => m.to === user.email) };
};

beforeAll(async () => {
  pg = await postgres();
  [alice, bob, carol] = await Promise.all([newUser(), newUser(), newUser()]);
  await Promise.all([
    ending(alice.db, 3, "Alice shoes"),
    ending(alice.db, 25, "Alice lamp, far away"),
    ending(alice.db, 2, "Alice sample", { is_sample: true }),
    ending(bob.db, 1, "Bob jacket"),
    ending(carol.db, 1, "Carol watch"),
  ]);
  await Promise.all([wants(alice), wants(bob)]);
}, 60_000);
afterAll(async () => {
  await pg.query("delete from auth.users where id = any($1)", [[alice.id, bob.id, carol.id]]);
  await pg.end();
});

describe("email reminders", () => {
  it("frees the reminder again when the email could not be sent", async () => {
    const { result } = await run(true);
    expect(result.failed).toBeGreaterThanOrEqual(2);
    expect(await must(alice.db.from("sent_reminders").select("notice_key"))).toEqual([]);
  });
  it("writes to each person about their own purchases only, and to nobody who did not ask", async () => {
    // Two runs at once, as when the scheduler fires twice.
    const [first, second] = await Promise.all([run(), run()]);
    const toAlice = [...first.to(alice), ...second.to(alice)];
    const toBob = [...first.to(bob), ...second.to(bob)];
    expect(toAlice).toHaveLength(1);
    expect(toBob).toHaveLength(1);
    expect(toAlice[0].text).toContain("Alice shoes");
    expect(toAlice[0].text).not.toMatch(/Bob|Carol|far away|sample/);
    expect(toBob[0].text).toContain("Bob jacket");
    expect(toBob[0].text).not.toMatch(/Alice|Carol/);
    expect([...first.to(carol), ...second.to(carol)]).toEqual([]);
  });
  it("stays quiet afterwards", async () => {
    const { to } = await run();
    expect([...to(alice), ...to(bob)]).toEqual([]);
  });
  it("respects a notice dismissed in the app", async () => {
    const order = await ending(alice.db, 4, "Alice bag");
    await must(
      alice.db
        .from("dismissed_notices")
        .insert({ notice_key: `deadline:${order}:${addDays(today, 4)}` })
        .select(),
    );
    expect((await run()).to(alice)).toEqual([]);
  });
});

describe("the server key", () => {
  it.each(["ai_messages", "ai_conversations", "budgets", "audit_log", "waitlist"] as const)(
    "cannot read %s",
    async (table) => {
      const { error } = await service.from(table).select("*").limit(1);
      expect(error?.code).toBe("42501");
    },
  );
  it("cannot change purchases", async () => {
    const { error } = await service.from("orders").delete().eq("user_id", bob.id);
    expect(error?.code).toBe("42501");
  });
});

describe("the list of sent reminders", () => {
  it("is visible to its owner and cannot be changed by anyone signed in", async () => {
    expect(await must(bob.db.from("sent_reminders").select("user_id"))).toEqual([{ user_id: bob.id }]);
    const { error } = await bob.db.from("sent_reminders").delete().eq("user_id", bob.id);
    expect(error?.code).toBe("42501");
  });
});
