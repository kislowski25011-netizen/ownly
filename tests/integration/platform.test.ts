import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anonymous, must, newUser, postgres } from "../support/database";

let pg: Client;
beforeAll(async () => {
  pg = await postgres();
});
afterAll(() => pg.end());

const pdf = () => new Blob(["%PDF-1.4"], { type: "application/pdf" });

describe("AI calls per day", () => {
  const take = async (user: Awaited<ReturnType<typeof newUser>>, person: number, total: number) =>
    must(user.db.rpc("take_ai_call", { p_per_person: person, p_total: total }));
  // The counter for the whole service is shared with everything else that runs here, so limits are set relative to it.
  const used = async () =>
    Number(
      (
        await pg.query(
          "select coalesce(max(hits), 0) as n from private.rate_limits where subject = 'service' and bucket = 'ai_day' and window_start > now() - interval '1 day' and window_start = date_trunc('day', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin'",
        )
      ).rows[0].n,
    );

  it("stop at the person's limit without touching anyone else", async () => {
    const [anna, ben] = [await newUser(), await newUser()];
    const answers = [];
    for (let i = 0; i < 3; i++) answers.push(await take(anna, 2, 1_000_000));
    expect(answers).toEqual(["ok", "ok", "person"]);
    expect(await take(ben, 2, 1_000_000)).toBe("ok");
  });
  it("stop for everybody at the limit of the service, and do not cost the person anything", async () => {
    const [anna, ben] = [await newUser(), await newUser()];
    await take(anna, 5, 1_000_000);
    expect(await take(ben, 1, await used())).toBe("service");
    expect(await take(ben, 1, 1_000_000)).toBe("ok");
  });
  it("are never granted without a limit, to nobody, or above the ceiling", async () => {
    const anna = await newUser();
    expect(await take(anna, 0, 100)).toBe("person");
    expect(await take(anna, 10, 0)).toBe("service");
    expect((await anonymous().rpc("take_ai_call", { p_per_person: 1, p_total: 1 })).error).not.toBeNull();
    const all = await Promise.all(Array.from({ length: 55 }, () => take(anna, 10_000, 1_000_000)));
    expect(all.filter((a) => a === "ok")).toHaveLength(50);
  });
});

describe("an account with files", () => {
  it("cannot be deleted before them, then goes for good and stores nothing new", async () => {
    const [leaver, other] = [await newUser(), await newUser()];
    const files = leaver.db.storage.from("documents");
    for (const name of ["a.pdf", "deep/er/b.pdf"]) await must(files.upload(`${leaver.id}/${name}`, pdf()));
    expect((await leaver.db.rpc("delete_my_account")).error).toMatchObject({
      code: "P0001",
      message: "your files have to be removed first",
    });
    // Neither lists nor removes files of someone else.
    expect(await must(other.db.rpc("my_file_paths"))).toEqual([]);

    const paths = await must(leaver.db.rpc("my_file_paths", { p_limit: 1 }));
    expect(paths).toEqual([`${leaver.id}/a.pdf`]);
    await must(files.remove(await must(leaver.db.rpc("my_file_paths"))));
    expect((await leaver.db.rpc("delete_my_account")).error).toBeNull();
    // The session outlives the account for a while.
    expect((await files.upload(`${leaver.id}/late.pdf`, pdf())).error).not.toBeNull();
    const { rowCount } = await pg.query("select 1 from storage.objects where name like $1", [`${leaver.id}/%`]);
    expect(rowCount).toBe(0);
  });
});
