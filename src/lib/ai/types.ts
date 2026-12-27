import type { z } from "zod";

/** A read-only capability the assistant may call. It always runs as the signed-in user. */
export type AiTool = {
  name: string;
  description: string;
  /** Shown to the user while the tool runs. */
  activity: string;
  schema: z.ZodObject;
  run: (input: unknown) => Promise<unknown>;
};

export type AssistantEvent = { type: "activity"; label: string } | { type: "text"; delta: string };
export type Usage = { inputTokens: number; outputTokens: number };
export type StopKind = "complete" | "declined" | "incomplete";

export type AiFile = { bytes: Uint8Array; mimeType: "application/pdf" | "image/png" | "image/jpeg" | "image/webp" };

/** The only AI surface the app depends on. Swapping the vendor means writing one more of these. */
export interface AiProvider {
  readonly model: string;
  runAssistant(input: {
    system: string;
    messages: { role: "user" | "assistant"; content: string }[];
    tools: AiTool[];
    onEvent: (event: AssistantEvent) => void;
    signal: AbortSignal;
    /** Called after every round with the sum so far, so an answer that breaks off is counted as well. */
    onUsage?: (usage: Usage) => void;
  }): Promise<{ stop: StopKind; usage: Usage }>;
  extract<S extends z.ZodType>(input: {
    instructions: string;
    file: AiFile;
    schema: S;
  }): Promise<{ data: z.output<S> | null; usage: Usage }>;
}
