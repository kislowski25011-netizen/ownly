import { sendReminders } from "@/features/reminders/job";
import { reminderSetup } from "@/features/reminders/setup";
import { sameSecret } from "@/features/reminders/token";

export const maxDuration = 300;

/** Called once a day by the host's scheduler with "Authorization: Bearer CRON_SECRET". */
export async function GET(request: Request) {
  const setup = reminderSetup();
  if (!setup) return Response.json({ error: "Email reminders are not set up." }, { status: 503 });
  if (!sameSecret(request.headers.get("authorization") ?? "", `Bearer ${setup.secret}`))
    return Response.json({ error: "Not allowed." }, { status: 401 });
  const result = await sendReminders(setup.db, setup.mailer, setup.secret);
  return Response.json(result, { status: result.failed ? 500 : 200 });
}
