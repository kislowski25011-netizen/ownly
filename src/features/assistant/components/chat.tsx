"use client";

import { useT } from "@/i18n/client";
import type { PlainMessage } from "@/i18n/translate";
import { ArrowUp, Square, SquarePen, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/dialog";
import { FormError, Textarea } from "@/components/ui/field";
import { askToLogIn } from "@/lib/signed-out";
import { deleteConversation } from "../actions";
import type { ChatMessage, RecordLink, StreamEvent } from "../records";

const SUGGESTIONS: PlainMessage[] = [
  "Where is my latest order?",
  "What can I still return?",
  "Which refunds are still open?",
  "How much did I spend this month?",
  "Until when do I have a warranty?",
];

/** Plain text with "- " lists. Nothing from an answer is rendered as HTML or as a link. */
function Answer({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) {
      blocks.push({ list: false, lines: [] });
      continue;
    }
    const list = /^\s*[-*] /.test(line);
    const last = blocks.at(-1);
    const value = list ? line.replace(/^\s*[-*] /, "") : line;
    if (last && last.lines.length && last.list === list) last.lines.push(value);
    else blocks.push({ list, lines: [value] });
  }
  return (
    <div className="grid gap-2">
      {blocks
        .filter((b) => b.lines.length)
        .map((b, i) =>
          b.list ? (
            <ul key={i} className="grid list-disc gap-1 pl-5 marker:text-muted">
              {b.lines.map((l, n) => (
                <li key={n}>{l}</li>
              ))}
            </ul>
          ) : (
            <p key={i} className="break-words whitespace-pre-line">
              {b.lines.join("\n")}
            </p>
          ),
        )}
    </div>
  );
}

const Records = ({ records }: { records: RecordLink[] }) =>
  records.length ? (
    <ul className="mt-3 divide-y overflow-hidden rounded-lg border bg-surface">
      {records.map((r) => (
        <li key={r.ref}>
          <Link href={r.href} className="block px-4 py-2.5 hover:bg-sunken/60 focus-visible:-outline-offset-2">
            <span className="block truncate font-medium">{r.title}</span>
            <span className="block truncate text-sm text-muted">{r.detail}</span>
          </Link>
        </li>
      ))}
    </ul>
  ) : null;

type Props = { conversationId: string | null; initial: ChatMessage[]; fresh: string };

/**
 * A new question gets its own address as soon as it is answered, so going back from an order shows the answer again.
 * The chat on the screen has to survive that change of address, while any other conversation starts a new one.
 */
export function Chat({ conversationId, initial, fresh }: Props) {
  const wanted = conversationId ?? `new-${fresh}`;
  const [shown, setShown] = useState({ key: wanted, address: wanted, own: null as string | null });
  if (shown.address !== wanted)
    setShown({
      key: conversationId !== null && conversationId === shown.own ? shown.key : wanted,
      address: wanted,
      own: null,
    });
  return (
    <Conversation
      key={shown.key}
      conversationId={conversationId}
      initial={initial}
      onStarted={(id) => setShown((now) => ({ ...now, own: id }))}
    />
  );
}

function Conversation({
  conversationId: initialId,
  initial,
  onStarted,
}: {
  conversationId: string | null;
  initial: ChatMessage[];
  onStarted: (id: string) => void;
}) {
  const t = useT();
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [conversationId, setConversationId] = useState(initialId);
  const [text, setText] = useState("");
  const [activity, setActivity] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController>(undefined);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView({ block: "end" });
  }, [messages, activity]);
  useEffect(() => () => abort.current?.abort(), []);

  async function ask(question: string) {
    const message = question.trim();
    if (!message || busy) return;
    setText("");
    setError(undefined);
    setBusy(true);
    setActivity(t("Looking it up"));
    const answerId = crypto.randomUUID();
    const questionId = crypto.randomUUID();
    setMessages((m) => [...m, { id: questionId, role: "user", content: message, records: [], engine: "builtin" }]);
    const patch = (change: (m: ChatMessage) => ChatMessage) =>
      setMessages((all) => {
        const existing = all.find((m) => m.id === answerId) ?? {
          id: answerId,
          role: "assistant" as const,
          content: "",
          records: [],
          engine: "builtin" as const,
        };
        const next = change(existing);
        return all.some((m) => m.id === answerId) ? all.map((m) => (m.id === answerId ? next : m)) : [...all, next];
      });
    const takeBack = () => setMessages((all) => all.filter((m) => m.id !== questionId));
    const controller = new AbortController();
    abort.current = controller;
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, conversationId }),
        signal: controller.signal,
      });
      if (response.status === 401) {
        askToLogIn(() => void ask(message));
        takeBack();
        throw new Error(t("You are logged out. What you typed stays here."));
      }
      if (!response.ok || !response.body)
        throw new Error(
          t.known((await response.json().catch(() => null))?.error ?? "The answer could not be loaded. Try again."),
        );
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let finished = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          const event = JSON.parse(line) as StreamEvent;
          if (event.type === "activity") setActivity(t.known(event.label));
          else if (event.type === "text") {
            setActivity(null);
            patch((m) => ({ ...m, content: m.content + event.delta }));
          } else if (event.type === "done") {
            finished = true;
            patch((m) => ({ ...m, records: event.records, engine: event.engine }));
            setConversationId(event.conversationId);
            onStarted(event.conversationId);
            // Loads the page for this address, so Back finds the whole conversation and "Earlier" lists it.
            router.replace(`/assistant?c=${event.conversationId}`, { scroll: false });
            router.refresh();
          } else {
            finished = true;
            setError(t.known(event.message));
          }
        }
      }
      if (!finished) setError(t("The connection was interrupted. Ask again to get the full answer."));
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error && cause.name !== "TypeError"
            ? cause.message
            : t("No connection to the server. Try again."),
        );
        // The next question may already be typed. It must not be overwritten.
        setText((now) => now || message);
      }
    } finally {
      setBusy(false);
      setActivity(null);
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-13rem)] flex-col lg:min-h-[calc(100dvh-12rem)]">
      <div className="flex-1">
        {messages.length === 0 ? (
          <div>
            <p className="max-w-prose text-muted">
              {t(
                "Ask about your orders, deliveries, returns, spending, documents and warranties. Answers come only from what you saved here.",
              )}
            </p>
            <ul className="mt-5 grid max-w-md gap-1.5">
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => ask(t(s))}
                    className="w-full rounded-md border bg-surface px-4 py-2.5 text-left transition-colors hover:border-control"
                  >
                    {t(s)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <ol className="grid gap-6" aria-live="polite" aria-busy={busy}>
            {messages.map((m) => (
              <li
                key={m.id}
                className={
                  m.role === "user"
                    ? "max-w-[85%] animate-rise justify-self-end rounded-lg bg-sunken px-4 py-2.5 break-words"
                    : "w-full max-w-2xl animate-rise"
                }
              >
                <span className="sr-only">{m.role === "user" ? `${t("You")}: ` : "OWNLY AI: "}</span>
                {m.role === "user" ? (
                  m.content
                ) : (
                  <>
                    <Answer text={m.content} />
                    <Records records={m.records} />
                  </>
                )}
              </li>
            ))}
            {activity && <li className="animate-pulse text-muted">{activity}</li>}
          </ol>
        )}
        <div className="mt-4 max-w-2xl">
          <FormError>{error}</FormError>
        </div>
        <div ref={end} className="scroll-mb-40" />
      </div>
      <form
        className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] mt-6 max-w-2xl lg:bottom-6"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(text);
        }}
      >
        <div className="flex items-end gap-2 rounded-lg border border-control/70 bg-surface p-1.5 shadow-lift focus-within:border-accent">
          <Textarea
            aria-label={t("Your question")}
            rows={1}
            maxLength={1000}
            value={text}
            placeholder={t("Ask about your purchases")}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void ask(text);
              }
            }}
            className="field-sizing-content max-h-40 min-h-10 resize-none border-0 focus-visible:outline-none"
          />
          {busy ? (
            <Button size="icon" variant="secondary" aria-label={t("Stop")} onClick={() => abort.current?.abort()}>
              <Square aria-hidden />
            </Button>
          ) : (
            <Button type="submit" size="icon" aria-label={t("Send")} disabled={!text.trim()}>
              <ArrowUp aria-hidden />
            </Button>
          )}
        </div>
      </form>
      {initialId && messages.length > 0 && (
        <span className="mt-3">
          <ConfirmButton
            trigger={
              <Button variant="quiet" size="sm">
                <Trash2 aria-hidden />
                {t("Delete conversation")}
              </Button>
            }
            title={t("Delete this conversation?")}
            description={t("Questions and answers are removed. Your orders stay.")}
            confirm={t("Delete conversation")}
            success="Conversation deleted"
            action={() => deleteConversation(initialId)}
            onDone={() => router.push("/assistant")}
          />
        </span>
      )}
    </div>
  );
}

/** The changing address gives the page a new key, so the chat starts empty even when it is already open. */
export function NewChat() {
  const t = useT();
  const router = useRouter();
  return (
    <Button variant="secondary" onClick={() => router.push(`/assistant?new=${Date.now()}`)}>
      <SquarePen aria-hidden />
      {t("New question")}
    </Button>
  );
}
