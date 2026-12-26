import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { translator } from "@/i18n/translate";
import { z } from "zod";
import { answerBuiltin, detectIntent } from "@/features/assistant/builtin";
import type { Lookups } from "@/features/assistant/lookups";
import { createAssistantTools } from "@/features/assistant/tools";
import { extractionSchema } from "@/features/documents/extraction";
import { createAnthropicProvider } from "@/lib/ai/anthropic";
import type { AiTool, AssistantEvent } from "@/lib/ai/types";

describe("built-in answers", () => {
  it.each([
    ["Where is my latest order?", "latest_order"],
    ["Which purchases can I still return?", "returnable"],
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
