import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { AiProvider } from "./types";

const MAX_TURNS = 6;
/** Thinking counts as well. A longer answer is cut off, and the app says so. */
const MAX_ANSWER_TOKENS = 8000;
// If a safety classifier declines, the API retries on a fallback model within the same call.
const FALLBACK = { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } as const;

type Message = Anthropic.Beta.Messages.BetaMessage;
type MessageParam = Anthropic.Beta.Messages.BetaMessageParam;

const countInput = (u: Message["usage"]) =>
  u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);

export function createAnthropicProvider(options: { apiKey: string; model: string; client?: Anthropic }): AiProvider {
  const client = options.client ?? new Anthropic({ apiKey: options.apiKey, timeout: 90_000 });
  const { model } = options;

  return {
    model,

    async runAssistant({ system, messages, tools, onEvent, onUsage, signal }) {
      const usage = { inputTokens: 0, outputTokens: 0 };
      const history: MessageParam[] = [...messages];
      const definitions = tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: z.toJSONSchema(t.schema) as Anthropic.Beta.Messages.BetaTool.InputSchema,
      }));

      for (let turn = 0; turn < MAX_TURNS; turn++) {
        let wrote = false;
        const stream = client.beta.messages.stream(
          {
            ...FALLBACK,
            betas: [...FALLBACK.betas],
            model,
            max_tokens: MAX_ANSWER_TOKENS,
            output_config: { effort: "low" },
            cache_control: { type: "ephemeral" },
            system,
            tools: definitions,
            messages: history,
          },
          { signal },
        );
        stream.on("text", (delta) => {
          wrote = true;
          onEvent({ type: "text", delta });
        });
        const message = await stream.finalMessage();
        usage.inputTokens += countInput(message.usage);
        usage.outputTokens += message.usage.output_tokens;
        onUsage?.({ ...usage });

        if (message.stop_reason === "end_turn") return { stop: "complete", usage };
        if (message.stop_reason === "refusal") return { stop: "declined", usage };
        // Any other stop can leave half-written tool calls, which must never run.
        if (message.stop_reason !== "tool_use") return { stop: "incomplete", usage };

        history.push({ role: "assistant", content: message.content });
        const calls = message.content.filter((b) => b.type === "tool_use");
        if (wrote) onEvent({ type: "text", delta: "\n\n" });
        const results = await Promise.all(
          calls.map(async (call): Promise<Anthropic.Beta.Messages.BetaToolResultBlockParam> => {
            const tool = tools.find((t) => t.name === call.name);
            const input = tool?.schema.safeParse(call.input);
            if (!tool || !input?.success)
              return {
                type: "tool_result",
                tool_use_id: call.id,
                is_error: true,
                content: "Unknown tool or invalid input.",
              };
            onEvent({ type: "activity", label: tool.activity });
            try {
              return { type: "tool_result", tool_use_id: call.id, content: JSON.stringify(await tool.run(input.data)) };
            } catch {
              return {
                type: "tool_result",
                tool_use_id: call.id,
                is_error: true,
                content: "This lookup failed. Tell the user the data could not be loaded.",
              };
            }
          }),
        );
        history.push({ role: "user", content: results });
      }
      return { stop: "incomplete", usage };
    },

    async extract({ instructions, file, schema }) {
      const data = Buffer.from(file.bytes).toString("base64");
      const block: Anthropic.Beta.Messages.BetaContentBlockParam =
        file.mimeType === "application/pdf"
          ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
          : { type: "image", source: { type: "base64", media_type: file.mimeType, data } };
      const message = await client.beta.messages.parse({
        ...FALLBACK,
        betas: [...FALLBACK.betas],
        model,
        max_tokens: 16000,
        system: instructions,
        messages: [
          { role: "user", content: [block, { type: "text", text: "Extract the purchase details from this file." }] },
        ],
        output_config: { effort: "low", format: betaZodOutputFormat(schema) },
      });
      return {
        data: message.stop_reason === "end_turn" ? (message.parsed_output ?? null) : null,
        usage: { inputTokens: countInput(message.usage), outputTokens: message.usage.output_tokens },
      };
    },
  };
}
