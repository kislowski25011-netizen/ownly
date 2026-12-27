import { describe, expect, it } from "vitest";
import { translator } from "@/i18n/translate";
import type { Notice } from "@/features/insights/insights";
import { reminderEmail } from "@/features/reminders/email";
import { selectReminders } from "@/features/reminders/select";
import { readUnsubscribe, unsubscribeQuery } from "@/features/reminders/token";

const notice = (change: Partial<Notice>): Notice => ({
  key: "deadline:o1:2026-06-10",
  kind: "return_deadline",
  topic: "window",
  urgency: "normal",
  title: "Return window for Shoes ends in 5 days",
  detail: "Shop, estimated date",
  href: "/orders/o1",
  date: "2026-06-10",
  ...change,
});

describe("which notices become an email", () => {
  it("takes deadlines and late refunds, not budgets, reviews or fresh returns", () => {
    const picked = selectReminders(
      [
        notice({}),
        notice({ key: "refund:r1:3", kind: "refund" }),
        notice({ key: "send:r2", kind: "return_to_send", urgency: "normal" }),
        notice({ key: "send:r3", kind: "return_to_send", urgency: "high" }),
        notice({ key: "budget:b", kind: "budget" }),
        notice({ key: "review:d", kind: "review" }),
        notice({ key: "late:s", kind: "delivery" }),
      ],
      new Set(),
    );
    expect(picked.map((r) => r.key)).toEqual(["deadline:o1:2026-06-10", "refund:r1", "send:r3"]);
  });
  it("never repeats one, not even when the app shows it again a week later", () => {
    const sent = new Set(["refund:r1", "deadline:o1:2026-06-10"]);
    expect(selectReminders([notice({ key: "refund:r1:4", kind: "refund" }), notice({})], sent)).toEqual([]);
    // A new deadline for the same order is news.
    expect(selectReminders([notice({ key: "deadline:o1:2026-06-20" })], sent)).toHaveLength(1);
  });
});

describe("the email", () => {
  const options = {
    siteUrl: "https://ownly.example",
    unsubscribeUrl: "https://ownly.example/unsubscribe?u=1&t=2",
    t: translator("en"),
  };
  const item = { key: "k", title: "Shoes", detail: "Shop", href: "/orders/o1" };
  it("treats product names as text, not as markup or headers", () => {
    const mail = reminderEmail(
      [{ ...item, title: 'Shoes\r\nBcc: someone@example.com <img src=x onerror="alert(1)">' }],
      options,
    );
    expect(mail.subject).not.toMatch(/[\r\n]/);
    expect(mail.html).not.toContain("<img");
    expect(mail.html).toContain("&lt;img");
  });
  it("links to the record and to the way out", () => {
    const mail = reminderEmail([item, { ...item, title: "Lamp" }], options);
    expect(mail.subject).toBe("2 purchases need your attention");
    expect(mail.text).toContain("https://ownly.example/orders/o1");
    expect(mail.text).toContain(options.unsubscribeUrl);
    expect(mail.html).toContain("unsubscribe?u=1&amp;t=2");
  });
});

describe("the unsubscribe link", () => {
  const id = "5b0f1a52-9d3c-4a57-8f3e-2f1f3a3f9b10";
  const secret = "a-secret-for-this-test";
  const params = Object.fromEntries(new URLSearchParams(unsubscribeQuery(id, secret)));
  it("works only for the person it was made for", () => {
    expect(readUnsubscribe(params, secret)).toBe(id);
    expect(readUnsubscribe({ ...params, u: "5b0f1a52-9d3c-4a57-8f3e-2f1f3a3f9b11" }, secret)).toBeNull();
    expect(readUnsubscribe({ ...params, t: "x" }, secret)).toBeNull();
    expect(readUnsubscribe(params, "another-secret")).toBeNull();
    expect(readUnsubscribe(params, undefined)).toBeNull();
    expect(readUnsubscribe({ u: ["a"], t: null }, secret)).toBeNull();
  });
});
