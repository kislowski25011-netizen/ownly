import { beforeAll, describe, expect, it } from "vitest";
import { isMessage } from "@/i18n/translate";
import { must, newUser, type Db } from "../support/database";

let db: Db;
beforeAll(async () => {
  db = (await newUser()).db;
});

describe("shared return periods", () => {
  it("always name a source, and a page when they were checked", async () => {
    const shops = await must(
      db.from("retailers").select("*").is("user_id", null).not("return_window_days", "is", null),
    );
    expect(shops.length).toBeGreaterThan(25);
    for (const shop of shops) {
      if (shop.policy_checked_on) expect(shop.return_policy_url, shop.name).toMatch(/^https:\/\//);
      else expect(shop.policy_source, shop.name).toBeTruthy();
    }
  });
  it("have German words for every note and source", async () => {
    const shops = await must(db.from("retailers").select("name, policy_note, policy_source").is("user_id", null));
    const texts = shops.flatMap((s) => [s.policy_note, s.policy_source]).filter((text) => text !== null);
    expect(texts.length).toBeGreaterThan(10);
    expect(texts.filter((text) => !isMessage(text))).toEqual([]);
  });
  it("reach the order together with the longer periods", async () => {
    const shop = await must(
      db
        .from("retailers")
        .select("name, special:retailer_special_periods (counted_on, days, until_on)")
        .eq("name", "Nike")
        .is("user_id", null)
        .single(),
    );
    expect(shop.special).toEqual([{ counted_on: "order", days: 60, until_on: null }]);
  });
});
