import { z } from "zod";
import { getAccount, type Account } from "@/features/account/context";
import { answerBuiltin } from "@/features/assistant/builtin";
import { createLookups } from "@/features/assistant/lookups";
import type { RecordLink, StreamEvent } from "@/features/assistant/records";
import { assistantInstructions, createAssistantTools } from "@/features/assistant/tools";
import { getAiProvider } from "@/lib/ai";
import { takeAiCall } from "@/lib/ai/limits";
import type { Usage } from "@/lib/ai/types";
import { isSameOrigin } from "@/lib/same-origin";
import { uuid } from "@/lib/validation";

export const maxDuration = 120;

const body = z.object({ message: z.string().trim().min(1).max(1000), conversationId: uuid.nullish() });
const HISTORY = 12;

async function openConversation(account: Account, id: string | null | undefined, message: string) {
  if (id) {
    const { data } = await account.db.from("ai_conversations").select("id").eq("id", id).maybeSingle();
    if (data) return data.id;
  }
  const { data, error } = await account.db
    .from("ai_conversations")
    .insert({ title: message.slice(0, 80) })
    .select("id")
    .single();
  if (error) throw new Error("conversation");
  return data.id;
}

const saveUsage = (account: Account, model: string, usage: Usage) =>
  account.db.from("ai_usage").insert({
    feature: "assistant",
    model,
    input_tokens: usage.inputTokens,
    output_tokens: usage.outputTokens,
  });

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: "Request not allowed." }, { status: 403 });

  const account = await getAccount();
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Write a question of up to 1000 characters." }, { status: 400 });
  const { data: allowed } = await account.db.rpc("consume_rate_limit", { p_bucket: "assistant" });
  if (!allowed)
    return Response.json({ error: "You have asked a lot in the last hour. Try again later." }, { status: 429 });

  const { message } = parsed.data;
  const configured = account.aiConsent ? getAiProvider() : null;
  // Counted before the call, so a call that fails half way is not free. Without AI the built-in answers go on.
  const limit = configured ? await takeAiCall(account.db) : "ok";
  const provider = limit === "ok" ? configured : null;
  const engine = provider ? "model" : "builtin";
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let open = true;
      const send = (event: StreamEvent) => {
        if (open)
          try {
            controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          } catch {
            open = false;
          }
      };
      try {
        const conversationId = await openConversation(account, parsed.data.conversationId, message);
        const lookups = createLookups(account);
        let text = "";
        let records: RecordLink[] = [];

        if (provider) {
          const { data: earlier } = await account.db
            .from("ai_messages")
            .select("role, content")
            .eq("conversation_id", conversationId)
            .order("id", { ascending: false })
            .limit(HISTORY);
          const { tools, shown } = createAssistantTools(lookups);
          const history = (earlier ?? [])
            .reverse()
            .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
          while (history[0]?.role === "assistant") history.shift();
          let usage: Usage | null = null;
          const result = await provider
            .runAssistant({
              system: assistantInstructions(account),
              messages: [...history, { role: "user", content: message }],
              tools,
              signal: request.signal,
              onUsage: (sum) => {
                usage = sum;
              },
              onEvent: (event) => {
                if (event.type === "text") text += event.delta;
                send(event);
              },
            })
            .finally(async () => {
              // Also when the person pressed stop: the rounds until then were paid for.
              if (usage) await saveUsage(account, provider.model, usage);
            });
          if (result.stop !== "complete" || !text.trim()) {
            const note =
              result.stop === "declined"
                ? account.t("I can't help with that request.")
                : account.t("The answer was cut off. Ask again, or try a narrower question.");
            const delta = text.trim() ? `\n\n${note}` : note;
            text += delta;
            send({ type: "text", delta });
          }
          records = shown;
        } else {
          const answer = await answerBuiltin(message, lookups, account);
          const note =
            limit === "person"
              ? account.t("You have used your AI answers for today, so this one was made without AI. More tomorrow.")
              : limit === "service"
                ? account.t("AI has reached its limit for today, so this answer was made without it. More tomorrow.")
                : null;
          text = note ? `${answer.text}\n\n${note}` : answer.text;
          records = answer.records.slice(0, 8);
          send({ type: "text", delta: text });
        }

        const { error } = await account.db.from("ai_messages").insert([
          { conversation_id: conversationId, role: "user", content: message, records: [], engine },
          { conversation_id: conversationId, role: "assistant", content: text.trim().slice(0, 20000), records, engine },
        ]);
        if (error) console.error("assistant history not saved", { code: error.code });
        await account.db
          .from("ai_conversations")
          .update({ updated_at: new Date().toISOString() })
          .eq("id", conversationId);
        send({ type: "done", conversationId, records, engine });
      } catch (error) {
        if (!request.signal.aborted) {
          console.error("assistant failed", { reason: error instanceof Error ? error.name : "unknown" });
          send({ type: "error", message: "The answer could not be completed. Your data is unchanged. Try again." });
        }
      } finally {
        open = false;
        try {
          controller.close();
        } catch {
          /* the reader already left */
        }
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
