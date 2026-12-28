import { account } from "./account";
import { assistant } from "./assistant";
import { base } from "./base";
import { deliveries } from "./deliveries";
import { mail } from "./mail";
import { orders } from "./orders";
import { overview } from "./overview";
import { returns } from "./returns";
import { site } from "./site";

/**
 * German texts by their English key. New texts go into the file of their area.
 * A key may stand in one file only: tests/unit/language.test.ts checks it, because a second one would win silently.
 */
export const areas = { base, account, assistant, deliveries, mail, orders, overview, returns, site };
export const de = {
  ...base,
  ...account,
  ...assistant,
  ...deliveries,
  ...mail,
  ...orders,
  ...overview,
  ...returns,
  ...site,
} as const;
