import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isChecked } from "@/features/marketing/shops";
import { getPublicShops } from "@/features/marketing/shop-queries";
import { isMessage } from "@/i18n/translate";
import { readPublicPath } from "@/i18n/config";
import { anonymous, must, newUser } from "../support/database";

const SECRET = `Private shop ${Date.now()}`;
let user: Awaited<ReturnType<typeof newUser>>;
beforeAll(async () => {
  user = await newUser();
  await must(
    user.db
      .from("retailers")
      .insert({ user_id: user.id, name: SECRET, return_window_days: 40, return_policy_url: "https://shop.test/x" })
      .select("id"),
  );
});
afterAll(async () => {
  await user.db.rpc("delete_my_account");
});

describe("shop list for visitors", () => {
  it("holds the shared shops and never one that a person added", async () => {
    const shops = await getPublicShops();
    expect(shops.filter(isChecked).length).toBeGreaterThan(25);
    expect(shops.map((s) => s.name)).not.toContain(SECRET);
    const direct = await must(anonymous().from("retailers").select("name").limit(1000));
    expect(direct.map((s) => s.name)).not.toContain(SECRET);
    // The control: its owner sees it.
    expect(await must(user.db.from("retailers").select("name").eq("name", SECRET))).toHaveLength(1);
  });
  it("gives every shop its own address", async () => {
    const slugs = (await getPublicShops()).map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(readPublicPath(`/rueckgabefrist/${slug}`), slug).not.toBeNull();
  });
  it("shows only what was read on a page, with German notes", async () => {
    for (const shop of (await getPublicShops()).filter(isChecked)) {
      expect(shop.policyUrl, shop.name).toMatch(/^https:\/\//);
      if (shop.note) expect(isMessage(shop.note), shop.note).toBe(true);
      expect(["delivery", "order", "dispatch"]).toContain(shop.basis);
    }
    // dm is in the list from hearsay only.
    const dm = (await getPublicShops()).find((s) => s.name === "dm")!;
    expect(isChecked(dm)).toBe(false);
  });
});
