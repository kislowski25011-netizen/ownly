import type { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { anonymous, postgres } from "../support/database";

let pg: Client;
beforeAll(async () => {
  pg = await postgres();
});
afterAll(() => pg.end());

const RELEASE = "integration-test";
const rows = async () =>
  (await pg.query("select name, place, frames, hits from private.error_reports where release = $1", [RELEASE])).rows;
const report = (change = {}) =>
  anonymous().rpc("report_error", {
    p_side: "browser",
    p_name: "TypeError",
    p_place: "/orders/[id]",
    p_frames: ["_next/static/chunks/a.js:1:2"],
    p_release: RELEASE,
    ...change,
  });
beforeEach(() => pg.query("delete from private.error_reports where release = $1", [RELEASE]));

describe("error reports in the database", () => {
  it("count the same error once", async () => {
    await report();
    await report();
    expect(await rows()).toEqual([
      { name: "TypeError", place: "/orders/[id]", frames: "_next/static/chunks/a.js:1:2", hits: 2 },
    ]);
  });
  it("refuse text that is not code", async () => {
    await report({ p_name: "Anna Smith" });
    await report({ p_place: "/orders?q=anna@example.com" });
    await report({ p_side: "other" });
    expect(await rows()).toEqual([]);
    await report({ p_frames: ["my order for Anna", "a.js:1:2"] });
    expect((await rows()).map((r) => r.frames)).toEqual(["a.js:1:2"]);
  });
  it("stop growing at 500 different errors, forget old ones and always let new ones in", async () => {
    await pg.query("begin");
    try {
      await pg.query("delete from private.error_reports");
      await pg.query(
        `insert into private.error_reports (fingerprint, side, name, place, frames, release, last_seen)
         select n::text, 'server', 'Error', '/', '', $1, now() - case when n = 1 then interval '91 days' else n * interval '1 minute' end
         from generate_series(1, 501) n`,
        [RELEASE],
      );
      const call = (name: string) =>
        pg.query("select public.report_error('server', $1, '/', '{}', $2)", [name, RELEASE]);
      await call("RangeError");
      const count = await pg.query(
        "select count(*)::int as n, count(*) filter (where fingerprint = '1')::int as old, count(*) filter (where name = 'RangeError')::int as new from private.error_reports",
      );
      expect(count.rows[0]).toEqual({ n: 500, old: 0, new: 1 });
    } finally {
      await pg.query("rollback");
    }
  });
});
