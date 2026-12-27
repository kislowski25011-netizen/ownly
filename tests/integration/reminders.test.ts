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
  it("leaves a claim of a running job alone, but takes over one that broke off", async () => {
    const claim = async (age: string) => {
      const order = await ending(carol.db, 1, `Carol radio ${age}`);
      await pg.query(
        "insert into public.sent_reminders (user_id, notice_key, pending, sent_at) values ($1, $2, true, now() - $3::interval)",
        [carol.id, `deadline:${order}:${addDays(today, 1)}`, age],
      );
    };
    const mine = await must(carol.db.from("orders").select("id"));
    await must(
      carol.db
        .from("orders")
        .delete()
        .in(
          "id",
          mine.map((o) => o.id),
        )
        .select("id"),
    );
    await claim("10 minutes");
    await claim("2 hours");
    await wants(carol);
    const [first, second] = await Promise.all([run(), run()]);
    const mails = [...first.to(carol), ...second.to(carol)];
    expect(mails).toHaveLength(1);
    expect(mails[0]!.text).toContain("Carol radio 2 hours");
    expect(mails[0]!.text).not.toContain("10 minutes");
    const { rows } = await pg.query("select pending from public.sent_reminders where user_id = $1 order by pending", [
      carol.id,
    ]);
    expect(rows).toEqual([{ pending: false }, { pending: true }]);
    await must(carol.db.from("user_preferences").update({ email_reminders: false }).eq("user_id", carol.id).select());
  });
});

describe("the server key", () => {
  it("reads the kind of a category, not who made it", async () => {
    expect((await service.from("spending_categories").select("id, slug").limit(1)).error).toBeNull();
    expect((await service.from("spending_categories").select("user_id, name").limit(1)).error?.code).toBe("42501");
  });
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
