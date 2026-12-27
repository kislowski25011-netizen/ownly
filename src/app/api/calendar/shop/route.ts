import { checkDeadline, entryProblem } from "@/features/marketing/shops";
import { getPublicShops } from "@/features/marketing/shop-queries";
import { calendarFile } from "@/features/reminders/calendar-file";
import { isLanguage, localPath, preferredLanguage } from "@/i18n/config";
import { translator } from "@/i18n/translate";
import { daysBetween, todayIn } from "@/lib/dates";
import { env } from "@/lib/env";

const MISSING = () => new Response(null, { status: 404 });

/** The answer of the public deadline check as a calendar file. Only known shops and real days, never a text from outside. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const language = params.get("language");
  const t = translator(isLanguage(language) ? language : preferredLanguage(request.headers.get("accept-language")));
  const today = todayIn("Europe/Berlin");
  const [slug, delivered, ordered, seller] = ["shop", "delivered", "ordered", "seller"].map((n) => params.get(n) ?? "");
  if (entryProblem(delivered!, ordered!, today) !== "none") return MISSING();

  const shop = slug ? (await getPublicShops()).find((s) => s.slug === slug) : null;
  if (shop === undefined) return MISSING();
  const { deadline, explanation, state } = checkDeadline(
    shop,
    {
      deliveredOn: delivered!,
      orderedOn: ordered || null,
      fromBusiness: seller === "business" ? true : seller === "private" ? false : null,
    },
    { today, t },
  ).window;
  if (!deadline || state === "passed") return MISSING();

  const url = `${env.NEXT_PUBLIC_SITE_URL}${localPath("/rueckgabefrist", t.language)}`;
  const title = shop ? t("Return window at {shop} ends", { shop: shop.name }) : t("Return window ends");
  const file = calendarFile({
    uid: `shop-${slug || "any"}-${delivered}-${ordered || "x"}@ownly-ai`,
    title: `${title} ${t("(estimated)")}`,
    description: `${explanation}\n${url}`,
    url,
    on: deadline,
    alarmDays: Math.max(0, Math.min(3, daysBetween(today, deadline) - 1)),
  });
  return new Response(file, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="ownly-ai-${deadline}.ics"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
