import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/features/mail/incoming", () => ({ takeIn: vi.fn() }));

const { POST } = await import("@/app/api/mail/incoming/route");
const PASSWORD = "an-invented-password-of-32-chars";
const base64 = (text: string) => Buffer.from(text).toString("base64");

/** 400 means that the password was right, because the body is not readable on purpose. */
const send = async (authorization?: string) =>
  (
    await POST(
      new Request("https://example.org/api/mail/incoming", {
        method: "POST",
        headers: authorization ? { authorization } : {},
        body: "not json",
      }),
    )
  ).status;

describe("password of the receiving service", () => {
  beforeEach(() => {
    vi.stubEnv("MAIL_IN_ADDRESS", "box+{code}@example.org");
    vi.stubEnv("MAIL_IN_SECRET", PASSWORD);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("is taken as Bearer and as basic authentication", async () => {
    expect(await send(`Bearer ${PASSWORD}`)).toBe(400);
    expect(await send(`bearer  ${PASSWORD} `)).toBe(400);
    expect(await send(`Basic ${base64(`mail:${PASSWORD}`)}`)).toBe(400);
  });

  it("is found when a space or a line break was pasted along with it", async () => {
    vi.stubEnv("MAIL_IN_SECRET", ` ${PASSWORD}\n`);
    expect(await send(`Bearer ${PASSWORD}`)).toBe(400);
  });

  it("is refused when it is missing, wrong or without its kind", async () => {
    for (const value of [undefined, "Bearer", "Bearer wrong", PASSWORD, `Basic ${PASSWORD}`, `Digest ${PASSWORD}`])
      expect(await send(value), String(value)).toBe(401);
  });
});
