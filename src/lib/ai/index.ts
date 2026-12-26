import "server-only";
import { createAnthropicProvider } from "./anthropic";
import type { AiProvider } from "./types";

export const DEFAULT_MODEL = "claude-opus-5-6";

/** Null when no key is configured. Every caller must have a path that works without AI. */
export function getAiProvider(): AiProvider | null {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  return createAnthropicProvider({ apiKey, model: process.env.OWNLY_AI_MODEL || DEFAULT_MODEL });
}
