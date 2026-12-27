"use client";

import { useT } from "@/i18n/client";
import type { Message } from "@/i18n/translate";
import { ClipboardPaste, FileText, LoaderCircle, X } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from "react";
import { Button, buttonStyles } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/field";
import { ACCEPTED_TYPES } from "@/features/documents/kinds";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

/** What reading led to. `text` says it in one sentence, `unclear` names what was there but not certain. */
export type Reading = { tone: "found" | "nothing"; text: Message; unclear: Message[] };

/** The quick ways into the form: a file, or text copied from an order mail. Both are read on this device. */
export function CaptureBox({
  file,
  attached,
  reading,
  busy,
  error,
  lostFile,
  onFile,
  onText,
}: {
  file: File | null;
  /** A document that was uploaded before and gets linked to the order. */
  attached?: { id: string; title: string };
  reading: Reading | null;
  busy: boolean;
  error?: string;
  lostFile?: string;
  onFile: (file: File | null) => void;
  onText: (text: string) => void;
}) {
  const t = useT();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");

  // On a slow connection a file can be chosen before the page reacts. That choice counts too.
  const chosenEarly = useEffectEvent(() => {
    const early = input.current?.files?.[0];
    if (early) onFile(early);
  });
  useEffect(() => chosenEarly(), []);

  return (
    <section aria-labelledby={`${id}-title`} className="grid gap-2.5">
      <h2 id={`${id}-title`} className="sr-only">
        {t("Fill in from an invoice")}
      </h2>
      {attached ? (
        <Attached name={attached.title} note={t("This document is attached to the order.")}>
          <a
            href={`/api/documents/${attached.id}/file`}
            target="_blank"
            rel="noreferrer noopener"
            className="shrink-0 text-sm underline underline-offset-4"
          >
            {t("View")}
          </a>
        </Attached>
      ) : file ? (
        <Attached
          name={file.name}
          note={t("{size}, saved with the order", { size: formatBytes(file.size, t.language) })}
        >
          <Button
            variant="quiet"
            size="icon"
            aria-label={t("Remove {name}", { name: file.name })}
            onClick={() => {
              if (input.current) input.current.value = "";
              onFile(null);
            }}
          >
            <X aria-hidden />
          </Button>
        </Attached>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            onFile(e.dataTransfer.files[0] ?? null);
          }}
          className={cn(
            "grid grid-cols-2 gap-1 rounded-md border border-dashed p-1 transition-colors",
            over ? "border-accent bg-accent-soft" : "border-control",
          )}
        >
          <label
            className={cn(
              buttonStyles({ variant: "quiet" }),
              "h-11 cursor-pointer px-2 has-focus-visible:outline-2 has-focus-visible:outline-accent",
            )}
          >
            <input
              ref={input}
              type="file"
              className="sr-only"
              accept={Object.keys(ACCEPTED_TYPES).join(",")}
              onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            />
            <FileText aria-hidden />
            {t("PDF or photo")}
          </label>
          <Dialog
            open={open}
            onOpenChange={setOpen}
            title={t("Paste text")}
            description={t("Copy the whole order mail or invoice. It is read on this device and not sent anywhere.")}
            className="sm:max-w-lg"
            trigger={
              <Button variant="quiet" className="h-11 px-2">
                <ClipboardPaste aria-hidden />
                {t("Paste text")}
              </Button>
            }
          >
            {(close) => (
              <form
                className="grid gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  // The order form is around this one in React, not on the page.
                  e.stopPropagation();
                  if (!text.trim()) return;
                  onText(text);
                  setText("");
                  close();
                }}
              >
                <Field label={t("Text of the order")}>
                  {(p) => (
                    <Textarea
                      {...p}
                      rows={9}
                      value={text}
                      maxLength={100_000}
                      onChange={(e) => setText(e.target.value)}
                      className="max-h-[45dvh]"
                    />
                  )}
                </Field>
                <Button type="submit" disabled={!text.trim()}>
                  {t("Read the details")}
                </Button>
              </form>
            )}
          </Dialog>
        </div>
      )}
      <div role="status" className="text-sm empty:hidden">
        {busy ? (
          <p className="flex items-center gap-2 text-muted">
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
            {t("Reading on this device")}
          </p>
        ) : reading ? (
          <div className={cn("rounded-md px-3.5 py-2.5", reading.tone === "found" ? "bg-accent-soft" : "bg-sunken")}>
            <p>{t.known(reading.text)}</p>
            {reading.unclear.length > 0 && (
              <ul className="mt-1.5 grid list-disc gap-0.5 pl-4 text-muted">
                {reading.unclear.map((u) => (
                  <li key={u}>{t.known(u)}</li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {t.known(error)}
        </p>
      )}
      {lostFile && !file && (
        <p className="text-sm text-muted">
          {t("Choose {name} again. Files are not kept in a draft.", { name: lostFile })}
        </p>
      )}
      {!file && !attached && !reading && !busy && (
        <p className="text-xs text-muted">{t("Fills in what it finds. Read on this device, without AI.")}</p>
      )}
    </section>
  );
}

const Attached = ({ name, note, children }: { name: string; note: string; children: ReactNode }) => (
  <div className="flex min-h-14 items-center gap-3 rounded-md border bg-surface py-1.5 pr-2 pl-3.5">
    <FileText aria-hidden className="size-5 shrink-0 text-muted" strokeWidth={1.7} />
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-medium">{name}</span>
      <span className="block text-xs text-muted">{note}</span>
    </span>
    {children}
  </div>
);
