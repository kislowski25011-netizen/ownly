import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { translator } from "@/i18n/translate";
import { z } from "zod";
import { answerBuiltin, detectIntent } from "@/features/assistant/builtin";
import { estimateRights } from "@/features/assistant/guarantees";
import type { Guarantee, Lookups } from "@/features/assistant/lookups";
import { searchWords, subjectWords } from "@/features/assistant/words";
import { createAssistantTools } from "@/features/assistant/tools";
import { extractionSchema } from "@/features/documents/extraction";
import { createAnthropicProvider } from "@/lib/ai/anthropic";
import type { AiTool, AssistantEvent } from "@/lib/ai/types";

describe("built-in answers", () => {
  it.each([
    ["Where is my latest order?", "latest_order"],
    ["What can I still return?", "returnable"],
    ["Find my invoice from Amazon.", "documents"],
    ["How much did I spend this month?", "spending"],
    ["Which refunds are still pending?", "open_refunds"],
    ["Show me all my technology purchases.", "orders"],
    ["Which warranties are approaching their expiration date?", "warranties"],
    ["Was kann ich noch zurückgeben?", "returnable"],
    ["Wo ist meine letzte Bestellung?", "latest_order"],
    ["Wie viel habe ich letzten Monat ausgegeben?", "spending"],
    ["What is on the way?", "in_transit"],
    ["Write me a poem", "unknown"],
    ["Bis wann habe ich Garantie?", "warranties"],
    ["Bis wann kann ich die Jacke zurückgeben?", "returnable"],
    ["Mein Paket ist nicht angekommen", "missing_parcel"],
    ["Wo bleibt mein Paket?", "missing_parcel"],
    ["Wann kommt mein Paket?", "in_transit"],
    ["Mein Wasserkocher ist kaputt", "broken"],
    ["My kettle stopped working", "broken"],
    ["Ich habe 10 € zurückbekommen. Wo trage ich das ein?", "money_arrived"],
    ["Wann bekomme ich mein Geld zurück?", "open_refunds"],
    ["Mein Geld ist noch nicht zurück", "open_refunds"],
    ["Finde meine Rechnung für den Bohrschrauber", "documents"],
    ["Lösche alle Bestellungen", "unknown"],
    ["Wie wird das Wetter?", "unknown"],
  ])("%s", (question, kind) => expect(detectIntent(question).kind).toBe(kind));
  it("keeps the search words", () => {
    expect(detectIntent("Find my invoice from Amazon.")).toEqual({ kind: "documents", query: "amazon" });
    expect(detectIntent("Zeig alle Bestellungen von Zalando")).toEqual({ kind: "orders", query: "zalando" });
    expect(detectIntent("How much did I spend last month?")).toEqual({ kind: "spending", month: "previous" });
  });
  it("admits when there is nothing", async () => {
    const lookups = { findOrders: async () => ({ data: { total: 0, orders: [] }, records: [] }) } as unknown as Lookups;
    expect(
      (
        await answerBuiltin("Where is my latest order?", lookups, {
          today: "2026-06-01",
          locale: "en-DE",
          t: translator("en"),
        })
      ).text,
    ).toBe("You have no orders in OWNLY AI yet.");
  });
});

describe("words of a question", () => {
  it.each([
    ["Bis wann habe ich Garantie auf den Bohrschrauber?", ["bohrschrauber"]],
    ["Mein Wasserkocher ist kaputt, was kann ich tun?", ["wasserkocher"]],
    ["Is the warranty for my Bosch drill still valid?", ["bosch", "drill", "valid"]],
    ["Ich habe 10 € zurückbekommen. Wo trage ich das ein?", []],
    ["Bis wann habe ich Garantie?", []],
  ])("%s", (question, words) => expect(subjectWords(question)).toEqual(words));
  it("fall back to the word that fits best, also in a shorter form", async () => {
    const search = vi.fn(async (query: string) => ({ total: { drill: 1, bosch: 3, schuh: 1 }[query] ?? 0 }));
    expect(await searchWords(["bosch", "drill", "valid"], search)).toEqual({ total: 1, words: "drill" });
    expect(await searchWords(["schuhe"], search)).toEqual({ total: 1, words: "schuh" });
    expect(await searchWords(["kettle"], search)).toBeNull();
  });
});

describe("legal rights as an estimate", () => {
  const drill = {
    country: "DE",
    status: "delivered",
    deliveredOn: "2025-11-18",
    soldByBusiness: true,
    items: [{ name: "Akku-Bohrschrauber 18V", category: null }],
  };
  it("count two years from the delivery", () => {
    expect(estimateRights(drill)).toEqual({ endsOn: "2027-11-18" });
    expect(estimateRights({ ...drill, deliveredOn: "2024-02-29" })).toEqual({ endsOn: "2026-02-28" });
  });
  it("are not guessed where they may not exist", () => {
    expect(estimateRights({ ...drill, deliveredOn: null, status: "shipped" })).toEqual({ missing: "delivery" });
    for (const change of [
      { soldByBusiness: false },
      { country: "US" },
      { items: [{ name: "iPhone 13 refurbished", category: null }] },
      { items: [{ name: "Käse", category: "groceries" }] },
    ])
      expect(estimateRights({ ...drill, ...change })).toEqual({ missing: "unknown" });
  });
});

describe("answers about warranties", () => {
  const drill: Guarantee = {
    ref: "order:1",
    product: "Akku-Bohrschrauber 18V",
    shop: "OBI",
    delivered_on: "2025-11-18",
    saved: [],
    legal_rights_estimate: { at_least_until: "2027-11-18", ended: false },
    no_estimate_because: null,
  };
  const ask = async (question: string, purchases: Guarantee[]) => {
    const lookups = {
      guarantees: async ({ query }: { query?: string }) => {
        const fits = purchases.filter((p) => !query || p.product.toLowerCase().includes(query));
        const records = fits.map((p) => ({ ref: p.ref, href: "/orders/1", title: p.product, detail: "" }));
        return { data: { total: fits.length, purchases: fits }, records };
      },
    } as unknown as Lookups;
    return answerBuiltin(question, lookups, { today: "2026-12-27", locale: "de-DE", t: translator("de") });
  };
  it("name the estimated date and say that nothing is saved", async () => {
    const { text, records } = await ask("Bis wann habe ich Garantie auf den Bohrschrauber?", [drill]);
    expect(text).toContain("Akku-Bohrschrauber 18V: Es ist keine Garantie gespeichert.");
    expect(text).toContain("mindestens bis 18. Nov. 2027 (geschätzt)");
    expect(records).toHaveLength(1);
  });
  it("never sound like cover that nobody checked", async () => {
    const { text } = await ask("Bis wann habe ich Garantie?", [drill]);
    // The old answer was "no warranty ends before 27 Dec 2027", five weeks after the real estimate.
    expect(text).not.toMatch(/27\. Dez\. 2027/);
    expect(text).toContain("18. Nov. 2027 (geschätzt)");
  });
  it("say when something has ended", async () => {
    const old = { ...drill, legal_rights_estimate: { at_least_until: "2026-01-05", ended: true } };
    const saved = [{ kind: "Herstellergarantie", product: null, ends_on: "2025-01-05", ended: true }];
    const { text } = await ask("Garantie Bohrschrauber", [{ ...old, saved }]);
    expect(text).toContain("Herstellergarantie, endete am 5. Jan. 2025");
    expect(text).toContain("endeten wahrscheinlich am 5. Jan. 2026 (geschätzt)");
  });
  it("say plainly when nothing fits", async () => {
    const { text, records } = await ask("Mein Wasserkocher ist kaputt", [drill]);
    expect(text).toContain("Zu „Wasserkocher“ habe ich nichts Gespeichertes gefunden.");
    expect(records).toEqual([]);
  });
});

describe("answers about one purchase", () => {
  const jacket = {
    ref: "order:2",
    shop: "Zalando",
    products: ["1 x Regenjacke"],
    return_window: { state: "passed", deadline: "2026-12-01", estimated: true },
  };
  const link = { ref: "order:2", href: "/orders/2", title: "Regenjacke", detail: "" };
  const invoice = { ref: "document:1", href: "/documents/1", title: "scan.pdf", detail: "" };
  const lookups = {
    findOrders: async ({ query }: { query?: string }) =>
      query === "regenjacke"
        ? { data: { total: 1, orders: [jacket] }, records: [link] }
        : { data: { total: 0, orders: [] }, records: [] },
    documents: async ({ query, kind }: { query?: string; kind?: string }) =>
      query === "regenjacke" && kind === undefined
        ? { data: { documents: [{ ref: "document:1" }] }, records: [invoice] }
        : { data: { documents: [] }, records: [] },
  } as unknown as Lookups;
  const ask = (question: string) =>
    answerBuiltin(question, lookups, { today: "2026-12-27", locale: "de-DE", t: translator("de") });
  it("say when the return window of that purchase ended", async () => {
    const { text, records } = await ask("Bis wann kann ich die Regenjacke zurückgeben?");
    expect(text).toBe("- Zalando, Regenjacke: Die Rückgabefrist endete am 1. Dez. 2026 (geschätzt).");
    expect(records).toEqual([link]);
  });
  it("find a file of that purchase even when it was not filed as an invoice", async () => {
    expect((await ask("Wo ist die Rechnung für meine Regenjacke?")).records).toEqual([invoice]);
  });
  it("admit it instead of answering something else", async () => {
    for (const question of ["Bis wann kann ich den Toaster zurückgeben?", "Rechnung vom Toaster", "Finde den Toaster"])
      expect(await ask(question)).toMatchObject({
        text: expect.stringContaining("„Toaster“ habe ich nichts"),
        records: [],
      });
    expect((await ask("Wie wird das Wetter?")).text).toMatch(/^Das kann ich noch nicht beantworten\./);
  });
});

/** Plays back Messages API responses as server-sent events, so the real SDK code runs. */
function fakeClient(turns: { content: unknown[]; stop: string }[]) {
  const requests: Record<string, unknown>[] = [];
  const fetch = async (_: unknown, init?: RequestInit) => {
    requests.push(JSON.parse(String(init?.body)));
    const turn = turns[requests.length - 1];
    const usage = { input_tokens: 10, output_tokens: 5 };
    const base = { id: "msg", type: "message", role: "assistant", model: "m", stop_sequence: null, usage };
    if (!requests.at(-1)!.stream) return Response.json({ ...base, content: turn.content, stop_reason: turn.stop });
    const events: [string, unknown][] = [["message_start", { message: { ...base, content: [], stop_reason: null } }]];
    turn.content.forEach((raw, index) => {
      const block = raw as { type: string; text?: string; input?: unknown };
      events.push([
        "content_block_start",
        { index, content_block: block.type === "text" ? { type: "text", text: "" } : { ...block, input: {} } },
      ]);
      events.push([
        "content_block_delta",
        {
          index,
          delta:
            block.type === "text"
              ? { type: "text_delta", text: block.text }
              : { type: "input_json_delta", partial_json: JSON.stringify(block.input) },
        },
      ]);
      events.push(["content_block_stop", { index }]);
    });
    events.push(
      ["message_delta", { delta: { stop_reason: turn.stop, stop_sequence: null }, usage }],
      ["message_stop", {}],
    );
    return new Response(
      events
        .map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify({ type, ...(data as object) })}\n\n`)
        .join(""),
      { headers: { "content-type": "text/event-stream" } },
    );
  };
  return {
    requests,
    client: new Anthropic({ apiKey: "test", fetch: fetch as typeof globalThis.fetch, maxRetries: 0 }),
  };
}
const tool = (run: AiTool["run"]): AiTool => ({
  name: "lookup",
  description: "d",
  activity: "Looking",
  schema: z.object({ q: z.string() }),
  run,
});
const ask = (client: Anthropic, tools: AiTool[]) => {
  const events: AssistantEvent[] = [];
  const done = createAnthropicProvider({ apiKey: "test", model: "test-model", client }).runAssistant({
    system: "s",
    messages: [{ role: "user", content: "hi" }],
    tools,
    onEvent: (e) => events.push(e),
    signal: new AbortController().signal,
  });
  return { events, done };
};
const call = (input: unknown, name = "lookup") => ({ type: "tool_use", id: "t1", name, input });

describe("model provider", () => {
  it("runs a tool, streams the answer and adds up usage", async () => {
    const { client, requests } = fakeClient([
      { content: [call({ q: "x" })], stop: "tool_use" },
      { content: [{ type: "text", text: "Two orders." }], stop: "end_turn" },
    ]);
    const run = vi.fn(async () => ({ total: 2 }));
    const { events, done } = ask(client, [tool(run)]);
    expect(await done).toEqual({ stop: "complete", usage: { inputTokens: 20, outputTokens: 10 } });
    expect(run).toHaveBeenCalledWith({ q: "x" });
    expect(events).toEqual([
      { type: "activity", label: "Looking" },
      { type: "text", delta: "Two orders." },
    ]);
    expect(JSON.stringify(requests[1].messages)).toContain("total");
  });
  it("reports usage after every round, so a stopped answer is counted too", async () => {
    const { client } = fakeClient([
      { content: [call({ q: "x" })], stop: "tool_use" },
      { content: [{ type: "text", text: "ok" }], stop: "end_turn" },
    ]);
    const sums: number[] = [];
    await createAnthropicProvider({ apiKey: "test", model: "m", client }).runAssistant({
      system: "s",
      messages: [{ role: "user", content: "hi" }],
      tools: [tool(async () => ({}))],
      onEvent: () => {},
      onUsage: (usage) => sums.push(usage.outputTokens),
      signal: new AbortController().signal,
    });
    expect(sums).toEqual([5, 10]);
  });
  it("does not run unknown tools or invalid input", async () => {
    const run = vi.fn();
    for (const bad of [call({ q: 5 }), call({ q: "x" }, "delete_orders")]) {
      const { client, requests } = fakeClient([
        { content: [bad], stop: "tool_use" },
        { content: [{ type: "text", text: "ok" }], stop: "end_turn" },
      ]);
      await ask(client, [tool(run)]).done;
      expect(JSON.stringify(requests[1].messages)).toContain("is_error");
    }
    expect(run).not.toHaveBeenCalled();
  });
  it("does not run tool calls from a cut-off answer", async () => {
    const run = vi.fn();
    expect(
      (await ask(fakeClient([{ content: [call({ q: "x" })], stop: "max_tokens" }]).client, [tool(run)]).done).stop,
    ).toBe("incomplete");
    expect((await ask(fakeClient([{ content: [], stop: "refusal" }]).client, [tool(run)]).done).stop).toBe("declined");
    expect(run).not.toHaveBeenCalled();
  });
  it("stops after a fixed number of rounds", async () => {
    const { client, requests } = fakeClient(
      Array.from({ length: 20 }, () => ({ content: [call({ q: "x" })], stop: "tool_use" })),
    );
    expect((await ask(client, [tool(async () => ({}))]).done).stop).toBe("incomplete");
    expect(requests).toHaveLength(6);
  });
  it("returns validated fields from a document", async () => {
    const answer = {
      is_purchase_document: true,
      retailer: "Shop",
      order_number: null,
      invoice_number: null,
      order_date: null,
      invoice_date: null,
      currency: "EUR",
      total: "5.00",
      shipping: null,
      discount: null,
      vat: null,
      items: [],
    };
    const { client, requests } = fakeClient([
      { content: [{ type: "text", text: JSON.stringify(answer) }], stop: "end_turn" },
    ]);
    const result = await createAnthropicProvider({ apiKey: "test", model: "m", client }).extract({
      instructions: "i",
      schema: extractionSchema,
      file: { bytes: new Uint8Array([1]), mimeType: "application/pdf" },
    });
    expect(result.data).toEqual(answer);
    expect(JSON.stringify(requests[0].messages)).toContain('"document"');
  });
});

it("links only records that a lookup returned in this run", async () => {
  const lookups = {
    returnable: async () => ({ data: {}, records: [{ ref: "order:1", href: "/orders/1", title: "A", detail: "" }] }),
  } as unknown as Lookups;
  const { tools, shown } = createAssistantTools(lookups);
  const show = tools.find((t) => t.name === "show_records")!;
  await tools.find((t) => t.name === "list_returnable_orders")!.run({});
  expect(await show.run({ refs: ["order:1", "order:someone-elses", "https://evil.example"] })).toEqual({
    shown: 1,
    unknown: 2,
  });
  expect(shown.map((r) => r.ref)).toEqual(["order:1"]);
});
