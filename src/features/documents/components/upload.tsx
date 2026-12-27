"use client";

import { useT } from "@/i18n/client";
import { FileUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormError, Select } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ACCEPTED_TYPES, DOCUMENT_KINDS, DOCUMENT_LABELS, MAX_FILE_BYTES, type DocumentKind } from "../kinds";
import { uploadFile } from "../upload-file";

export function UploadButton({
  orderId,
  label,
  small,
  defaultOpen = false,
}: {
  orderId?: string;
  label?: string;
  small?: boolean;
  defaultOpen?: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const { run, pending, error } = useAction();
  const [open, setOpen] = useState(defaultOpen);
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<DocumentKind>("invoice");
  const [over, setOver] = useState(false);
  const tooLarge = file !== null && file.size > MAX_FILE_BYTES;

  const submit = () => {
    if (!file || tooLarge) return;
    run(() => uploadFile(file, { kind, orderId }), {
      success: "Document saved",
      onSuccess: ({ id }) => {
        setOpen(false);
        setFile(null);
        if (orderId) router.refresh();
        else router.push(`/documents/${id}`);
      },
    });
  };

  const change = (next: boolean) => {
    setOpen(next);
    // The link that opened this ends in "?upload=1". Without it a reload shows the list again.
    if (!next && defaultOpen) router.replace("/documents", { scroll: false });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={change}
      title={t("Upload a document")}
      trigger={
        <Button variant={small ? "secondary" : "primary"} size={small ? "sm" : "md"}>
          <FileUp aria-hidden />
          {label ?? t("Upload document")}
        </Button>
      }
    >
      {() => (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              setFile(e.dataTransfer.files[0] ?? null);
            }}
            className={cn(
              "grid min-h-32 place-content-center rounded-lg border border-dashed p-5 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-accent",
              over ? "border-accent bg-accent-soft" : "border-control hover:border-ink/60",
            )}
          >
            <input
              ref={input}
              type="file"
              className="sr-only"
              accept={Object.keys(ACCEPTED_TYPES).join(",")}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            {file ? (
              <span>
                <span className="block font-medium break-all">{file.name}</span>
                <span className="text-sm text-muted">
                  {formatBytes(file.size, t.language)}, {t("choose another")}
                </span>
              </span>
            ) : (
              <span>
                <span className="block font-medium">{t("Choose a file or drop it here")}</span>
                <span className="text-sm text-muted">{t("PDF, PNG, JPG or WebP, up to 10 MB")}</span>
              </span>
            )}
          </label>
          <Field label={t("Type")}>
            {(p) => (
              <Select {...p} value={kind} onChange={(e) => setKind(e.target.value as DocumentKind)}>
                {DOCUMENT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(DOCUMENT_LABELS[k])}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <FormError>{tooLarge ? t("This file is larger than 10 MB.") : error}</FormError>
          <Button type="submit" pending={pending} disabled={!file || tooLarge}>
            {pending ? t("Uploading") : t("Upload")}
          </Button>
        </form>
      )}
    </Dialog>
  );
}
