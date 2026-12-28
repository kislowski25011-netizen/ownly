import { mailSetup } from "@/features/mail/address";
import { takeIn } from "@/features/mail/incoming";
import { readPosted } from "@/features/mail/posted";
import { sameSecret } from "@/features/reminders/token";

export const maxDuration = 30;
const MAX_BYTES = 2_000_000;

const answer = (status: number, text: string) => new Response(text, { status });

/** The password as `Bearer <password>`, which can be typed in by hand, or as basic authentication with any user name. */
function passwordOf(request: Request) {
  const [scheme, value] = (request.headers.get("authorization") ?? "").trim().split(/\s+/);
  if (!value) return "";
  if (scheme?.toLowerCase() === "bearer") return value;
  if (scheme?.toLowerCase() !== "basic") return "";
  const pair = Buffer.from(value, "base64").toString("utf8");
  return pair.slice(pair.indexOf(":") + 1);
}

/** The text of the request, or null when it is too long. Stops reading there instead of filling the memory. */
async function bodyOf(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_BYTES || !request.body) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * Called by the receiving service for every mail. The mail is read in memory and forgotten, nothing of it is logged.
 * 2xx means taken care of, 4xx is final, 5xx lets the service try again later.
 */
export async function POST(request: Request) {
  const setup = mailSetup();
  if (!setup) return answer(503, "Receiving is not set up.");
  if (!sameSecret(passwordOf(request), setup.secret)) return answer(401, "Not allowed.");
  const body = await bodyOf(request);
  if (body === null) return answer(413, "Too large.");
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return answer(400, "Not readable.");
  }
  const posted = readPosted(json);
  if (!posted) return answer(400, "Not readable.");
  const code = setup.codeIn(posted.recipients);
  if (!code) return answer(404, "Unknown address.");

  const result = await takeIn(posted, code);
  if (result === "unknown") return answer(404, "Unknown address.");
  if (result === null || result === "limit" || result === "full") return answer(503, "Try again later.");
  return answer(200, "Thank you.");
}
