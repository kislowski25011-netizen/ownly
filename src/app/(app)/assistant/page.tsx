import { getT, titled } from "@/i18n/server";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { Chat, NewChat } from "@/features/assistant/components/chat";
import { listConversations, loadMessages } from "@/features/assistant/queries";
import { getAiProvider } from "@/lib/ai";
import { cn } from "@/lib/utils";
import { uuid } from "@/lib/validation";

export const generateMetadata = titled("Ask OWNLY");

export default async function AssistantPage({ searchParams }: PageProps<"/assistant">) {
  const t = await getT();
  const { c, new: fresh } = await searchParams;
  const account = await getAccount();
  const conversations = await listConversations(account);
  const id = uuid.safeParse(c).success && conversations.some((x) => x.id === c) ? (c as string) : null;
  const messages = id ? await loadMessages(account, id) : [];
  const configured = getAiProvider() !== null;

  return (
    <>
      <PageHeader
        title={t("Ask OWNLY")}
        actions={<NewChat />}
        description={
          configured && account.aiConsent
            ? t("Answers are written by AI from your own records. Check dates that matter.")
            : configured
              ? t.rich("Answering common questions without AI. For free questions, {link}.", {
                  link: (
                    <Link href="/settings#ai" className="underline underline-offset-4">
                      {t("allow AI in Settings")}
                    </Link>
                  ),
                })
              : t(
                  "Answering common questions directly from your records. The AI model is not connected on this server.",
                )
        }
      />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_15rem]">
        <Chat key={id ?? `new-${String(fresh)}`} conversationId={id} initial={messages} />
        {conversations.length > 0 && (
          <nav aria-label={t("Earlier questions")} className="max-lg:border-t max-lg:pt-6">
            <h2 className="mb-2 text-sm text-muted">{t("Earlier")}</h2>
            <ul className="grid gap-0.5">
              {conversations.map((x) => (
                <li key={x.id}>
                  <Link
                    href={`/assistant?c=${x.id}`}
                    aria-current={x.id === id ? "page" : undefined}
                    className={cn(
                      "block truncate rounded-md px-2.5 py-2 text-sm hover:bg-sunken",
                      x.id === id && "bg-sunken font-medium",
                    )}
                  >
                    {x.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </>
  );
}
