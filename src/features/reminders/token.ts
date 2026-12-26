import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { uuid } from "@/lib/validation";

const digest = (value: string) => createHash("sha256").update(value).digest();
/** Compares without revealing through timing how much of the value was right. */
export const sameSecret = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

const sign = (userId: string, secret: string) =>
  createHmac("sha256", secret).update(`unsubscribe:${userId}`).digest("base64url");

/** The link in an email works without signing in, and only for turning reminders off. */
export const unsubscribeQuery = (userId: string, secret: string) =>
  new URLSearchParams({ u: userId, t: sign(userId, secret) }).toString();

export function readUnsubscribe(params: { u?: unknown; t?: unknown }, secret: string | undefined): string | null {
  if (!secret || typeof params.t !== "string") return null;
  const id = uuid.safeParse(params.u);
  return id.success && sameSecret(params.t, sign(id.data, secret)) ? id.data : null;
}
