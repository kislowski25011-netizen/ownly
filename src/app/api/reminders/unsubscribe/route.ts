import { turnOffReminders } from "@/features/reminders/setup";
import { readUnsubscribe } from "@/features/reminders/token";

/** One-click unsubscribe from inside a mail app (RFC 8058). GET changes nothing, because link scanners open links. */
export async function POST(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const userId = readUnsubscribe(params, process.env.CRON_SECRET);
  if (!userId) return Response.json({ error: "This link is not valid." }, { status: 400 });
  return (await turnOffReminders(userId))
    ? new Response(null, { status: 204 })
    : Response.json({ error: "Try again later." }, { status: 500 });
}

export function GET(request: Request) {
  return Response.redirect(new URL(`/unsubscribe${new URL(request.url).search}`, request.url));
}
