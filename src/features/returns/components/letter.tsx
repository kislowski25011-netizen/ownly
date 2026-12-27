"use client";

import { useT } from "@/i18n/client";
import type { Language } from "@/i18n/config";
import { Check, Copy, Mail } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { rememberMessage } from "../actions";
import { mailLink, writeLetter, type LetterFacts, type LetterKind, type Remedy } from "../letters";

const HAS_REPLY_DATE: LetterKind[] = ["reminder", "missing", "defect", "short"];

export type LetterProps = {
  kind: LetterKind;
  facts: LetterFacts;
  /** The shop's language, which has nothing to do with the language of the app. */
  language: Language;
  today: string;
  /** Lets the person note that the letter is out. We never send anything ourselves. */
  remember?: { id: string; about: "withdrawal" | "money" };
};

/** A letter from the person's own records. It is written in the browser, copied or opened in their mail program. */
export function Letter({ kind, facts, language: preset, today, remember }: LetterProps) {
  const t = useT();
  const { run, pending } = useAction();
  const [language, setLanguage] = useState<Language>(preset);
  const [own, setOwn] = useState({
    name: facts.name ?? "",
    address: "",
    replyBy: facts.replyBy ?? "",
    defect: "",
    noticedOn: today,
    remedy: "repair" as Remedy,
    photos: false,
    product: 0,
  });
  const [copied, setCopied] = useState(false);
  const change = (next: Partial<typeof own>) => setOwn({ ...own, ...next });
  const isDefect = kind === "defect";
  const { product, ...typed } = own;
  const letter = writeLetter(kind, language, {
    ...facts,
    ...typed,
    // An empty date field, also while a date is being typed, must not take a sentence out of the letter.
    replyBy: own.replyBy || facts.replyBy,
    noticedOn: own.noticedOn || today,
    ...(isDefect ? { products: facts.products.slice(product, product + 1) } : {}),
  });
  const waiting = isDefect && !own.defect.trim();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(letter.body);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("Copying is blocked. Select the text and copy it yourself."));
    }
  };

  return (
    <div className="grid max-w-2xl animate-fade gap-4">
      {isDefect && (
        <div className="grid gap-4 sm:grid-cols-2">
          {facts.products.length > 1 && (
            <Field label={t("Which product?")} className="sm:col-span-2">
              {(p) => (
                <Select {...p} value={product} onChange={(e) => change({ product: Number(e.target.value) })}>
                  {facts.products.map((x, i) => (
                    <option key={i} value={i}>
                      {x.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <Field
            label={t("What is broken?")}
            hint={t("In your own words, as the shop should read it.")}
            className="sm:col-span-2"
          >
            {(p) => (
              <Textarea
                {...p}
                className="min-h-20"
                maxLength={500}
                value={own.defect}
                onChange={(e) => change({ defect: e.target.value })}
              />
            )}
          </Field>
          <Field label={t("Since when?")}>
            {(p) => (
              <Input
                {...p}
                type="date"
                min={facts.deliveredOn ?? undefined}
                max={today}
                value={own.noticedOn}
                onChange={(e) => change({ noticedOn: e.target.value })}
              />
            )}
          </Field>
          <Field label={t("What do you want?")}>
            {(p) => (
              <Select {...p} value={own.remedy} onChange={(e) => change({ remedy: e.target.value as Remedy })}>
                <option value="repair">{t("A repair")}</option>
                <option value="replacement">{t("A replacement")}</option>
              </Select>
            )}
          </Field>
          <label className="flex min-h-10 items-center gap-3 text-sm sm:col-span-2">
            <Checkbox checked={own.photos} onChange={(e) => change({ photos: e.target.checked })} />
            {t("I attach photos")}
          </label>
        </div>
      )}
      {waiting ? (
        <p className="rounded-md bg-sunken px-3.5 py-2.5 text-sm">
          {t("Write what is broken. The message to the shop then appears here.")}
        </p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Your full name")} hint={t("As in your order.")}>
              {(p) => (
                <Input
                  {...p}
                  value={own.name}
                  maxLength={120}
                  autoComplete="name"
                  onChange={(e) => change({ name: e.target.value })}
                />
              )}
            </Field>
            {kind === "withdrawal" && (
              <Field label={t("Your address")} optional hint={t("Only for this message. It is not saved.")}>
                {(p) => (
                  <Input
                    {...p}
                    value={own.address}
                    maxLength={200}
                    autoComplete="street-address"
                    onChange={(e) => change({ address: e.target.value })}
                  />
                )}
              </Field>
            )}
            {HAS_REPLY_DATE.includes(kind) && (
              <Field label={t("Answer by")} hint={t("A suggestion, not a legal deadline.")}>
                {(p) => (
                  <Input
                    {...p}
                    type="date"
                    min={today}
                    value={own.replyBy}
                    onChange={(e) => change({ replyBy: e.target.value })}
                  />
                )}
              </Field>
            )}
            <Field label={t("Language of the message")}>
              {(p) => (
                <Select {...p} value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
                  <option value="de">{t("German")}</option>
                  <option value="en">{t("English")}</option>
                </Select>
              )}
            </Field>
          </div>
          <p className="text-sm text-muted">{t("Check the text before you send it. It is not legal advice.")}</p>
          <Field label={t("Subject")}>{(p) => <Input {...p} readOnly value={letter.subject} lang={language} />}</Field>
          <Field label={t("Message")}>
            {(p) => (
              <Textarea
                {...p}
                className="field-sizing-content"
                readOnly
                value={letter.body}
                rows={letter.body.split("\n").length + 3}
                lang={language}
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button onClick={copy}>
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? t("Copied") : t("Copy message")}
            </Button>
            <Button asChild variant="secondary">
              <a href={mailLink(letter)}>
                <Mail aria-hidden />
                {t("Open in email")}
              </a>
            </Button>
          </div>
          {remember && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-4 text-sm">
              <p className="min-w-0 flex-1 basis-56 text-muted">
                {t("OWNLY AI does not send it. Tell us once it is out, so the dates are right.")}
              </p>
              <Button
                variant="secondary"
                size="sm"
                pending={pending}
                onClick={() =>
                  run(() => rememberMessage(remember.id, remember.about, today), {
                    success: "Noted for today",
                    toastError: true,
                  })
                }
              >
                {t("I sent it today")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
